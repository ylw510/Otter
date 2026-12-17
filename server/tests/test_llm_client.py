"""Exercise real SDK clients with a loopback-only HTTP fixture."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

import pytest

from app.services.llm_client import LLMClient


@pytest.fixture
def provider_server(monkeypatch):
    requests = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            requests.append((self.path, data))
            if self.path.startswith("/reject/"):
                code = 401
                result = {"error": {"message": "private detail"}}
            elif self.path.startswith("/busy/"):
                code = 429
                result = {"error": {"message": "private quota info"}}
            elif self.path.startswith("/partial/"):
                code = 200
                if self.path.endswith("/messages"):
                    result = {
                        "type": "message",
                        "stop_reason": "max_tokens",
                        "content": [{"type": "text", "text": "incomplete"}],
                    }
                else:
                    result = {"choices": [{
                        "finish_reason": "length",
                        "message": {"role": "assistant", "content": "incomplete"},
                    }]}
            elif self.path.endswith("/messages"):
                code = 200
                result = {"type": "message", "content": [{"type": "text", "text": "ok"}]}
            else:
                code = 200
                result = {"choices": [{"message": {"content": "ok", "role": "assistant"}}]}
            body = json.dumps(result).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    monkeypatch.setenv("LLM_API_KEY", "mock")
    monkeypatch.setenv("LLM_MODEL", "test-model")
    monkeypatch.setenv("LLM_JSON_RESPONSE_FORMAT", "1")
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05})
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}", requests
        finally:
            server.shutdown()
            thread.join()


@pytest.mark.parametrize("provider", ["openai", "anthropic"])
async def test_sdk_transport_and_cleanup(provider, monkeypatch, provider_server):
    base, requests = provider_server
    monkeypatch.setenv("LLM_PROVIDER", provider)
    monkeypatch.setenv("LLM_BASE_URL", base + "/gateway")
    llm = LLMClient()
    try:
        assert await llm.complete("hello", temperature=0.1, json_mode=True) == "ok"
        sdk = llm._client
        assert sdk.max_retries == 0
        assert sdk.timeout.connect == 3
        path, payload = requests[0]
        assert path.startswith("/gateway/")
        assert payload["messages"][0]["content"] == "hello"
        if provider == "openai":
            assert payload["response_format"] == {"type": "json_object"}
        else:
            assert path.endswith("/messages")
    finally:
        await llm.close()
    assert sdk.is_closed()


def test_upstream_message_is_private(client, monkeypatch, provider_server):
    base, requests = provider_server
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_BASE_URL", base + "/reject")
    r = client.post("/api/v1/explain", json={"text": "test"})
    assert r.status_code == 503
    assert "private detail" not in r.text
    assert len(requests) == 1


@pytest.mark.parametrize("provider", ["openai", "anthropic"])
@pytest.mark.parametrize("path,status,code", [
    ("partial", 502, "invalid_model_response"),
    ("busy", 429, "provider_rate_limit"),
])
def test_upstream_failures(client, monkeypatch, provider_server, provider, path, status, code):
    base, calls = provider_server
    monkeypatch.setenv("LLM_PROVIDER", provider)
    monkeypatch.setenv("LLM_BASE_URL", f"{base}/{path}")
    r = client.post("/api/v1/explain", json={"text": "otter"})
    assert r.status_code == status
    assert r.json()["code"] == code
    assert "incomplete" not in r.text and "private" not in r.text
    assert len(calls) == 1
