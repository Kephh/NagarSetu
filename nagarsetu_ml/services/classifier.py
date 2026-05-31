"""
Category classifier — keyword-based with confidence scoring.
No heavy ML models. Fast, deterministic, works offline.
"""

import re
from typing import Optional

# ── KEYWORD RULES ──────────────────────────────────────────────────────────────
# Each category has primary keywords (strong signal) and secondary (supporting).
# Both English and Hindi/Hinglish keywords included.

CATEGORY_RULES = {
    "infrastructure": {
        "primary": [
            r"\bpothole\b", r"\broad\s*(damage|cave|crack|broken)", r"\bstreetlight\b",
            r"\bbridge\b", r"\bdrain\b", r"\bsewer\b", r"\bfootpath\b", r"\bsidewalk\b",
            r"\bpavement\b", r"\bmanhole\b", r"\bpipeline\b", r"\bwater\s*pipe\b",
            r"\belectric\s*pole\b", r"\bpower\s*line\b", r"\bgaddha\b", r"\bsadak\b",
            r"\bbijli\b", r"\bnala\b",
        ],
        "secondary": [
            r"\bcrack\b", r"\bbroken\b", r"\bdamage\b", r"\bcollaps\b", r"\bflooding\b",
            r"\belectricity\b", r"\bwater\s*supply\b", r"\bconstruction\b",
        ],
        "min_severity": "low",
    },
    "disaster": {
        "primary": [
            r"\bflood\b", r"\bearthquake\b", r"\bcyclone\b", r"\blandslide\b",
            r"\bstorm\b", r"\btsunami\b", r"\bfire\b", r"\bbuilding\s*collaps\b",
            r"\bwall\s*collaps\b", r"\bbaadh\b", r"\btufaan\b",
        ],
        "secondary": [
            r"\brescue\b", r"\bevacuat\b", r"\btrapped\b", r"\bdestroyed\b",
            r"\bsubmerged\b", r"\bmarooned\b",
        ],
        "min_severity": "high",
    },
    "corruption": {
        "primary": [
            r"\bbrib\b", r"\brishwat\b", r"\bcorrupt\b", r"\bghoos\b",
            r"\bscam\b", r"\bembezzl\b", r"\bkickback\b", r"\bfraud\s*by\s*(offic|govern)",
            r"\billegal\s*(money|payment|gratif)", r"\bunder\s*the\s*table\b",
        ],
        "secondary": [
            r"\bgovernment\s*offic\b", r"\bpublic\s*servant\b", r"\btender\b",
            r"\bcontract\b", r"\bfavourit\b", r"\bnepotis\b",
        ],
        "min_severity": "high",
    },
    "environment": {
        "primary": [
            r"\bgarbage\b", r"\bkachra\b", r"\bwaste\s*dump\b", r"\bpollut\b",
            r"\billegal\s*dump\b", r"\bopen\s*defec\b", r"\bsewage\b",
            r"\bair\s*quality\b", r"\btoxic\b", r"\bchemical\s*leak\b",
        ],
        "secondary": [
            r"\bstink\b", r"\bsmell\b", r"\bdirty\b", r"\bunhygien\b",
            r"\bmosquito\b", r"\bstray\s*(dog|animal)\b",
        ],
        "min_severity": "low",
    },
    "health_food": {
        "primary": [
            r"\bfood\s*poison\b", r"\bcontaminat\b", r"\bexpired\s*(food|medicine)\b",
            r"\bfake\s*(medicine|drug)\b", r"\badulterat\b", r"\brotten\s*food\b",
            r"\bdisease\s*outbreak\b", r"\bdengue\b", r"\bmalaria\b",
        ],
        "secondary": [
            r"\bhospital\b", r"\bclinic\b", r"\bdoctor\b", r"\bmedic\b",
            r"\bfood\s*stall\b", r"\brestaurant\b", r"\bvend\b",
        ],
        "min_severity": "medium",
    },
    "child_safety": {
        "primary": [
            r"\bchild\s*(labour|labor|abus|traffick|exploit|kidnap|missing)\b",
            r"\bminor\b", r"\bbacha\b", r"\bbachchi\b",
            r"\bchildline\b", r"\b1098\b", r"\bpocso\b",
            r"\bchild\s*beg\b", r"\bchild\s*marr\b",
        ],
        "secondary": [
            r"\bschool\b", r"\borphan\b", r"\byoung\b", r"\bteen\b",
            r"\bunder\s*age\b", r"\bchild\b",
        ],
        "min_severity": "high",
    },
    "women_safety": {
        "primary": [
            r"\bharassment\b", r"\beve\s*teas\b", r"\bstalking\b",
            r"\bdomestic\s*violen\b", r"\bdowry\b", r"\bsexual\s*assault\b",
            r"\bmolest\b", r"\brape\b", r"\bwomen\s*safe\b",
        ],
        "secondary": [
            r"\bwom[ae]n\b", r"\bgirl\b", r"\blady\b", r"\bfemale\b",
            r"\bthreat\b", r"\bfollow\b",
        ],
        "min_severity": "high",
    },
    "crime_safety": {
        "primary": [
            r"\btheft\b", r"\brobb\b", r"\bburg\b", r"\bmurder\b", r"\bassault\b",
            r"\bstab\b", r"\bshoot\b", r"\bkidnap\b", r"\bdrug\s*(deal|traf)\b",
            r"\bextort\b", r"\bgang\b", r"\bchori\b", r"\bloot\b",
        ],
        "secondary": [
            r"\bpolice\b", r"\bfir\b", r"\bcrime\b", r"\bcriminal\b",
            r"\bviolence\b", r"\bweapon\b", r"\bknife\b", r"\bgun\b",
        ],
        "min_severity": "high",
    },
    "consumer_fraud": {
        "primary": [
            r"\bovercharg\b", r"\bblack\s*market\b", r"\bhoarding\b",
            r"\bfake\s*product\b", r"\bcounterfeit\b", r"\bdecepti\b",
            r"\bconsumer\s*fraud\b", r"\billegal\s*pric\b",
        ],
        "secondary": [
            r"\bshop\b", r"\bmarket\b", r"\bprice\b", r"\bsell\b",
            r"\brefund\b", r"\bcomplaint\b",
        ],
        "min_severity": "medium",
    },
    "medical_emergency": {
        "primary": [
            r"\bambulance\b", r"\bheart\s*attack\b", r"\bstroke\b",
            r"\bbleeding\s*(heav|profus)\b", r"\bunconscious\b",
            r"\baccident\b", r"\binjur\b", r"\bemergency\s*medical\b",
        ],
        "secondary": [
            r"\bhospital\b", r"\bdoctor\b", r"\b108\b", r"\b102\b",
        ],
        "min_severity": "critical",
    },
    "fire_hazard": {
        "primary": [
            r"\bfire\b", r"\bblaze\b", r"\barson\b", r"\bburning\b",
            r"\bgas\s*leak\b", r"\bexplosion\b", r"\bsmoke\b",
            r"\baag\b", r"\bjal\s*raha\b",
        ],
        "secondary": [
            r"\bfire\s*brigade\b", r"\b101\b", r"\bextinguish\b",
        ],
        "min_severity": "critical",
    },
}


