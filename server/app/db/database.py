from collections.abc import AsyncGenerator

from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

engine = create_async_engine(settings.database_url, echo=False, hide_parameters=True)
async_session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        yield session


def _sqlite_migrate_words_sync(connection) -> None:
    """Add columns introduced after first deploy (SQLite has no ALTER in ORM)."""
    insp = inspect(connection)
    if not insp.has_table("words"):
        return
    cols = {c["name"] for c in insp.get_columns("words")}
    statements: list[str] = []
    if "user_id" not in cols:
        statements.append("ALTER TABLE words ADD COLUMN user_id VARCHAR")
    if "context_sentence" not in cols:
        statements.append("ALTER TABLE words ADD COLUMN context_sentence TEXT")
    for sql in statements:
        connection.execute(text(sql))


async def init_db() -> None:
    from app.models.word import Word

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if engine.dialect.name == "sqlite":
            await conn.run_sync(_sqlite_migrate_words_sync)
            # create_all skips indexes on pre-existing tables.
            for index in Word.__table__.indexes:
                await conn.run_sync(index.create, checkfirst=True)
