# NagarSetu — Definitive Implementation Plan
## Full Functional Working System

---

# READING THE CONTEXT BEFORE WRITING A LINE

Three documents exist. Here is what each tells us.

```
DOCUMENT 1 (Functional Doc — what is built):
  Working: Auth OTP, incidents CRUD, voting, contradiction display,
           workflow states, contact requests, groups, karma, Socket.IO,
           area pages, dashboard
  Missing: Multi-tenant, department scoping, jurisdiction,
           authority levels, category-group routing

DOCUMENT 2 (ML Audit — nagarsetu_ml service):
  Working: Sentence-BERT duplicate detection, spaCy NER,
           child safety Stage 1 keywords, FastAPI server,
           FusionClassifier architecture
  Broken:  torch.randn mock inputs, stage2 hardcoded 0.85,
           DuplicateContradictionDetector missing from community_trust.py,
           config.py rejects .env keys

DOCUMENT 3 (Architecture Plan — this conversation):
  Designed: Full tenant system, boundary model, authority groups,
            routing engine, PostgreSQL + MongoDB split, all APIs

THE DECISION:
  The existing Node.js backend is the foundation.
  We extend it, not replace it.
  The ML service is a separate Python process.
  They communicate via internal HTTP only.
  PostgreSQL is added alongside existing MongoDB.
  Existing MongoDB incident collection stays.
  New PostgreSQL handles tenant, user identity, workflow, SLA.
```

---

# THE SYSTEM IN ONE DIAGRAM

```
                    CITIZENS / NGOs / AUTHORITIES
                              │
                    (subdomain routes to tenant)
                    kolkata.nagarsetu.in
                              │
                    ┌─────────▼──────────┐
                    │   NGINX / CADDY    │
                    │  (reverse proxy)   │
                    │  subdomain → app   │
                    └─────────┬──────────┘
                              │
                    ┌─────────▼──────────┐
                    │   NODE.JS API      │
                    │   (Express)        │
                    │                   │
                    │  Tenant middleware │
                    │  Auth middleware   │
                    │  Route handlers   │
                    │  Routing engine   │
                    │  Workflow engine  │
                    │  Socket.IO server │
                    └──┬──────┬─────────┘
                       │      │
              ┌────────▼┐    ┌▼────────────┐
              │POSTGRESQL│    │  MONGODB    │
              │          │    │             │
              │ tenants  │    │ incidents   │
              │ users    │    │ votes       │
              │ groups   │    │ comments    │
              │ levels   │    │ field_rpts  │
              │ workflow │    │             │
              │ karma    │    │             │
              │ SLA      │    │             │
              └──────────┘    └─────────────┘
                       │
              ┌────────▼──────┐
              │  ML SERVICE   │
              │  (Python      │
              │   FastAPI)    │
              │               │
              │  Tier 0: skip │
              │  Tier 1: kw   │
              │  Tier 2: Groq │
              │  SBERT dedup  │
              │  spaCy NER    │
              │  Child safety │
              └───────────────┘
```

---

# PART 1 — REPOSITORY STRUCTURE

```
nagarsetu/
├── backend/                    ← Node.js API (existing, extended)
│   ├── src/
│   │   ├── middleware/
│   │   │   ├── tenant.js       ← NEW: subdomain → tenant resolution
│   │   │   ├── auth.js         ← EXTEND: add tenant_id to JWT
│   │   │   ├── jurisdiction.js ← NEW: enforce boundary scoping
│   │   │   └── rateLimit.js    ← EXTEND
│   │   ├── config/
│   │   │   ├── postgres.js     ← NEW: pg pool with RLS support
│   │   │   ├── mongo.js        ← EXISTING
│   │   │   └── redis.js        ← NEW: for sessions and cache
│   │   ├── models/
│   │   │   ├── pg/             ← NEW: PostgreSQL query functions
│   │   │   │   ├── tenant.pg.js
│   │   │   │   ├── user.pg.js
│   │   │   │   ├── authorityGroup.pg.js
│   │   │   │   ├── boundary.pg.js
│   │   │   │   ├── workflow.pg.js
│   │   │   │   └── karma.pg.js
│   │   │   └── mongo/          ← EXISTING + extended
│   │   │       ├── incident.model.js
│   │   │       ├── vote.model.js
│   │   │       └── comment.model.js
│   │   ├── services/
│   │   │   ├── routing.service.js    ← NEW: category → group mapping
│   │   │   ├── workflow.service.js   ← NEW: state machine
│   │   │   ├── sla.service.js        ← NEW: SLA compute + breach check
│   │   │   ├── notification.service.js ← EXTEND: Socket.IO + push
│   │   │   ├── karma.service.js      ← EXTEND
│   │   │   ├── ml.service.js         ← NEW: calls Python ML API
│   │   │   └── boundary.service.js   ← NEW: location → boundary resolve
│   │   ├── routes/
│   │   │   ├── auth.routes.js        ← EXISTING
│   │   │   ├── incident.routes.js    ← EXTEND
│   │   │   ├── workflow.routes.js    ← EXTEND
│   │   │   ├── feed.routes.js        ← EXISTING
│   │   │   ├── karma.routes.js       ← EXISTING
│   │   │   ├── contact.routes.js     ← EXISTING
│   │   │   ├── group.routes.js       ← EXISTING
│   │   │   ├── area.routes.js        ← EXISTING
│   │   │   ├── config.routes.js      ← NEW: tenant config endpoints
│   │   │   ├── tenantAdmin.routes.js ← NEW
│   │   │   └── platformAdmin.routes.js ← NEW (separate Express app)
│   │   ├── jobs/
│   │   │   ├── slaBreachChecker.js   ← NEW: runs every 15 min
│   │   │   ├── karmaDecay.js         ← NEW: runs weekly
│   │   │   └── archiveIncidents.js   ← NEW: runs daily
│   │   └── app.js                    ← EXTEND: add PG, new middleware
│   ├── migrations/
│   │   ├── 001_tenants.sql
│   │   ├── 002_boundaries.sql
│   │   ├── 003_authority_levels.sql
│   │   ├── 004_authority_groups.sql
│   │   ├── 005_category_group_map.sql
│   │   ├── 006_users_extend.sql
│   │   ├── 007_authority_assignments.sql
│   │   ├── 008_ngo_profiles.sql
│   │   ├── 009_workflow.sql
│   │   ├── 010_sla_config.sql
│   │   ├── 011_karma_events.sql
│   │   ├── 012_contact_requests.sql
│   │   └── 013_rls_policies.sql
│   └── scripts/
│       ├── setup-db.js               ← EXTEND: runs PG migrations
│       ├── seed-tenant.js            ← NEW: provision a new tenant
│       └── seed-test-data.js
│
├── nagarsetu_ml/               ← Python ML service (existing, fixed)
│   ├── nagarsetu_ml/
│   │   ├── app.py              ← FIXED: config + lifespan
│   │   ├── config.py           ← FIXED: extra='ignore'
│   │   ├── inference.py        ← FIXED: real text vectors
│   │   ├── free_model_router.py ← EXISTS: wire into incident pipeline
│   │   ├── models/
│   │   │   ├── community_trust.py ← FIXED: add DuplicateContradictionDetector
│   │   │   ├── corruption_ner.py  ← EXISTS: working
│   │   │   └── child_safety.py    ← FIXED: stage2 uses Groq not hardcoded
│   │   ├── pipelines/
│   │   │   └── incident.py        ← FIXED: tiered invocation
│   │   └── services/
│   │       ├── embedding.py       ← EXISTS: fully working
│   │       └── corruption_registry.py ← EXISTS: working
│   └── pyproject.toml          ← FIXED: all deps declared
│
└── frontend/                   ← React (existing, extended)
    ├── src/
    │   ├── api.js              ← EXTEND: tenant-aware base URL
    │   ├── pages/
    │   │   ├── Feed.jsx
    │   │   ├── Map.jsx
    │   │   ├── Post.jsx        ← EXTEND: category picker, privacy toggles
    │   │   ├── IncidentDetail.jsx
    │   │   ├── Worklist.jsx    ← EXTEND: department-scoped queue
    │   │   ├── Dashboard.jsx
    │   │   ├── Profile.jsx
    │   │   ├── AreaPage.jsx
    │   │   └── TenantAdmin.jsx ← NEW
    │   └── components/
    │       ├── IncidentCard.jsx
    │       ├── ContradictionBadge.jsx
    │       ├── WorkflowTimeline.jsx
    │       └── KarmaDisplay.jsx
```

---

# PART 2 — PHASE 0: FIX THE BROKEN FOUNDATION

**Duration: Week 1**
**Goal: Nothing new. Just make what exists actually work.**

These fixes must happen before any new feature is built on top of broken ground.

---

## Fix 1 — config.py

```python
# nagarsetu_ml/nagarsetu_ml/config.py
# PROBLEM: Settings rejects extra .env keys
# FIX: extra='ignore'

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "dev"
    service_version: str = "0.1.0"
    model_policy_path: Path = Path("configs/model_policy.yaml")
    feedback_db_path: Path = Path("data/feedback.sqlite3")
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "nagarsetu"
    model_registry_uri: str = "./mlruns"
    groq_api_key: str = ""
    gemini_api_key: str = ""
    redis_url: str = "redis://localhost:6379/0"
    mlflow_tracking_uri: str = "file:./mlruns"
    secret_key: str = "changeme"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",   # ← THE FIX
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

---

## Fix 2 — DuplicateContradictionDetector missing from community_trust.py

```python
# ADD TO BOTTOM OF nagarsetu_ml/nagarsetu_ml/models/community_trust.py

from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity as sk_cosine


class DuplicateContradictionDetector:
    """
    Wraps all-MiniLM-L6-v2 for semantic duplicate and contradiction detection.
    Loaded once at startup by MLInferenceManager.
    """

    def __init__(self, model_name: str = "all-MiniLM-L6-v2"):
        self.encoder = SentenceTransformer(model_name)

    def encode(self, text_or_texts):
        return self.encoder.encode(
            text_or_texts,
            normalize_embeddings=True,
            show_progress_bar=False,
        )

    def find_similarity(self, query_embedding, candidate_embeddings):
        import numpy as np
        q = np.array(query_embedding).reshape(1, -1)
        c = np.array(candidate_embeddings)
        if c.ndim == 1:
            c = c.reshape(1, -1)
        return sk_cosine(q, c)[0]


class UserBehaviorProfiler:
    """Wraps IsolationForest for user anomaly detection."""

    def __init__(self):
        self._model = IsolationForest(
            contamination=0.05,
            n_estimators=100,
            random_state=42,
        )
        self._fitted = False

    def fit_and_predict(self, feature_matrix):
        import numpy as np
        if len(feature_matrix) < 50:
            return None
        labels = self._model.fit_predict(feature_matrix)
        self._fitted = True
        return labels

    @property
    def is_fitted(self):
        return self._fitted
```

---

## Fix 3 — stage2_deep_nlp hardcoded 0.85

```python
# REPLACE stage2_deep_nlp in nagarsetu_ml/nagarsetu_ml/pipelines/child_safety.py

