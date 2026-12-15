@echo off
setlocal enabledelayedexpansion

echo === Aivis Voice Server Setup and Launch (Windows) ===

where py >nul 2>&1
if %errorlevel%==0 (
    set PYTHON_CMD=py -3
) else (
    where python >nul 2>&1
    if %errorlevel%==0 (
        set PYTHON_CMD=python
    ) else (
        echo [ERROR] Python 3.10+ not found.
        echo Install Python 3.11+ with: winget install Python.Python.3.11
        pause
        exit /b 1
    )
)

cd /d "%~dp0voice_server"

if not exist ".venv" (
    echo [1/4] Creating Python virtual environment...
    %PYTHON_CMD% -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create venv. Ensure Python 3.10+ is installed: winget install Python.Python.3.11
        pause
        exit /b 1
    )
)

call ".venv\Scripts\activate.bat"

echo [2/4] Installing pinned dependencies...
python -m pip install --upgrade pip
pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
)

echo [3/4] Checking Ollama...
where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARN] Ollama is not installed. Download from https://ollama.com/download
    echo        Or set LLM_PROVIDER=huggingface or gemini in voice_server\.env
) else (
    ollama list >nul 2>&1
    if errorlevel 1 (
        echo Starting Ollama service...
        start "" /B ollama serve
        timeout /t 3 /nobreak >nul
    )
    ollama list | findstr /i "qwen2.5:3b" >nul 2>&1
    if errorlevel 1 (
        echo Pulling default multilingual model qwen2.5:3b...
        ollama pull qwen2.5:3b
    )
)

echo [4/4] Starting Aivis Voice Server on http://localhost:8765 ...
python main.py
