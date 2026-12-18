"""G1 요청/추천/지정 요청 DTO. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictBool, StrictInt, model_validator

Category = Literal["hospital", "shopping", "device", "welfare_center", "housework", "companion", "vehicle", "first_visit"]


class LocationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dong_code: str = Field(min_length=1, max_length=64)
    address: str = Field(min_length=1, max_length=200)
    lat: float | None = None
    lng: float | None = None
    coordinate_source: Literal["geocoded", "gps", "demo", "unknown"]
    mode: Literal["in_person", "remote", "center_supervised"]

    @model_validator(mode="after")
    def _coordinates(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat/lng는 둘 다 있거나 둘 다 null이어야 합니다")
        if self.lat is not None and not (-90 <= self.lat <= 90 and -180 <= self.lng <= 180):
            raise ValueError("좌표 범위가 올바르지 않습니다")
        return self


class RequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    client_request_id: UUID
    senior_id: UUID
    requested_by: Literal["elder", "guardian", "center", "applicant"]
    draft_id: UUID | None = None
    category: Category
    scheduled_at: AwareDatetime
    duration_minutes: StrictInt = Field(default=60, ge=30, le=180)
    meeting: LocationIn
    need_car: StrictBool
    need_wheelchair: StrictBool
    notes: str = Field(default="", max_length=1000)
    # first_visit은 형식상 Category지만 extra_category로는 금지다. 서비스가 계약 코드(MISSING_FIELDS_OR_UNSUPPORTED)로 거절한다.
    extra_category: Category | None = None


class SelectRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ondal_id: UUID
    source: Literal["recommendation", "recruitment"] = "recommendation"
    expected_version: StrictInt = Field(ge=1)


class PlaceIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class AdvanceBody(BaseModel):
    """REQUEST-ADVANCE. eta_at는 문자열로 받아 서비스가 timezone/미래 여부를 INVALID_TRANSITION_OR_ETA로 판단한다."""
    model_config = ConfigDict(extra="forbid")
    # 알려진 상태값이면 통과시키고, 허용되지 않는 전이(역행/건너뛰기)는 서비스가 INVALID_TRANSITION_OR_ETA로 거절한다.
    status: Literal["waiting", "accepted", "moving", "arrived", "done", "canceled"]
    eta_at: str | None = None
    place: PlaceIn | None = None
    override_far: StrictBool = False
    expected_version: StrictInt = Field(ge=1)


class EtaBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    eta_at: AwareDatetime
    expected_version: StrictInt = Field(ge=1)


class RejectBody(BaseModel):
    """REQUEST-REJECT. declined=지정 온달, timeout=관리권자(10분 경과 검증)."""
    model_config = ConfigDict(extra="forbid")
    reason: Literal["declined", "timeout"]
    expected_version: StrictInt = Field(ge=1)


class CancelBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reason: Literal["requester_canceled"]
    expected_version: StrictInt = Field(ge=1)


class ReviewBody(BaseModel):
    """REQUEST-REVIEW. 건너뛰면 stars=null, 아니면 1~5. 코멘트 필드는 계약에 없다(extra=forbid)."""
    model_config = ConfigDict(extra="forbid")
    direction: Literal["elder_to_ondal", "ondal_to_elder"]
    stars: StrictInt | None = None
    skipped: StrictBool = False
    tags: list[Literal["kind", "punctual", "helpful", "careful"]] = Field(default_factory=list, max_length=4)
    never_again: StrictBool = False

    @model_validator(mode="after")
    def _consistent(self):
        if self.skipped and self.stars is not None:
            raise ValueError("건너뛰면 stars는 null이어야 합니다")
        if not self.skipped and (self.stars is None or not 1 <= self.stars <= 5):
            raise ValueError("stars는 1~5입니다")
        if len(set(self.tags)) != len(self.tags):
            raise ValueError("tags가 중복되었습니다")
        return self


class NoShowBody(BaseModel):
    """REQUEST-NOSHOW. confirm이 true가 아니면 서비스가 400 CONFIRM_REQUIRED로 거절한다."""
    model_config = ConfigDict(extra="forbid")
    confirm: StrictBool
    expected_version: StrictInt = Field(ge=1)


class CheckoutBody(BaseModel):
    """condition은 서비스가 CONDITION_REQUIRED로 검증한다(누락·허용 외 값)."""
    model_config = ConfigDict(extra="forbid")
    condition: str | None = None
    memo: str = Field(default="", max_length=500)
    expected_version: StrictInt = Field(ge=1)
