"""ONDAL-AVAILABILITY 요청 본문. 슬롯 내용(시각 형식·범위·겹침)과 동 코드는 서비스가 INVALID_AVAILABILITY로 검증한다."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, StrictBool, StrictInt


class SlotIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    weekday: StrictInt
    start_time: str
    end_time: str


class AvailabilityBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: StrictBool
    dong_codes: list[str]
    slots: list[SlotIn]
    has_car: StrictBool
    wheelchair_capable: StrictBool
