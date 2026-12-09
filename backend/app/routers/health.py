from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.schemas import EngineStatusOut, EngineTestRequest, EngineTestResponse
from app.services.llm_provider import check_ollama_health, test_llm_provider_connection

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "database": "connected",
    }


@router.get("/engine/status", response_model=EngineStatusOut)
async def engine_status(settings: Settings = Depends(get_settings)):
    ollama_ok, ollama_models = await check_ollama_health(settings)
    selected_model = settings.ollama_model
    if ollama_ok and ollama_models and selected_model not in ollama_models:
        selected_model = ollama_models[0]
    return EngineStatusOut(
        configured_mode=settings.ai_provider,
        ollama_reachable=ollama_ok,
        ollama_base_url=settings.ollama_base_url,
        ollama_models=ollama_models,
        selected_ollama_model=selected_model,
        openai_compat_configured=bool(settings.openai_compat_base_url),
        openai_compat_model=settings.openai_compat_model,
        deterministic_fallback_ready=True,
    )


@router.post("/engine/test", response_model=EngineTestResponse)
async def test_engine(
    payload: EngineTestRequest,
    settings: Settings = Depends(get_settings),
):
    return await test_llm_provider_connection(payload, settings)
