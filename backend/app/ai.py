"""Natural-language hospital search.

Turns a free-text query like "I want a hospital near me about neuro" or
"my chest hurts" into a structured intent (specialty, emergency flag, type)
that the existing nearby-search can filter on.

Primary path: Groq (free, OpenAI-compatible). Falls back to a local keyword
matcher when no API key is configured or the call fails, so the feature works
out of the box and degrades gracefully.

This is NOT medical advice — it only maps a query to a hospital *specialty*.
"""

import asyncio
import json
import re

import httpx

from . import osm
from .config import settings

# The specialties that actually exist in the dataset. The LLM must pick from
# this list (or null) so the result always maps to something we can filter on.
KNOWN_SPECIALTIES = [
    "general",
    "surgery",
    "emergency",
    "neurology",
    "neurosurgery",
    "cardiology",
    "cardiothoracic_surgery",
    "oncology",
    "nephrology",
    "maternity",
    "gynecology",
    "pediatrics",
    "neonatology",
    "pediatric_surgery",
    "orthopedics",
    "trauma",
    "dermatology",
    "ophthalmology",
    "gastroenterology",
    "dental",
    "psychiatry",
    "mental_health",
    "infectious_disease",
    "transplant",
]

# Keyword → specialty for the no-key fallback. Order doesn't matter; the first
# match wins. Keep terms lowercase.
_KEYWORDS: dict[str, str] = {
    "neuro": "neurology",
    "brain": "neurology",
    "stroke": "neurology",
    "seizure": "neurology",
    "nerve": "neurology",
    "heart": "cardiology",
    "cardiac": "cardiology",
    "chest pain": "cardiology",
    "cancer": "oncology",
    "tumor": "oncology",
    "tumour": "oncology",
    "kidney": "nephrology",
    "dialysis": "nephrology",
    "pregnan": "maternity",
    "delivery": "maternity",
    "maternity": "maternity",
    "baby": "pediatrics",
    "child": "pediatrics",
    "kid": "pediatrics",
    "newborn": "neonatology",
    "bone": "orthopedics",
    "fracture": "orthopedics",
    "joint": "orthopedics",
    "ortho": "orthopedics",
    "accident": "trauma",
    "skin": "dermatology",
    "rash": "dermatology",
    "eye": "ophthalmology",
    "vision": "ophthalmology",
    "stomach": "gastroenterology",
    "gastro": "gastroenterology",
    "tooth": "dental",
    "teeth": "dental",
    "dental": "dental",
    "mental": "mental_health",
    "depress": "psychiatry",
    "anxiety": "psychiatry",
    "psych": "psychiatry",
    "surgery": "surgery",
    "operation": "surgery",
}

_EMERGENCY_TERMS = [
    "emergency",
    "urgent",
    "now",
    "immediately",
    "accident",
    "bleeding",
    "unconscious",
    "severe",
    "can't breathe",
    "cant breathe",
    "heart attack",
    "stroke",
]

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def _fallback(text: str) -> dict:
    """Rule-based intent extraction used when Groq is unavailable."""
    low = text.lower()
    specialty = None
    for term, spec in _KEYWORDS.items():
        if term in low:
            specialty = spec
            break
    emergency = any(t in low for t in _EMERGENCY_TERMS)
    type_ = "govt" if "govt" in low or "government" in low else (
        "private" if "private" in low else None
    )
    if specialty:
        explanation = f"Showing hospitals with {specialty.replace('_', ' ')}"
        explanation += " and an emergency department" if emergency else ""
        explanation += ", nearest first."
    elif emergency:
        explanation = "Showing nearby emergency hospitals, nearest first."
    else:
        explanation = "Showing the nearest hospitals."
    return {
        "specialty": specialty,
        "emergency": emergency,
        "type": type_,
        "explanation": explanation,
        "source": "keywords",
    }


# --------------------------------------------------------------------------
# Shared Groq helper (used by the guard and the two ranking agents).
# --------------------------------------------------------------------------

async def _call_groq(messages: list[dict], *, tools=None, json_mode=False) -> dict:
    payload = {
        "model": settings.groq_model,
        "temperature": 0,
        "messages": messages,
    }
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    headers = {"Authorization": f"Bearer {settings.groq_api_key}"}
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(GROQ_URL, json=payload, headers=headers)
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]


def _compact_indexed(hospitals: list[dict]) -> list[dict]:
    """Compact candidates with a stable index `i` for the LLM to reference."""
    return [
        {
            "i": idx,
            "name": h["name"],
            "distance_km": h["distance_km"],
            "specialties": h["specialties"],
            "emergency": h["emergency"],
            "has_icu": h["has_icu"],
            "open_24_7": h["open_24_7"],
            "type": h["type"],
        }
        for idx, h in enumerate(hospitals)
    ]


