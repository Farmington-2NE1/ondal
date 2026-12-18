"""Gemini Developer API REST transport; no SDK, retries or provider fallback."""

import asyncio
import json
import os
import re
from http.client import HTTPException
from typing import Any, Callable, TypeVar
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener


_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
TIMEOUT = 10
T = TypeVar("T")


class GeminiError(Exception):
    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def interact(model_env: str, default_model: str, payload: dict[str, Any], *, limit: int = 65536) -> list[dict]:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv(model_env, default_model).strip()
    if not key or not re.fullmatch(r"[a-z0-9][a-z0-9.-]{0,100}", model):
        raise GeminiError("configuration")
    body = dict(payload, model=model, store=False)
    request = Request(
        _URL, method="POST", data=json.dumps(body, ensure_ascii=False).encode(),
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
    )
    try:
        with build_opener(_NoRedirect()).open(request, timeout=TIMEOUT) as response:
            data = response.read(limit + 1)
    except HTTPError as exc:
        exc.close()
        reason = {401: "configuration", 403: "configuration", 404: "configuration", 429: "quota"}.get(
            exc.code, "unavailable"
        )
        raise GeminiError(reason) from None
    except TimeoutError:
        raise GeminiError("timeout") from None
    except (OSError, HTTPException):
        raise GeminiError("unavailable") from None
    if len(data) > limit:
        raise GeminiError("invalid_output")
    try:
        result = json.loads(data)
        if result.get("status") != "completed":
            raise GeminiError("invalid_output")
        return [part for step in result["steps"] if step.get("type") == "model_output" for part in step["content"]]
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
        raise GeminiError("invalid_output") from None


def output_text(parts: list[dict]) -> str:
    try:
        text = "".join(part["text"] for part in parts if part.get("type") == "text").strip()
    except (KeyError, TypeError, AttributeError):
        raise GeminiError("invalid_output") from None
    if not text:
        raise GeminiError("invalid_output")
    return text


def complete(payload: dict, system_prompt: str, schema: dict) -> str:
    return output_text(interact("GEMINI_LLM_MODEL", "gemini-3.5-flash-lite", {
        "system_instruction": system_prompt,
        "input": json.dumps(payload, ensure_ascii=False),
        "response_format": {"type": "text", "mime_type": "application/json", "schema": schema},
    }))


async def run(operation: Callable[..., T], *args: Any) -> T:
    try:
        return await asyncio.wait_for(asyncio.to_thread(operation, *args), timeout=TIMEOUT)
    except TimeoutError:
        raise GeminiError("timeout") from None