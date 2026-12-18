"""서버 설정. 환경변수만 읽고 비밀값은 다루지 않는다.

APP_ENV(기본 demo; production이면 모의 인증번호 0000 거절), ONDAL_DB_PATH(기본 data/ondal.db),
ONDAL_CORS_ORIGINS(쉼표 구분, 기본은 로컬 Vite 개발 서버).
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_CORS = (
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173",
)


@dataclass(frozen=True)
class Settings:
    app_env: str = "demo"
    db_path: Path | None = None  # None이면 models.db.DEFAULT_DB_PATH(data/ondal.db)
    cors_origins: tuple[str, ...] = DEFAULT_CORS

    @property
    def demo_mode(self) -> bool:
        return self.app_env != "production"


def load_settings() -> Settings:
    env = os.environ
    db = env.get("ONDAL_DB_PATH")
    origins = env.get("ONDAL_CORS_ORIGINS")
    return Settings(
        app_env=(env.get("APP_ENV") or "demo").strip().lower(),
        db_path=Path(db) if db else None,
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) if origins else DEFAULT_CORS,
    )
