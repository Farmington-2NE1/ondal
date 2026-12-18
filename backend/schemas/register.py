"""AUTH-REGISTER 요청 DTO. role에 따라 profile 모델을 골라 검증한다(알 수 없는 필드는 400)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, model_validator

from backend.schemas.consent import ConsentIn
from backend.schemas.ondals import SlotIn
from backend.schemas.requests import Category, LocationIn

OndalType = Literal["adult", "university_student", "teenager", "active_senior"]


class ElderProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    birth_year: StrictInt = Field(ge=1900, le=2100)
    location: LocationIn
    disability: StrictBool | None = None
    guardian_phone: str | None = Field(default=None, pattern=r"^\d{11}$")
    relation: str | None = Field(default=None, min_length=1, max_length=30)


class OndalProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    birth_year: StrictInt = Field(ge=1900, le=2100)
    ondal_type: OndalType
    dong_codes: list[str] = Field(min_length=1, max_length=20)
    location: LocationIn
    availability_slots: list[SlotIn] = Field(default_factory=list, max_length=56)
    has_car: StrictBool
    wheelchair_capable: StrictBool
    photo_url: str | None = Field(default=None, max_length=500)
    intro: str = Field(default="", max_length=500)
    skills: list[Category] = Field(default_factory=list, max_length=8)
    guardian_consent: StrictBool = False


class GuardianProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    senior_phone: str = Field(pattern=r"^\d{11}$")
    relation: str = Field(min_length=1, max_length=30)


PROFILE_BY_ROLE = {"elder": ElderProfileIn, "ondal": OndalProfileIn, "guardian": GuardianProfileIn}


class RegisterBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    signup_ticket: str = Field(min_length=1, max_length=200)
    role: Literal["elder", "ondal", "guardian", "center"]
    consent: ConsentIn
    profile: ElderProfileIn | OndalProfileIn | GuardianProfileIn

    @model_validator(mode="before")
    @classmethod
    def _pick_profile(cls, data):
        """role에 맞는 profile 모델로 먼저 검증해 union 오판(추가 필드)을 막는다."""
        if isinstance(data, dict):
            model = PROFILE_BY_ROLE.get(data.get("role"))
            raw = data.get("profile")
            if model is not None and isinstance(raw, dict):
                return {**data, "profile": model(**raw)}
        return data
