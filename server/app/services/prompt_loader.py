"""Load versioned prompt templates from ``server/prompts/`` (text files)."""

from __future__ import annotations

import re
from functools import lru_cache

from app.config import SERVER_ROOT, settings
from app.errors import AIUnavailable

_PROMPTS_DIR = SERVER_ROOT / "prompts"

_STYLE_DESCRIPTIONS: dict[str, str] = {
    "professional": (
        "formal, precise, suitable for technical documentation or professional emails"
    ),
    "native": (
        "natural, fluent, how a native English-speaking engineer would say it casually"
    ),
    "casual": "relaxed and conversational, like a Slack message to a teammate",
    "twitter_tech": (
        "punchy, opinionated, internet-native tech Twitter style, under 120 chars"
    ),
}


_TOKEN = re.compile(r"{{([A-Z_]+)}}")


def _read_template(filename: str, required: frozenset[str]) -> str | None:
    path = _PROMPTS_DIR / f"{filename}.txt"
    try:
        template = path.read_text(encoding="utf-8")
    except (OSError, UnicodeError):
        return None
    return template if set(_TOKEN.findall(template)) == required else None


_REWRITE_FIELDS = frozenset({"TEXT", "STYLE_LIST", "RESPONSE_JSON_LINES"})
_EXPLAIN_FIELDS = frozenset({"TEXT", "CONTEXT_BLOCK"})


def warm_templates() -> None:
    # Each lifespan picks up edits. No filesystem reads on the request path.
    get_prompt_loader.cache_clear()
    get_prompt_loader()


def _render(template: str | None, **values: str) -> str:
    if template is None:
        raise AIUnavailable("Missing or invalid prompt template")
    # Only substitute placeholders from the template, never from selected text.
    return _TOKEN.sub(lambda m: values[m[1]], template)


class PromptLoader:
    """Loads prompts by version id for A/B or staged rollouts."""

    def __init__(self):
        self._rewrite = _read_template(settings.prompt_rewrite, _REWRITE_FIELDS)
        self._explain = _read_template(settings.prompt_explain, _EXPLAIN_FIELDS)

    def render_rewrite(self, text: str, styles: list[str]) -> str:
        style_list = "\n".join(
            f"- {s}: {_STYLE_DESCRIPTIONS.get(s, s)}" for s in styles
        )
        lines = ",\n".join(f'  "{s}": "..."' for s in styles)
        return _render(self._rewrite, STYLE_LIST=style_list, TEXT=text, RESPONSE_JSON_LINES=lines)

    def render_explain(self, text: str, sentence: str = "") -> str:
        ctx = ""
        if sentence.strip():
            ctx = (
                f'\nIt appears in this sentence (context):\n"{sentence.strip()}"\n'
            )
        return _render(self._explain, TEXT=text, CONTEXT_BLOCK=ctx)


@lru_cache(maxsize=1)
def get_prompt_loader() -> PromptLoader:
    return PromptLoader()
