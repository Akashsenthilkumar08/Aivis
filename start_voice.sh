#!/usr/bin/env bash
set -euo pipefail

echo "=== Aivis Voice Server Setup & Launch ==="
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/voice_server"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "[ERROR] Python 3.10+ not found. Please install Python 3.10+."
  exit 1
fi

if [ ! -d ".venv" ]; then
  echo "[1/4] Creating Python virtual environment..."
  "$PYTHON_BIN" -m venv .venv
fi

source .venv/bin/activate

echo "[2/4] Installing pinned dependencies..."
python -m pip install --upgrade pip
pip install -r requirements.txt

if [ ! -f ".env" ]; then
  cp .env.example .env
fi

echo "[3/4] Checking Ollama..."
if ! command -v ollama >/dev/null 2>&1; then
  echo "[WARN] Ollama not found. Install from https://ollama.com or set LLM_PROVIDER=huggingface|gemini in voice_server/.env"
else
  if ! ollama list >/dev/null 2>&1; then
    ollama serve >/dev/null 2>&1 &
    sleep 3
  fi
  if ! ollama list | grep -qi "qwen2.5:3b"; then
    echo "Pulling default multilingual model qwen2.5:3b..."
    ollama pull qwen2.5:3b
  fi
fi

echo "[4/4] Starting Aivis Voice Server on http://localhost:8765 ..."
python main.py