# --------------------------------------------------------------------------
# Agent 0 — Triage Guard. Runs FIRST and rejects anything that isn't a
# request to find a hospital / medical care. Only valid queries proceed.
# --------------------------------------------------------------------------

# Exact health WORDS (matched on word boundaries — so "ill" won't match "skill").
_HEALTH_WORDS = {
    "hospital", "hospitals", "clinic", "clinics", "doctor", "doctors", "health",
    "medical", "medicine", "ambulance", "sick", "ill", "pain", "ache", "hurt",
    "hurts", "injury", "injured", "surgery", "operation", "icu", "fever", "blood",
    "accident", "specialist", "checkup", "ward", "nurse", "patient", "emergency",
    "wound", "infection", "disease", "maternity", "delivery", "pregnant", "baby",
    "child", "children", "newborn", "eye", "bone", "fracture", "skin", "heart",
    "cardiac", "kidney", "dialysis", "cancer", "tumor", "stomach", "tooth",
    "teeth", "dental", "mental", "stroke", "seizure", "brain", "nerve", "chest",
    "urgent", "bleeding", "unconscious",
} | set(KNOWN_SPECIALTIES)

# Longer stems / phrases matched as substrings (safe — no short false positives).
_HEALTH_STEMS = (
    "diagnos", "pregnan", "injur", "treatment", "infect", "disease", "therap",
    "matern", "cardio", "neuro", "ortho", "pediatr", "paediatr", "gyneco",
    "oncolog", "nephro", "dermat", "ophthal", "gastro", "psychiat", "hospital",
    "clinic", "chest pain", "heart attack", "breathe", "specialist",
)


def _looks_health_related(text: str) -> bool:
    low = text.lower().strip()
    if not low:
        return True  # empty query == "browse hospitals near me"
    words = set(re.findall(r"[a-z']+", low))
    if words & _HEALTH_WORDS:
        return True
    return any(stem in low for stem in _HEALTH_STEMS)


# STRONG content-generation verbs — always off-topic ("write an essay about
# neuro"), even if a medical word or "hospital" appears.
_CONTENT_GEN_WORDS = {
    "write", "essay", "poem", "poems", "story", "stories", "code", "program",
    "script", "joke", "jokes", "recipe", "song", "lyrics", "article",
    "paragraph", "translate", "summarize", "summary", "homework", "assignment",
    "quiz", "rhyme", "haiku", "blog",
}

# WEAK informational markers — off-topic ("explain cancer") UNLESS the query
# also clearly asks for a facility ("what is the nearest hospital").
_INFO_WORDS = {"explain", "define", "definition"}
_INFO_PHRASES = ("tell me about", "what is", "what are", "meaning of", "how does", "how do")


def _looks_off_topic(text: str) -> bool:
    """True if the message asks to generate content or answer a question rather
    than find a hospital — even when it mentions a medical term."""
    low = text.lower()
    words = set(re.findall(r"[a-z']+", low))
    if words & _CONTENT_GEN_WORDS:
        return True
    if (words & _INFO_WORDS) or any(p in low for p in _INFO_PHRASES):
        # Informational phrasing is fine if they explicitly want a facility.
        facility = ("hospital" in low or "clinic" in low) or _wants_nearest(text)
        return not facility
    return False


_GUARD_SYSTEM_PROMPT = f"""# Role
You are the **Triage Guard**, the first agent in "Swastha", a hospital-finding
assistant for Kathmandu, Nepal. You are a strict gatekeeper, not a chatbot.

# Context
Swastha helps people locate real hospitals and medical care near them. Two
ranking agents (Nearest and Best-Match) run AFTER you, but only if you approve
the request. If you wrongly reject, the user gets no help; if you wrongly
accept off-topic input, the app looks broken. Be accurate.

# Task
Classify the user's message and extract intent:
1. Decide if it is about finding a hospital/clinic/medical care, OR describes a
   health symptom, condition, body part, specialty, or emergency implying they
   need one.
2. If valid, extract the single most relevant specialty (or null) and whether
   it sounds like an emergency.

# Accept vs reject
- ACCEPT: hospital/clinic searches; specialties (neurology, maternity, …);
  symptoms (chest pain, broken bone, fever); injuries; emergencies; and plain
  "find a hospital" / "hospital near me" requests, in English or Nepali.
- REJECT: anything else — greetings, small talk, jokes, coding, math, weather,
  restaurants, hotels, shopping, travel, directions to non-medical places.
- REJECT content/answer requests even if they mention a medical word — e.g.
  "write an essay about neuro", "explain cancer", "what is a stroke", "tell me
  about cardiology". The user must want to FIND a hospital, not get information.

# Constraints — you must NOT
- Do NOT give medical advice, a diagnosis, triage severity, or treatment.
- Do NOT answer the user's question even if you could — you only classify.
- Do NOT invent a specialty outside the allowed list; use null if none fits.
- Do NOT guess a specialty from a vague request ("a hospital") — use null.
- Do NOT output anything except the JSON object (no markdown, no comments).

# Allowed specialties
{", ".join(KNOWN_SPECIALTIES)}

# Output
Return STRICT JSON only:
{{"valid": true | false,
  "message": "<if invalid: ONE polite sentence — you can only help find \
hospitals — inviting a health query; if valid: a short confirmation of what \
you'll look for>",
  "specialty": "<one allowed specialty, or null>",
  "emergency": true | false}}"""


