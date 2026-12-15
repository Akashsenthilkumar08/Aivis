# Aivis Voice Server (Pipecat + Whisper large-v3 + Kokoro-82M)

Free, local-first, multilingual real-time voice agent for Aivis.

## Requirements
- Python 3.10+
- [Ollama](https://ollama.com) installed and running (`ollama serve`) for local LLMs (default: `qwen2.5:3b` for 16 GB RAM multilingual support, or any local model like `llama3.2:latest`).

## Quick Start

### Windows
```bat
start_voice.bat
```

### macOS / Linux
```bash
chmod +x start_voice.sh
./start_voice.sh
```

## Hardware & Performance Notes
- **CUDA GPU**: Automatically uses `float16` (`< 3s` latency target).
- **CPU-only (e.g. Intel UHD / i5)**: Automatically uses `int8` and warns at startup. `large-v3` on CPU can take 4–10s per utterance; set `STT_MODEL=small` or `STT_MODEL=medium` in `.env` for faster CPU responses.

## Provider Switching (`.env`)
- `LLM_PROVIDER=ollama` (`http://localhost:11434/v1`, default `qwen2.5:3b`)
- `LLM_PROVIDER=huggingface` (`https://router.huggingface.co/v1`, requires `HF_TOKEN`)
- `LLM_PROVIDER=gemini` (`https://generativelanguage.googleapis.com/v1beta/openai/`, requires `GEMINI_API_KEY`)
