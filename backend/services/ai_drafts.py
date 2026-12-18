"""AI 초안(ai_drafts) 저장·소유권·revision 관리 (C 소유).

- 권한: 본인/승인 보호자/등록센터. 동의 전에는 본인 직접 호출을 막는다(permissions.require_consent).
- 초안 id는 클라이언트가 만든 client_draft_id(= 녹음 시작 UUID)를 그대로 쓴다(EVENT와 같은 초안을 공유).
- 이벤트: 12필드 결과가 생성/갱신될 때 draft_generated 한 건을 upsert한다(draft별 중복 금지).
- 결과 검증·제공자 호출은 ai_gateway(D). 여기서는 저장·비교·revision만 다룬다.
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import timedelta

from pydantic import ValidationError

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.ai import AI_FIELDS, AIResult, ClarifyRequest, ParseRequest
from backend.services import ai_gateway, clock
from backend.services.permissions import Actor, require_consent, require_senior_access

DRAFT_TTL = timedelta(hours=24)
CLARIFY_LIMIT = 3


def _invalid_text() -> ApiError:
    return ApiError(400, "INVALID_TEXT", "음성·텍스트 입력을 확인해 주세요.")


def _invalid_previous() -> ApiError:
    return ApiError(400, "INVALID_PREVIOUS_DRAFT", "이전 초안 형식이 올바르지 않습니다.")


def _check_text(text) -> str:
    value = text.strip() if isinstance(text, str) else ""
    if not value or len(value) > ai_gateway.max_input_chars():
        raise _invalid_text()
    return value


def _canonical(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _validate_prev(prev_request) -> dict:
    """prev_request를 12필드 계약으로 재검증한다. 형식이 틀리면 400."""
    if not isinstance(prev_request, dict):
        raise _invalid_previous()
    try:
        return AIResult.model_validate(prev_request).model_dump()
    except ValidationError:
        raise _invalid_previous() from None


def _log_draft_generated(conn: sqlite3.Connection, draft_id: str, actor_id: str, now_db: str) -> None:
    """draft_generated 이벤트 upsert. 보완은 같은 이벤트를 갱신한다(draft_event_once)."""
    conn.execute("INSERT OR IGNORE INTO event_logs(id,draft_id,actor_user_id,event_type,server_at,is_seed) "
                 "VALUES(?,?,?,'draft_generated',?,0)", (str(uuid.uuid4()), draft_id, actor_id, now_db))
    conn.execute("UPDATE event_logs SET server_at=?, actor_user_id=? WHERE draft_id=? AND event_type='draft_generated'",
                 (now_db, actor_id, draft_id))


def _save(conn: sqlite3.Connection, actor: Actor, senior, draft_id: str, result: dict,
          revision: int, clarification_count: int) -> tuple[dict, dict]:
    now = clock.now()
    now_db, actor_id = db_time(now), actor.user["id"]
    mode = ai_gateway.model_mode()
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    with transaction(conn):
        if conn.execute("SELECT 1 FROM ai_drafts WHERE id=?", (draft_id,)).fetchone():
            conn.execute("UPDATE ai_drafts SET result_json=?, revision=?, clarification_count=?, model_mode=?, "
                         "generated_at=?, expires_at=? WHERE id=?",
                         (payload, revision, clarification_count, mode, now_db,
                          db_time(now + DRAFT_TTL), draft_id))
        else:
            conn.execute("INSERT INTO ai_drafts(id,senior_id,created_by_user_id,result_json,revision,clarification_count,"
                         "model_mode,created_at,generated_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
                         (draft_id, senior["id"], actor_id, payload, revision, clarification_count, mode,
                          now_db, now_db, db_time(now + DRAFT_TTL)))
        _log_draft_generated(conn, draft_id, actor_id, now_db)
    data = {field: result[field] for field in AI_FIELDS}
    meta = {"draft_id": draft_id, "revision": revision, "model_mode": mode,
            "need_button_input": True if clarification_count >= CLARIFY_LIMIT else None}
    return data, meta


async def parse(conn: sqlite3.Connection, actor: Actor, body: ParseRequest) -> tuple[dict, dict]:
    senior, relation = require_senior_access(conn, actor, str(body.senior_id))
    require_consent(actor, relation)
    text = _check_text(body.raw_text)
    draft_id = str(body.client_draft_id)
    existing = conn.execute("SELECT created_by_user_id, senior_id FROM ai_drafts WHERE id=?", (draft_id,)).fetchone()
    if existing is not None and (existing["created_by_user_id"] != actor.user["id"] or existing["senior_id"] != senior["id"]):
        raise ApiError(403, "FORBIDDEN", "다른 사용자의 초안입니다.")
    result = await ai_gateway.parse(text, ai_gateway.build_context(senior))
    # 새 분석은 이전 보완 횟수를 이어받지 않는다(revision 1로 초기화).
    return _save(conn, actor, senior, draft_id, result, revision=1, clarification_count=0)


async def clarify(conn: sqlite3.Connection, actor: Actor, body: ClarifyRequest) -> tuple[dict, dict]:
    draft_id = str(body.draft_id)
    draft = conn.execute("SELECT * FROM ai_drafts WHERE id=?", (draft_id,)).fetchone()
    if draft is None:
        raise _invalid_previous()
    if draft["created_by_user_id"] != actor.user["id"]:
        raise ApiError(403, "FORBIDDEN", "다른 사용자의 초안입니다.")
    senior, relation = require_senior_access(conn, actor, draft["senior_id"])
    require_consent(actor, relation)
    text = _check_text(body.reply_text)
    prev = _validate_prev(body.prev_request)
    if _canonical(prev) != _canonical(json.loads(draft["result_json"] or "{}")):
        # 클라이언트가 본 초안과 서버 저장본이 다르다 = 오래된/다른 revision
        raise ApiError(409, "DRAFT_REVISION_CONFLICT", "초안이 갱신되었습니다. 최신 내용으로 다시 시도해 주세요.")
    result = await ai_gateway.clarify(prev, text, ai_gateway.build_context(senior))
    count = min(int(draft["clarification_count"]) + 1, CLARIFY_LIMIT)
    return _save(conn, actor, senior, draft_id, result, revision=int(draft["revision"]) + 1, clarification_count=count)
