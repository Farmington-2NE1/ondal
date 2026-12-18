"""AI-PARSE, AI-CLARIFY (G1). 서버 STT/TTS 라우트는 만들지 않는다(브라우저 소유).

권한·초안 소유권·revision·DB 저장은 C(ai_drafts), 제공자 호출은 D(backend/ai)가 담당한다.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.ai import ClarifyRequest, ParseRequest
from backend.services import ai_drafts

router = APIRouter(prefix="/api/ai")


@router.post("/parse-request")
async def parse_request(body: ParseRequest, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    data, meta = await ai_drafts.parse(conn, actor, body)
    return ok(request, data, **meta)


@router.post("/clarify-request")
async def clarify_request(body: ClarifyRequest, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    data, meta = await ai_drafts.clarify(conn, actor, body)
    return ok(request, data, **meta)
