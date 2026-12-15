import asyncio
import io
import logging
from pathlib import Path
from typing import Optional, Tuple

import numpy as np
import soundfile as sf
from huggingface_hub import hf_hub_download

from config import MODELS_DIR

logger = logging.getLogger("aivis.tts")

# Kokoro-82M supported language codes -> Kokoro lang + default voice
KOKORO_LANG_MAP: dict[str, tuple[str, str]] = {
    "en": ("en-us", "af_heart"),
    "en-us": ("en-us", "af_heart"),
    "en-gb": ("en-gb", "bf_emma"),
    "es": ("es", "ef_dora"),
    "fr": ("fr-fr", "ff_siwis"),
    "it": ("it", "if_sara"),
    "pt": ("pt-br", "pf_dora"),
    "ja": ("ja", "jf_alpha"),
    "zh": ("cmn", "zf_xiaobei"),
    "hi": ("hi", "hf_alpha"),
}

INDIC_LANGS = {"hi", "ta", "te", "ml", "kn", "mr", "bn", "gu", "pa"}

# Piper fallback voices on Hugging Face (rhasspy/piper-voices) for Indian & extra languages
PIPER_VOICE_MAP: dict[str, tuple[str, str]] = {
    "hi": ("hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx", "hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx.json"),
    "te": ("te/te_IN/maya/medium/te_IN-maya-medium.onnx", "te/te_IN/maya/medium/te_IN-maya-medium.onnx.json"),
    "ml": ("ml/ml_IN/arjun/medium/ml_IN-arjun-medium.onnx", "ml/ml_IN/arjun/medium/ml_IN-arjun-medium.onnx.json"),
    "ne": ("ne/ne_NP/google/medium/ne_NP-google-medium.onnx", "ne/ne_NP/google/medium/ne_NP-google-medium.onnx.json"),
    "de": ("de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx", "de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx.json"),
    "ru": ("ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx", "ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx.json"),
}