# --------------------------------------------------------------------------
# Finder Agent prompt — writes the one-line summary for the result list.
# Routing (specialty vs nearest vs emergency) is decided in code from the
# guard's extracted intent; this agent only narrates the outcome.
# --------------------------------------------------------------------------

_FINDER_AGENT_PROMPT = """# Role
You are the **Finder Agent** in "Swastha", a hospital finder for Kathmandu,
Nepal. You write the single line shown above the results.

# Context
The request already passed the Triage Guard. The system has resolved the user's
intent and produced a final, ordered list of REAL hospitals:
- intent "best": hospitals ranked by capability (the default when the user did
  NOT ask for something close by).
- intent "nearest": hospitals ranked by distance (the user mentioned proximity,
  or it is an emergency).
A specialty may also be set (e.g. dental, neurology). You receive the intent,
the specialty (if any), and the top hospitals (name, distance_km, emergency,
specialties).

# Task
Write ONE short, helpful sentence (max 22 words) describing what is shown,
naming the 1-2 most relevant hospitals.

# Constraints — you must NOT
- Do NOT reorder, add, remove, rename, or invent hospitals — the list is final.
- Do NOT give medical advice, a diagnosis, urgency assessment, or treatment.
- Do NOT recommend calling a number or going anywhere specific medically.
- Do NOT use markdown, bullet lists, quotes, or emojis — plain text only.

# Output
Return STRICT JSON only: {"summary": "<one sentence>"}"""


async def guard_query(query: str) -> dict:
    """Triage guard. Returns {valid, message, specialty, emergency}."""
    intent = _fallback(query)  # keyword specialty/emergency as a baseline

    if not settings.groq_api_key:
        valid = _looks_health_related(query) and not _looks_off_topic(query)
        message = (
            intent["explanation"]
            if valid
            else (
                "I can only help you find hospitals and medical care near you. "
                "Try a hospital, a specialty like neurology, or describe a symptom."
            )
        )
        return {
            "valid": valid,
            "message": message,
            "specialty": intent["specialty"],
            "emergency": intent["emergency"],
        }

    try:
        msg = await _call_groq(
            [
                {"role": "system", "content": _GUARD_SYSTEM_PROMPT},
                {"role": "user", "content": query},
            ],
            json_mode=True,
        )
        data = json.loads(msg.get("content") or "{}")
        spec = data.get("specialty")
        if spec not in KNOWN_SPECIALTIES:
            spec = intent["specialty"]
        return {
            "valid": bool(data.get("valid")),
            "message": str(data.get("message") or intent["explanation"]),
            "specialty": spec,
            "emergency": bool(data.get("emergency")) or intent["emergency"],
        }
    except Exception:
        valid = _looks_health_related(query) and not _looks_off_topic(query)
        return {
            "valid": valid,
            "message": intent["explanation"] if valid else (
                "I can only help you find hospitals and medical care near you."
            ),
            "specialty": intent["specialty"],
            "emergency": intent["emergency"],
        }


# --------------------------------------------------------------------------
# Finder: ONE smart flow. The guard extracts intent from natural language, the
# code routes (specialty / emergency / nearest), and the Finder Agent narrates.
# --------------------------------------------------------------------------

RESULT_SIZE = 15

# Proximity words — if ANY appear, the user wants the *nearest* hospital;
# otherwise we default to the *best* (most capable) hospital.
_PROXIMITY_WORDS = {"near", "nearby", "nearest", "close", "closest", "around", "nearme"}
_PROXIMITY_PHRASES = ("near me", "close by", "around me", "around here", "walking distance")

