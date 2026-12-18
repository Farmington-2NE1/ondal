"""G2 가족 연결 요청 DTO. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ConnectionStatus = Literal["pending", "approved", "rejected", "expired", "revoked"]


class FamilyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    senior_phone: str = Field(pattern=r"^\d{11}$")
    relation: str = Field(min_length=1, max_length=30)


class FamilyUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["approve", "reject", "revoke"]