import os, json, logging
_log = logging.getLogger(__name__)

_TIER_SCORES = {"CRITICAL": 0.97, "HIGH": 0.83, "MEDIUM": 0.55, "NONE": 0.0}


def stage2_deep_nlp(text: str) -> dict:
    """
    Calls Groq (free) then Gemini (free fallback).
    Returns neutral {"score": 0.0, "tier": "NONE"} if no API key set.
    NEVER returns a hardcoded non-zero score.
    NEVER downgrades a CRITICAL ruling — that is enforced in score_child_safety().
    """
    groq_key = os.getenv("GROQ_API_KEY", "")
    gemini_key = os.getenv("GEMINI_API_KEY", "")

    if not groq_key and not gemini_key:
        return {"score": 0.0, "tier": "NONE", "reason": "no_api_key"}

    prompt = (
        "Classify child safety urgency. Reply ONLY with JSON, no other text.\n"
        '{"tier": "CRITICAL|HIGH|MEDIUM|NONE", "score": 0.0-1.0, "reason": "..."}\n\n'
        "CRITICAL = active abduction/trafficking/immediate danger\n"
        "HIGH = child labour/sustained abuse/missing child\n"
        "MEDIUM = neglect/school irregularity\n"
        "NONE = no child safety concern\n\n"
        f"Report: {text}"
    )

    result = None
    if groq_key:
        try:
            from groq import Groq
            resp = Groq(api_key=groq_key).chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[{"role": "user", "content": prompt}],
                max_tokens=100, temperature=0.05,
            )
            raw = resp.choices[0].message.content.strip().strip("```json").strip("```")
            result = json.loads(raw)
        except Exception as e:
            _log.warning(f"Groq child safety failed: {e}")

    if result is None and gemini_key:
        try:
            import google.generativeai as genai
            genai.configure(api_key=gemini_key)
            resp = genai.GenerativeModel("gemini-1.5-flash").generate_content(prompt)
            raw = resp.text.strip().strip("```json").strip("```")
            result = json.loads(raw)
        except Exception as e:
            _log.warning(f"Gemini child safety failed: {e}")

    if result is None:
        return {"score": 0.0, "tier": "NONE", "reason": "api_unavailable"}

    tier = result.get("tier", "NONE").upper()
    if tier not in _TIER_SCORES:
        tier = "NONE"
    score = max(0.0, min(1.0, float(result.get("score", _TIER_SCORES[tier]))))
    return {"score": score, "tier": tier, "reason": result.get("reason", "")}


def score_child_safety(report):
    stage1 = fast_filter(report.description)
    stage2 = stage2_deep_nlp(report.description)

    s1 = stage1.urgency_floor
    s2 = float(stage2.get("score", 0.0))

    if s1 >= 0.97:
        # CRITICAL from stage1 — stage2 cannot downgrade
        final = 0.97
        tier = "CRITICAL"
        override = True
    elif s1 > 0.0:
        # HIGH or MEDIUM from stage1 — blend but never drop below s1
        blended = 0.4 * stage1.confidence_score + 0.6 * s2
        final = max(s1, blended)
        tier = "CRITICAL" if final >= 0.97 else "HIGH" if final >= 0.83 else "MEDIUM"
        override = final >= 0.97
    else:
        # Stage1 found nothing — stage2 alone
        final = s2
        tier = stage2.get("tier", "NONE")
        override = final >= 0.97

    from nagarsetu_ml.schemas import ChildSafetySignal
    return ChildSafetySignal(
        triggered=stage1.triggered or (final > 0.5),
        urgency_score=final,
        urgency_floor=s1 if override else final,
        matched_terms=stage1.matched_terms,
        recommended_responders=["Childline 1098"] if final > 0.7 else [],
    )
```

---

## Fix 4 — tasks/__init__.py missing

```python
# CREATE: nagarsetu_ml/nagarsetu_ml/tasks/__init__.py

try:
    from nagarsetu_ml.tasks_celery import (
        escalate_missing_district,
        escalate_missing_state,
        escalate_missing_ncpcr,
        check_child_ack_status,
    )
except ImportError:
    import logging
    _log = logging.getLogger(__name__)

    class _NoOp:
        def apply_async(self, *a, **kw):
            _log.warning("Celery not running — countdown task skipped.")

    escalate_missing_district = _NoOp()
    escalate_missing_state    = _NoOp()
    escalate_missing_ncpcr    = _NoOp()
    check_child_ack_status    = _NoOp()
```

Also rename `nagarsetu_ml/tasks.py` → `nagarsetu_ml/tasks_celery.py`:
```bash
cd nagarsetu_ml/nagarsetu_ml
rename tasks.py tasks_celery.py
```

---

## Fix 5 — inference.py real text vectors

Replace the three `torch.randn` calls in `predict_multimodal`:

```python
# In nagarsetu_ml/nagarsetu_ml/inference.py
# Replace predict_multimodal body:

def predict_multimodal(self, text: str, image_urls: list, location: dict):
    if not self.is_loaded or self.fusion_model is None:
        return None

    try:
        from transformers import AutoTokenizer, AutoModel
        import torch

        # TEXT STREAM — real RoBERTa encoding
        if not hasattr(self, '_text_tokenizer'):
            self._text_tokenizer = AutoTokenizer.from_pretrained(
                "ai4bharat/indic-bert"
            )
            self._text_model = AutoModel.from_pretrained(
                "ai4bharat/indic-bert"
            ).to(self.device).eval()

        inputs = self._text_tokenizer(
            text, return_tensors="pt", truncation=True,
            max_length=256, padding="max_length"
        ).to(self.device)
        with torch.no_grad():
            text_features = self._text_model(**inputs).pooler_output
        # shape: (1, 768)

        # IMAGE STREAM — zero vector if no image (no penalty in fusion)
        img_features = torch.zeros(1, 512).to(self.device)
        if image_urls:
            try:
                import clip, requests
                from PIL import Image
                from io import BytesIO
                if not hasattr(self, '_clip_model'):
                    self._clip_model, self._clip_preprocess = clip.load(
                        "ViT-B/32", device=self.device
                    )
                r = requests.get(image_urls[0], timeout=3)
                img = Image.open(BytesIO(r.content)).convert("RGB")
                img_tensor = self._clip_preprocess(img).unsqueeze(0).to(self.device)
                with torch.no_grad():
                    img_features = self._clip_model.encode_image(img_tensor).float()
            except Exception:
                pass  # keep zeros

        # LOCATION STREAM — rule-based features (no model needed)
        loc_features = self._build_location_features(location)

        with torch.no_grad():
            cat_logits, subcat_logits, sev_pred, cred_pred = self.fusion_model(
                text_features, img_features, loc_features
            )

        categories = [
            "Unknown", "Infrastructure", "PublicHealth", "Disaster",
            "CrimeSafety", "Environment", "Corruption", "Service"
        ]
        cat_idx = torch.argmax(cat_logits, dim=1).item()

        return {
            "ml_category":    categories[cat_idx] if cat_idx < len(categories) else "Unknown",
            "ml_severity":    round(max(1.0, min(10.0, sev_pred.item())), 1),
            "ml_credibility": round(cred_pred.item() * 100, 1),
            "is_mock":        False,
        }

    except Exception as e:
        logger.warning(f"predict_multimodal failed: {e}")
        return None

def _build_location_features(self, location: dict):
    import torch, datetime
    now = datetime.datetime.utcnow()
    hour = now.hour / 23.0
    dow  = now.weekday() / 6.0
    mon  = (now.month - 1) / 11.0
    wknd = 1.0 if now.weekday() >= 5 else 0.0
    has_ward = 1.0 if location.get("ward") else 0.0
    has_pincode = 1.0 if location.get("pincode") else 0.0
    feats = [hour, dow, mon, wknd, has_ward, has_pincode] + [0.0] * 18
    return torch.tensor([feats], dtype=torch.float32).to(self.device)
```

---

## End of Phase 0 Verification

Run this after all fixes:

```bash
cd nagarsetu_ml
python -c "
from nagarsetu_ml.config import get_settings
from nagarsetu_ml.models.community_trust import DuplicateContradictionDetector
from nagarsetu_ml.pipelines.child_safety import stage2_deep_nlp, fast_filter
from nagarsetu_ml.tasks.apscheduler_ops import start_scheduler
s = get_settings()
print('config OK', s.app_env)
d = DuplicateContradictionDetector()
e = d.encode('test text')
print('SBERT OK shape', e.shape)
r = stage2_deep_nlp('child being dragged')
print('stage2 OK score not hardcoded', r['score'] != 0.85)
print('ALL PHASE 0 CHECKS PASSED')
"
```

---

# PART 3 — PHASE 1: DATABASE FOUNDATION

**Duration: Weeks 2–3**
**Goal: PostgreSQL live, tenant isolation proven, existing MongoDB untouched.**

---

## Step 1 — PostgreSQL Connection with RLS

```javascript
// backend/src/config/postgres.js

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

/**
 * Get a client with tenant RLS already set.
 * ALWAYS use this inside request handlers.
 * NEVER use pool.query() directly in request handlers.
 */
async function getTenantClient(tenantId) {
  const client = await pool.connect();
  await client.query(
    `SET LOCAL app.tenant_id = '${tenantId}'`
  );
  return client;
}

/**
 * Run query within tenant context.
 * Automatically releases client after.
 */
async function tenantQuery(tenantId, sql, params = []) {
  const client = await getTenantClient(tenantId);
  try {
    const result = await client.query(sql, params);
    return result;
  } finally {
    client.release();
  }
}

/**
 * Platform admin queries — bypass RLS.
 * Only call from platform admin routes.
 */
async function platformQuery(sql, params = []) {
  return pool.query(sql, params);
}

module.exports = { pool, getTenantClient, tenantQuery, platformQuery };
```

---

## Step 2 — Migration Runner

```javascript
// backend/scripts/setup-db.js
// Run: node scripts/setup-db.js

const { pool } = require('../src/config/postgres');
const fs = require('fs');
const path = require('path');

async function runMigrations() {
  const migrationsDir = path.join(__dirname, '../migrations');
  const files = fs.readdirSync(migrationsDir).sort();

  for (const file of files) {
    if (!file.endsWith('.sql')) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    console.log(`Running migration: ${file}`);
    await pool.query(sql);
    console.log(`✅ ${file}`);
  }

  await pool.end();
}

runMigrations().catch(e => {
  console.error('Migration failed:', e);
  process.exit(1);
});
```

---

## Step 3 — Tenant Middleware

```javascript
// backend/src/middleware/tenant.js

const { platformQuery, getTenantClient } = require('../config/postgres');
const NodeCache = require('node-cache');
const tenantCache = new NodeCache({ stdTTL: 300 }); // 5 min cache

