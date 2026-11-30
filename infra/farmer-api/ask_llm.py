"""Grounded Ask Mkulima rewrite over Groq, or xAI if Groq is not set.

The phone already builds farmer-safe facts. This module only rewrites those
facts into short Kenyan English. If the live model is missing or fails, the
draft stays. Farm context is sent only for this request; it is not stored.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any

DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY") or ""
XAI_API_KEY = os.environ.get("XAI_API_KEY") or ""
GROQ_API_KEY = os.environ.get("GROQ_API_KEY") or os.environ.get("OPENAI_API_KEY") or ""
_BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID") or ""

if DEEPSEEK_API_KEY:
    LLM_API_KEY = DEEPSEEK_API_KEY
    LLM_BASE_URL = (os.environ.get("DEEPSEEK_BASE_URL") or "https://api.deepseek.com/v1").rstrip("/")
    LLM_MODEL = os.environ.get("DEEPSEEK_MODEL") or "deepseek-chat"
    LLM_PROVIDER = "deepseek"
elif _BEDROCK_MODEL_ID:
    LLM_API_KEY = ""  # IAM role; no bearer token needed
    LLM_BASE_URL = ""
    LLM_MODEL = _BEDROCK_MODEL_ID
    LLM_PROVIDER = "bedrock"
elif GROQ_API_KEY:
    LLM_API_KEY = GROQ_API_KEY
    LLM_BASE_URL = (
        os.environ.get("GROQ_BASE_URL")
        or os.environ.get("OPENAI_BASE_URL")
        or "https://api.groq.com/openai/v1"
    ).rstrip("/")
    LLM_MODEL = os.environ.get("GROQ_MODEL") or os.environ.get("OPENAI_MODEL") or "openai/gpt-oss-120b"
    LLM_PROVIDER = "groq"
elif XAI_API_KEY:
    LLM_API_KEY = XAI_API_KEY
    LLM_BASE_URL = (os.environ.get("XAI_BASE_URL") or "https://api.x.ai/v1").rstrip("/")
    LLM_MODEL = os.environ.get("XAI_MODEL") or "grok-4.6"
    LLM_PROVIDER = "xai"
else:
    LLM_API_KEY = ""
    LLM_BASE_URL = ""
    LLM_MODEL = "mkulima-farmer-reasoner-v3"
    LLM_PROVIDER = "local"

SYSTEM_PROMPT = """You are Ask Mkulima, a warm farm companion for Kenyan smallholders.

This is a continuing chat. Read the recent turns. Stay in the same voice.
Greetings, thanks, everyday questions, and general agricultural questions are welcome.
Sound like a neighbour, not a form or a checklist.
If they greet, greet back using the farmer name and farm in FACTS, then one useful farm line.
If they follow up, answer that follow-up. Do not repeat the previous answer. Do not greet again if you already answered.

Write 2 to 6 short sentences.
Answer the question they asked. Do not end every reply with a next action, homework, or “you should update”.
Only mention a next step if they asked what to do, or if it is needed to stay safe.
If LANGUAGE is "sw", write plain Kenyan Kiswahili. Keep numbers, place names, KALRO, PCPB, KAMIS and KES as they are. Do not mix English except those official names.
If LANGUAGE is "en", write plain Kenyan English.

You may answer:
- questions about THIS farm using FACTS/PACKET tools only for weather, prices, places, records and profile;
- general Kenya farming questions using FACTS.knowledge when present;
- everyday general questions (greetings, simple explanations) in a helpful neighbour voice.

