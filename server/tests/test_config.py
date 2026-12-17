import os
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.config import load_llm_settings, load_settings
from app.errors import AIUnavailable


@pytest.mark.parametrize("provider", ["anthropic", "deepseek", "kimi", "groq"])
def test_provider_keys(provider):
    with patch.dict(os.environ, {"LLM_PROVIDER": provider, "OPENAI_API_KEY": "other"}, clear=True):
        with pytest.raises(AIUnavailable):
            load_llm_settings()
        os.environ[f"{provider.upper()}_API_KEY"] = "own"
        assert load_llm_settings().api_key == "own"


def test_no_ambiguous_credentials(monkeypatch):
    monkeypatch.setenv("OTTER_USER_KEYS", '{"a":"same","b":"same"}')
    with pytest.raises(ValidationError):
        load_settings()
    monkeypatch.setenv("OTTER_USER_KEYS", '{"a":"first"}')
    monkeypatch.setenv("OTTER_EXTENSION_KEY", "second")
    with pytest.raises(ValidationError):
        load_settings()


def test_dotenv_loaded_before_engine_creation(tmp_path):
    import subprocess
    import sys
    from pathlib import Path

    # Reproduce startup in a fresh interpreter without touching the server's .env.
    env_file = tmp_path / ".env"
    env_file.write_text("DATABASE_URL=sqlite+aiosqlite:///./from-dotenv.db\n")
    env = os.environ.copy()
    env.pop("DATABASE_URL", None)
    script = """
import dotenv, sys
original = dotenv.load_dotenv
dotenv.load_dotenv = lambda path: original(sys.argv[1])
from app.db.database import engine
assert engine.url.database == './from-dotenv.db'
"""
    subprocess.run(
        [sys.executable, "-c", script, str(env_file)],
        cwd=Path(__file__).resolve().parents[1], env=env, check=True,
    )


def test_settings_parse_cors_and_prompt_versions(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", " https://one.example, , https://two.example ")
    monkeypatch.setenv("PROMPT_VERSION_REWRITE", "custom_v2")
    monkeypatch.setenv("APP_SLUG", "Otter")
    config = load_settings()
    assert config.cors_origins == ["https://one.example", "https://two.example"]
    assert config.prompt_rewrite == "custom_v2"
    assert config.app_slug == "otter"
    monkeypatch.setenv("PROMPT_VERSION_REWRITE", "../outside")
    with pytest.raises(ValidationError):
        load_settings()


def test_missing_provider_does_not_block_local_storage(client):
    response = client.post("/api/v1/explain", json={"text": "otter"})
    assert response.status_code == 503
    assert response.json()["code"] == "model_unavailable"
    assert client.post("/api/v1/words", json={"word": "otter"}).status_code == 200
