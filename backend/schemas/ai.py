"""AI-PARSE / AI-CLARIFY 요청 DTO와 고정 12필드 검증.

- data에는 계약의 12필드만 싣는다(최상위 추가필드 금지). draft_id/revision/model_mode는 meta로 분리한다.
- prev_request는 서버 저장 결과와 일치 검사를 위해 여기서 12필드 형태를 재검증한다(불일치 400 INVALID_PREVIOUS_DRAFT).
"""
from __future__ import annotations

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

Category = Literal["hospital", "shopping", "device", "welfare_center", "housework", "companion", "vehicle", "first_visit"]
MissingField = Literal["category", "datetime", "place", "need_car", "need_wheelchair"]
DATETIME_PATTERN = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?\+09:00$"

# data 키 순서는 ai_result.schema.json의 required와 같게 유지한다.
AI_FIELDS = ("category", "datetime", "place", "need_car", "need_wheelchair", "notes",
             "missing_fields", "followup_question", "confirm_text", "warnings",
             "is_unsupported", "reject_reason")


class AIResult(BaseModel):
    """검증된 12필드(계약 schema와 동일). 추가 키·느슨한 타입 변환은 거절한다.

    strict=True: 문자열 boolean("false"), 숫자 문자열, list 대신 tuple 같은 추측 변환을 막는다
    (ai_pipeline "문자열 boolean은 엄격 거절"). 저장 결과와 prev_request 양쪽에 같은 기준을 쓴다.
    """
    model_config = ConfigDict(extra="forbid", strict=True)
    category: Category | None
    datetime: str | None = Field(default=None, pattern=DATETIME_PATTERN)
    place: str | None = Field(default=None, max_length=300)
    need_car: bool | None
    need_wheelchair: bool | None
    notes: str = Field(max_length=1000)
    missing_fields: list[MissingField]
    followup_question: str | None = Field(default=None, max_length=500)
    confirm_text: str | None = Field(default=None, max_length=1000)
    warnings: list[Annotated[str, Field(max_length=300)]] = Field(max_length=10)
    is_unsupported: bool
    reject_reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _unique_missing(self):
        if len(set(self.missing_fields)) != len(self.missing_fields):
            raise ValueError("missing_fields에 중복이 있습니다")
        return self


class ParseRequest(BaseModel):
    """AI-PARSE 본문. raw_text 길이 검사는 서비스가 400 INVALID_TEXT로 처리한다."""
    model_config = ConfigDict(extra="forbid")
    raw_text: str
    senior_id: UUID
    client_draft_id: UUID


class ClarifyRequest(BaseModel):
    """AI-CLARIFY 본문. prev_request는 서비스에서 AIResult로 다시 검증한다."""
    model_config = ConfigDict(extra="forbid")
    draft_id: UUID
    prev_request: dict
    reply_text: str
