import asyncio
import json
import logging
import re
import time
from contextlib import asynccontextmanager
from typing import Optional

import ctranslate2
import httpx
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel
from huggingface_hub import snapshot_download
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams, VADState

from agents import AGENTS, route_agent
from config import (
    ALLOWED_ORIGINS,
    LLM_API_KEY,
    LLM_BASE_URL,
    LLM_MODEL,
    LLM_PROVIDER,
    MODELS_DIR,
    STT_DEVICE,
    STT_MODEL,
    STT_PROMPT,
    VAD_CONFIDENCE,
    VAD_STOP_SECS,
    VOICE_HOST,
    VOICE_PORT,
)
from tts_router import MultilingualTTSRouter

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("aivis.voice")

HALLUCINATION_PHRASES = {
    "thank you",
    "thank you.",
    "thanks for watching",
    "thanks for watching.",
    "subtitles by",
    "subtitles by the amara.org community",
    "you",
    "bye",
    "bye.",
    ".",
    "...",
}

SENTENCE_END_RE = re.compile(r"(?<=[.!?।。！？])\s+")


class VoiceEngineState:
    def __init__(self) -> None:
        self.whisper: Optional[WhisperModel] = None
        self.tts = MultilingualTTSRouter()
        self.device: str = "cpu"
        self.compute_type: str = "int8"
        self.download_status: str = "initializing"
        self.ready: bool = False


engine = VoiceEngineState()


def resolve_stt_device() -> tuple[str, str]:
    if STT_DEVICE == "cuda":
        return "cuda", "float16"
    if STT_DEVICE == "cpu":
        return "cpu", "int8"
    try:
        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"


def load_all_models() -> None:
    device, compute_type = resolve_stt_device()
    engine.device = device
    engine.compute_type = compute_type
    logger.info("STT device=%s compute_type=%s model=%s", device, compute_type, STT_MODEL)

    if device == "cpu" and STT_MODEL in ("large-v3", "large-v2", "large"):
        logger.warning(
            "No CUDA GPU detected. Running Whisper '%s' on CPU with int8 may be slow (>3s). "
            "Set STT_MODEL=small or STT_MODEL=medium in .env for faster CPU responses.",
            STT_MODEL,
        )

    repo_id = (
        f"Systran/faster-whisper-{STT_MODEL}"
        if "/" not in STT_MODEL
        else STT_MODEL
    )
    local_whisper_dir = MODELS_DIR / f"whisper-{STT_MODEL.replace('/', '_')}"
    engine.download_status = f"Downloading/loading Whisper {STT_MODEL}..."
    if not local_whisper_dir.exists() or not any(local_whisper_dir.iterdir()):
        logger.info("[download] Downloading %s into %s...", repo_id, local_whisper_dir)
        snapshot_download(repo_id=repo_id, local_dir=str(local_whisper_dir))

    engine.whisper = WhisperModel(
        str(local_whisper_dir),
        device=device,
        compute_type=compute_type,
    )

    # Warm up Whisper with 0.5s silence
    dummy_audio = np.zeros(8000, dtype=np.float32)
    segments, _ = engine.whisper.transcribe(dummy_audio, beam_size=1)
    list(segments)
    logger.info("Whisper '%s' warmed up and ready.", STT_MODEL)

    engine.download_status = "Downloading/loading TTS models..."
    engine.tts.load_models()
    engine.download_status = "ready"
    engine.ready = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await asyncio.to_thread(load_all_models)
    yield


