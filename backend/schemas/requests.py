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
