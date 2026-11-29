"""
Spotify AI DJ Engine — Python FastAPI Intelligence Microservice.

Run locally or via Docker Compose:
    uvicorn app.main:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

from app.acoustic_engine import (
    acoustic_feature_similarity,
    analyze_transition,
    rank_python_recommendations,
)

app = FastAPI(
    title="Spotify AI DJ — Python Acoustic Intelligence Service",
    version="1.0.0",
)


class TrackPayload(BaseModel):
    id: str
    title: str = ""
    artist: str = ""
    genre: str = "Melodic House"
    bpm: float = Field(ge=60, le=200)
    camelotKey: str = "8A"
    energy: float = Field(ge=0.0, le=1.0)
    danceability: float = Field(ge=0.0, le=1.0)
    valence: float = Field(ge=0.0, le=1.0)
    acousticness: float = Field(ge=0.0, le=1.0)


class AcousticProfilePayload(BaseModel):
    targetBpm: float = Field(default=122, ge=60, le=200)
    energy: float = Field(default=0.75, ge=0.0, le=1.0)
    danceability: float = Field(default=0.8, ge=0.0, le=1.0)
    valence: float = Field(default=0.5, ge=0.0, le=1.0)
    acousticness: float = Field(default=0.2, ge=0.0, le=1.0)
    genreFilter: str = "All"


class TransitionRequest(BaseModel):
    fromTrack: TrackPayload
    toTrack: TrackPayload


class SimilarityRequest(BaseModel):
    track: TrackPayload
    profile: AcousticProfilePayload


class RecommendationsRequest(BaseModel):
    catalog: list[TrackPayload]
    currentTrack: TrackPayload
    profile: AcousticProfilePayload
    excludeIds: list[str] = Field(default_factory=list)
    limit: int = Field(default=6, ge=1, le=20)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "python-fastapi-acoustic-intelligence"}


@app.post("/api/python/similarity")
def compute_similarity(payload: SimilarityRequest) -> dict[str, Any]:
    score = acoustic_feature_similarity(payload.track.model_dump(), payload.profile.model_dump())
    return {"trackId": payload.track.id, "similarityScore": score, "engine": "python-fastapi"}


@app.post("/api/python/transition")
def compute_transition(payload: TransitionRequest) -> dict[str, Any]:
    return analyze_transition(payload.fromTrack.model_dump(), payload.toTrack.model_dump())


@app.post("/api/python/recommendations")
def compute_recommendations(payload: RecommendationsRequest) -> dict[str, Any]:
    ranked = rank_python_recommendations(
        catalog=[t.model_dump() for t in payload.catalog],
        current_track=payload.currentTrack.model_dump(),
        profile=payload.profile.model_dump(),
        exclude_ids=set(payload.excludeIds),
        limit=payload.limit,
    )
    return {"recommendations": ranked, "engine": "python-fastapi"}
