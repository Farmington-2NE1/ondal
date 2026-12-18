"""G3 블록 API: BLOCK-CREATE, BLOCK-LIST, BLOCK-DELETE."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.blocks import BlockCreate
from backend.services import blocks as block_service
from backend.services.permissions import Actor

router = APIRouter(prefix="/api/blocks")


@router.post("")
def create_block_endpoint(body: BlockCreate, request: Request,
                          actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """POST /api/blocks — BLOCK-CREATE. 참여이력있는 elder/ondal Bearer."""
    return ok(request, block_service.create_block(conn, actor, body.target_type, str(body.target_id)))


@router.get("")
def list_blocks_endpoint(request: Request,
                         actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """GET /api/blocks — BLOCK-LIST. Bearer."""
    return ok(request, block_service.list_blocks(conn, actor))


@router.delete("/{block_id}")
def delete_block_endpoint(block_id: str, request: Request,
                          actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """DELETE /api/blocks/{block_id} — BLOCK-DELETE. 설정자 Bearer."""
    block_service.delete_block(conn, actor, block_id)
    return ok(request, {})