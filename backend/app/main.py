import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine, ensure_schema_columns
from app.routers import analyze, health, projects
from app.services.llm_provider import warmup_ollama

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    asyncio.create_task(warmup_ollama(settings))
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Requirements Intelligence Platform — Evidence-Locked Project Brief Review",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(analyze.router)
app.include_router(projects.router)
