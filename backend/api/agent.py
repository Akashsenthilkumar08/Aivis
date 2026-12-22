from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

from backend.core.master_agent import MasterAgent


class AgentExecuteRequest(BaseModel):
    user_id: str
    goal: str
    selected_agents: Optional[List[str]] = None
    dry_run: bool = False


def create_agent_router(master: MasterAgent) -> APIRouter:
    router = APIRouter(prefix="/api/agent", tags=["agent"])

    @router.get("/status")
    def status():
        return master.status()

    @router.get("/specialists")
    def list_specialists():
        return {"specialists": [a.metadata() for a in master.agents.values()]}

    @router.get("/tools")
    def list_tools():
        return {"tools": master.tools.list_tools()}

    @router.post("/execute")
    def execute(req: AgentExecuteRequest):
        return master.plan_and_execute(
            user_id=req.user_id,
            goal=req.goal,
            selected_agents=req.selected_agents,
            dry_run=req.dry_run,
        )

    @router.post("/emergency-stop")
    def emergency_stop():
        master.permissions.trigger_emergency_stop()
        return {"emergency_stopped": True}

    @router.post("/emergency-reset")
    def emergency_reset():
        master.permissions.reset_emergency_stop()
        return {"emergency_stopped": False}

    return router
