"""
Duplicate / similarity detection using TF-IDF + cosine similarity.
No external ML models needed — scikit-learn's TfidfVectorizer handles everything.
"""

from pymongo import MongoClient
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
from typing import Optional
import logging

_log = logging.getLogger(__name__)

DUPLICATE_THRESHOLD = 0.55  # Cosine similarity threshold for duplicates
CONTRADICTION_THRESHOLD = 0.40  # Lower threshold for potential contradictions


class DuplicateStore:
    """
    Maintains an in-memory TF-IDF index of recent incidents for fast similarity search.
    Refreshes from MongoDB periodically.
    """

    def __init__(self, mongodb_uri: str, db_name: str):
        self.client = MongoClient(mongodb_uri)
        self.db = self.client[db_name]
        self.vectorizer = TfidfVectorizer(
            max_features=5000,
            stop_words="english",
            ngram_range=(1, 2),
            min_df=1,
        )
        self.incident_ids = []
        self.incident_texts = []
        self.tfidf_matrix = None
        self._fitted = False

    async def initialize(self):
        """Load recent incidents and build TF-IDF index."""
        self._load_incidents()

    def _load_incidents(self):
        """Load last 30 days of incidents from MongoDB."""
        from datetime import datetime, timedelta
        cutoff = datetime.utcnow() - timedelta(days=30)

        try:
            cursor = self.db.incidents.find(
                {
                    "createdAt": {"$gte": cutoff},
                    "isHidden": {"$ne": True},
                    "isArchived": {"$ne": True},
                },
                {
                    "_id": 1,
                    "title": 1,
                    "description": 1,
                    "category": 1,
                    "areaName": 1,
                    "pincode": 1,
                    "location": 1,
                },
            ).sort("createdAt", -1).limit(5000)

            incidents = list(cursor)
            if not incidents:
                _log.info("[DupStore] No recent incidents found")
                return

            self.incident_ids = [str(inc["_id"]) for inc in incidents]
            self.incident_texts = [
                f"{inc.get('title', '')} {inc.get('description', '')}".strip()
                for inc in incidents
            ]
            self._incident_data = {
                str(inc["_id"]): {
                    "category": inc.get("category"),
                    "area": inc.get("areaName"),
                    "pincode": inc.get("pincode"),
                    "location": inc.get("location"),
                }
                for inc in incidents
            }

            if self.incident_texts:
                self.tfidf_matrix = self.vectorizer.fit_transform(self.incident_texts)
                self._fitted = True
                _log.info(f"[DupStore] Indexed {len(self.incident_ids)} incidents")

        except Exception as e:
            _log.error(f"[DupStore] Failed to load incidents: {e}")

    def find_similar(
        self,
        text: str,
        category: Optional[str] = None,
        pincode: Optional[str] = None,
        exclude_id: Optional[str] = None,
        top_k: int = 5,
    ) -> list:
        """
        Find similar incidents using TF-IDF cosine similarity.
        Returns list of { incident_id, similarity, category, area }.
        """
        if not self._fitted or not text:
            return []

        try:
            query_vec = self.vectorizer.transform([text])
            similarities = cosine_similarity(query_vec, self.tfidf_matrix)[0]

            # Get top matches
            top_indices = np.argsort(similarities)[::-1][:top_k + 5]  # Extra buffer for filtering

            results = []
            for idx in top_indices:
                inc_id = self.incident_ids[idx]
                sim = float(similarities[idx])

                # Skip self
                if inc_id == exclude_id:
                    continue

                if sim < 0.1:  # Skip very low matches
                    continue

                inc_data = self._incident_data.get(inc_id, {})

                # Boost score if same category or area
                adjusted_sim = sim
                if category and inc_data.get("category") == category:
                    adjusted_sim *= 1.15
                if pincode and inc_data.get("pincode") == pincode:
                    adjusted_sim *= 1.1

                results.append({
                    "incident_id": inc_id,
                    "similarity": round(min(1.0, adjusted_sim), 4),
                    "raw_similarity": round(sim, 4),
                    "category": inc_data.get("category"),
                    "area": inc_data.get("area"),
                })

                if len(results) >= top_k:
                    break

            return sorted(results, key=lambda x: -x["similarity"])

        except Exception as e:
            _log.error(f"[DupStore] Similarity search failed: {e}")
            return []

    def check_duplicate(
        self,
        text: str,
        category: Optional[str] = None,
        pincode: Optional[str] = None,
        exclude_id: Optional[str] = None,
    ) -> dict:
        """
        Check if an incident is a duplicate of an existing one.
        """
        similar = self.find_similar(text, category, pincode, exclude_id, top_k=3)

        if not similar:
            return {"is_duplicate": False, "similar_incidents": []}

        best = similar[0]
        is_dup = best["similarity"] >= DUPLICATE_THRESHOLD

        return {
            "is_duplicate": is_dup,
            "duplicate_of": best["incident_id"] if is_dup else None,
            "similarity_score": best["similarity"],
            "similar_incidents": similar,
        }

    def add_incident(self, incident_id: str, text: str, metadata: dict = None):
        """Add a new incident to the index (called after creation)."""
        if not text:
            return

        self.incident_ids.append(incident_id)
        self.incident_texts.append(text)
        if metadata:
            if not hasattr(self, '_incident_data'):
                self._incident_data = {}
            self._incident_data[incident_id] = metadata

        # Re-fit the vectorizer with new data
        if len(self.incident_texts) > 1:
            self.tfidf_matrix = self.vectorizer.fit_transform(self.incident_texts)
            self._fitted = True

    def close(self):
        """Cleanup MongoDB connection."""
        if self.client:
            self.client.close()
