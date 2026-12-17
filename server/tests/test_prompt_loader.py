from app.services.prompt_loader import get_prompt_loader


def test_rewrite_prompt_contains_styles_and_text():
    text = "hello world"
    styles = ["professional", "native"]
    p = get_prompt_loader().render_rewrite(text, styles)
    assert "professional" in p
    assert "native" in p
    assert text in p


def test_explain_prompt_without_sentence():
    p = get_prompt_loader().render_explain("foo", "")
    assert "foo" in p


def test_explain_prompt_with_sentence():
    p = get_prompt_loader().render_explain("bar", "Bar is here.")
    assert "bar" in p
    assert "Bar is here" in p


def test_selected_text_is_never_treated_as_a_template():
    loader = get_prompt_loader()
    assert "{{CONTEXT_BLOCK}}" in loader.render_explain("{{CONTEXT_BLOCK}}", "context")
    assert "{{RESPONSE_JSON_LINES}}" in loader.render_rewrite("{{RESPONSE_JSON_LINES}}", ["native"])


def test_templates_are_read_once_per_lifespan(client, monkeypatch):
    from pathlib import Path
    from unittest.mock import Mock

    read = Mock(side_effect=AssertionError("unexpected template read"))
    monkeypatch.setattr(Path, "read_text", read)
    for _ in range(3):
        assert "otter" in get_prompt_loader().render_explain("otter")
        assert "native" in get_prompt_loader().render_rewrite("hello", ["native"])
    read.assert_not_called()


def test_broken_prompt_does_not_disable_words(tmp_path, monkeypatch):
    from unittest.mock import patch

    from fastapi.testclient import TestClient

    from app.services import prompt_loader
    from app.services.llm_client import LLMClient
    from main import app

    (tmp_path / "explain_v1.txt").write_text("no placeholders", encoding="utf-8")
    try:
        monkeypatch.setattr(prompt_loader, "_PROMPTS_DIR", tmp_path)
        with TestClient(app) as client, patch.object(LLMClient, "complete") as call:
            for route in ("rewrite", "explain"):
                response = client.post(f"/api/v1/{route}", json={"text": "hello"})
                assert response.status_code == 503
                assert str(tmp_path) not in response.text
            call.assert_not_called()
            assert client.get("/api/v1/words").json() == []
    finally:
        get_prompt_loader.cache_clear()