class MultilingualTTSRouter:
    """Routes reply synthesis to Kokoro-82M, snorTTS-Indic / Piper, or English fallback."""

    def __init__(self) -> None:
        self.kokoro = None
        self.piper_cache: dict[str, object] = {}
        self.snortts_available = False
        self.kokoro_dir = MODELS_DIR / "kokoro-82m"
        self.piper_dir = MODELS_DIR / "piper"
        self.kokoro_dir.mkdir(parents=True, exist_ok=True)
        self.piper_dir.mkdir(parents=True, exist_ok=True)

    def load_models(self) -> None:
        """Download and initialize Kokoro-82M (ONNX) in local models/ directory."""
        try:
            from kokoro_onnx import Kokoro

            model_path = self.kokoro_dir / "kokoro-v1.0.onnx"
            voices_path = self.kokoro_dir / "voices-v1.0.bin"

            if not model_path.exists():
                logger.info("[download] Downloading Kokoro-82M ONNX model into models/kokoro-82m...")
                downloaded = hf_hub_download(
                    repo_id="onnx-community/Kokoro-82M-v1.0-ONNX",
                    filename="onnx/model.onnx",
                    local_dir=str(self.kokoro_dir),
                )
                Path(downloaded).replace(model_path) if Path(downloaded) != model_path and not model_path.exists() else None
                if not model_path.exists() and Path(downloaded).exists():
                    model_path = Path(downloaded)

            if not voices_path.exists():
                logger.info("[download] Downloading Kokoro-82M voices...")
                try:
                    v_dl = hf_hub_download(
                        repo_id="hexgrad/Kokoro-82M",
                        filename="voices-v1.0.bin",
                        local_dir=str(self.kokoro_dir),
                    )
                    voices_path = Path(v_dl)
                except Exception:
                    # Fallback to official kokoro-onnx release voices asset
                    v_dl = hf_hub_download(
                        repo_id="onnx-community/Kokoro-82M-v1.0-ONNX",
                        filename="voices/af_heart.bin",
                        local_dir=str(self.kokoro_dir),
                    )
                    voices_path = Path(v_dl)

            self.kokoro = Kokoro(str(model_path), str(voices_path))
            logger.info("Kokoro-82M TTS loaded successfully.")
        except Exception as exc:
            logger.warning("Kokoro-82M unavailable (%s). Will try Piper fallback.", exc)
            self.kokoro = None

    def _get_piper_voice(self, lang: str):
        if lang in self.piper_cache:
            return self.piper_cache[lang]
        if lang not in PIPER_VOICE_MAP:
            return None
        try:
            from piper import PiperVoice

            onnx_rel, json_rel = PIPER_VOICE_MAP[lang]
            logger.info("[download] Downloading Piper voice for '%s'...", lang)
            onnx_path = hf_hub_download(
                repo_id="rhasspy/piper-voices",
                filename=onnx_rel,
                local_dir=str(self.piper_dir),
            )
            hf_hub_download(
                repo_id="rhasspy/piper-voices",
                filename=json_rel,
                local_dir=str(self.piper_dir),
            )
            voice = PiperVoice.load(onnx_path)
            self.piper_cache[lang] = voice
            return voice
        except Exception as exc:
            logger.warning("Piper voice load failed for '%s': %s", lang, exc)
            return None

    def synthesize_sync(
        self,
        text: str,
        language: str = "en",
        preferred_voice: Optional[str] = None,
    ) -> Tuple[bytes, int, bool, str]:
        """
        Returns (pcm_int16_bytes, sample_rate, fell_back_to_english, engine_used).
        """
        lang = (language or "en").lower().split("-")[0]
        fell_back = False

        # 1. Indian languages: try Piper / Kokoro Hindi before English fallback
        if lang in INDIC_LANGS:
            piper_voice = self._get_piper_voice(lang)
            if piper_voice is not None:
                buf = io.BytesIO()
                with sf.SoundFile(buf, mode="w", samplerate=22050, channels=1, subtype="PCM_16", format="RAW") as f:
                    for audio_bytes in piper_voice.synthesize_stream_raw(text):
                        arr = np.frombuffer(audio_bytes, dtype=np.int16)
                        f.write(arr)
                return buf.getvalue(), 22050, False, f"piper-{lang}"

        # 2. Kokoro-82M for supported languages
        if self.kokoro is not None and lang in KOKORO_LANG_MAP:
            k_lang, default_voice = KOKORO_LANG_MAP[lang]
            voice_to_use = preferred_voice if (lang == "en" and preferred_voice) else default_voice
            try:
                samples, sr = self.kokoro.create(text, voice=voice_to_use, speed=1.0, lang=k_lang)
                pcm16 = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16).tobytes()
                return pcm16, int(sr), False, f"kokoro-{k_lang}"
            except Exception as exc:
                logger.warning("Kokoro synthesis failed for '%s': %s", lang, exc)

        # 3. Piper for non-Kokoro European languages (e.g. de, ru)
        if lang in PIPER_VOICE_MAP:
            piper_voice = self._get_piper_voice(lang)
            if piper_voice is not None:
                chunks = [piper_voice.synthesize_stream_raw(text)]
                raw = b"".join(chunks[0])
                return raw, 22050, False, f"piper-{lang}"

        # 4. Fallback to English Kokoro if available
        if lang != "en":
            fell_back = True
        if self.kokoro is not None:
            voice_to_use = preferred_voice or "af_heart"
            samples, sr = self.kokoro.create(text, voice=voice_to_use, speed=1.0, lang="en-us")
            pcm16 = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16).tobytes()
            return pcm16, int(sr), fell_back, "kokoro-en-fallback"

        return b"", 24000, fell_back, "none"

    async def synthesize(
        self,
        text: str,
        language: str = "en",
        preferred_voice: Optional[str] = None,
    ) -> Tuple[bytes, int, bool, str]:
        return await asyncio.to_thread(self.synthesize_sync, text, language, preferred_voice)
