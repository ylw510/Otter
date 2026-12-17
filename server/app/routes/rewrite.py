from fastapi import APIRouter, Request

from app.access import Owner, limit_ai
from app.schemas import DEFAULT_STYLES, RewriteRequest, RewriteResponse
from app.services import ai_service

router = APIRouter()


@router.post("", response_model=RewriteResponse)
async def rewrite(body: RewriteRequest, request: Request, owner: Owner):
    limit_ai(request, owner)
    styles = body.styles or list(DEFAULT_STYLES)
    results = await ai_service.ai_rewrite(body.text, styles, request.app.state.llm)
    return {"results": results}
