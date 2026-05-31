"""
Main analysis endpoint — runs the full ML pipeline on an incident.
Category classification + severity estimation + child safety check.
"""

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field
from typing import Optional

from services.classifier import classify_category, estimate_severity
from services.child_safety import score_child_safety

router = APIRouter(prefix="/incident")


class IncidentAnalyzeRequest(BaseModel):
    id: Optional[str] = None
    tenant_id: Optional[str] = None
    title: str = ""
    description: str = ""
    category: Optional[str] = None
    severity: Optional[str] = None
    area_name: Optional[str] = None
    pincode: Optional[str] = None
    location: Optional[dict] = None
    created_at: Optional[str] = None


class AnalysisResponse(BaseModel):
    classification: dict = Field(default_factory=dict)
    severity_estimate: dict = Field(default_factory=dict)
    child_safety: dict = Field(default_factory=dict)
    duplicate_check: dict = Field(default_factory=dict)
    skipped: bool = False


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_incident(body: IncidentAnalyzeRequest, request: Request):
    """
    Full analysis pipeline:
    1. Category classification (keyword-based)
    2. Severity estimation
    3. Child safety detection
    4. Duplicate check (TF-IDF)
    """
    full_text = f"{body.title} {body.description}".strip()

    if not full_text:
        return AnalysisResponse(skipped=True)

    # 1. Category classification
    classification = classify_category(full_text, body.category)

    # 2. Severity estimation
    effective_category = classification.get("category", body.category or "other")
    severity_estimate = estimate_severity(full_text, effective_category)

    # 3. Child safety detection
    child_safety = score_child_safety(full_text)

    # 4. Duplicate check via TF-IDF store
    dup_store = getattr(request.app.state, "dup_store", None)
    duplicate_check = {}
    if dup_store:
        duplicate_check = dup_store.check_duplicate(
            full_text,
            category=body.category,
            pincode=body.pincode,
            exclude_id=body.id,
        )

        # Add this incident to the index for future comparisons
        dup_store.add_incident(
            body.id or "unknown",
            full_text,
            {"category": body.category, "area": body.area_name, "pincode": body.pincode},
        )

    return AnalysisResponse(
        classification=classification,
        severity_estimate=severity_estimate,
        child_safety=child_safety,
        duplicate_check=duplicate_check,
    )