def classify_category(text: str, user_category: Optional[str] = None) -> dict:
    """
    Classify incident text into a category.
    If user already specified a category, validate it but allow override if text strongly suggests another.
    """
    if not text:
        return {
            "category": user_category or "other",
            "confidence": 0.5 if user_category else 0.0,
            "method": "user_provided" if user_category else "no_text",
        }

    text_lower = text.lower()
    scores = {}

    for cat, rules in CATEGORY_RULES.items():
        primary_hits = sum(1 for p in rules["primary"] if re.search(p, text_lower))
        secondary_hits = sum(1 for s in rules["secondary"] if re.search(s, text_lower))
        # Primary keywords get 3x weight
        score = primary_hits * 3 + secondary_hits
        if score > 0:
            scores[cat] = score

    if not scores:
        return {
            "category": user_category or "other",
            "confidence": 0.6 if user_category else 0.1,
            "method": "user_provided" if user_category else "no_match",
        }

    best_cat = max(scores, key=scores.get)
    best_score = scores[best_cat]
    total_score = sum(scores.values())
    confidence = round(min(0.95, best_score / max(total_score, 1) * 0.8 + 0.15), 3)

    # If user provided a category and it scored well, trust user
    if user_category and user_category in scores:
        user_score = scores[user_category]
        if user_score >= best_score * 0.6:
            return {
                "category": user_category,
                "confidence": round(min(0.95, confidence + 0.1), 3),
                "method": "user_confirmed",
                "ml_suggestion": best_cat if best_cat != user_category else None,
            }

    return {
        "category": best_cat,
        "confidence": confidence,
        "method": "keyword_classifier",
        "all_scores": {k: v for k, v in sorted(scores.items(), key=lambda x: -x[1])[:3]},
    }


def estimate_severity(text: str, category: str) -> dict:
    """
    Estimate severity from text content.
    Uses urgency keywords and category-specific severity floors.
    """
    text_lower = text.lower() if text else ""

    critical_patterns = [
        r"\bdying\b", r"\bdead\b", r"\blife\s*threat\b", r"\bimmediate\b",
        r"\bsomeone\s*hurt\b", r"\btrap\b", r"\bcollaps\b", r"\bbleed\b",
        r"\bunconscious\b", r"\bemergency\b", r"\b(help|bachao)\b",
        r"\bkidnap\b", r"\babduct\b", r"\bexplosion\b",
    ]
    high_patterns = [
        r"\bdanger\b", r"\brisk\b", r"\bserious\b", r"\bbig\b",
        r"\bmajor\b", r"\baccident\b", r"\binjur\b", r"\bviolence\b",
        r"\bfire\b", r"\bflood\b", r"\bcritical\b",
    ]
    medium_patterns = [
        r"\bproblem\b", r"\bissue\b", r"\bconcern\b", r"\bdamage\b",
        r"\bbroken\b", r"\bneed\s*fix\b", r"\bpending\b",
    ]

    critical_hits = sum(1 for p in critical_patterns if re.search(p, text_lower))
    high_hits = sum(1 for p in high_patterns if re.search(p, text_lower))
    medium_hits = sum(1 for p in medium_patterns if re.search(p, text_lower))

    if critical_hits >= 2:
        severity = "critical"
    elif critical_hits >= 1 or high_hits >= 3:
        severity = "high"
    elif high_hits >= 1 or medium_hits >= 2:
        severity = "medium"
    else:
        severity = "low"

    # Apply category floor
    floor = CATEGORY_RULES.get(category, {}).get("min_severity", "low")
    severity_order = {"low": 0, "medium": 1, "high": 2, "critical": 3}
    if severity_order.get(floor, 0) > severity_order.get(severity, 0):
        severity = floor

    return {
        "severity": severity,
        "signals": {
            "critical_keywords": critical_hits,
            "high_keywords": high_hits,
            "medium_keywords": medium_hits,
        },
    }
