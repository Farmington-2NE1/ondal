"""G3 역공고 요청 본문. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt


class RecruitCreateBody(BaseModel):
    """RECRUIT-CREATE. expected_version는 요청 관리권자 화면이 최신 상태인지 확인하는 수단이다."""
    model_config = ConfigDict(extra="forbid")
    expected_version: StrictInt = Field(ge=1)


class ApplyBody(BaseModel):
    """RECRUIT-APPLY. 지원/철회는 지원 상태일 뿐 수락이 아니다."""
    model_config = ConfigDict(extra="forbid")
    action: Literal["apply", "withdraw"]
