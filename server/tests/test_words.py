from uuid import uuid4

from pydantic import SecretStr

from app.config import settings

WORDS = "/api/v1/words"


def test_idempotent_create_preserves_edits(client):
    word_id = str(uuid4())
    payload = {"id": word_id, "word": "otter", "sentence": "An otter."}
    created = client.post(WORDS, json=payload).json()
    assert created["id"] == word_id
    assert created["context_sentence"] == payload["sentence"]
    url = f"{WORDS}/{word_id}"
    assert client.patch(url, json={"translation": "水獭"}).status_code == 200
    assert client.post(WORDS, json=payload).json()["translation"] == "水獭"
    assert len(client.get(WORDS).json()) == 1
    assert client.post(WORDS, json={**payload, "word": "different"}).status_code == 409
    assert client.patch(url, json={"translation": ""}).json()["translation"] is None


def test_pagination_and_validation(client):
    assert client.get(WORDS).json() == []
    assert client.post(WORDS, json={"word": "  "}).status_code == 422
    assert client.post(WORDS, json={"word": "test", "id": "bad"}).status_code == 422
    for i in range(3):
        assert client.post(WORDS, json={"word": str(i)}).status_code == 200
    all_words = client.get(WORDS).json()
    assert client.get(WORDS + "?limit=1&offset=1").json() == all_words[1:2]
    assert client.get(WORDS + "?limit=501").status_code == 422


def test_local_key(client, monkeypatch):
    monkeypatch.setattr(settings, "extension_key", SecretStr("local"))
    assert client.get("/health").status_code == 200
    assert client.get(WORDS).status_code == 401
    assert client.get(WORDS, headers={"Extension-Key": "local"}).status_code == 200
    assert client.post("/api/v1/explain", json={"text": "word"}).status_code == 401


def test_user_scope_comes_from_key(client, monkeypatch):
    monkeypatch.setattr(settings, "user_keys", {"alice": SecretStr("a"), "bob": SecretStr("b")})
    a, b = {"Extension-Key": "a"}, {"Extension-Key": "b"}
    payload = {"word": "otter", "user_id": "bob", "id": str(uuid4())}
    row = client.post(WORDS, json=payload, headers=a).json()
    assert row["user_id"] == "alice"
    assert client.get(WORDS, headers=b).json() == []
    url = f"{WORDS}/{row['id']}"
    assert client.patch(url, json={"translation": "x"}, headers=b).status_code == 404
    assert client.post(WORDS, json=payload, headers=b).status_code == 409
    assert client.get(WORDS, headers=a).json() == [row]


async def test_legacy_database_upgrade_is_repeatable(tmp_path, monkeypatch):
    from sqlalchemy.ext.asyncio import create_async_engine

    from app.db import database

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'old.db'}")
    monkeypatch.setattr(database, "engine", engine)
    try:
        async with engine.begin() as conn:
            await conn.exec_driver_sql(
                "CREATE TABLE words (id VARCHAR PRIMARY KEY, word VARCHAR, "
                "created_at INTEGER, translation TEXT, review_count INTEGER)"
            )
            await conn.exec_driver_sql("INSERT INTO words VALUES ('old','otter',1,'水獭',3)")
        await database.init_db()
        await database.init_db()
        async with engine.connect() as conn:
            result = await conn.exec_driver_sql(
                "SELECT translation, review_count, user_id, context_sentence FROM words"
            )
            assert result.one() == ("水獭", 3, None, None)
            plan = await conn.exec_driver_sql(
                "EXPLAIN QUERY PLAN SELECT * FROM words WHERE user_id IS NULL "
                "ORDER BY created_at DESC, id DESC LIMIT 100"
            )
            assert "ix_words_owner_created_id" in str(plan.all())
    finally:
        await engine.dispose()


def test_cursor_avoids_duplicates_across_inserts(client, monkeypatch):
    # Force a timestamp tie and order records by UUID within the same millisecond.
    from types import SimpleNamespace
    from app.models import word

    monkeypatch.setattr(word, "time", SimpleNamespace(time=lambda: 1234))
    for i in [1, 2, 3]:
        body = {"word": str(i), "id": f"00000000-0000-4000-8000-{i:012d}"}
        assert client.post(WORDS, json=body).status_code == 200
    first = client.get(WORDS, params={"limit": 2})
    assert [row["word"] for row in first.json()] == ["3", "2"]
    cursor = first.headers["X-Next-Cursor"]
    monkeypatch.setattr(word, "time", SimpleNamespace(time=lambda: 1235))
    assert client.post(WORDS, json={"word": "new"}).status_code == 200
    last = client.get(WORDS, params={"limit": 2, "cursor": cursor})
    assert [row["word"] for row in last.json()] == ["1"]
    assert "X-Next-Cursor" not in last.headers
    assert client.get(WORDS, params={"offset": 1, "cursor": cursor}).status_code == 422
    assert client.get(WORDS, params={"cursor": "missing"}).status_code == 422


def test_cursor_is_scoped_to_user(client, monkeypatch):
    monkeypatch.setattr(settings, "user_keys", {"alice": SecretStr("a"), "bob": SecretStr("b")})
    a, b = {"Extension-Key": "a"}, {"Extension-Key": "b"}
    cursor = client.post(WORDS, json={"word": "otter"}, headers=a).json()["id"]
    assert client.get(WORDS, params={"cursor": cursor}, headers=b).status_code == 422


def test_context_round_trip_and_legacy_null_order(client):
    from app.db.database import engine

    async def seed():
        async with engine.begin() as conn:
            for key in ("b", "a"):
                await conn.exec_driver_sql(
                    "INSERT INTO words (id, word, created_at) VALUES (?, ?, NULL)", (key, key)
                )
            return (await conn.exec_driver_sql(
                "SELECT context_sentence FROM words WHERE word='otter'"
            )).scalar_one()

    body = {"word": "otter", "sentence": "An otter.", "context_sentence": "An otter."}
    assert client.post(WORDS, json=body).json()["context_sentence"] == "An otter."
    assert client.portal.call(seed) is None
    first = client.get(WORDS, params={"limit": 1})
    second = client.get(WORDS, params={"cursor": first.headers["X-Next-Cursor"], "limit": 1})
    assert second.json()[0]["word"] == "b"
    last = client.get(WORDS, params={"cursor": second.headers["X-Next-Cursor"]})
    assert [row["word"] for row in last.json()] == ["a"]
    body["context_sentence"] = "More context."
    assert client.post(WORDS, json=body).json()["context_sentence"] == "More context."
