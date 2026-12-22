"""
backend/main.py — FastAPI entrypoint for the AIVIS Universal Super-Agent.
Run with:
    uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.agent import create_agent_router
from backend.api.approvals import create_approvals_router
from backend.api.chat import create_chat_router
from backend.api.projects import create_projects_router
from backend.config import settings
from backend.core.master_agent import MasterAgent

app = FastAPI(title=settings.app_name, version=settings.version)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

master_agent = MasterAgent()

app.include_router(create_chat_router(master_agent))
app.include_router(create_agent_router(master_agent))
app.include_router(create_projects_router(master_agent))
app.include_router(create_approvals_router(master_agent))


@app.get("/api/health")
def health():
    return {"status": "ok", **master_agent.status()}
