"""
Child safety detection — multi-tier keyword scanning.
Tier 1: Fast keyword filter (always runs)
Tier 2: Optional LLM verification (Groq/Gemini, if API key available)
"""

import re
import os
import json
import logging

_log = logging.getLogger(__name__)

# ── TIER 1: Keyword patterns ─────────────────────────────────────────────────
# Split into urgency levels. Both English and Hindi/Hinglish.

CRITICAL_PATTERNS = [
    r"\bchild\s*(kidnap|abduct|traffick|sold|sell)\b",
    r"\b(missing|lost)\s*(child|kid|boy|girl|bacha|bachchi|ladka|ladki)\b",
    r"\bbacha\s*(gayab|missing|chori|utha)\b",
    r"\bchild\s*porn\b", r"\bcsam\b",
    r"\bpocso\b", r"\bpedophil\b",
    r"\bchild\s*(rape|sexual\s*abuse)\b",
    r"\bminor\s*(rape|abuse|assault)\b",
    r"\bbachche\s*ko\s*(utha|le\s*gaya|bhaga)\b",
]

HIGH_PATTERNS = [
    r"\bchild\s*(labour|labor|beg|work|exploit)\b",
    r"\bbacha\s*(kaam|mazdoor|bhik)\b",
    r"\bchild\s*(marr|bride|groom)\b",
    r"\bdomestic\s*(help|servant|maid)\s*under\s*(age|18|15|14|12)\b",
    r"\borphan\s*(exploit|abus)\b",
    r"\bchild\s*(beat|assault|injur)\b",
    r"\bschool\s*(abuse|violat)\b",
]

MEDIUM_PATTERNS = [
    r"\bchild\s*(neglect|abandon)\b",
    r"\bchild\s*not\s*(school|stud|attend)\b",
    r"\bstreet\s*child\b",
    r"\bhomeless\s*(child|kid|minor)\b",
    r"\bchild\s*(hungry|starv|malnutri)\b",
]

TIER_SCORES = {"CRITICAL": 0.97, "HIGH": 0.83, "MEDIUM": 0.55, "NONE": 0.0}


def fast_filter(text: str) -> dict:
    """
    Tier 1: Fast keyword-based child safety detection.
    Returns urgency tier and matched terms.
    """
    if not text:
        return {"triggered": False, "tier": "NONE", "score": 0.0, "matched_terms": []}

    text_lower = text.lower()
    matched = []

    for pattern in CRITICAL_PATTERNS:
        if re.search(pattern, text_lower):
            matched.append(("CRITICAL", pattern))

    for pattern in HIGH_PATTERNS:
        if re.search(pattern, text_lower):
            matched.append(("HIGH", pattern))

    for pattern in MEDIUM_PATTERNS:
        if re.search(pattern, text_lower):
            matched.append(("MEDIUM", pattern))

    if not matched:
        return {"triggered": False, "tier": "NONE", "score": 0.0, "matched_terms": []}

    # Highest tier among matches wins
    tiers = [m[0] for m in matched]
    if "CRITICAL" in tiers:
        tier = "CRITICAL"
    elif "HIGH" in tiers:
        tier = "HIGH"
    else:
        tier = "MEDIUM"

    return {
        "triggered": True,
        "tier": tier,
        "score": TIER_SCORES[tier],
        "matched_terms": [m[1] for m in matched[:5]],
        "recommended_responders": ["Childline 1098"] if tier in ("CRITICAL", "HIGH") else [],
    }


def stage2_deep_nlp(text: str) -> dict:
    """
    Tier 2: Calls Groq (free) then Gemini (free fallback).
    Returns neutral result if no API key is set.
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
        f"Report: {text[:500]}"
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
    if tier not in TIER_SCORES:
        tier = "NONE"
    score = max(0.0, min(1.0, float(result.get("score", TIER_SCORES[tier]))))
    return {"score": score, "tier": tier, "reason": result.get("reason", "")}


def score_child_safety(text: str) -> dict:
    """
    Combined child safety scoring.
    Stage1 keyword results can never be downgraded by Stage2.
    """
    stage1 = fast_filter(text)
    s1_score = stage1["score"]

    # Only call Stage2 if Stage1 found something (saves API calls)
    if stage1["triggered"]:
        stage2 = stage2_deep_nlp(text)
        s2_score = stage2.get("score", 0.0)

        if s1_score >= 0.97:
            # CRITICAL from stage1 — stage2 cannot downgrade
            final_score = 0.97
            final_tier = "CRITICAL"
        else:
            # Blend but never drop below stage1
            blended = 0.4 * s1_score + 0.6 * s2_score
            final_score = max(s1_score, blended)
            final_tier = "CRITICAL" if final_score >= 0.97 else "HIGH" if final_score >= 0.83 else "MEDIUM"
    else:
        final_score = 0.0
        final_tier = "NONE"

    return {
        "triggered": stage1["triggered"],
        "tier": final_tier,
        "score": round(final_score, 3),
        "matched_terms": stage1.get("matched_terms", []),
        "recommended_responders": stage1.get("recommended_responders", []),
    }
