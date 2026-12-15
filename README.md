# Aivis — Multi-Model AI Studio, Real-Time Voice & Live Web Agent

> **Speak naturally. Search the live web. Reason across models.**  
> **Aivis** is a full-stack, multi-provider AI workspace combining **multi-model streaming chat**, **hands-free real-time voice (Aivis Live)**, **autonomous live web browsing (Internet King)**, **LaTeX math & syntax-highlighted code**, and **one-click shareable chat snapshots**.

---

## Why Aivis? (Problem & Solution)

Most AI chat apps force users into a single model, lack transparent reasoning, fail silently on rate limits, and cannot interact with the live web or speak naturally in real time.

**Aivis** solves this with four integrated pillars:
1. **Multi-Provider Intelligence with Graceful Fallbacks** — Switch seamlessly across **Groq**, **Google Gemini / Gemma**, **OpenAI**, and **local offline Ollama** models, with automatic rate-limit handling, output-token capping, and a one-click **"Continue"** action when responses hit token limits.
2. **Explainable Agentic Execution** — Every response surfaces a live **Research Tree** and **Dynamic Notch** activity indicator (`Thinking` → `Analysing` → `Writing`), so users always see *what* the AI is doing and *why*.
3. **Aivis Live (Real-Time Voice + Tool Calling)** — Full-duplex voice mode with `AudioWorklet` PCM streaming, animated reactive orb, instant barge-in interruption, live captions, and unified voice + text + tool-calling timeline.
4. **Internet King (Live Web & Media Actions)** — Multi-source search and Playwright-powered browser automation with an animated in-app browser stage and cursor.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Tailwind CSS)"]
        UI["Chat Workspace (Ink & Signal Theme)"]
        Auth["Firebase Auth (Google / GitHub / Microsoft) + Email Login"]
        Notch["Dynamic Notch & Research Tree"]
        Live["Aivis Live (AudioWorklet + Reactive Orb)"]
        Share["Share Modal & Read-Only /share/:id View"]
    end

    subgraph Server["Backend Relay & Orchestrator (Node.js + Express + WebSocket)"]
        Router["Model Router & Fallback Engine"]
        ErrorMap["Unified Provider Error Mapper"]
        ShareAPI["Snapshot Share API (/api/share)"]
        BrowserAgent["Internet King & Playwright Agent"]
        LiveRelay["Real-Time Voice WebSocket Relay"]
    end

    subgraph Providers["AI & Cloud Services"]
        Groq["Groq (Qwen3 / Llama / GPT-OSS)"]
        Gemini["Google Gemini & Gemma 3 27B"]
        Ollama["Ollama (Local Offline Models)"]
        Firebase["Firebase Auth & Analytics"]
    end

    UI -->|"SSE Stream (/api/research)"| Router
    Auth --> Firebase
    Share --> ShareAPI
    Live <-->|"16-bit PCM Audio + Events"| LiveRelay
    Router --> Groq
    Router --> Gemini
    Router --> Ollama
    Router --> ErrorMap
    LiveRelay --> Gemini
    LiveRelay --> BrowserAgent
```

---

## How a Request Flows (Step-by-Step)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Aivis UI
    participant BE as Express Server
    participant LLM as Model Provider (Groq / Gemini / Ollama)

    U->>FE: Sends prompt (text or voice)
    FE->>BE: POST /api/research (SSE stream)
    BE-->>FE: step_update (Thinking / Analysing)
    BE->>LLM: Streamed completion with per-model token cap
    LLM-->>BE: Token deltas + finish_reason
    BE-->>FE: answer_delta (raw un-trimmed chunks)
    FE->>U: Renders Markdown, KaTeX LaTeX, Shiki code blocks
    alt finish_reason == "length"
        FE->>U: Shows "Continue" button to resume seamlessly
    end
```

---

## Key Features

| Feature | Description |
| :--- | :--- |
| **Authentication & Isolation** | Split-screen Login & Sign-Up pages with auto-playing video backdrop, Firebase OAuth (**Google, GitHub, Microsoft**), Terms/Privacy modal, and **per-email isolated chat histories**. |
| **Ink & Signal UI** | Custom dark/light theme (`Geist`, `Bricolage Grotesque`, `Geist Mono`), command bar (`/` shortcuts), and **Dynamic Notch** real-time status indicator. |
| **Math & Code Rendering** | Streaming-safe **KaTeX** LaTeX rendering (`$...$`, `$$...$$`) with "Copy LaTeX", plus **Shiki** dual-theme code blocks with one-click copy and HTML/CSS/JS live preview. |
| **Aivis Live** | Hands-free voice mode with reactive orb, barge-in support, live captions, slash commands, and inline tool action cards. |
| **Resilient Error Handling** | Provider errors are sanitized server-side into friendly, actionable cards (`Retry`, `Switch model`, `Shorter answer`)—no raw JSON or API keys ever reach the browser. |
| **Share & Export** | Generate `/share/:id` read-only links with privacy controls (`Only me` / `Anyone with the link`), WhatsApp/X/LinkedIn/Email quick-share, and **Markdown / PDF** export. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons
- **Rendering:** `react-markdown`, `remark-math`, `rehype-katex`, `katex`, `shiki`
- **Backend:** Node.js, Express 5, WebSockets (`ws`), `esbuild`
- **AI & Auth:** `@google/genai`, Groq API, Ollama (`/api/chat`), Firebase Authentication
- **Deployment:** Docker / Google Cloud Run ready (`Dockerfile` included)

---

## Quick Start (Local Development)

### 1. Prerequisites
- **Node.js** 20+
- API keys for at least one provider (e.g. `GROQ_API_KEY`, `GEMINI_API_KEY`)

### 2. Install & Configure
```bash
git clone https://github.com/Akashsenthilkumar08/Aivis.git
cd Aivis
npm install
cp .env.example .env
```
Add your keys in `.env`:
```env
GROQ_API_KEY="your_groq_key"
GEMINI_API_KEY="your_gemini_key"
OLLAMA_BASE_URL="http://localhost:11434"
```

### 3. Run
```bash
npm run dev
```
Open **http://localhost:9000** in Chrome.

---

## Production Build & Cloud Run Deploy

```bash
npm run build
node server.js
```

To deploy on **Google Cloud Run**:
```bash
gcloud run deploy aivis-chatbot --source . --region asia-south1 --allow-unauthenticated
```

---

## Project Structure

```text
├── server.ts                  # Express API, SSE streaming, model router, /api/share, Live WS
├── src/
│   ├── App.tsx                # Auth gate, per-email chat isolation, /share/:id routing
│   ├── lib/firebase.ts        # Firebase Auth (Google, GitHub, Microsoft)
│   ├── components/
│   │   ├── auth/              # LoginPage, SignUpPage, LegalModal (Terms & Privacy)
│   │   ├── chat/              # MarkdownContent, CodeBlockRunner, ShareButton, ShareModal, SharedChatPage
│   │   └── application/       # DashboardSidebar, MultiAgentChat, ModelSelector
│   └── live/                  # Aivis Live (AudioWorklet capture, playback, SearchStage, cursor)
├── Dockerfile                 # Production container for Google Cloud Run
└── package.json
```