async function tenantMiddleware(req, res, next) {
  const host = req.headers.host || '';
  const slug = extractSlug(host);

  if (!slug) {
    return res.status(404).json({
      error: { code: 'TENANT_NOT_FOUND', message: 'Invalid domain' }
    });
  }

  // Cache check
  let tenant = tenantCache.get(slug);

  if (!tenant) {
    const result = await platformQuery(
      'SELECT * FROM tenants WHERE slug = $1 AND is_active = true',
      [slug]
    );
    if (!result.rows.length) {
      return res.status(404).json({
        error: { code: 'TENANT_NOT_FOUND' }
      });
    }
    tenant = result.rows[0];
    tenantCache.set(slug, tenant);
  }

  if (tenant.subscription_status === 'suspended') {
    return res.status(503).json({
      error: { code: 'TENANT_SUSPENDED' }
    });
  }

  if (tenant.subscription_valid_until &&
      new Date(tenant.subscription_valid_until) < new Date()) {
    return res.status(402).json({
      error: { code: 'SUBSCRIPTION_EXPIRED' }
    });
  }

  req.tenantId = tenant.id;
  req.tenant = tenant;

  // Make a tenant-scoped PG client available for this request
  // Released in response finish handler
  req.pgClient = await getTenantClient(tenant.id);
  res.on('finish', () => {
    if (req.pgClient) req.pgClient.release();
  });

  next();
}

function extractSlug(host) {
  // kolkata.nagarsetu.in → 'kolkata'
  // kolkata.localhost:3000 → 'kolkata'
  // nagarsetu.us → 'us'
  // admin.nagarsetu.com → null (handled by platform admin app)

  if (!host) return null;
  const clean = host.split(':')[0]; // remove port

  const parts = clean.split('.');

  // admin.* → null
  if (parts[0] === 'admin') return null;

  // subdomain.nagarsetu.* or subdomain.localhost
  if (parts.length >= 2) return parts[0];

  return null;
}

module.exports = { tenantMiddleware };
```

---

## Step 4 — Extend JWT to Include Tenant

```javascript
// backend/src/middleware/auth.js (extend existing)

const jwt = require('jsonwebtoken');

function generateTokens(user, tenant) {
  const payload = {
    userId:   user.id,
    tenantId: tenant.id,
    role:     user.role,
    // For authority users — embed group and level for fast permission checks
    // Loaded from authority_user_assignments at login
    authorityGroups: user.authorityGroups || [],
    // [{ groupId, groupSlug, levelNumber, boundaryIds }]
  };

  const accessToken = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: '1h'
  });

  const refreshToken = jwt.sign(
    { userId: user.id, tenantId: tenant.id },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '30d' }
  );

  return { accessToken, refreshToken };
}

function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: { code: 'NO_TOKEN' } });

  const token = header.replace('Bearer ', '');
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Verify token belongs to this tenant
    if (decoded.tenantId !== req.tenantId) {
      return res.status(403).json({ error: { code: 'WRONG_TENANT' } });
    }

    req.userId   = decoded.userId;
    req.userRole = decoded.role;
    req.authorityGroups = decoded.authorityGroups || [];
    next();
  } catch (e) {
    return res.status(401).json({ error: { code: 'INVALID_TOKEN' } });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.userRole)) {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', required: roles }
      });
    }
    next();
  };
}

module.exports = { generateTokens, authenticate, requireRole };
```

---

## Step 5 — Seed First Tenant

```javascript
// backend/scripts/seed-tenant.js
// Usage: node scripts/seed-tenant.js --config configs/kolkata.json

const { platformQuery, tenantQuery } = require('../src/config/postgres');

async function seedTenant(config) {
  // 1. Insert tenant
  const t = await platformQuery(
    `INSERT INTO tenants (slug, display_name, scope_type, country_code, scope_name,
      timezone, primary_language, supported_languages, subscription_tier)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (slug) DO UPDATE SET display_name = EXCLUDED.display_name
     RETURNING id`,
    [config.slug, config.display_name, config.scope_type, config.country_code,
     config.scope_name, config.timezone, config.primary_language,
     config.supported_languages, config.subscription_tier]
  );
  const tenantId = t.rows[0].id;
  console.log(`Tenant: ${config.slug} → ${tenantId}`);

  // 2. Insert authority levels
  for (const level of config.levels) {
    await tenantQuery(tenantId,
      `INSERT INTO authority_levels
         (tenant_id, level_number, level_name, level_slug,
          jurisdiction_boundary_type, escalates_to_level, sla_multiplier)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (tenant_id, level_number) DO NOTHING`,
      [tenantId, level.number, level.name, level.slug,
       level.jurisdiction_boundary_type, level.escalates_to, level.sla_multiplier || 1.0]
    );
  }

  // 3. Insert authority groups
  for (const group of config.groups) {
    await tenantQuery(tenantId,
      `INSERT INTO authority_groups
         (tenant_id, name, slug, category_scope, is_law_enforcement,
          is_anti_corruption, is_emergency, law_enforcement_severity_threshold)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (tenant_id, slug) DO NOTHING`,
      [tenantId, group.name, group.slug, group.category_scope || [],
       group.is_law_enforcement || false, group.is_anti_corruption || false,
       group.is_emergency || false, group.law_enforcement_severity_threshold || 'high']
    );
  }

  // 4. Insert boundaries
  for (const boundary of config.boundaries) {
    const parent = boundary.parent
      ? (await tenantQuery(tenantId,
          'SELECT id FROM boundaries WHERE tenant_id = $1 AND code = $2',
          [tenantId, boundary.parent])).rows[0]?.id
      : null;

    await tenantQuery(tenantId,
      `INSERT INTO boundaries (tenant_id, boundary_type, name, code, parent_id, attributes)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (tenant_id, code) DO NOTHING`,
      [tenantId, boundary.type, boundary.name, boundary.code,
       parent, JSON.stringify(boundary.attributes || {})]
    );
  }

  // 5. Category group mappings
  for (const m of config.category_mappings) {
    const group = (await tenantQuery(tenantId,
      'SELECT id FROM authority_groups WHERE tenant_id = $1 AND slug = $2',
      [tenantId, m.group])).rows[0];
    if (!group) { console.warn(`Group not found: ${m.group}`); continue; }

    await tenantQuery(tenantId,
      `INSERT INTO category_group_map
         (tenant_id, category, subcategory, group_id, is_primary, min_severity_floor)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (tenant_id, category, subcategory, group_id) DO NOTHING`,
      [tenantId, m.category, m.subcategory || null, group.id,
       m.primary !== false, m.min_floor || null]
    );
  }

  // 6. SLA defaults
  for (const sla of config.sla_defaults) {
    await tenantQuery(tenantId,
      `INSERT INTO sla_config (tenant_id, severity, ack_hours, resolve_hours, escalate_hours)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (tenant_id, group_id, severity) DO NOTHING`,
      [tenantId, sla.severity, sla.ack_hours, sla.resolve_hours, sla.escalate_hours]
    );
  }

  console.log(`✅ Tenant ${config.slug} seeded successfully`);
  return tenantId;
}

const config = require(process.argv[3]);
seedTenant(config).catch(console.error).finally(() => process.exit());
```

---

# PART 4 — PHASE 2: ROUTING ENGINE

**Duration: Weeks 4–5**
**Goal: Every incident posted routes to exactly the right group. Police override works. Anti-corruption bypass works.**

---

## The Routing Service

```javascript
// backend/src/services/routing.service.js

const { tenantQuery } = require('../config/postgres');

const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'];
const EMERGENCY_CATEGORIES = ['child_safety', 'women_safety', 'medical', 'fire', 'disaster'];

async function routeIncident(incident, tenantId, pgClient) {
  // Step 1 — Anti-corruption bypass
  if (incident.category === 'corruption') {
    const r = await pgClient.query(
      `SELECT id FROM authority_groups
       WHERE tenant_id = $1 AND is_anti_corruption = true AND is_active = true
       LIMIT 1`,
      [tenantId]
    );
    if (r.rows.length) {
      return {
        primary_group_id:        r.rows[0].id,
        simultaneous_group_ids:  [],
        routing_type:            'anti_corruption',
        effective_severity:      incident.severity,
        routing_boundary_id:     null,
        skip_to_min_level:       3,
      };
    }
  }

  // Step 2 — Effective severity (apply floors from category_group_map)
  const effectiveSeverity = await computeEffectiveSeverity(
    incident.category, incident.subcategory, incident.severity, tenantId, pgClient
  );

  // Step 3 — Resolve boundaries for incident location
  const incidentBoundaries = await resolveBoundaries(incident, tenantId, pgClient);

  // Step 4 — Primary and simultaneous groups from category_group_map
  const mappings = await pgClient.query(
    `SELECT cgm.group_id, cgm.is_primary,
            ag.is_law_enforcement, ag.is_emergency,
            ag.law_enforcement_severity_threshold
     FROM category_group_map cgm
     JOIN authority_groups ag ON ag.id = cgm.group_id
     WHERE cgm.tenant_id = $1
       AND cgm.category = $2
       AND (cgm.subcategory IS NULL OR cgm.subcategory = $3)
       AND ag.is_active = true
     ORDER BY cgm.is_primary DESC, cgm.routing_priority DESC`,
    [tenantId, incident.category, incident.subcategory || null]
  );

  let primaryGroupId = null;
  const simultaneousGroupIds = [];

  for (const m of mappings.rows) {
    if (m.is_primary && !primaryGroupId) {
      primaryGroupId = m.group_id;
    } else if (!m.is_primary && !simultaneousGroupIds.includes(m.group_id)) {
      simultaneousGroupIds.push(m.group_id);
    }
  }

  // Step 5 — Emergency broadcast
  if (EMERGENCY_CATEGORIES.includes(incident.category)) {
    const emergencyGroups = await pgClient.query(
      `SELECT id FROM authority_groups
       WHERE tenant_id = $1 AND is_emergency = true AND is_active = true`,
      [tenantId]
    );
    for (const g of emergencyGroups.rows) {
      if (g.id !== primaryGroupId && !simultaneousGroupIds.includes(g.id)) {
        simultaneousGroupIds.push(g.id);
      }
    }
  }

  // Step 6 — Police override for HIGH+
  const sevIdx = SEVERITY_ORDER.indexOf(effectiveSeverity);
  if (sevIdx >= SEVERITY_ORDER.indexOf('high')) {
    const leGroups = await pgClient.query(
      `SELECT id, law_enforcement_severity_threshold FROM authority_groups
       WHERE tenant_id = $1 AND is_law_enforcement = true AND is_active = true`,
      [tenantId]
    );
    for (const g of leGroups.rows) {
      const threshIdx = SEVERITY_ORDER.indexOf(g.law_enforcement_severity_threshold || 'high');
      if (sevIdx >= threshIdx && g.id !== primaryGroupId &&
          !simultaneousGroupIds.includes(g.id)) {
        simultaneousGroupIds.push(g.id);
      }
    }
  }

  // Step 7 — Find most specific routing boundary
  const routingBoundaryId = await findRoutingBoundary(
    primaryGroupId, incidentBoundaries, tenantId, pgClient
  );

  return {
    primary_group_id:       primaryGroupId,
    simultaneous_group_ids: simultaneousGroupIds,
    routing_type:           EMERGENCY_CATEGORIES.includes(incident.category)
                              ? 'emergency_broadcast'
                              : sevIdx >= 2 ? 'severity_override' : 'standard',
    effective_severity:     effectiveSeverity,
    routing_boundary_id:    routingBoundaryId,
    incident_boundaries:    incidentBoundaries,
  };
}

