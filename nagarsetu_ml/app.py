"""
NagarSetu ML Service — FastAPI application.
Lightweight keyword + TF-IDF classification engine.
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from routers import health, analyze, duplicates
from services.duplicate_store import DuplicateStore


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle."""
    settings = get_settings()
    # Initialize the duplicate store (loads recent incidents for TF-IDF)
    app.state.dup_store = DuplicateStore(settings.mongodb_uri, settings.mongodb_db_name)
    await app.state.dup_store.initialize()
    print(f"[ML] Service ready — {settings.app_env} mode")
    yield
    # Cleanup
    app.state.dup_store.close()
    print("[ML] Service shutdown")


app = FastAPI(
    title="NagarSetu ML Service",
    version="1.0.0",
    description="Civic incident classification and analysis",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(analyze.router)
app.include_router(duplicates.router)
