"""G3 차단(BLOCK-CREATE) 요청 본문. 알 수 없는 필드는 400(extra=forbid)."""
from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class BlockCreate(BaseModel):
    """어르신(elder)은 ondal을, 온달(ondal)은 elder만 차단 대상으로 지정할 수 있다."""
    model_config = ConfigDict(extra="forbid")
    target_type: Literal["ondal", "elder"]
    target_id: UUID
