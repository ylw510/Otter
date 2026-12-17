from sqlalchemy import select, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.word import Word
from app.schemas import WordCreate


class WordConflict(Exception):
    """An ID cannot be reused for a different word or owner."""


async def create_word(session: AsyncSession, body: WordCreate, owner: str | None) -> Word:
    data = body.model_dump(mode="json", exclude_none=True)
    if body.context_sentence == body.sentence:
        data.pop("context_sentence", None)
    row = Word(**data, user_id=owner)
    session.add(row)
    try:
        await session.commit()
    except IntegrityError:
        # Let the unique constraint arbitrate concurrent retries. A delayed POST
        # must never overwrite a translation already changed by PATCH.
        await session.rollback()
        if body.id is None:
            raise
        existing = await session.get(Word, str(body.id))
        if existing is None:
            raise
        if existing.user_id != owner or existing.word != body.word:
            raise WordConflict from None
        return existing
    return row


class InvalidCursor(Exception):
    """No visible row corresponds to the requested position."""


async def list_words(
    session: AsyncSession,
    owner: str | None,
    limit: int,
    offset: int,
    cursor: str | None,
) -> tuple[list[Word], str | None]:
    owned = Word.user_id == owner
    ordered = select(Word).where(owned).order_by(Word.created_at.desc(), Word.id.desc())
    # Fetch one extra row to detect the last page without a full COUNT.
    size = limit + 1
    if cursor is None:
        rows = list(await session.scalars(ordered.limit(size).offset(offset)))
    else:
        position = (await session.execute(
            select(Word.created_at).where(owned, Word.id == cursor)
        )).one_or_none()
        if position is None:
            raise InvalidCursor
        stamp = position.created_at
        if stamp is None:
            query = ordered.where(Word.created_at.is_(None), Word.id < cursor)
        else:
            query = ordered.where(tuple_(Word.created_at, Word.id) < (stamp, cursor))
        rows = list(await session.scalars(query.limit(size)))
        # In SQLite a descending sort puts legacy NULL timestamps last, but
        # tuple comparisons omit them. Only visit this range at the boundary.
        if stamp is not None and len(rows) < size:
            tail = ordered.where(Word.created_at.is_(None)).limit(size - len(rows))
            rows.extend(await session.scalars(tail))

    next_cursor = rows[limit - 1].id if len(rows) > limit else None
    return rows[:limit], next_cursor


async def update_translation(
    session: AsyncSession, owner: str | None, word_id: str, translation: str | None
) -> Word | None:
    row = await session.scalar(
        select(Word).where(Word.id == word_id, Word.user_id == owner)
    )
    if row is not None:
        row.translation = (translation or "").strip() or None
        await session.commit()
    return row
