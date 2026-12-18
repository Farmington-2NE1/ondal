"""동의(consent) 요청 DTO. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictBool


class ConsentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    privacy: StrictBool
    matching_share: StrictBool
    location_activity: StrictBool
    notify: StrictBool
    version: str = Field(min_length=1, max_length=50)

    def missing_required(self, need_location_activity: bool = False) -> list[str]:
        """빠진 필수 동의 키. privacy·matching_share는 항상, location_activity는 온달(위치 기반 활동)만 필수다."""
        missing = [key for key, ok in (("privacy", self.privacy), ("matching_share", self.matching_share)) if not ok]
        if need_location_activity and not self.location_activity:
            missing.append("location_activity")
        return missing


class ConsentBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consent: ConsentIn