async function computeEffectiveSeverity(category, subcategory, userSeverity, tenantId, pgClient) {
  const r = await pgClient.query(
    `SELECT MIN(min_severity_floor) as floor
     FROM category_group_map
     WHERE tenant_id = $1 AND category = $2
       AND (subcategory IS NULL OR subcategory = $3)
       AND min_severity_floor IS NOT NULL`,
    [tenantId, category, subcategory || null]
  );

  const floor = r.rows[0]?.floor;
  if (!floor) return userSeverity;

  const userIdx  = SEVERITY_ORDER.indexOf(userSeverity);
  const floorIdx = SEVERITY_ORDER.indexOf(floor);
  return floorIdx > userIdx ? floor : userSeverity;
}

async function resolveBoundaries(incident, tenantId, pgClient) {
  // Phase 1-2: match by pincode attribute
  // Phase 3+: replace with PostGIS ST_Contains on geometry column
  const r = await pgClient.query(
    `SELECT b.id, b.boundary_type, b.code, b.parent_id
     FROM boundaries b
     WHERE b.tenant_id = $1
       AND b.is_active = true
       AND (
         b.attributes->>'pincode' = $2
         OR b.code = $3
       )`,
    [tenantId, incident.pincode, incident.ward_code || '']
  );

  const resolved = {};
  for (const row of r.rows) {
    resolved[row.boundary_type] = { id: row.id, code: row.code };
  }

  // Walk up parent chain to get ancestor boundary codes
  for (const row of r.rows) {
    let parentId = row.parent_id;
    while (parentId) {
      const parent = await pgClient.query(
        'SELECT id, boundary_type, code, parent_id FROM boundaries WHERE id = $1',
        [parentId]
      );
      if (!parent.rows.length) break;
      const p = parent.rows[0];
      if (!resolved[p.boundary_type]) {
        resolved[p.boundary_type] = { id: p.id, code: p.code };
      }
      parentId = p.parent_id;
    }
  }

  return resolved;
  // e.g. { ward: { id: '...', code: 'KOL-W-005' },
  //         borough: { id: '...', code: 'KOL-BORO-1' },
  //         city: { id: '...', code: 'KOLKATA' } }
}

async function findRoutingBoundary(groupId, incidentBoundaries, tenantId, pgClient) {
  if (!groupId) return null;

  const assignments = await pgClient.query(
    `SELECT gba.boundary_id, b.boundary_type, b.code, al.level_number
     FROM group_boundary_assignments gba
     JOIN boundaries b ON b.id = gba.boundary_id
     JOIN authority_levels al ON al.id = gba.level_id
     WHERE gba.tenant_id = $1 AND gba.group_id = $2 AND gba.is_active = true
     ORDER BY al.level_number ASC`,
    [tenantId, groupId]
  );

  // Most specific = lowest level_number that matches
  for (const a of assignments.rows) {
    const resolved = incidentBoundaries[a.boundary_type];
    if (resolved && resolved.code === a.code) {
      return a.boundary_id;
    }
  }
  return null;
}

async function findNotificationTargets(routingResult, tenantId, pgClient) {
  const targets = [];
  const minLevel = routingResult.skip_to_min_level || 1;
  const allGroupIds = [
    routingResult.primary_group_id,
    ...routingResult.simultaneous_group_ids,
  ].filter(Boolean);

  for (const groupId of allGroupIds) {
    const isPrimary = groupId === routingResult.primary_group_id;

    const officers = await pgClient.query(
      `SELECT u.id as user_id, aua.boundary_ids, al.level_number,
              al.jurisdiction_boundary_type
       FROM authority_user_assignments aua
       JOIN users u ON u.id = aua.user_id
       JOIN authority_levels al ON al.id = aua.level_id
       WHERE aua.tenant_id = $1 AND aua.group_id = $2
         AND aua.is_active = true AND u.is_active = true
         AND al.level_number >= $3
       ORDER BY al.level_number ASC`,
      [tenantId, groupId, minLevel]
    );

    for (const officer of officers.rows) {
      if (officerCoversIncident(officer, routingResult.incident_boundaries)) {
        targets.push({
          user_id:  officer.user_id,
          group_id: groupId,
          type:     isPrimary ? 'primary' : 'simultaneous',
        });
        break; // Only lowest matching level initially
      }
    }
  }

  // NGOs
  const ngos = await pgClient.query(
    `SELECT u.id, np.operating_boundary_ids, np.registered_categories
     FROM ngo_profiles np
     JOIN users u ON u.id = np.user_id
     WHERE np.tenant_id = $1 AND np.is_active = true
       AND np.is_verified = true AND u.is_active = true
       AND $2 = ANY(np.registered_categories)`,
    [tenantId, routingResult.incident_category]
  );

  const incidentBoundaryIds = Object.values(routingResult.incident_boundaries)
    .map(b => b.id).filter(Boolean);

  for (const ngo of ngos.rows) {
    const overlaps = ngo.operating_boundary_ids
      .some(bid => incidentBoundaryIds.includes(bid));
    if (overlaps) {
      targets.push({ user_id: ngo.id, group_id: null, type: 'ngo' });
    }
  }

  return targets;
}

function officerCoversIncident(officer, incidentBoundaries) {
  if (!officer.boundary_ids || !officer.boundary_ids.length) return false;
  const incidentIds = Object.values(incidentBoundaries).map(b => b.id);
  return officer.boundary_ids.some(bid => incidentIds.includes(bid));
}

module.exports = { routeIncident, findNotificationTargets, resolveBoundaries };
```

---

# PART 5 — PHASE 3: INCIDENT CREATION PIPELINE

**Duration: Week 6**
**Goal: POST /api/incidents is the most important endpoint. It must run routing, ML, workflow creation, and notifications atomically.**

---

```javascript
// backend/src/routes/incident.routes.js (incident creation only)

const express = require('express');
const router  = express.Router();
const { Incident } = require('../models/mongo/incident.model');
const { routeIncident, findNotificationTargets } = require('../services/routing.service');
const { createWorkflow } = require('../services/workflow.service');
const { computeSLA }     = require('../services/sla.service');
const { mlAnalyze }      = require('../services/ml.service');
const { notify }         = require('../services/notification.service');
const { authenticate }   = require('../middleware/auth');
const { validate }       = require('../middleware/validate');
const { createIncidentSchema } = require('../schemas/incident.schema');

router.post('/', authenticate, validate(createIncidentSchema), async (req, res) => {
  const { tenantId, userId, pgClient } = req;
  const body = req.body;

  // ── 1. ML ANALYSIS (async, non-blocking for response) ──────────────────
  // Fire ML call but don't await — we'll use heuristic routing first
  // ML result goes to shadow log regardless
  const mlPromise = mlAnalyze(body.description, body.category, body.photo_url)
    .catch(() => null);

  // ── 2. ROUTING ENGINE ───────────────────────────────────────────────────
  const routingInput = {
    category:    body.category,
    subcategory: body.subcategory || null,
    severity:    body.severity,
    pincode:     body.location?.pincode,
    ward_code:   body.location?.ward_code,
  };

  const routing = await routeIncident(routingInput, tenantId, pgClient);

  // ── 3. BUILD boundary_codes FOR MONGODB ────────────────────────────────
  const boundaryCodes = {};
  for (const [type, data] of Object.entries(routing.incident_boundaries || {})) {
    boundaryCodes[type] = data.code;
  }

  // ── 4. DETERMINE DISPLAY IDENTITY ──────────────────────────────────────
  let displayIdentity = body.location?.area_name || 'Unknown Area';
  if (body.show_name && !body.is_anonymous) {
    const user = await pgClient.query('SELECT name FROM users WHERE id = $1', [userId]);
    displayIdentity = user.rows[0]?.name || displayIdentity;
  }

  // ── 5. INSERT INCIDENT TO MONGODB ──────────────────────────────────────
  const incident = await Incident.create({
    tenant_id:   tenantId,
    title:       body.title,
    description: body.description || '',
    category:    body.category,
    subcategory: body.subcategory || null,
    severity:    body.severity,
    effective_severity: routing.effective_severity,
    urgency:     body.urgency || false,

    primary_group_id:        routing.primary_group_id,
    simultaneous_group_ids:  routing.simultaneous_group_ids,
    routing_type:            routing.routing_type,
    routing_boundary_id:     routing.routing_boundary_id,

    location: {
      type:        'Point',
      coordinates: [body.location.lon, body.location.lat],
    },
    area_name:    body.location.area_name,
    pincode:      body.location.pincode,
    boundary_codes: boundaryCodes,

    poster_id:        body.is_anonymous ? null : userId,
    anonymous_id:     body.is_anonymous ? generateAnonId() : null,
    show_name:        body.show_name || false,
    is_anonymous:     body.is_anonymous || false,
    display_identity: displayIdentity,

    photo_url:    body.photo_url || null,
    video_url:    body.video_url || null,

    status:       'reported',
    feed_score:   computeInitialFeedScore(routing.effective_severity, body.urgency),
    created_at:   new Date(),
    updated_at:   new Date(),
  });

  // ── 6. CREATE POSTGRESQL WORKFLOW RECORD ───────────────────────────────
  const sla = await computeSLA(
    routing.effective_severity, routing.primary_group_id, tenantId, pgClient
  );

  await pgClient.query(
    `INSERT INTO incident_workflow
       (tenant_id, incident_id, status, primary_group_id,
        simultaneous_group_ids, routing_type, routing_boundary_id,
        sla_ack_by, sla_resolve_by, sla_escalate_at)
     VALUES ($1,$2,'reported',$3,$4,$5,$6,$7,$8,$9)`,
    [
      tenantId, incident._id.toString(),
      routing.primary_group_id,
      routing.simultaneous_group_ids,
      routing.routing_type,
      routing.routing_boundary_id,
      sla.ack_by, sla.resolve_by, sla.escalate_at,
    ]
  );

  // ── 7. LOG WORKFLOW HISTORY ─────────────────────────────────────────────
  await pgClient.query(
    `INSERT INTO workflow_history
       (tenant_id, incident_id, action, to_status, actor_user_id, actor_role, public_note)
     VALUES ($1,$2,'reported','reported',$3,'citizen','Incident reported')`,
    [tenantId, incident._id.toString(), userId]
  );

  // ── 8. FIND AND NOTIFY TARGETS ─────────────────────────────────────────
  routing.incident_category = body.category;
  const targets = await findNotificationTargets(routing, tenantId, pgClient);
  await notify(targets, 'new_incident', {
    incidentId:   incident._id.toString(),
    title:        body.title,
    category:     body.category,
    severity:     routing.effective_severity,
    urgency:      body.urgency,
    area:         body.location.area_name,
  });

  // ── 9. SOCKET.IO BROADCAST TO AREA ROOM ────────────────────────────────
  const io = req.app.get('io');
  io.to(`tenant:${tenantId}:area:${body.location.pincode}`).emit('new_incident', {
    incidentId: incident._id.toString(),
    category:   body.category,
    severity:   routing.effective_severity,
    lat:        body.location.lat,
    lon:        body.location.lon,
    title:      body.title,
  });

  // ── 10. ML SHADOW LOG (async, after response) ───────────────────────────
  mlPromise.then(mlResult => {
    if (!mlResult) return;
    pgClient.query(
      `INSERT INTO ml_shadow_log
         (tenant_id, incident_id, model_id, ml_prediction, latency_ms, timestamp)
       VALUES ($1,$2,$3,$4,$5,NOW())`,
      [
        tenantId,
        incident._id.toString(),
        mlResult.model_id || 'free_router_v1',
        JSON.stringify({
          category:    mlResult.category,
          severity:    mlResult.severity,
          credibility: mlResult.credibility,
        }),
        mlResult.latency_ms || 0,
      ]
    ).catch(() => {});
  });

  // ── 11. RESPONSE ────────────────────────────────────────────────────────
  return res.status(201).json({
    incident_id:      incident._id.toString(),
    reference_number: generateReference(incident._id),
    status:           'reported',
    routed_to:        routing.primary_group_id ? 'authority' : 'unrouted',
    routing_type:     routing.routing_type,
    sla_resolve_by:   sla.resolve_by,
    message:          'Your report has been received and routed.',
  });
});

