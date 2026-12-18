"""API 응답 envelope과 오류 처리.

성공: {data, meta:{request_id, server_time}} / 오류: {error:{code,message,details}, meta}.
FastAPI 기본 422는 400 VALIDATION_ERROR로 변환한다. 오류 details에 입력값(전화번호·코드 등)은 싣지 않는다.
"""
from __future__ import annotations

import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.services import clock


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: dict | None = None,
                 headers: dict[str, str] | None = None):
        super().__init__(code)
        self.status, self.code, self.message = status, code, message
        self.details, self.headers = details, headers


def trace_id(request: Request) -> str:
    rid = getattr(request.state, "request_id", None)
    if rid is None:
        rid = str(uuid.uuid4())
        request.state.request_id = rid
    return rid


def _meta(request: Request) -> dict:
    return {"request_id": trace_id(request), "server_time": clock.to_api(clock.now())}


def ok(request: Request, data, **meta_extra) -> JSONResponse:
    """성공 응답. meta_extra로 draft_id/revision/model_mode/need_button_input 등 계약상 선택 meta를 더한다.
    값이 None인 키는 넣지 않는다(불필요한 null 필드 방지)."""
    meta = _meta(request)
    meta.update({key: value for key, value in meta_extra.items() if value is not None})
    return JSONResponse({"data": data, "meta": meta})


def fail(request: Request, status: int, code: str, message: str, details: dict | None = None,
         headers: dict[str, str] | None = None) -> JSONResponse:
    body = {"error": {"code": code, "message": message, "details": details}, "meta": _meta(request)}
    return JSONResponse(body, status_code=status, headers=headers)


_HTTP_CODES = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}


def register_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError):
        return fail(request, exc.status, exc.code, exc.message, exc.details, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        fields = [{"loc": [str(p) for p in e["loc"]], "type": e["type"]} for e in exc.errors()]
        return fail(request, 400, "VALIDATION_ERROR", "요청 형식이 올바르지 않습니다.", {"fields": fields})

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException):
        code = _HTTP_CODES.get(exc.status_code, "HTTP_ERROR")
        return fail(request, exc.status_code, code, "요청을 처리할 수 없습니다.", None)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        return fail(request, 500, "INTERNAL_ERROR", "서버 오류가 발생했습니다.", None)
