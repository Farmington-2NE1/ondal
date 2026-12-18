"""SENIOR-CREATE(센터 대리 등록) 요청 본문. 알 수 없는 필드는 400."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from backend.schemas.requests import LocationIn


class EmergencyContactIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    phone: str = Field(pattern=r"^\d{11}$")
    relation: str = Field(min_length=1, max_length=30)


class SeniorCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    birth_year: StrictInt = Field(ge=1900, le=2100)
    phone: str | None = Field(default=None, pattern=r"^\d{11}$")
    location: LocationIn
    emergency_contact: EmergencyContactIn | None = None
    id_checked: StrictBool