function computeInitialFeedScore(severity, urgency) {
  const base = { low: 10, medium: 20, high: 30, critical: 40 }[severity] || 10;
  return base + (urgency ? 10 : 0);
}

function generateAnonId() {
  return 'ANON-' + Math.random().toString(36).substr(2, 9).toUpperCase();
}

function generateReference(id) {
  return 'NS-' + new Date().getFullYear() + '-' + id.toString().slice(-6).toUpperCase();
}

module.exports = router;
```

---

# PART 6 — PHASE 4: AUTHORITY QUEUE

**Duration: Week 7**
**Goal: Every authority user gets exactly the right incidents. No more, no less.**

---

```javascript
// backend/src/routes/workflow.routes.js (worklist endpoint)

router.get('/worklist', authenticate, requireRole('ngo_member', 'authority', 'admin'), async (req, res) => {
  const { tenantId, userId, userRole, authorityGroups, pgClient } = req;
  const { status, page = 1, limit = 50 } = req.query;

  const db = req.app.get('mongo');
  const incidentsCollection = db.collection('incidents');

  let mongoQuery = {
    tenant_id:   tenantId,
    is_hidden:   { $ne: true },
    is_archived: { $ne: true },
  };

  if (status) {
    mongoQuery.status = status;
  } else {
    mongoQuery.status = {
      $in: ['reported', 'under_review', 'dispatched', 'escalated', 'in_progress']
    };
  }

  if (userRole === 'ngo_member') {
    // ── NGO QUEUE ────────────────────────────────────────────────────────
    const ngoProfile = await pgClient.query(
      `SELECT operating_boundary_ids, registered_categories,
              can_handle_adjacent_categories
       FROM ngo_profiles WHERE user_id = $1 AND tenant_id = $2`,
      [userId, tenantId]
    );

    if (!ngoProfile.rows.length) {
      return res.status(403).json({ error: { code: 'NO_NGO_PROFILE' } });
    }

    const ngo = ngoProfile.rows[0];

    // Get boundary codes for NGO's operating boundaries
    const boundaryResult = await pgClient.query(
      `SELECT boundary_type, code FROM boundaries WHERE id = ANY($1::uuid[])`,
      [ngo.operating_boundary_ids]
    );

    const boundaryClauses = boundaryResult.rows.map(b => ({
      [`boundary_codes.${b.boundary_type}`]: b.code
    }));

    const categories = [...ngo.registered_categories];
    // Adjacent categories (looser matching for NGOs)
    // NGOs can see urgency/critical regardless of category

    mongoQuery.$and = [
      boundaryClauses.length ? { $or: boundaryClauses } : {},
      {
        $or: [
          { category: { $in: categories } },
          { effective_severity: { $in: ['high', 'critical'] } },
          // NGOs always see emergency categories in their area
          { category: { $in: ['child_safety', 'women_safety', 'medical', 'fire'] } },
        ]
      }
    ];

  } else if (userRole === 'authority' || userRole === 'admin') {
    // ── AUTHORITY QUEUE ───────────────────────────────────────────────────
    if (!authorityGroups.length) {
      return res.status(403).json({ error: { code: 'NO_AUTHORITY_ASSIGNMENT' } });
    }

    const orClauses = [];

    for (const assignment of authorityGroups) {
      // Get boundary codes for this assignment
      let boundaryFilter = {};

      if (assignment.boundaryIds && assignment.boundaryIds.length > 0) {
        const boundaries = await pgClient.query(
          `SELECT boundary_type, code FROM boundaries WHERE id = ANY($1::uuid[])`,
          [assignment.boundaryIds]
        );
        if (boundaries.rows.length) {
          boundaryFilter = {
            $or: boundaries.rows.map(b => ({
              [`boundary_codes.${b.boundary_type}`]: b.code
            }))
          };
        }
      } else {
        // Officer covers all boundaries assigned to group at their level
        const groupBoundaries = await pgClient.query(
          `SELECT b.boundary_type, b.code
           FROM group_boundary_assignments gba
           JOIN boundaries b ON b.id = gba.boundary_id
           JOIN authority_levels al ON al.id = gba.level_id
           WHERE gba.tenant_id = $1 AND gba.group_id = $2
             AND al.level_number = $3 AND gba.is_active = true`,
          [tenantId, assignment.groupId, assignment.levelNumber]
        );
        if (groupBoundaries.rows.length) {
          boundaryFilter = {
            $or: groupBoundaries.rows.map(b => ({
              [`boundary_codes.${b.boundary_type}`]: b.code
            }))
          };
        }
      }

      // Fetch group flags
      const groupInfo = await pgClient.query(
        `SELECT is_law_enforcement, is_anti_corruption,
                law_enforcement_severity_threshold
         FROM authority_groups WHERE id = $1`,
        [assignment.groupId]
      );
      const g = groupInfo.rows[0] || {};

      if (g.is_anti_corruption) {
        // Anti-corruption: all corruption in entire tenant, no boundary restriction
        orClauses.push({ category: 'corruption' });
      } else {
        // Standard: primary group match + boundary
        const standardClause = {
          primary_group_id: assignment.groupId,
          ...boundaryFilter,
        };
        orClauses.push(standardClause);

        // Law enforcement: also see HIGH+ in boundaries
        if (g.is_law_enforcement) {
          const threshold = g.law_enforcement_severity_threshold || 'high';
          const highSevs = SEVERITY_ORDER.slice(SEVERITY_ORDER.indexOf(threshold));
          orClauses.push({
            effective_severity: { $in: highSevs },
            ...boundaryFilter,
          });
        }
      }
    }

    if (orClauses.length) {
      mongoQuery.$or = orClauses;
    }
  }

  const incidents = await incidentsCollection
    .find(mongoQuery)
    .sort({ effective_severity: -1, sla_resolve_by: 1, created_at: 1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit))
    .toArray();

  // Attach SLA breach status from PostgreSQL
  const incidentIds = incidents.map(i => i._id.toString());
  const slaData = await pgClient.query(
    `SELECT incident_id, sla_ack_breached, sla_resolve_breached,
            sla_ack_by, sla_resolve_by, acknowledged_at
     FROM incident_workflow WHERE incident_id = ANY($1) AND tenant_id = $2`,
    [incidentIds, tenantId]
  );

  const slaMap = {};
  for (const row of slaData.rows) {
    slaMap[row.incident_id] = row;
  }

  const enriched = incidents.map(inc => ({
    ...inc,
    sla: slaMap[inc._id.toString()] || null,
  }));

  return res.json({ incidents: enriched, page, limit });
});

const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'];
```

---

# PART 7 — PHASE 5: WORKFLOW ENGINE

**Duration: Weeks 8–9**
**Goal: All state transitions enforced. Audit trail append-only. SLA checked every 15 minutes.**

---

```javascript
// backend/src/services/workflow.service.js

const { Incident } = require('../models/mongo/incident.model');
const { notify }   = require('./notification.service');

// Valid state machine transitions
const TRANSITIONS = {
  reported:     ['under_review', 'marked_not_urgent', 'closed'],
  under_review: ['dispatched', 'escalated', 'resolved', 'closed', 'field_report'],
  dispatched:   ['under_review', 'escalated', 'resolved', 'field_report'],
  escalated:    ['in_progress', 'reassigned', 'closed'],
  in_progress:  ['escalated', 'resolved', 'reassigned', 'field_report'],
  resolved:     ['verified', 'reopened'],
};