app = FastAPI(title="Aivis Voice Server (Pipecat)", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {
        "ok": engine.ready,
        "status": engine.download_status,
        "stt_model": STT_MODEL,
        "stt_device": engine.device,
        "stt_compute_type": engine.compute_type,
        "llm_provider": LLM_PROVIDER,
        "llm_model": LLM_MODEL,
        "kokoro_loaded": engine.tts.kokoro is not None,
    }


@app.get("/ollama/models")
async def list_ollama_models():
    base = LLM_BASE_URL.replace("/v1", "").rstrip("/")
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            r = await client.get(f"{base}/api/tags")
            if r.status_code == 200:
                data = r.json()
                names = [m.get("name") for m in data.get("models", []) if m.get("name")]
                return {"installed": True, "models": names}
    except Exception:
        pass
    return {"installed": False, "models": []}


def is_hallucination(text: str) -> bool:
    clean = (text or "").strip().lower()
    if len(clean) < 2:
        return True
    if clean in HALLUCINATION_PHRASES:
        return True
    if clean.startswith("subtitles by") or clean.startswith("amara.org"):
        return True
    return False


async def stream_llm_reply(
    history: list[dict],
    system_prompt: str,
    model_override: Optional[str] = None,
):
    model_to_use = model_override or LLM_MODEL
    url = f"{LLM_BASE_URL.rstrip('/')}/chat/completions"
    headers = {"Content-Type": "application/json"}
    if LLM_API_KEY:
        headers["Authorization"] = f"Bearer {LLM_API_KEY}"

    payload = {
        "model": model_to_use,
        "messages": [{"role": "system", "content": system_prompt}, *history[-8:]],
        "stream": True,
        "temperature": 0.6,
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream("POST", url, headers=headers, json=payload) as resp:
            if resp.status_code != 200:
                body = await resp.aread()
                raise RuntimeError(f"LLM returned {resp.status_code}: {body.decode('utf-8', 'ignore')[:200]}")
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if not raw or raw == "[DONE]":
                    break
                try:
                    evt = json.loads(raw)
                    delta = evt.get("choices", [{}])[0].get("delta", {}).get("content", "")
                    if delta:
                        yield delta
                except Exception:
                    continue


@app.websocket("/ws/voice")
async def voice_ws(ws: WebSocket):
    await ws.accept()
    vad = SileroVADAnalyzer(
        sample_rate=16000,
        params=VADParams(
            confidence=VAD_CONFIDENCE,
            start_secs=0.2,
            stop_secs=VAD_STOP_SECS,
            min_volume=0.5,
        ),
    )

    selected_language = "auto"
    last_detected_lang = "en"
    selected_model: Optional[str] = None
    current_agent_id = "researcher"
    history: list[dict] = []

    speech_buffer = bytearray()
    is_speaking_user = False
    is_speaking_bot = False
    active_turn_task: Optional[asyncio.Task] = None

    async def send_json(payload: dict):
        try:
            await ws.send_text(json.dumps(payload))
        except Exception:
            pass

    async def send_audio(pcm_bytes: bytes, sample_rate: int):
        if not pcm_bytes:
            return
        header = json.dumps({"type": "audio_meta", "sampleRate": sample_rate}).encode("utf-8")
        # Send metadata first, then raw Int16 PCM bytes
        await ws.send_text(header.decode("utf-8"))
        await ws.send_bytes(pcm_bytes)

    await send_json(
        {
            "type": "ready",
            "stt_model": STT_MODEL,
            "stt_device": engine.device,
            "stt_compute_type": engine.compute_type,
            "llm_provider": LLM_PROVIDER,
            "llm_model": LLM_MODEL,
        }
    )

    async def cancel_bot_turn():
        nonlocal active_turn_task, is_speaking_bot
        if active_turn_task and not active_turn_task.done():
            active_turn_task.cancel()
            try:
                await active_turn_task
            except asyncio.CancelledError:
                pass
        is_speaking_bot = False
        await send_json({"type": "interrupt"})

    async def process_utterance(pcm_bytes: bytes):
        nonlocal last_detected_lang, current_agent_id, is_speaking_bot
        t_start = time.perf_counter()
        await send_json({"type": "state", "state": "thinking"})

        audio_np = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        if len(audio_np) < 3200:  # < 0.2s
            await send_json({"type": "state", "state": "listening"})
            return

        if engine.whisper is None:
            await send_json({"type": "error", "message": "Whisper model is still loading."})
            return

        lang_arg = None if selected_language == "auto" else selected_language

        def run_stt():
            segs, info = engine.whisper.transcribe(
                audio_np,
                language=lang_arg,
                initial_prompt=STT_PROMPT or None,
                vad_filter=False,
                word_timestamps=True,
                beam_size=1,
            )
            seg_list = list(segs)
            # Fix: Whisper tokens already include leading spaces, so join with ""
            # then collapse repeated whitespace (works for English, Tamil, mixed text)
            text_out = "".join(s.text for s in seg_list)
            text_out = " ".join(text_out.split()).strip()  # Normalize whitespace
            word_confs = [
                w.probability
                for s in seg_list
                for w in (getattr(s, "words", None) or [])
                if getattr(w, "probability", None) is not None
            ]
            avg_conf = sum(word_confs) / len(word_confs) if word_confs else None
            return text_out, info.language, float(info.language_probability or 0.0), avg_conf

        transcript, detected_lang, lang_prob, avg_word_conf = await asyncio.to_thread(run_stt)
        stt_ms = (time.perf_counter() - t_start) * 1000

        if is_hallucination(transcript):
            logger.info("Ignored empty/hallucinated STT output: %r", transcript)
            await send_json({"type": "state", "state": "listening"})
            return

        words = transcript.split()
        if selected_language == "auto":
            if len(words) < 4 and lang_prob < 0.65:
                detected_lang = last_detected_lang
            else:
                last_detected_lang = detected_lang or last_detected_lang
        else:
            detected_lang = selected_language
            last_detected_lang = selected_language

        agent = route_agent(transcript, current_agent_id)
        current_agent_id = agent.id

        await send_json(
            {
                "type": "transcript",
                "text": transcript,
                "language": detected_lang,
                "languageProb": round(lang_prob, 2),
                "wordConfidence": round(avg_word_conf, 2) if avg_word_conf is not None else None,
                "agent": {"id": agent.id, "name": agent.name, "role": agent.role, "avatar": agent.avatar},
            }
        )

        history.append({"role": "user", "content": transcript})

        llm_first_token_ms: Optional[float] = None
        tts_first_audio_ms: Optional[float] = None
        t_llm_start = time.perf_counter()
        full_reply = ""
        spoken_buffer = ""
        is_speaking_bot = True
        await send_json({"type": "state", "state": "speaking"})

        async def speak_sentence(sentence: str):
            nonlocal tts_first_audio_ms
            clean = sentence.strip()
            if not clean:
                return
            t_tts = time.perf_counter()
            pcm, sr, fell_back, engine_used = await engine.tts.synthesize(
                clean,
                language=detected_lang,
                preferred_voice=agent.voice_id,
            )
            if tts_first_audio_ms is None:
                tts_first_audio_ms = (time.perf_counter() - t_start) * 1000
                logger.info(
                    "Turn latency: stt=%.0fms llm_first=%.0fms tts_first=%.0fms lang=%s engine=%s word_conf=%s",
                    stt_ms,
                    llm_first_token_ms or 0.0,
                    tts_first_audio_ms,
                    detected_lang,
                    engine_used,
                    f"{avg_word_conf:.2f}" if avg_word_conf is not None else "n/a",
                )
            if fell_back:
                await send_json(
                    {
                        "type": "tts_fallback",
                        "message": f"No local voice for '{detected_lang}'; speaking in English.",
                    }
                )
            await send_audio(pcm, sr)

        try:
            screen_mode = False
            async for delta in stream_llm_reply(history, agent.system_prompt, selected_model):
                if llm_first_token_ms is None:
                    llm_first_token_ms = (time.perf_counter() - t_llm_start) * 1000
                full_reply += delta
                await send_json({"type": "reply_delta", "delta": delta})

                if "[SCREEN_TEXT]" in full_reply and not screen_mode:
                    screen_mode = True
                    spoken_part = full_reply.split("[SCREEN_TEXT]")[0].strip()
                    if spoken_part:
                        await speak_sentence(spoken_part)
                    else:
                        await speak_sentence("I've put that on screen.")
                    spoken_buffer = ""
                    continue

                if not screen_mode:
                    spoken_buffer += delta
                    parts = SENTENCE_END_RE.split(spoken_buffer)
                    if len(parts) > 1:
                        for complete in parts[:-1]:
                            await speak_sentence(complete)
                        spoken_buffer = parts[-1]

            if not screen_mode and spoken_buffer.strip():
                await speak_sentence(spoken_buffer)

            clean_chat_reply = full_reply.replace("[SCREEN_TEXT]", "\n\n").strip()
            history.append({"role": "assistant", "content": clean_chat_reply})
            await send_json({"type": "reply_done", "text": clean_chat_reply, "language": detected_lang})
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.error("Voice LLM error: %s", exc)
            apology = "Sorry, I couldn't reach the language model right now."
            await send_json({"type": "error", "message": f"Model unreachable: {exc}"})
            pcm, sr, _, _ = await engine.tts.synthesize(apology, language="en", preferred_voice=agent.voice_id)
            await send_audio(pcm, sr)
        finally:
            is_speaking_bot = False
            await send_json({"type": "state", "state": "listening"})

    try:
        while True:
            msg = await ws.receive()
            if msg.get("text") is not None:
                try:
                    data = json.loads(msg["text"])
                    if data.get("type") == "config":
                        selected_language = data.get("language") or "auto"
                        selected_model = data.get("model") or None
                    elif data.get("type") == "interrupt":
                        await cancel_bot_turn()
                except Exception:
                    pass
            elif msg.get("bytes") is not None:
                pcm_chunk = msg["bytes"]
                vad_state = await vad.analyze_audio(pcm_chunk)
                if vad_state == VADState.STARTING or vad_state == VADState.SPEAKING:
                    if not is_speaking_user:
                        is_speaking_user = True
                        if is_speaking_bot:
                            await cancel_bot_turn()
                        await send_json({"type": "state", "state": "listening"})
                    speech_buffer.extend(pcm_chunk)
                elif vad_state == VADState.STOPPING or (vad_state == VADState.QUIET and is_speaking_user):
                    is_speaking_user = False
                    utterance = bytes(speech_buffer)
                    speech_buffer.clear()
                    if active_turn_task and not active_turn_task.done():
                        active_turn_task.cancel()
                    active_turn_task = asyncio.create_task(process_utterance(utterance))
    except WebSocketDisconnect:
        await cancel_bot_turn()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=VOICE_HOST, port=VOICE_PORT)
