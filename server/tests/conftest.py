"""Set test-only configuration before pytest imports any application modules."""
import os
from unittest.mock import patch

import pytest

# One in-memory SQLite database per TestClient lifespan. dispose() closes it.
os.environ.update(
    LLM_API_KEY="",
    OPENAI_API_KEY="",
    LLM_PROVIDER="openai",
    CORS_ALLOW_ORIGIN_REGEX="",
    DATABASE_URL="sqlite+aiosqlite:///:memory:",
    OTTER_USER_KEYS="{}",
    OTTER_EXTENSION_KEY="",
    OTTER_AI_RPM="60",
    OTTER_AI_TIMEOUT="12",
    PROMPT_VERSION_REWRITE="rewrite_v1",
    PROMPT_VERSION_EXPLAIN="explain_v1",
)


# Keep developer .env credentials and custom endpoints out of all tests.
with patch("dotenv.load_dotenv"):
    from app.config import settings

if settings.database_url != "sqlite+aiosqlite:///:memory:":
    raise RuntimeError("Tests require an isolated in-memory database")


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from main import app

    with TestClient(app) as session:
        yield session