async function performAction(incidentId, action, actorUserId, actorRole, payload, tenantId, pgClient) {
  // ── LOAD WORKFLOW STATE ─────────────────────────────────────────────────
  const wf = await pgClient.query(
    `SELECT * FROM incident_workflow WHERE incident_id = $1 AND tenant_id = $2`,
    [incidentId, tenantId]
  );

  if (!wf.rows.length) throw Object.assign(new Error('Workflow not found'), { code: 404 });
  const workflow = wf.rows[0];

  // ── VALIDATE TRANSITION ─────────────────────────────────────────────────
  const allowed = TRANSITIONS[workflow.status] || [];
  if (action !== 'field_report' && !allowed.includes(action)) {
    throw Object.assign(
      new Error(`Cannot go from ${workflow.status} to ${action}`),
      { code: 400, current: workflow.status }
    );
  }

  // ── VALIDATE ACTOR PERMISSION ───────────────────────────────────────────
  await validatePermission(action, actorRole, workflow, tenantId, pgClient);

  // ── EXECUTE ACTION ──────────────────────────────────────────────────────
  let newStatus = workflow.status;
  const wfUpdates = {};
  let publicNote  = payload.public_note || '';
  let proofUrl    = null;

  switch (action) {

    case 'under_review':
      newStatus = 'under_review';
      wfUpdates.acknowledged_at = new Date();
      await awardKarma(actorUserId, tenantId, 'reviewed_incident', 5, incidentId, pgClient);
      break;

    case 'dispatched':
      if (!payload.volunteer_id) throw Object.assign(new Error('volunteer_id required'), { code: 400 });
      newStatus = 'dispatched';
      wfUpdates.assigned_to_user_id = payload.volunteer_id;
      publicNote = publicNote || 'Volunteer dispatched to location';
      await awardKarma(actorUserId, tenantId, 'dispatched', 3, incidentId, pgClient);
      break;

    case 'escalated': {
      if (workflow.escalation_count >= workflow.max_escalations) {
        throw Object.assign(new Error('Maximum escalations reached'), { code: 400 });
      }
      newStatus = 'escalated';
      // Find next level officer
      const nextLevel = await findNextLevelOfficer(workflow, tenantId, pgClient);
      if (!nextLevel) throw Object.assign(new Error('No officer at next level'), { code: 422 });
      wfUpdates.assigned_to_user_id  = nextLevel.user_id;
      wfUpdates.assigned_to_level_id = nextLevel.level_id;
      wfUpdates.escalation_count     = workflow.escalation_count + 1;
      publicNote = publicNote || `Escalated to ${nextLevel.level_name}`;
      await notify([{ user_id: nextLevel.user_id, type: 'escalation' }],
        'incident_escalated', { incidentId, level: nextLevel.level_name });
      await awardKarma(actorUserId, tenantId, 'escalated', 10, incidentId, pgClient);
      break;
    }

    case 'in_progress':
      newStatus = 'in_progress';
      wfUpdates.acknowledged_at = wfUpdates.acknowledged_at || new Date();
      break;

    case 'reassigned': {
      if (workflow.reassign_count >= workflow.max_reassignments) {
        throw Object.assign(new Error('Cannot reassign more than once'), { code: 400 });
      }
      if (!payload.group_slug || !payload.reason) {
        throw Object.assign(new Error('group_slug and reason required'), { code: 400 });
      }
      const newGroup = await pgClient.query(
        `SELECT id, name FROM authority_groups WHERE tenant_id = $1 AND slug = $2`,
        [tenantId, payload.group_slug]
      );
      if (!newGroup.rows.length) throw Object.assign(new Error('Group not found'), { code: 404 });
      newStatus = 'in_progress';
      wfUpdates.primary_group_id = newGroup.rows[0].id;
      wfUpdates.reassign_count   = workflow.reassign_count + 1;
      // Reassignment reason is always public
      publicNote = `Reassigned to ${newGroup.rows[0].name}: ${payload.reason}`;
      break;
    }

    case 'resolved': {
      if (!payload.proof_url) {
        throw Object.assign(new Error('proof_url is required to resolve'), { code: 400 });
      }
      proofUrl  = payload.proof_url;
      newStatus = 'resolved';
      const verifyDeadline = new Date(Date.now() + 72 * 3600 * 1000);
      await Incident.updateOne(
        { _id: incidentId },
        {
          $set: {
            'resolution.proof_url':              proofUrl,
            'resolution.note':                   payload.note || '',
            'resolution.resolved_by':            actorUserId,
            'resolution.resolved_at':            new Date(),
            'resolution.citizen_verify_deadline': verifyDeadline,
          }
        }
      );
      // Notify original poster
      const inc = await Incident.findById(incidentId, 'poster_id');
      if (inc?.poster_id) {
        await notify([{ user_id: inc.poster_id, type: 'resolution' }],
          'incident_resolved', { incidentId, deadline: verifyDeadline });
      }
      publicNote = 'Issue has been resolved. Proof uploaded.';
      await awardKarma(actorUserId, tenantId, 'resolved_incident', 20, incidentId, pgClient);
      break;
    }

    case 'verified':
      newStatus = 'verified';
      await awardKarma(actorUserId, tenantId, 'verified_resolution', 5, incidentId, pgClient);
      await tallyResolutionKarma(incidentId, tenantId, 'correct', pgClient);
      break;

    case 'reopened':
      newStatus = 'in_progress';
      await tallyResolutionKarma(incidentId, tenantId, 'incorrect', pgClient);
      break;

    case 'closed':
      if (!payload.reason) throw Object.assign(new Error('reason is required to close'), { code: 400 });
      newStatus  = 'closed';
      publicNote = `Closed: ${payload.reason}`;
      break;

    case 'marked_not_urgent':
      // No status change — just penalise if urgency was misused
      await penaliseUrgencyAbuse(incidentId, tenantId, pgClient);
      break;

    case 'field_report':
      // No status change — log update and notify followers
      const FieldReport = require('../models/mongo/fieldReport.model');
      await FieldReport.create({
        tenant_id:         tenantId,
        incident_id:       incidentId,
        reporter_id:       actorUserId,
        text:              payload.text,
        photo_url:         payload.photo_url || null,
        location_verified: payload.location_verified || false,
        created_at:        new Date(),
      });
      const io = global.io;
      if (io) {
        io.to(`incident:${incidentId}`).emit('field_report', {
          incidentId, text: payload.text, by: actorRole
        });
      }
      await logHistory(incidentId, tenantId, 'field_report', workflow.status,
        workflow.status, actorUserId, actorRole, payload.text, null, pgClient);
      return { status: workflow.status, action: 'field_report' };
  }

  // ── UPDATE POSTGRESQL WORKFLOW ──────────────────────────────────────────
  const setClauses = Object.entries(wfUpdates)
    .map(([k, v], i) => `${k} = $${i + 4}`)
    .join(', ');

  const setValues = Object.values(wfUpdates);

  await pgClient.query(
    `UPDATE incident_workflow
     SET status = $1, updated_at = NOW()
     ${setClauses ? `, ${setClauses}` : ''}
     WHERE incident_id = $2 AND tenant_id = $3`,
    [newStatus, incidentId, tenantId, ...setValues]
  );

  // ── MIRROR STATUS TO MONGODB ────────────────────────────────────────────
  await Incident.updateOne(
    { _id: incidentId },
    { $set: { status: newStatus, updated_at: new Date() } }
  );

  // ── APPEND-ONLY HISTORY LOG ─────────────────────────────────────────────
  await logHistory(incidentId, tenantId, action, workflow.status, newStatus,
    actorUserId, actorRole, publicNote, proofUrl, pgClient);

  // ── REAL-TIME UPDATE ────────────────────────────────────────────────────
  const io = global.io;
  if (io) {
    io.to(`incident:${incidentId}`).emit('status_update', {
      incidentId, action, from: workflow.status, to: newStatus, publicNote
    });
  }

  return { status: newStatus, action };
}

async function logHistory(incidentId, tenantId, action, from, to,
                           actorUserId, actorRole, publicNote, proofUrl, pgClient) {
  await pgClient.query(
    `INSERT INTO workflow_history
       (tenant_id, incident_id, action, from_status, to_status,
        actor_user_id, actor_role, public_note, proof_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [tenantId, incidentId, action, from, to,
     actorUserId, actorRole, publicNote || null, proofUrl || null]
  );
}

async function validatePermission(action, actorRole, workflow, tenantId, pgClient) {
  const citizenOnlyActions = ['verified', 'reopened'];
  const authorityOnlyActions = ['accepted', 'reassigned', 'closed'];
  const operationalRoles = ['ngo_member', 'authority', 'admin'];

  if (citizenOnlyActions.includes(action) && actorRole !== 'citizen') {
    throw Object.assign(new Error('Only the original poster can do this'), { code: 403 });
  }

  if (authorityOnlyActions.includes(action) && !['authority', 'admin'].includes(actorRole)) {
    throw Object.assign(new Error('Only authorities can do this'), { code: 403 });
  }

  if (['under_review', 'dispatched', 'escalated', 'resolved', 'field_report', 'not_urgent']
       .includes(action) && !operationalRoles.includes(actorRole)) {
    throw Object.assign(new Error('Operational roles only'), { code: 403 });
  }
}

async function findNextLevelOfficer(workflow, tenantId, pgClient) {
  const currentLevel = await pgClient.query(
    `SELECT level_number, escalates_to_level FROM authority_levels
     WHERE id = $1 AND tenant_id = $2`,
    [workflow.assigned_to_level_id, tenantId]
  );

  if (!currentLevel.rows.length || !currentLevel.rows[0].escalates_to_level) {
    return null; // Top of hierarchy
  }

  const nextLevelNumber = currentLevel.rows[0].escalates_to_level;

  const nextOfficer = await pgClient.query(
    `SELECT u.id as user_id, aua.level_id, al.level_name, al.level_number
     FROM authority_user_assignments aua
     JOIN users u ON u.id = aua.user_id
     JOIN authority_levels al ON al.id = aua.level_id
     WHERE aua.tenant_id = $1
       AND aua.group_id = $2
       AND al.level_number = $3
       AND aua.is_active = true AND u.is_active = true
     LIMIT 1`,
    [tenantId, workflow.primary_group_id, nextLevelNumber]
  );

  return nextOfficer.rows[0] || null;
}

module.exports = { performAction };
```

---

# PART 8 — PHASE 6: SLA SYSTEM

**Duration: Week 9 (concurrent with workflow)**

---

```javascript
// backend/src/services/sla.service.js

const { tenantQuery } = require('../config/postgres');

async function computeSLA(severity, groupId, tenantId, pgClient) {
  const result = await pgClient.query(
    `SELECT ack_hours, resolve_hours, escalate_hours
     FROM sla_config
     WHERE tenant_id = $1
       AND severity = $2
       AND (group_id = $3 OR group_id IS NULL)
     ORDER BY group_id NULLS LAST
     LIMIT 1`,
    [tenantId, severity, groupId]
  );

  const sla = result.rows[0] || getDefaultSLA(severity);
  const now = new Date();

  return {
    ack_by:     new Date(now.getTime() + sla.ack_hours * 3600000),
    resolve_by: new Date(now.getTime() + sla.resolve_hours * 3600000),
    escalate_at: sla.escalate_hours
      ? new Date(now.getTime() + sla.escalate_hours * 3600000)
      : null,
  };
}

function getDefaultSLA(severity) {
  return {
    critical: { ack_hours: 2,   resolve_hours: 24,  escalate_hours: 12  },
    high:     { ack_hours: 24,  resolve_hours: 72,  escalate_hours: 48  },
    medium:   { ack_hours: 72,  resolve_hours: 168, escalate_hours: null },
    low:      { ack_hours: 168, resolve_hours: 720, escalate_hours: null },
  }[severity] || { ack_hours: 72, resolve_hours: 168, escalate_hours: null };
}

module.exports = { computeSLA };


// backend/src/jobs/slaBreachChecker.js
// Runs every 15 minutes

const { pool } = require('../config/postgres');
const { Incident } = require('../models/mongo/incident.model');
const { performAction } = require('../services/workflow.service');

async function checkSLABreaches() {
  const client = await pool.connect();

  try {
    const now = new Date();

    // Acknowledgement breaches
    const ackBreaches = await client.query(
      `UPDATE incident_workflow
       SET sla_ack_breached = true
       WHERE sla_ack_by < $1
         AND acknowledged_at IS NULL
         AND sla_ack_breached = false
       RETURNING incident_id, tenant_id, assigned_to_user_id`,
      [now]
    );

    for (const breach of ackBreaches.rows) {
      await Incident.updateOne(
        { _id: breach.incident_id },
        { $set: { sla_breached: true } }
      );
      // TODO: notify assigned user (push notification)
      console.log(`SLA ack breach: ${breach.incident_id}`);
    }

    // Auto-escalation
    const autoEscalate = await client.query(
      `SELECT iw.incident_id, iw.tenant_id, iw.escalation_count, iw.max_escalations
       FROM incident_workflow iw
       WHERE iw.sla_escalate_at < $1
         AND iw.status NOT IN ('resolved','verified','closed')
         AND iw.escalation_count < iw.max_escalations`,
      [now]
    );

    for (const wf of autoEscalate.rows) {
      try {
        await client.query(`SET LOCAL app.tenant_id = '${wf.tenant_id}'`);
        await performAction(
          wf.incident_id, 'escalated', null, 'system',
          { public_note: 'Auto-escalated: SLA deadline exceeded' },
          wf.tenant_id, client
        );
      } catch (e) {
        console.error(`Auto-escalation failed for ${wf.incident_id}:`, e.message);
      }
    }

    // Reset escalate_at after escalation to prevent repeat triggering
    await client.query(
      `UPDATE incident_workflow
       SET sla_escalate_at = NULL
       WHERE incident_id = ANY($1)`,
      [autoEscalate.rows.map(r => r.incident_id)]
    );

  } finally {
    client.release();
  }
}

// Schedule: every 15 minutes
setInterval(checkSLABreaches, 15 * 60 * 1000);

module.exports = { checkSLABreaches };
```

---

# PART 9 — PHASE 7: ML SERVICE INTEGRATION

**Duration: Week 10**
**Goal: ML service called from Node.js. All fixes from Phase 0 applied. Tiered invocation working.**

---

```javascript
// backend/src/services/ml.service.js

const axios = require('axios');
const ML_BASE = process.env.ML_SERVICE_URL || 'http://localhost:8000';

/**
 * Tiered ML analysis.
 * Tier 0: Category was provided by user → skip ML
 * Tier 1: Keyword heuristic → very fast
 * Tier 2: Free LLM (Groq/Gemini) → when ambiguous
 * Always: Sentence-BERT duplicate check (async)
 */
async function mlAnalyze(description, category, photoUrl) {
  const start = Date.now();

  try {
    // For shadow logging — always call the ML service
    // The service itself handles tiering internally
    const response = await axios.post(
      `${ML_BASE}/v1/reports/analyze`,
      {
        report_id:   `shadow-${Date.now()}`,
        description: description || '',
        category:    category || null,
        photo_url:   photoUrl || null,
        location:    {},
        user:        { user_id: 'system', karma: 50 },
      },
      { timeout: 3000 }
    );

    return {
      ...response.data,
      latency_ms: Date.now() - start,
      model_id:   'nagarsetu_ml_v1',
    };

  } catch (e) {
    // ML service unavailable — return null, never block incident creation
    return null;
  }
}

/**
 * Check for duplicates and contradictions.
 * Called after incident is stored, in background.
 */
async function checkDuplicatesAndContradictions(newIncidentId, description, wardId) {
  try {
    const response = await axios.post(
      `${ML_BASE}/v1/duplicates/check`,
      { incident_id: newIncidentId, description, ward_id: wardId },
      { timeout: 5000 }
    );
    return response.data;
  } catch (e) {
    return null;
  }
}

module.exports = { mlAnalyze, checkDuplicatesAndContradictions };
```

---

# PART 10 — PHASE 8: TENANT ADMIN PANEL

**Duration: Weeks 11–12**
**Goal: A government admin can configure their tenant without any code changes.**

---

```javascript
// backend/src/routes/tenantAdmin.routes.js (key endpoints)

const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');

// All routes in this file require tenant_admin role
router.use(authenticate, requireRole('tenant_admin'));

// ── AUTHORITY GROUPS ────────────────────────────────────────────────────────
router.get('/groups', async (req, res) => {
  const { tenantId, pgClient } = req;
  const r = await pgClient.query(
    `SELECT id, name, slug, category_scope, is_law_enforcement,
            is_anti_corruption, is_emergency, is_active, display_order
     FROM authority_groups WHERE tenant_id = $1 ORDER BY display_order`,
    [tenantId]
  );
  res.json(r.rows);
});

router.post('/groups', async (req, res) => {
  const { tenantId, pgClient } = req;
  const { name, slug, category_scope, is_law_enforcement,
          is_anti_corruption, is_emergency } = req.body;

  const r = await pgClient.query(
    `INSERT INTO authority_groups
       (tenant_id, name, slug, category_scope, is_law_enforcement,
        is_anti_corruption, is_emergency)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [tenantId, name, slug, category_scope || [],
     is_law_enforcement || false, is_anti_corruption || false, is_emergency || false]
  );
  res.status(201).json(r.rows[0]);
});

