from pydantic import TypeAdapter, ValidationError

from app.errors import AIError
from app.services.llm_client import LLMClient
from app.services.prompt_loader import get_prompt_loader

_rewrites = TypeAdapter(dict[str, str])


async def ai_rewrite(text: str, styles: list[str], client: LLMClient) -> list[dict[str, str]]:
    prompt = get_prompt_loader().render_rewrite(text, styles)
    raw = await client.complete(prompt, temperature=0.7, json_mode=True)
    try:
        data = _rewrites.validate_json(raw, strict=True)
    except ValidationError as exc:
        raise AIError() from exc
    if any(not data.get(style, "").strip() for style in styles):
        raise AIError()
    return [{"style": style, "text": data[style].strip()} for style in styles]


async def ai_explain(text: str, sentence: str, client: LLMClient) -> dict[str, str]:
    prompt = get_prompt_loader().render_explain(text, sentence)
    raw = await client.complete(prompt, temperature=0.3, json_mode=False)
    if not raw.strip():
        raise AIError()
    return {"explanation": raw.strip()}
