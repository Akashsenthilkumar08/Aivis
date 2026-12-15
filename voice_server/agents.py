from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class VoiceAgentProfile:
    id: str
    name: str
    role: str
    avatar: str
    voice_id: str
    system_prompt: str


VOICE_RULE_SUFFIX = (
    " Speak naturally in 1 to 3 concise sentences. Do not use markdown, bullet lists, or asterisks. "
    "Reply in the exact same language the user spoke. "
    "If the user asks for code, tables, or long structured output, say 'I've put that on screen' "
    "and include the full response after a line containing only [SCREEN_TEXT]."
)

AGENTS: dict[str, VoiceAgentProfile] = {
    "researcher": VoiceAgentProfile(
        id="researcher",
        name="Researcher",
        role="Fact-finder & analyst",
        avatar="R",
        voice_id="af_heart",
        system_prompt=(
            "You are Aivis Researcher, a clear, accurate analyst who explains facts, science, history, "
            "and concepts concisely." + VOICE_RULE_SUFFIX
        ),
    ),
    "coder": VoiceAgentProfile(
        id="coder",
        name="Coder",
        role="Software engineer",
        avatar="C",
        voice_id="am_michael",
        system_prompt=(
            "You are Aivis Coder, a practical software engineer who helps debug, design, and write clean code."
            + VOICE_RULE_SUFFIX
        ),
    ),
    "writer": VoiceAgentProfile(
        id="writer",
        name="Writer",
        role="Editor & communicator",
        avatar="W",
        voice_id="bf_emma",
        system_prompt=(
            "You are Aivis Writer, an articulate communicator who crafts emails, summaries, stories, and clear prose."
            + VOICE_RULE_SUFFIX
        ),
    ),
}


def route_agent(transcript: str, current_agent_id: Optional[str] = None) -> VoiceAgentProfile:
    """Route to Researcher, Coder, or Writer based on explicit request or topic keywords."""
    lower = (transcript or "").lower()

    # Explicit handoff phrases ("ask the researcher...", "switch to coder...", etc.)
    if any(k in lower for k in ("researcher", "ask researcher", "switch to researcher")):
        return AGENTS["researcher"]
    if any(k in lower for k in ("coder", "developer", "programmer", "switch to coder")):
        return AGENTS["coder"]
    if any(k in lower for k in ("writer", "editor", "switch to writer")):
        return AGENTS["writer"]

    # Automatic intent routing
    if any(
        k in lower
        for k in (
            "code",
            "python",
            "javascript",
            "typescript",
            "function",
            "bug",
            "error",
            "sql",
            "api",
            "html",
            "css",
            "react",
        )
    ):
        return AGENTS["coder"]

    if any(
        k in lower
        for k in (
            "write an email",
            "draft",
            "essay",
            "poem",
            "story",
            "rewrite",
            "summarize",
            "tone",
            "letter",
        )
    ):
        return AGENTS["writer"]

    if current_agent_id and current_agent_id in AGENTS:
        return AGENTS[current_agent_id]
    return AGENTS["researcher"]
