from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class HospitalBase(BaseModel):
    name: str
    type: str = Field(description="govt or private")
    address: str = ""
    latitude: float
    longitude: float
    phone: str | None = None
    emergency: bool = False
    open_24_7: bool = False
    has_icu: bool = False
    specialties: list[str] = []
    services: list[str] = []
    rating: float | None = None


class Hospital(HospitalBase):
    """A live (OpenStreetMap) hospital. The id is the OSM-derived integer."""

    id: int
    distance_km: float
    website: str | None = None


class ReviewBase(BaseModel):
    author: str = "Anonymous"
    rating: int = Field(ge=1, le=5)
    comment: str = ""


class ReviewCreate(ReviewBase):
    pass


class Review(ReviewBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    hospital_id: int
    created_at: datetime


class AgentSearchRequest(BaseModel):
    query: str = Field(min_length=1)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class FindResponse(BaseModel):
    valid: bool = True
    intent: str = Field(description="'specialty' | 'emergency' | 'nearest' | 'rejected'")
    need: str | None = None
    summary: str
    source: str = Field(description="'ai-agent' or 'agent-keywords'")
    results: list[Hospital]
