from fastapi import APIRouter, Request

from app.access import Owner, limit_ai
from app.schemas import ExplainBody, ExplainResponse
from app.services import ai_service

router = APIRouter()


@router.post("", response_model=ExplainResponse)
async def post_explain(body: ExplainBody, request: Request, owner: Owner):
    limit_ai(request, owner)
    return await ai_service.ai_explain(body.text, body.sentence or "", request.app.state.llm)
