"""
backend/ai/gemini_client.py — Official Google Gen AI SDK client (Gemini only).
No Ollama or OpenAI usage. API keys remain strictly server-side.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from backend.config import settings


class GeminiClientError(RuntimeError):
    pass


class GeminiClient:
    """Thin wrapper around the official `google-genai` SDK."""

    def __init__(self, api_key: Optional[str] = None, default_model: Optional[str] = None):
        self.api_key = (api_key if api_key is not None else settings.gemini_api_key).strip()
        self.default_model = default_model or settings.gemini_default_model
        self._client: Any = None

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def _ensure_client(self) -> Any:
        if not self.configured:
            raise GeminiClientError("GEMINI_API_KEY is not configured on the server.")
        if self._client is None:
            try:
                from google import genai  # type: ignore
            except ImportError as exc:
                raise GeminiClientError(
                    "Official Google Gen AI SDK not installed. Run: pip install google-genai"
                ) from exc
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    def generate(
        self,
        prompt: str,
        *,
        system_instruction: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.4,
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        client = self._ensure_client()
        chosen_model = model or self.default_model
        config: Dict[str, Any] = {"temperature": temperature}
        if system_instruction:
            config["system_instruction"] = system_instruction
        if tools:
            config["tools"] = [{"function_declarations": tools}]

        response = client.models.generate_content(
            model=chosen_model,
            contents=prompt,
            config=config,
        )
        text = getattr(response, "text", None) or ""
        return {
            "model": chosen_model,
            "text": text.strip(),
            "function_calls": getattr(response, "function_calls", None) or [],
        }

    def analyze_image(
        self,
        prompt: str,
        image_bytes: bytes,
        mime_type: str = "image/jpeg",
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        client = self._ensure_client()
        chosen_model = model or settings.gemini_vision_model
        from google.genai import types  # type: ignore

        response = client.models.generate_content(
            model=chosen_model,
            contents=[
                types.Part.from_text(text=prompt),
                types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            ],
        )
        return {
            "model": chosen_model,
            "text": (getattr(response, "text", None) or "").strip(),
        }
