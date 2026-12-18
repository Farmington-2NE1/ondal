"""FastAPI 앱. 실행: uvicorn backend.main:app --host 127.0.0.1 --port 8000

기동 시 작업 DB를 자동 생성/초기화/시드하지 않는다. 스키마와 시드는 명시적으로
`python -m backend.models.seed`로 적재한다(미적재 시 /api/health가 503 DB_NOT_READY).
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import Settings, load_settings
from backend.envelope import register_handlers
from backend.routes import ai as ai_routes
from backend.routes import auth as auth_routes
from backend.routes import blocks as block_routes
from backend.routes import centers as center_routes
from backend.routes import family as family_routes
from backend.routes import ondals as ondal_routes
from backend.routes import recruitment as recruitment_routes
from backend.routes import requests as request_routes
from backend.routes import seniors as senior_routes
from backend.routes import share as share_routes
from backend.routes import system as system_routes
from backend.routes import users as user_routes
from backend.routes import visits as visit_routes


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    app = FastAPI(title="Ondal API", version="g0")
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        # 로컬 시연용: demo 환경에서만 localhost/127.0.0.1의 임의 포트 허용
        allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?$" if settings.demo_mode else None,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Visit-Token"],
        allow_credentials=False,
    )
    register_handlers(app)
    app.include_router(system_routes.router)
    app.include_router(auth_routes.router)
    app.include_router(user_routes.router)
    app.include_router(senior_routes.router)
    app.include_router(center_routes.router)
    app.include_router(family_routes.router)
    app.include_router(request_routes.router)
    app.include_router(ondal_routes.router)
    app.include_router(recruitment_routes.router)
    app.include_router(block_routes.router)
    app.include_router(visit_routes.visits_router)
    app.include_router(visit_routes.join_router)
    app.include_router(share_routes.router)
    app.include_router(ai_routes.router)
    return app


app = create_app()
