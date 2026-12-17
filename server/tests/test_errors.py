import logging
from unittest.mock import patch

from app.config import settings
from app.services.llm_client import LLMClient


def test_error_codes_and_redaction(client, caplog):
    caplog.set_level(logging.WARNING, logger="uvicorn.error")
    data = {"text": "private source", "unexpected": "private value"}
    response = client.post("/api/v1/explain", json=data)
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert response.headers["X-Request-ID"] == response.json()["request_id"]
    assert response.headers["X-Request-ID"] in caplog.text
    assert "private" not in response.text
    assert "private" not in caplog.text


def test_internal_exception_is_private(client, caplog):
    with patch.object(LLMClient, "complete", side_effect=ValueError("private details")):
        r = client.post("/api/v1/explain", json={"text": "private source"})
    assert r.status_code == 500
    assert r.json()["code"] == "internal_error"
    assert r.headers["X-Request-ID"] in caplog.text
    assert "ValueError" in caplog.text
    assert "private" not in r.text + caplog.text


def test_bad_requests_do_not_deplete_ai_quota(client, monkeypatch):
    monkeypatch.setattr(settings, "ai_requests_per_minute", 1)
    with patch.object(LLMClient, "complete", return_value="ok") as call:
        assert client.post("/api/v1/rewrite", json={"text": ""}).status_code == 422
        assert client.post("/api/v1/explain", json={"text": "ok"}).status_code == 200
        r = client.post("/api/v1/explain", json={"text": "again"})
    assert r.status_code == 429
    assert r.json()["code"] == "rate_limit"
    assert r.headers["Retry-After"]
    call.assert_awaited_once()


def test_openapi_documents_errors_and_pagination(client):
    paths = client.get("/openapi.json").json()["paths"]
    responses = paths["/api/v1/rewrite"]["post"]["responses"]
    for status in ("401", "422", "429", "500", "502", "503", "504"):
        schema = responses[status]["content"]["application/json"]["schema"]
        assert schema["$ref"].endswith("/ErrorResponse")
    headers = paths["/api/v1/words"]["get"]["responses"]["200"]["headers"]
    assert "X-Next-Cursor" in headers
