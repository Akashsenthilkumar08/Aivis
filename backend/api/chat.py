from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from backend.core.master_agent import MasterAgent

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatRequest(BaseModel):
    user_id: str
    prompt: str
    model: Optional[str] = None


def create_chat_router(master: MasterAgent) -> APIRouter:
    @router.post("")
    def chat(req: ChatRequest):
        if not master.gemini.configured:
            raise HTTPException(
                status_code=503,
                detail="GEMINI_API_KEY is not configured on the backend.",
            )
        try:
            res = master.gemini.generate(req.prompt, model=req.model)
            return {"ok": True, **res}
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc))

    return router
