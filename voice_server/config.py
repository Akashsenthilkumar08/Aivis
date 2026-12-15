import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
VOICE_DIR = Path(__file__).resolve().parent
MODELS_DIR = ROOT_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

# Load root .env first, then voice_server/.env if present
load_dotenv(ROOT_DIR / ".env", override=False)
load_dotenv(VOICE_DIR / ".env", override=True)


def get_env(key: str, default: str = "") -> str:
    val = os.getenv(key)
    return val.strip() if val is not None and val.strip() != "" else default


VOICE_HOST = get_env("VOICE_HOST", "0.0.0.0")
VOICE_PORT = int(get_env("VOICE_PORT", "8765"))
ALLOWED_ORIGINS = [
    o.strip()
    for o in get_env("VOICE_ALLOWED_ORIGINS", "http://localhost:9000,http://127.0.0.1:9000").split(",")
    if o.strip()
]

# Speech-to-Text (Whisper via faster-whisper + huggingface_hub)
STT_MODEL = get_env("STT_MODEL", "large-v3")
STT_DEVICE = get_env("STT_DEVICE", "auto")  # auto | cuda | cpu
STT_PROMPT = get_env("STT_PROMPT", "Aivis, Pipecat, Ollama, Kokoro, Whisper")

# LLM Provider (ollama | huggingface | gemini)
LLM_PROVIDER = get_env("LLM_PROVIDER", "ollama").lower()

DEFAULT_PROVIDER_ENDPOINTS = {
    "ollama": "http://localhost:11434/v1",
    "huggingface": "https://router.huggingface.co/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/",
}

DEFAULT_PROVIDER_MODELS = {
    # qwen2.5:3b (~1.9 GB) is multilingual and fits comfortably in 16 GB RAM alongside Whisper
    "ollama": "qwen2.5:3b",
    "huggingface": "meta-llama/Llama-3.1-8B-Instruct:fastest",
    "gemini": "gemini-2.5-flash",
}

LLM_BASE_URL = get_env(
    "LLM_BASE_URL",
    DEFAULT_PROVIDER_ENDPOINTS.get(LLM_PROVIDER, DEFAULT_PROVIDER_ENDPOINTS["ollama"]),
)
LLM_MODEL = get_env(
    "LLM_MODEL",
    DEFAULT_PROVIDER_MODELS.get(LLM_PROVIDER, DEFAULT_PROVIDER_MODELS["ollama"]),
)

if LLM_PROVIDER == "huggingface":
    LLM_API_KEY = get_env("LLM_API_KEY") or get_env("HF_TOKEN")
elif LLM_PROVIDER == "gemini":
    LLM_API_KEY = get_env("LLM_API_KEY") or get_env("GEMINI_API_KEY")
else:
    LLM_API_KEY = get_env("LLM_API_KEY") or "ollama"

# VAD tuning (~0.7s end-of-speech pause)
VAD_STOP_SECS = float(get_env("VAD_STOP_SECS", "0.7"))
VAD_CONFIDENCE = float(get_env("VAD_CONFIDENCE", "0.6"))
