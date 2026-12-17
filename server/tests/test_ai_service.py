import asyncio
from unittest.mock import AsyncMock, patch

import pytest

from app.config import settings
from app.services import ai_service
from app.services.llm_client import LLMClient

REWRITE = "/api/v1/rewrite"
EXPLAIN = "/api/v1/explain"


@pytest.mark.asyncio
async def test_ai_rewrite_parses_json():
    llm = AsyncMock(spec=LLMClient)
    llm.complete.return_value = '{"native": "B", "professional": "A"}'
    out = await ai_service.ai_rewrite("x", ["professional", "native"], llm)
    assert out == [
        {"style": "professional", "text": "A"},
        {"style": "native", "text": "B"},
    ]


@pytest.mark.asyncio
async def test_ai_explain_strips():
    llm = AsyncMock(spec=LLMClient)
    llm.complete.return_value = "  hello  "
    assert await ai_service.ai_explain("w", "", llm) == {"explanation": "hello"}


@pytest.mark.parametrize("raw", [
    "", "bad json", "[]", '{"native":42}', '{"native":""}', '{"native":" "}', '{}',
])
def test_invalid_rewrite_is_not_a_success(client, raw):
    with patch.object(LLMClient, "complete", return_value=raw):
        r = client.post(REWRITE, json={"text": "hello", "styles": ["native"]})
        assert r.status_code == 502
        assert "results" not in r.json()


def test_explain_rejects_empty_output(client):
    with patch.object(LLMClient, "complete", return_value="  "):
        assert client.post(EXPLAIN, json={"text": "hello"}).status_code == 502


@pytest.mark.parametrize("body", [
    {"text": "  "}, {"text": "x" * 5001}, {"text": "x", "styles": []},
    {"text": "x", "styles": ["unknown"]}, {"text": "x", "styles": ["native", "native"]},
])
def test_invalid_input_skips_provider(client, body):
    with patch.object(LLMClient, "complete") as call:
        assert client.post(REWRITE, json=body).status_code == 422
        call.assert_not_called()


def test_real_timeout_and_reuse(client, monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_API_KEY", "mock")
    monkeypatch.setattr(settings, "ai_timeout", 0.05)

    async def delayed(**kwargs):
        await asyncio.sleep(2)

    with patch.object(LLMClient, "_connect") as connect:
        sdk = connect.return_value
        sdk.close = AsyncMock()
        sdk.chat.completions.create = AsyncMock(side_effect=delayed)
        for _ in range(2):
            assert client.post(EXPLAIN, json={"text": "hello"}).status_code == 504
        connect.assert_called_once()


def test_rate_limit_applies_across_routes(client, monkeypatch):
    monkeypatch.setattr(settings, "ai_requests_per_minute", 1)
    with patch.object(LLMClient, "complete", return_value="ok") as call:
        assert client.post(EXPLAIN, json={"text": "hello"}).status_code == 200
        r = client.post(REWRITE, json={"text": "hello"})
        assert r.status_code == 429
        assert int(r.headers["Retry-After"]) > 0
        call.assert_awaited_once()
