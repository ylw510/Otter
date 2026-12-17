from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Owner
from app.db.database import get_session
from app.schemas import ErrorResponse, WordCreate, WordResponse, WordUpdate
from app.services import word_service

router = APIRouter()
Session = Annotated[AsyncSession, Depends(get_session)]


@router.post("", response_model=WordResponse, responses={409: {"model": ErrorResponse}})
async def create_word(body: WordCreate, owner: Owner, session: Session):
    try:
        return await word_service.create_word(session, body, owner)
    except word_service.WordConflict:
        raise HTTPException(409, "Word ID already in use") from None


@router.get("", response_model=list[WordResponse], responses={
    200: {"headers": {"X-Next-Cursor": {
        "description": "Pass as cursor to fetch the next page. Absent on the last page.",
        "schema": {"type": "string"},
    }}}
})
async def list_words(
    response: Response,
    owner: Owner,
    session: Session,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0, le=2**63 - 1),
    cursor: str | None = Query(None, min_length=1, max_length=128),
):
    if cursor and offset:
        raise HTTPException(422, "cursor and offset cannot be combined")
    try:
        rows, next_cursor = await word_service.list_words(session, owner, limit, offset, cursor)
    except word_service.InvalidCursor:
        raise HTTPException(422, "Invalid cursor") from None
    if next_cursor is not None:
        response.headers["X-Next-Cursor"] = next_cursor
    return rows


@router.patch("/{word_id}", response_model=WordResponse, responses={404: {"model": ErrorResponse}})
async def update_word(word_id: str, body: WordUpdate, owner: Owner, session: Session):
    row = await word_service.update_translation(session, owner, word_id, body.translation)
    if row is None:
        raise HTTPException(404, "Word not found")
    return row
