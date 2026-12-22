"""
backend/agents/registry.py — All 25 real AIVIS / NEXUS AI specialist agents wired to allowlisted tools.
"""

from __future__ import annotations

from typing import Dict, List

from backend.agents.base import SpecialistAgent
from backend.ai.gemini_client import GeminiClient
from backend.tools.tool_registry import ToolRegistry

SPECIALIST_DEFS: List[dict] = [
    {"id": "software_engineer", "name": "Software Engineer Agent", "mission": "Application development, coding, debugging, refactoring", "keywords": ["code", "build", "app", "api", "bug", "refactor", "python", "typescript"], "tools": ["workspace_write", "workspace_read", "workspace_list"]},
    {"id": "desktop_agent", "name": "Windows Desktop Agent", "mission": "Launch Windows apps and execute approved desktop operations", "keywords": ["windows", "open", "launch", "notepad", "explorer", "desktop"], "tools": ["launch_app", "capture_screenshot"]},
    {"id": "cybersecurity_agent", "name": "Cybersecurity Agent", "mission": "Security auditing, log analysis, vulnerability assessment", "keywords": ["security", "audit", "vulnerability", "threat", "firewall", "cve"], "tools": ["workspace_read", "workspace_list"]},
    {"id": "research_agent", "name": "Research Agent", "mission": "Web/academic research, synthesis, citation reports", "keywords": ["research", "compare", "study", "paper", "report", "cite"], "tools": ["validate_url", "workspace_write"]},
    {"id": "data_scientist", "name": "Data Scientist Agent", "mission": "Data analysis, preprocessing, modeling", "keywords": ["data", "csv", "dataset", "analytics", "statistics", "chart"], "tools": ["workspace_read", "workspace_write"]},
    {"id": "business_agent", "name": "Business Automation Agent", "mission": "Automate business workflows and repetitive ops", "keywords": ["workflow", "business", "automate", "invoice", "kpi"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "office_agent", "name": "Microsoft Office Agent", "mission": "Word, Excel, PowerPoint workflows and document export", "keywords": ["word", "excel", "powerpoint", "ppt", "spreadsheet", "office"], "tools": ["launch_app", "office_capabilities", "workspace_write"]},
    {"id": "design_agent", "name": "Graphic Design Agent", "mission": "Visual assets, posters, logos, layout specifications", "keywords": ["design", "logo", "poster", "ui", "graphic", "layout"], "tools": ["workspace_write"]},
    {"id": "video_agent", "name": "Video Production Agent", "mission": "Video editing workflows, subtitles, footage organization", "keywords": ["video", "subtitle", "edit", "ffmpeg", "timeline"], "tools": ["workspace_list", "workspace_write"]},
    {"id": "voice_agent", "name": "Voice Intelligence Agent", "mission": "Speech recognition, voice commands, TTS workflows", "keywords": ["voice", "speech", "audio", "tts", "stt", "mic"], "tools": []},
    {"id": "vision_agent", "name": "Computer Vision Agent", "mission": "Screenshot understanding, camera input, visual analysis", "keywords": ["image", "camera", "photo", "screenshot", "vision", "ocr"], "tools": ["capture_screenshot"]},
    {"id": "web_agent", "name": "Web Intelligence Agent", "mission": "Website navigation, info collection, safe browser workflows", "keywords": ["web", "website", "browse", "url", "scrape"], "tools": ["validate_url", "browser_capabilities"]},
    {"id": "database_agent", "name": "Database Engineer Agent", "mission": "SQL generation, schema design, RLS policies, inspection", "keywords": ["sql", "database", "schema", "postgres", "supabase", "sqlite", "rls"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "devops_agent", "name": "DevOps Agent", "mission": "Build automation, CI/CD, deployment configs, monitoring", "keywords": ["deploy", "docker", "ci", "cd", "render", "vercel", "build"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "qa_agent", "name": "QA Testing Agent", "mission": "Test planning, automated testing, bug reporting", "keywords": ["test", "qa", "pytest", "unittest", "verify", "regression"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "education_agent", "name": "Education Agent", "mission": "Teaching, programming tutoring, study guides, quizzes", "keywords": ["learn", "teach", "explain", "quiz", "study", "tutorial"], "tools": ["workspace_write"]},
    {"id": "project_manager", "name": "Project Manager Agent", "mission": "Project planning, milestones, dependencies, tracking", "keywords": ["plan", "milestone", "roadmap", "deadline", "project", "college"], "tools": ["workspace_write"]},
    {"id": "document_agent", "name": "Document Intelligence Agent", "mission": "PDF processing, doc reading, OCR, doc generation", "keywords": ["document", "documentation", "pdf", "readme", "summary", "docx"], "tools": ["workspace_read", "workspace_write"]},
    {"id": "communication_agent", "name": "Communication Agent", "mission": "Email drafting and response preparation (approval-gated sending)", "keywords": ["email", "mail", "message", "draft", "reply"], "tools": ["workspace_write"]},
    {"id": "personal_agent", "name": "Personal Assistant Agent", "mission": "Reminders, scheduling, organization, productivity", "keywords": ["remind", "schedule", "calendar", "todo", "organize"], "tools": ["workspace_write"]},
    {"id": "ml_agent", "name": "Machine Learning Engineer Agent", "mission": "Model development, training workflows, evaluation", "keywords": ["ml", "model", "train", "neural", "pytorch", "sklearn"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "cloud_agent", "name": "Cloud Infrastructure Agent", "mission": "Cloud resource inspection and deployment architecture", "keywords": ["cloud", "aws", "gcp", "azure", "render", "infrastructure"], "tools": ["workspace_write"]},
    {"id": "website_agent", "name": "Website Builder Agent", "mission": "Frontend/backend web apps and responsive UI building", "keywords": ["html", "css", "react", "frontend", "landing", "ecommerce", "e-commerce"], "tools": ["workspace_write", "workspace_read"]},
    {"id": "iot_agent", "name": "Robotics and IoT Agent", "mission": "Sensor integration, microcontroller code, authorized device control", "keywords": ["iot", "sensor", "arduino", "esp32", "robot", "hardware"], "tools": ["workspace_write"]},
    {"id": "orchestration_agent", "name": "Multi-Agent Orchestration Agent", "mission": "Coordinate specialist agents and aggregate outputs", "keywords": ["orchestrate", "coordinate", "multi-agent", "combine"], "tools": []},
]


def build_specialist_registry(gemini: GeminiClient, tools: ToolRegistry) -> Dict[str, SpecialistAgent]:
    registry: Dict[str, SpecialistAgent] = {}
    for cfg in SPECIALIST_DEFS:
        registry[cfg["id"]] = SpecialistAgent(
            agent_id=cfg["id"],
            name=cfg["name"],
            mission=cfg["mission"],
            domain_keywords=cfg["keywords"],
            allowed_tools=cfg["tools"],
            gemini=gemini,
            tools=tools,
        )
    return registry
