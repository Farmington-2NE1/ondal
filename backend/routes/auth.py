"""AUTH-CODE, AUTH-LOGIN, AUTH-REGISTER, AUTH-ME, AUTH-LOGOUT. AUTH-REGISTER는 G2."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_session, get_conn
from backend.schemas.auth import CodeRequest, LoginRequest
from backend.schemas.register import RegisterBody
from backend.services import auth as auth_service
from backend.services import registration
from backend.services import session as session_service

router = APIRouter(prefix="/api/auth")


@router.post("/code")
def send_code(body: CodeRequest, request: Request, conn=Depends(get_conn)):
    return ok(request, auth_service.issue_code(conn, body.phone, request.app.state.settings.demo_mode))


@router.post("/login")
def login(body: LoginRequest, request: Request, conn=Depends(get_conn)):
    data = auth_service.login(conn, body.role, body.phone, body.code, body.challenge_id,
                              request.app.state.settings.demo_mode)
    return ok(request, data)


@router.post("/register")
def register(body: RegisterBody, request: Request, conn=Depends(get_conn)):
    return ok(request, registration.register(conn, body))


@router.get("/me")
def me(request: Request, session=Depends(current_session), conn=Depends(get_conn)):
    return ok(request, session_service.session_user(conn, session))


@router.post("/logout")
def logout(request: Request, session=Depends(current_session), conn=Depends(get_conn)):
    return ok(request, session_service.logout(conn, session["session_id"]))
