"""
Duplicate checking endpoint — standalone duplicate/similarity search.
"""

from fastapi import APIRouter, Request
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/duplicates")


class DuplicateCheckRequest(BaseModel):
    text: str
    category: Optional[str] = None
    pincode: Optional[str] = None
    exclude_id: Optional[str] = None
    top_k: int = 5


@router.post("/check")
async def check_duplicates(body: DuplicateCheckRequest, request: Request):
    """
    Check for similar/duplicate incidents using TF-IDF cosine similarity.
    """
    dup_store = getattr(request.app.state, "dup_store", None)
    if not dup_store:
        return {"similar_incidents": [], "error": "duplicate_store_not_initialized"}

    similar = dup_store.find_similar(
        body.text,
        category=body.category,
        pincode=body.pincode,
        exclude_id=body.exclude_id,
        top_k=body.top_k,
    )

    return {
        "similar_incidents": similar,
        "count": len(similar),
    }
