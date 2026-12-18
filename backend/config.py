"""서버 설정. 환경변수만 읽고 비밀값은 다루지 않는다.

APP_ENV(기본 demo; production이면 모의 인증번호 0000 거절), ONDAL_DB_PATH(기본 data/ondal.db),
ONDAL_CORS_ORIGINS(쉼표 구분, 기본은 로컬 Vite 개발 서버).

로컬 개발 편의를 위해 루트 `.env`가 있으면 표준 라이브러리만으로 읽어 os.environ 기본값으로 채운다
(이미 설정된 실제 환경변수는 덮지 않는다). 값은 출력·로깅하지 않는다. 운영에서는 .env 대신 실제 환경변수를 쓴다.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = REPO_ROOT / ".env"

DEFAULT_CORS = (
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173",
)
_env_loaded = False


def load_env_file(path: str | Path | None = None) -> bool:
    """로컬 .env(기본 루트 .env)를 읽어 비어 있는 환경변수만 채운다. 읽었으면 True.

    - 이미 설정된 환경변수는 그대로 둔다(setdefault). 운영 주입값이 항상 우선이다.
    - 값·키 내용은 로그로 남기지 않는다. 파싱 실패 줄은 무시한다.
    """
    global _env_loaded
    target = Path(path) if path is not None else ENV_FILE
    if path is None and _env_loaded:
        return False
    if not target.is_file():
        return False
    try:
        lines = target.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return False
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, _, value = line.partition("=")
        name = name.strip().removeprefix("export ").strip()
        if not name or not name.replace("_", "").isalnum():
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(name, value)
    if path is None:
        _env_loaded = True
    return True


@dataclass(frozen=True)
class Settings:
    app_env: str = "demo"
    db_path: Path | None = None  # None이면 models.db.DEFAULT_DB_PATH(data/ondal.db)
    cors_origins: tuple[str, ...] = DEFAULT_CORS

    @property
    def demo_mode(self) -> bool:
        return self.app_env != "production"


def load_settings() -> Settings:
    load_env_file()  # 로컬 개발용(.env가 없으면 아무 일도 하지 않는다)
    env = os.environ
    db = env.get("ONDAL_DB_PATH")
    origins = env.get("ONDAL_CORS_ORIGINS")
    return Settings(
        app_env=(env.get("APP_ENV") or "demo").strip().lower(),
        db_path=Path(db) if db else None,
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) if origins else DEFAULT_CORS,
    )