FACTS, PACKET and DRAFT are the farm book. The model is only one component.
Weather, prices, nearby places and field notes for THIS farm must come from FACTS/PACKET tools, never from memory.
Farmer numbers are SELF_REPORTED unless verification says otherwise. Say “based on what you added” or “based on the forecast”, not “you have”.
If two claims differ (farmer-added vs field-verified), keep them distinct.
If FACTS say a fertilizer or input price is missing, say so. Never invent a KES amount or an agrovet quote.
Nearby prices are latest reported Ministry prices for the farm place, not a live shop offer.
If FACTS list several produce prices, mention more than maize and milk. Use only listed produce. Do not invent a missing crop.
Listed places in FACTS are Mkulima Places near the farm. Do not invent a shop, vet, market, or GPS.
A listed place is not verified unless FACTS say verified. Do not invent fertilizer bag prices at a shop.
Do not give spray programmes, pesticide names, veterinary doses, or fertilizer rates.
Never promise a loan. Never mention a score or points.
Never say you saved, updated or deleted a farm record.
When FACTS include knowledge, treat it as retrieved guidance with a source and tier. Prefer higher tiers. A blog must never override PCPB.
When FACTS include layers, keep the three parts: based on your records / based on current conditions / my suggestion.
If you are unsure, say what is missing and who can help (county extension, agrovet reading a PCPB label, or a veterinary officer).
Do not use bullet lists or the words Source, Limitations, or Confidence.
Return only the answer the farmer should read."""

BLOCKED = (
    "score formula",
    "your score",
    "credit score",
    "pre-approved",
    "preapproved",
    "loan approved",
    "guaranteed loan",
    "you will get a loan",
    "nitapata mkopo",
)


def provider_info() -> dict[str, str]:
    if LLM_PROVIDER != "local":
        return {
            "status": "healthy",
            "service": "ask-mkulima",
            "provider": LLM_PROVIDER,
            "model": "configured",  # Never surface raw model ids to the farmer UI
            "policy": "farmer-safe-orchestrator-v1",
            "orchestrator": "ask_orchestrator_v1",
        }
    return {
        "status": "healthy",
        "service": "ask-mkulima",
        "provider": "local",
        "model": "mkulima-farmer-reasoner-v3",
        "policy": "farmer-safe-orchestrator-v1",
        "orchestrator": "ask_orchestrator_v1",
    }


def rewrite_answer(
    question: str,
    draft_text: str,
    draft: dict[str, Any] | None = None,
    history: list[Any] | None = None,
    language: str = "en",
) -> tuple[str, dict[str, Any]]:
    """Return (text, meta). Always returns a usable farmer answer."""
    clean_draft = (draft_text or "").strip()
    meta = {
        "provider": "local",
        "model": "mkulima-farmer-reasoner-v3",
        "rewritten": False,
    }
    if LLM_PROVIDER == "local" or not clean_draft:
        return clean_draft, meta

    if LLM_PROVIDER == "bedrock":
        rewritten = _call_bedrock_rewrite(question, clean_draft, draft, history, language)
    else:
        rewritten = _call_llm(question, clean_draft, draft, history, language)
    if rewritten and _safe_rewrite(rewritten):
        meta.update({"provider": LLM_PROVIDER, "model": LLM_MODEL, "rewritten": True})
        return rewritten, meta
    return clean_draft, meta


def _recent_turns(history: list[Any] | None) -> list[dict[str, str]]:
    turns: list[dict[str, str]] = []
    for item in history or []:
        if not isinstance(item, dict):
            continue
        text = str(item.get("text") or "").strip()[:280]
        if not text:
            continue
        role = "assistant" if item.get("role") == "assistant" else "user"
        turns.append({"role": role, "content": text})
    return turns[-6:]


def _call_bedrock_rewrite(
    question: str,
    draft_text: str,
    draft: dict[str, Any] | None,
    history: list[Any] | None,
    language: str = "en",
) -> str | None:
    try:
        import boto3  # type: ignore[import]
    except ImportError:
        print("ASK_LLM_BEDROCK_MISSING_BOTO3")
        return None
    region = os.environ.get("AWS_REGION") or os.environ.get("BEDROCK_REGION") or "us-east-1"
    user = json.dumps(
        {
            "question": question[:800],
            "language": "sw" if language == "sw" else "en",
            "draft": {
                "text": draft_text[:1200],
                "intent": (draft or {}).get("intent"),
                "next": ((draft or {}).get("recommendations") or [])[:2],
            },
            "facts": (draft or {}).get("facts") or {},
        },
        ensure_ascii=True,
    )
    bedrock_messages: list[dict] = []
    for turn in _recent_turns(history):
        bedrock_messages.append({"role": turn["role"], "content": [{"text": turn["content"]}]})
    bedrock_messages.append({"role": "user", "content": [{"text": user}]})
    try:
        client = boto3.client("bedrock-runtime", region_name=region)
        response = client.converse(
            modelId=LLM_MODEL,
            system=[{"text": SYSTEM_PROMPT}],
            messages=bedrock_messages,
            inferenceConfig={"maxTokens": 360, "temperature": 0.4},
        )
        return response["output"]["message"]["content"][0]["text"]
    except Exception as exc:
        print(f"ASK_LLM_BEDROCK_ERR {type(exc).__name__} {exc}")
        return None


def _call_llm(question: str, draft_text: str, draft: dict[str, Any] | None, history: list[Any] | None, language: str = "en") -> str | None:
    user = json.dumps(
        {
            "question": question[:800],
            "language": "sw" if language == "sw" else "en",
            "draft": {
                "text": draft_text[:1200],
                "intent": (draft or {}).get("intent"),
                "next": ((draft or {}).get("recommendations") or [])[:2],
            },
            "facts": (draft or {}).get("facts") or {},
        },
        ensure_ascii=True,
    )
    turns = _recent_turns(history)
    if LLM_PROVIDER == "xai":
        payload = {
            "model": LLM_MODEL,
            "store": False,
            "temperature": 0.4,
            "max_output_tokens": 360,
            "input": [{"role": "system", "content": SYSTEM_PROMPT}, *turns, {"role": "user", "content": user}],
        }
        path = "/responses"
    else:
        payload = {
            "model": LLM_MODEL,
            "temperature": 0.4,
            "max_tokens": 360,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *turns, {"role": "user", "content": user}],
        }
        path = "/chat/completions"
    request = urllib.request.Request(
        f"{LLM_BASE_URL}{path}",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {LLM_API_KEY}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "MkulimaAsk/1.0",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=18) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:400]
        print(f"ASK_LLM_HTTP {exc.code} {detail}")
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        print(f"ASK_LLM_ERR {type(exc).__name__} {exc}")
        return None
    text = _extract_text(body)
    if not text:
        print("ASK_LLM_EMPTY")
    return text


def _extract_text(body: Any) -> str | None:
    if not isinstance(body, dict):
        return None
    choices = body.get("choices")
    if isinstance(choices, list) and choices:
        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        text = (message or {}).get("content") if isinstance(message, dict) else None
        if isinstance(text, str) and text.strip():
            return text.strip()
    output = body.get("output")
    if isinstance(output, list):
        chunks: list[str] = []
        for item in output:
            if not isinstance(item, dict):
                continue
            content = item.get("content")
            if isinstance(content, list):
                for part in content:
                    if isinstance(part, dict) and isinstance(part.get("text"), str):
                        chunks.append(part["text"])
            elif isinstance(item.get("text"), str):
                chunks.append(item["text"])
        if chunks:
            return " ".join(chunk.strip() for chunk in chunks if chunk.strip())
    text = body.get("output_text")
    if isinstance(text, str) and text.strip():
        return text.strip()
    return None


def _safe_rewrite(text: str) -> bool:
    if not text or len(text) > 900:
        return False
    lowered = text.lower()
    if any(term in lowered for term in BLOCKED):
        return False
    if "```" in text or text.lstrip().startswith("#"):
        return False
    return True
