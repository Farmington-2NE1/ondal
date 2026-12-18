"""G2 첫 방문 신청(VISIT-CREATE)과 현장 가입 완료(JOIN-SUBMIT) 요청 DTO."""
from __future__ import annotations

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictBool, StrictInt

from backend.schemas.consent import ConsentIn
from backend.schemas.requests import Category, LocationIn


class VisitApplicantIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    phone: str = Field(pattern=r"^\d{11}$")
    relation: str = Field(min_length=1, max_length=30)


class VisitSeniorIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=50)
    phone: str | None = Field(default=None, pattern=r"^\d{11}$")
    location: LocationIn


class VisitCreate(BaseModel):
    """공개 첫 방문 신청. 요청 category는 first_visit이고 extra_category가 실제 부탁 내용이다."""
    model_config = ConfigDict(extra="forbid")
    applicant: VisitApplicantIn
    senior: VisitSeniorIn
    scheduled_at: AwareDatetime
    duration_minutes: StrictInt = Field(default=60, ge=30, le=180)
    extra_category: Category | None = None
    notes: str = Field(default="", max_length=1000)
    privacy_notice: StrictBool = False  # 개인정보 수집 고지 확인(선택 필드)


class JoinSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    challenge_id: str = Field(min_length=1, max_length=100)
    phone: str = Field(pattern=r"^\d{11}$")
    code: str = Field(min_length=1, max_length=10)
    name: str = Field(min_length=1, max_length=50)
    birth_year: StrictInt = Field(ge=1900, le=2100)
    location: LocationIn
    consent: ConsentIn
