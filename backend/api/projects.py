from fastapi import APIRouter
from pydantic import BaseModel
from typing import Any, Dict

from backend.core.master_agent import MasterAgent


class ProjectCreateRequest(BaseModel):
    user_id: str
    name: str
    goal: str
    plan: Dict[str, Any] = {}


def create_projects_router(master: MasterAgent) -> APIRouter:
    router = APIRouter(prefix="/api/projects", tags=["projects"])

    @router.get("/{user_id}")
    def list_projects(user_id: str):
        return {"projects": master.memory.list_projects(user_id)}

    @router.post("")
    def create_project(req: ProjectCreateRequest):
        return {"project": master.memory.create_project(req.user_id, req.name, req.goal, req.plan)}

    @router.get("/{user_id}/history")
    def task_history(user_id: str, limit: int = 50):
        return {"history": master.memory.list_task_history(user_id, limit=limit)}

    return router