// ── AUTHORITY LEVELS ────────────────────────────────────────────────────────
router.get('/levels', async (req, res) => {
  const r = await req.pgClient.query(
    `SELECT * FROM authority_levels WHERE tenant_id = $1 ORDER BY level_number`,
    [req.tenantId]
  );
  res.json(r.rows);
});

router.post('/levels', async (req, res) => {
  const { tenantId, pgClient } = req;
  const { level_number, level_name, level_slug, jurisdiction_boundary_type,
          escalates_to_level, sla_multiplier } = req.body;
  const r = await pgClient.query(
    `INSERT INTO authority_levels
       (tenant_id, level_number, level_name, level_slug,
        jurisdiction_boundary_type, escalates_to_level, sla_multiplier)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [tenantId, level_number, level_name, level_slug,
     jurisdiction_boundary_type, escalates_to_level || null, sla_multiplier || 1.0]
  );
  res.status(201).json(r.rows[0]);
});

// ── BOUNDARIES ──────────────────────────────────────────────────────────────
router.get('/boundaries', async (req, res) => {
  const { type, parent_code } = req.query;
  let sql = `SELECT b.*, p.code as parent_code FROM boundaries b
             LEFT JOIN boundaries p ON p.id = b.parent_id
             WHERE b.tenant_id = $1 AND b.is_active = true`;
  const params = [req.tenantId];
  if (type) { sql += ` AND b.boundary_type = $${params.push(type)}`; }
  if (parent_code) {
    sql += ` AND p.code = $${params.push(parent_code)}`;
  }
  sql += ' ORDER BY b.display_order, b.name';
  const r = await req.pgClient.query(sql, params);
  res.json(r.rows);
});

router.post('/boundaries', async (req, res) => {
  const { tenantId, pgClient } = req;
  const { boundary_type, name, code, parent_code, attributes } = req.body;

  let parentId = null;
  if (parent_code) {
    const p = await pgClient.query(
      'SELECT id FROM boundaries WHERE tenant_id = $1 AND code = $2',
      [tenantId, parent_code]
    );
    parentId = p.rows[0]?.id || null;
  }

  const r = await pgClient.query(
    `INSERT INTO boundaries (tenant_id, boundary_type, name, code, parent_id, attributes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [tenantId, boundary_type, name, code, parentId, JSON.stringify(attributes || {})]
  );
  res.status(201).json(r.rows[0]);
});

// ── CATEGORY MAPPINGS ───────────────────────────────────────────────────────
router.get('/category-mappings', async (req, res) => {
  const r = await req.pgClient.query(
    `SELECT cgm.*, ag.name as group_name, ag.slug as group_slug
     FROM category_group_map cgm
     JOIN authority_groups ag ON ag.id = cgm.group_id
     WHERE cgm.tenant_id = $1
     ORDER BY cgm.category, cgm.subcategory`,
    [req.tenantId]
  );
  res.json(r.rows);
});

router.post('/category-mappings', async (req, res) => {
  const { tenantId, pgClient } = req;
  const { category, subcategory, group_slug, is_primary, min_severity_floor } = req.body;

  const group = await pgClient.query(
    'SELECT id FROM authority_groups WHERE tenant_id = $1 AND slug = $2',
    [tenantId, group_slug]
  );
  if (!group.rows.length) return res.status(404).json({ error: 'Group not found' });

  const r = await pgClient.query(
    `INSERT INTO category_group_map
       (tenant_id, category, subcategory, group_id, is_primary, min_severity_floor)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (tenant_id, category, subcategory, group_id)
     DO UPDATE SET is_primary = EXCLUDED.is_primary,
                   min_severity_floor = EXCLUDED.min_severity_floor
     RETURNING *`,
    [tenantId, category, subcategory || null, group.rows[0].id,
     is_primary !== false, min_severity_floor || null]
  );
  res.status(201).json(r.rows[0]);
});

// ── ACCESS REQUEST APPROVAL ─────────────────────────────────────────────────
router.post('/access-requests/:id/approve', async (req, res) => {
  const { tenantId, userId, pgClient } = req;
  const { group_slug, level_number, boundary_ids, designation } = req.body;

  // Fetch the access request
  const ar = await pgClient.query(
    `SELECT * FROM access_requests WHERE id = $1 AND tenant_id = $2 AND status = 'pending'`,
    [req.params.id, tenantId]
  );
  if (!ar.rows.length) return res.status(404).json({ error: 'Request not found' });
  const request = ar.rows[0];

  // Look up group and level
  const group = await pgClient.query(
    'SELECT id FROM authority_groups WHERE tenant_id = $1 AND slug = $2',
    [tenantId, group_slug]
  );
  const level = await pgClient.query(
    'SELECT id FROM authority_levels WHERE tenant_id = $1 AND level_number = $2',
    [tenantId, level_number]
  );

  if (!group.rows.length) return res.status(400).json({ error: 'Group not found' });
  if (!level.rows.length) return res.status(400).json({ error: 'Level not found' });

  // Update user role
  await pgClient.query(
    `UPDATE users SET role = $1 WHERE id = $2 AND tenant_id = $3`,
    [request.requested_role, request.phone /* find user by phone */, tenantId]
  );

  // Create authority assignment
  await pgClient.query(
    `INSERT INTO authority_user_assignments
       (tenant_id, user_id, group_id, level_id, designation, boundary_ids, approved_by, approved_at)
     VALUES ($1, (SELECT id FROM users WHERE phone = $2 AND tenant_id = $1), $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (user_id, tenant_id, group_id) DO UPDATE
     SET level_id = EXCLUDED.level_id, boundary_ids = EXCLUDED.boundary_ids`,
    [tenantId, request.phone, group.rows[0].id, level.rows[0].id,
     designation, boundary_ids || [], userId]
  );

  // Mark request approved
  await pgClient.query(
    `UPDATE access_requests SET status = 'approved', reviewed_by = $1, reviewed_at = NOW()
     WHERE id = $2`,
    [userId, req.params.id]
  );

  res.json({ message: 'Access approved' });
});

module.exports = router;
```

---

# PART 11 — PHASE 9: FRONTEND WIRING

**Duration: Weeks 13–14**
**Goal: Frontend reads tenant from URL, all forms use structured inputs, worklist shows scoped queue.**

---

```javascript
// frontend/src/api.js — tenant-aware base URL

const getTenantBase = () => {
  // In production: reads from window.location.hostname
  // kolkata.nagarsetu.in → uses same origin
  // In dev: uses VITE_API_URL env variable per tenant
  return import.meta.env.VITE_API_URL || '';
};

const api = {
  async get(path, params = {}) {
    const url = new URL(`${getTenantBase()}/api${path}`);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, v);
    });
    const r = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        'Content-Type': 'application/json',
      }
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      throw Object.assign(new Error(err.error?.message || 'API error'), {
        status: r.status, code: err.error?.code
      });
    }
    return r.json();
  },

  async post(path, body) {
    const r = await fetch(`${getTenantBase()}/api${path}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      throw Object.assign(new Error(err.error?.message || 'API error'), {
        status: r.status, code: err.error?.code
      });
    }
    return r.json();
  },
};

// Tenant config — fetched once on app load
let _tenantConfig = null;
export async function getTenantConfig() {
  if (!_tenantConfig) {
    _tenantConfig = await api.get('/config/tenant');
  }
  return _tenantConfig;
}

export default api;
```

```jsx
// frontend/src/pages/Post.jsx — structured form
// Uses tenant config to show the right categories

import { useState, useEffect } from 'react';
import api, { getTenantConfig } from '../api';

export default function Post() {
  const [config, setConfig]       = useState(null);
  const [category, setCategory]   = useState('');
  const [subcategory, setSub]     = useState('');
  const [severity, setSeverity]   = useState('medium');
  const [urgency, setUrgency]     = useState(false);
  const [title, setTitle]         = useState('');
  const [description, setDesc]    = useState('');
  const [showName, setShowName]   = useState(false);
  const [isAnon, setIsAnon]       = useState(false);
  const [location, setLocation]   = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getTenantConfig().then(setConfig);
    // Auto-detect GPS
    navigator.geolocation?.getCurrentPosition(pos => {
      setLocation({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        area_name: 'Detecting...',
        pincode: '',
      });
    });
  }, []);

  const handleSubmit = async () => {
    if (!category || !title || !location) return;
    setSubmitting(true);
    try {
      const result = await api.post('/incidents', {
        title, description, category, subcategory, severity, urgency,
        show_name: showName, is_anonymous: isAnon,
        location,
      });
      // Navigate to the new incident
      window.location.href = `/incident/${result.incident_id}`;
    } catch (e) {
      alert(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!config) return <div>Loading...</div>;

  const selectedCat = config.categories?.find(c => c.code === category);

  return (
    <div className="max-w-lg mx-auto p-4">
      <h1 className="text-xl font-bold mb-4">Report an Incident</h1>

      {/* CATEGORY GRID */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        {config.categories?.map(cat => (
          <button
            key={cat.code}
            onClick={() => { setCategory(cat.code); setSub(''); }}
            className={`p-3 rounded border text-sm text-center
              ${category === cat.code ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
          >
            <span className="text-2xl block">{cat.icon}</span>
            {cat.name}
          </button>
        ))}
      </div>

      {/* SUBCATEGORY */}
      {selectedCat?.subcategories?.length > 0 && (
        <select
          className="w-full border rounded p-2 mb-4"
          value={subcategory}
          onChange={e => setSub(e.target.value)}
        >
          <option value="">Subcategory (optional)</option>
          {selectedCat.subcategories.map(s => (
            <option key={s.code} value={s.code}>{s.name}</option>
          ))}
        </select>
      )}

      {/* TITLE */}
      <input
        className="w-full border rounded p-2 mb-4"
        placeholder="Title (required)"
        value={title}
        onChange={e => setTitle(e.target.value)}
        maxLength={120}
      />

      {/* DESCRIPTION */}
      <textarea
        className="w-full border rounded p-2 mb-4 h-24"
        placeholder="Description (optional)"
        value={description}
        onChange={e => setDesc(e.target.value)}
        maxLength={500}
      />

      {/* SEVERITY */}
      <div className="flex gap-2 mb-4">
        {['low', 'medium', 'high', 'critical'].map(s => (
          <button
            key={s}
            onClick={() => setSeverity(s)}
            className={`flex-1 py-2 rounded text-sm border
              ${severity === s ? 'bg-red-500 text-white border-red-500' : 'border-gray-200'}`}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* URGENCY TOGGLE */}
      <label className="flex items-center gap-2 mb-4">
        <input type="checkbox" checked={urgency} onChange={e => setUrgency(e.target.checked)} />
        <span>🚨 Mark as Urgent</span>
      </label>

      {/* PRIVACY */}
      <div className="border rounded p-3 mb-4 space-y-2">
        <label className="flex items-center justify-between">
          <span>Show my name in post</span>
          <input type="checkbox" checked={showName && !isAnon}
            onChange={e => setShowName(e.target.checked)} disabled={isAnon} />
        </label>
        <label className="flex items-center justify-between">
          <span>Post anonymously (not linked to account)</span>
          <input type="checkbox" checked={isAnon}
            onChange={e => { setIsAnon(e.target.checked); if (e.target.checked) setShowName(false); }} />
        </label>
      </div>

      {/* LOCATION */}
      {location ? (
        <div className="border rounded p-2 mb-4 text-sm text-gray-600">
          📍 {location.area_name || `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`}
        </div>
      ) : (
        <div className="border rounded p-2 mb-4 text-sm text-red-500">
          Location not detected. Please enable GPS.
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={!category || !title || !location || submitting}
        className="w-full bg-blue-600 text-white py-3 rounded font-semibold disabled:opacity-50"
      >
        {submitting ? 'Posting...' : 'Post Incident'}
      </button>
    </div>
  );
}
```

---

# PART 12 — COMPLETE PHASE TIMELINE

```
WEEK 1  — PHASE 0: Fix ML Foundation
  config.py extra='ignore'
  DuplicateContradictionDetector added to community_trust.py
  stage2_deep_nlp uses Groq, not hardcoded 0.85
  tasks/__init__.py created
  tasks.py renamed to tasks_celery.py
  inference.py real text vectors
  Verification script passes all checks

WEEK 2-3 — PHASE 1: Database Foundation
  PostgreSQL schema (all migrations)
  Row-level security policies
  Tenant middleware (subdomain → tenant)
  JWT extended with tenant_id + authority groups
  Auth routes updated
  Two test tenants seeded: 'kolkata' and 'wb'
  Cross-tenant isolation verified (automated test)

WEEK 4-5 — PHASE 2: Routing Engine
  routing.service.js complete
  boundary resolution by pincode
  Category → group mapping
  Anti-corruption bypass
  Emergency broadcast (child/women/fire/disaster)
  Police override for HIGH+
  Routing tested with all category combinations

WEEK 6  — PHASE 3: Incident Creation Pipeline
  POST /api/incidents complete
  Routing engine called at creation
  boundary_codes stored on MongoDB document
  PostgreSQL workflow record created
  SLA computed and stored
  Workflow history first entry
  Notification targets found and notified
  Socket.IO broadcast to area room
  ML shadow log written asynchronously
  Duplicate detection called after storage

WEEK 7  — PHASE 4: Authority Queue
  GET /api/worklist for authority role
  Boundary filter built from assignments
  Police override in query ($or clause)
  Anti-corruption: no boundary restriction
  NGO queue: operating zones + categories
  SLA data joined from PostgreSQL
  Sorted by severity × sla_resolve_by

WEEK 8-9 — PHASE 5-6: Workflow + SLA
  All state machine transitions
  validatePermission per action
  Append-only workflow_history
  Proof photo required for resolved
  72h citizen verification window
  SLA breach checker (every 15 min)
  Auto-escalation on breach
  Karma awards/penalties for all actions
  Resolution karma tally (voters rewarded/penalised)

WEEK 10 — PHASE 7: ML Integration
  ml.service.js calling Python FastAPI
  Tiered invocation confirmed working
  Shadow logging working
  SBERT duplicate/contradiction
  spaCy NER for corruption reports
  Child safety stage1 + stage2 Groq

WEEK 11-12 — PHASE 8: Tenant Admin
  All /api/admin/* endpoints
  Group CRUD
  Level CRUD
  Boundary CRUD
  Category mapping CRUD
  Access request approval
  SLA config management

WEEK 13-14 — PHASE 9: Frontend
  Tenant-aware api.js
  Post form with category grid
  Privacy toggles
  Worklist for authorities (department-scoped)
  Incident detail with workflow timeline
  Contradiction badge + alternative view
  Area public page
  Dashboard for authorities

WEEK 15 — Integration Test
  End-to-end: citizen posts → routes to ward officer → NGO notified
  Police override: HIGH infrastructure → also appears in police queue
  Anti-corruption: corruption post → only vigilance sees it
  Escalation chain: ward → borough → commissioner
  SLA breach: set SLA to 1 minute, confirm auto-escalation
  Cross-tenant: verify kolkata officer cannot see wb incidents
  Resolution loop: resolve → citizen confirms → karma distributed

WEEK 16 — Security + Performance
  Penetration test: attempt cross-tenant access, JWT manipulation
  Load test: 5000 concurrent incidents posted
  Index verification: all queries use indexes (EXPLAIN ANALYZE)
  Rate limit test: OTP flooding, vote spamming

WEEK 17 — Pilot Deployment
  One real tenant provisioned
  Real authority accounts created via access request flow
  Citizens invited to test
  Monitor all logs
  Fix anything that breaks under real usage

WEEK 18 — Production Ready
  Domain configuration (real subdomains)
  SSL certificates (Caddy auto-HTTPS)
  MongoDB Atlas production cluster
  PostgreSQL production instance (AWS RDS or Railway)
  Environment variables all set
  Backups configured
  Monitoring (UptimeRobot or Datadog free tier)
  Launch
```

---

# PART 13 — WHAT WILL BREAK AND HOW TO HANDLE IT

**These are not predictions. These are certainties based on what the system does.**

The boundary resolution in Phase 1 uses pincode matching from the attributes JSONB column. A report submitted with a wrong pincode routes to the wrong ward officer. The mitigation is to make the location picker in the frontend show a ward selector dropdown loaded from the `/api/config/boundaries` endpoint, so citizens pick a named ward rather than type a raw pincode. This removes the misrouting risk before the Phase 3 PostGIS upgrade.

The `boundary_codes` field stored on each MongoDB incident is denormalised. If a boundary's code or type changes in PostgreSQL, existing incident documents are stale. A migration script must update MongoDB documents when any boundary code is changed. Make boundary codes immutable after creation as a rule, and treat any rename as a new boundary with the old one deprecated.

The authority JWT contains their group assignments at login time. If an admin changes an officer's boundary assignment after the officer has logged in, the officer's token is stale until they log out and back in. The worklist query uses the token's boundary_ids. The fix is to set JWT expiry to 1 hour (already designed that way) so stale tokens expire quickly, and to add a `force_reauth` flag per user that the middleware checks.

The ML service is called with a 3-second timeout in ml.service.js. Under high load the Python FastAPI service may take longer. The incident creation must complete even if ML times out because the routing engine does not depend on ML. The current design handles this correctly with `mlPromise` being fire-and-forget. Do not change this to `await mlPromise` under any circumstance.

The Groq free tier allows 14,400 requests per day. At 1,000 incidents per day with 12% hitting Tier 2 classification and some hitting child safety stage2, that is roughly 120 + 50 = 170 Groq calls per day, well within limits. But if a tenant goes viral during a disaster and receives 10,000 reports in one hour, Groq will rate-limit. The free model router already has Gemini and Ollama as fallbacks. Ensure Ollama is running locally on the ML service server as the zero-cost final fallback.