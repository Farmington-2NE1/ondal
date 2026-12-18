"""G0 인증 요청 DTO. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict

Role = Literal["elder", "ondal", "guardian", "center"]


class CodeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    phone: str


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Role
    phone: str
    code: str
    challenge_id: str