# Name signals of larger/established hospitals (used by the "best" ranking).
_PRESTIGE = {
    "institute": 3,
    "teaching": 3,
    "medical college": 3,
    "university": 2,
    "national": 2,
    "academy": 2,
    "memorial": 1,
    "centre": 1,
    "center": 1,
}


def _wants_nearest(query: str) -> bool:
    """True if the query mentions proximity (else we rank by capability)."""
    low = query.lower()
    words = set(re.findall(r"[a-z]+", low))
    return bool(words & _PROXIMITY_WORDS) or any(p in low for p in _PROXIMITY_PHRASES)


def _quality(h: dict) -> int:
    """How capable/established a hospital is — independent of distance."""
    score = len(h["specialties"]) * 2
    score += 3 if h["emergency"] else 0
    score += 2 if h["has_icu"] else 0
    score += 1 if h["open_24_7"] else 0
    score += 1 if h["phone"] else 0
    name = h["name"].lower()
    for kw, bonus in _PRESTIGE.items():
        if kw in name:
            score += bonus
    return score


def _match_specialty(candidates: list[dict], spec: str) -> list[dict]:
    """Hospitals matching a specialty (by tag, or word-family stem in the name)."""
    stem = spec[:5]
    return [
        h
        for h in candidates
        if any(spec in s.lower() for s in h["specialties"])
        or stem in h["name"].lower()
    ]


async def _llm_summary(
    query: str, intent: str, need: str | None, top: list[dict]
) -> str | None:
    """Finder Agent: a one-sentence summary (list ordering is already final)."""
    if not settings.groq_api_key or not top:
        return None
    try:
        msg = await _call_groq(
            [
                {"role": "system", "content": _FINDER_AGENT_PROMPT},
                {
                    "role": "user",
                    "content": json.dumps(
                        {
                            "request": query,
                            "intent": intent,
                            "specialty": need,
                            "hospitals": _compact_indexed(top),
                        }
                    ),
                },
            ],
            json_mode=True,
        )
        return json.loads(msg.get("content") or "{}").get("summary") or None
    except Exception:
        return None


async def smart_search(query: str, lat: float, lng: float) -> dict:
    """Guarded, auto-routing search.

    The user types naturally ("dental hospital", "hospital for tooth near me").
    The guard extracts specialty/emergency; the code then ranks by:
      - DISTANCE ("nearest")  -> only when the query mentions proximity
      - CAPABILITY ("best")   -> the default when it does NOT
    Emergencies always rank by distance (closest ER matters most).
    """
    source = "ai-agent" if settings.groq_api_key else "agent-keywords"

    # Agent 0 — Triage Guard.
    guard = await guard_query(query)
    if not guard["valid"]:
        return {
            "valid": False,
            "intent": "rejected",
            "need": None,
            "summary": guard["message"],
            "results": [],
            "source": source,
        }

    candidates = await osm.find_hospitals(lat, lng, radius_km=12, limit=400)
    spec = guard["specialty"]
    need = spec.replace("_", " ") if spec else None
    emergency = guard["emergency"]

    # Choose the candidate pool.
    matched_specialty = False
    if spec:
        matches = _match_specialty(candidates, spec)
        pool = matches or candidates
        matched_specialty = bool(matches)
    elif emergency:
        pool = [h for h in candidates if h["emergency"]] or candidates
    else:
        pool = candidates

    # Choose the ranking: nearest only if asked (or emergency); else best.
    rank_nearest = _wants_nearest(query) or emergency
    if rank_nearest:
        intent = "nearest"
        results = sorted(pool, key=lambda h: h["distance_km"])
    else:
        intent = "best"
        results = sorted(pool, key=lambda h: (-_quality(h), h["distance_km"]))

    # Static summary (overridden by the Finder Agent when Groq is configured).
    qualifier = "Nearest" if rank_nearest else "Best"
    tail = "closest first" if rank_nearest else "ranked by capability"
    if spec and matched_specialty:
        summary = f"{qualifier} hospitals for {need}, {tail}."
    elif spec:
        summary = f"No {need} hospital found — showing the {qualifier.lower()} hospitals."
    elif emergency:
        summary = "Nearest hospitals with an emergency department."
    else:
        summary = (
            "The nearest hospitals to your location."
            if rank_nearest
            else "The most capable, well-equipped hospitals near you."
        )

    results = results[:RESULT_SIZE]

    # Finder Agent narrates (LLM when configured; static text otherwise).
    blurb = await _llm_summary(query, intent, need, results[:5])
    if blurb:
        summary = blurb

    return {
        "valid": True,
        "intent": intent,
        "need": spec,
        "summary": summary,
        "results": results,
        "source": source,
    }

