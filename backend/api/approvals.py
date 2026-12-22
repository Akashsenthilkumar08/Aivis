from fastapi import APIRouter
from pydantic import BaseModel

from backend.core.master_agent import MasterAgent


class ApprovalGrantRequest(BaseModel):
    user_id: str
    action_key: str


def create_approvals_router(master: MasterAgent) -> APIRouter:
    router = APIRouter(prefix="/api/approvals", tags=["approvals"])

    @router.post("/grant")
    def grant(req: ApprovalGrantRequest):
        master.permissions.grant_once(req.user_id, req.action_key)
        master.audit.log(req.user_id, "user", req.action_key, "allowed", "User granted one-time approval.")
        return {"ok": True, "granted": req.action_key}

    @router.get("/audit/{user_id}")
    def audit(user_id: str, limit: int = 100):
        entries = master.audit.list_entries(user_id=user_id, limit=limit)
        return {"entries": [e.__dict__ for e in entries]}

    return router
