"""Ask Mkulima knowledge library on Aurora PostgreSQL.

Hybrid retrieval: Postgres full-text first, pgvector when embeddings exist.
Falls back to the bundled Kenya-first corpus if Data API is not configured.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

import boto3

CLUSTER_ARN = os.environ.get("KNOWLEDGE_CLUSTER_ARN") or ""
SECRET_ARN = os.environ.get("KNOWLEDGE_SECRET_ARN") or ""
DATABASE = os.environ.get("KNOWLEDGE_DB") or "mkulima_knowledge"

# Common English stop/question words that do NOT appear in knowledge-base entries.
# plainto_tsquery ANDs all tokens, so "my cow has clots… what should I do?" fails to
# match an entry about mastitis because "my/has/what/should/i" aren't in its tsvector.
# Strip them before passing to the query so only content terms remain.
_NOISE_WORDS = frozenset({
    # Articles, prepositions, conjunctions
    "a","an","the","is","it","in","on","at","to","do","does","did","am","are","was","were",
    "has","have","had","be","been","being","and","or","but","if","of","for","with","by",
    # Pronouns
    "my","your","our","their","his","her","i","you","we","they","what","which","who",
    "how","why","when","where","this","that","these","those","me","us","him","them","its",
    # Modals and auxiliaries
    "can","will","would","should","could","may","might","shall","not","no",
    # Common conversational verbs (not domain-specific)
    "happening","feeling","feels","feel","seems","seem","looks","look","want","need","help",
    "tell","please","say","said","see","know","think","come","use","find","give","work",
    "call","try","ask","turn","keep","put","set","run","move","live","believe","hold",
    "bring","happen","go","going","going","get","got","let","make","take","gave","came",
    "changed","changing","causing","caused","dropped","dropping","giving","getting","doing",
    # Quantity and degree adverbs
    "very","really","quite","too","much","more","less","some","any","all","both","each",
    "few","many","most","other","same","such","own","just","also","up","out","even","only",
    # Time words — too generic to discriminate knowledge entries
    "day","days","week","weeks","month","months","year","years","season","seasons",
    "last","next","first","second","third","ago","now","today","yesterday","recently",
    "always","never","often","sometimes","usually","every","time","times","period",
    # Numbers written out
    "one","two","three","four","five","six","seven","eight","nine","ten",
    # Misc common filler
    "right","wrong","good","bad","big","small","new","old","long","short","high","low",
    "still","already","again","back","after","before","about","over","under","around",
})


def _content_words(text: str) -> str:
    """Return space-joined content words from a natural-language question."""
    words = re.split(r"[^a-z0-9']+", text.lower())
    kept = [w for w in words if len(w) > 2 and w not in _NOISE_WORDS]
    return " ".join(kept)


def _or_query(text: str) -> str:
    """Build a tsquery OR string from content words (up to 12 unique terms).

    plainto_tsquery ANDs every token — symptom words in a user question
    ("shrivelling", "turning", "black") won't appear in a technical knowledge
    entry, so the whole match fails.  Joining with | means ANY matching term
    contributes to the ts_rank score, letting the ranking sort out relevance.
    """
    words = _content_words(text).split()
    seen: set[str] = set()
    unique = [w for w in words if w not in seen and not seen.add(w)]  # type: ignore[func-returns-value]
    return " | ".join(unique[:12]) if unique else text[:60]

_rds = None
_CORPUS_PATH = Path(__file__).resolve().parents[2] / "src" / "lib" / "ai" / "knowledgeCorpus.json"
_LOCAL_CORPUS_PATH = Path(__file__).with_name("knowledge_corpus.json")


def _client():
    global _rds
    if _rds is None:
        _rds = boto3.client("rds-data")
    return _rds


def search_knowledge(question: str, sector: str | None = None, limit: int = 3) -> list[dict[str, Any]]:
    q = (question or "").strip()
    if not q:
        return []
    if CLUSTER_ARN and SECRET_ARN:
        try:
            hits = _search_postgres(q, sector, limit)
            if hits:
                return hits
        except Exception as exc:
            print(f"KNOWLEDGE_PG_ERR {type(exc).__name__} {exc}")
    return _search_corpus(q, sector, limit)


def _search_postgres(question: str, sector: str | None, limit: int) -> list[dict[str, Any]]:
    # Rank text-matching rows above sector-only rows.
    # Within text matches, blend ts_rank with a mild authority-tier boost so a
    # highly-relevant tier-C entry (e.g. mastitis from FAO) outranks an
    # unrelated tier-A entry that merely shares the same value chain.
    sql = """
        SELECT id, title, farmer_line, source_organisation, authority_tier, source_url,
               ts_rank(search_tsv, to_tsquery('simple', :q)) AS rank
        FROM agri_knowledge
        WHERE search_tsv @@ to_tsquery('simple', :q)
           OR (:sector <> '' AND :sector = ANY(value_chains))
        ORDER BY
            CASE WHEN search_tsv @@ to_tsquery('simple', :q) THEN 1 ELSE 0 END DESC,
            ts_rank(search_tsv, to_tsquery('simple', :q))
              * CASE authority_tier WHEN 'A' THEN 1.3 WHEN 'B' THEN 1.1 ELSE 1.0 END DESC,
            authority_tier ASC
        LIMIT :limit
    """
    result = _client().execute_statement(
        resourceArn=CLUSTER_ARN,
        secretArn=SECRET_ARN,
        database=DATABASE,
        sql=sql,
        parameters=[
            {"name": "q", "value": {"stringValue": _or_query(question)}},
            {"name": "sector", "value": {"stringValue": sector or ""}},
            {"name": "limit", "value": {"longValue": limit}},
        ],
        includeResultMetadata=True,
    )
    columns = [col.get("name") for col in result.get("columnMetadata") or []]
    hits: list[dict[str, Any]] = []
    for record in result.get("records") or []:
        item = {}
        for i, name in enumerate(columns):
            item[name] = _scalar(record[i] if i < len(record) else None)
        hits.append({
            "id": item.get("id"),
            "title": item.get("title"),
            "farmerLine": item.get("farmer_line"),
            "sourceOrganisation": item.get("source_organisation"),
            "authorityTier": item.get("authority_tier"),
            "sourceUrl": item.get("source_url"),
            "score": item.get("rank") or 0,
        })
    return [item for item in hits if item.get("farmerLine")]


def ensure_schema_and_seed() -> dict[str, Any]:
    if not CLUSTER_ARN or not SECRET_ARN:
        return {"ok": False, "reason": "KNOWLEDGE_NOT_CONFIGURED"}
    for statement in (
        "CREATE EXTENSION IF NOT EXISTS vector",
        "CREATE EXTENSION IF NOT EXISTS pg_trgm",
        """CREATE TABLE IF NOT EXISTS agri_knowledge (
            id TEXT PRIMARY KEY,
            country TEXT NOT NULL DEFAULT 'KE',
            value_chains TEXT[] NOT NULL DEFAULT '{}',
            topics TEXT[] NOT NULL DEFAULT '{}',
            source_organisation TEXT NOT NULL,
            title TEXT NOT NULL,
            authority_tier CHAR(1) NOT NULL,
            license TEXT,
            source_url TEXT,
            language TEXT NOT NULL DEFAULT 'en',
            farmer_line TEXT NOT NULL,
            body TEXT NOT NULL,
            embedding vector(1024),
            search_tsv tsvector,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )""",
        "CREATE INDEX IF NOT EXISTS agri_knowledge_tsv_idx ON agri_knowledge USING GIN (search_tsv)",
        "CREATE INDEX IF NOT EXISTS agri_knowledge_trgm_idx ON agri_knowledge USING GIN (title gin_trgm_ops)",
    ):
        _exec(statement)
    docs = load_corpus()
    for doc in docs:
        _exec(
            """
            INSERT INTO agri_knowledge (
                id, country, value_chains, topics, source_organisation, title,
                authority_tier, license, source_url, language, farmer_line, body, search_tsv
            ) VALUES (
                :id, :country, string_to_array(:value_chains, '|'), string_to_array(:topics, '|'),
                :source_organisation, :title, :authority_tier, :license, :source_url, :language,
                :farmer_line, :body,
                to_tsvector('simple', coalesce(:title,'') || ' ' || coalesce(:farmer_line,'') || ' ' || coalesce(:body,'') || ' ' || coalesce(:topics,''))
            )
            ON CONFLICT (id) DO UPDATE SET
                country = EXCLUDED.country,
                value_chains = EXCLUDED.value_chains,
                topics = EXCLUDED.topics,
                source_organisation = EXCLUDED.source_organisation,
                title = EXCLUDED.title,
                authority_tier = EXCLUDED.authority_tier,
                license = EXCLUDED.license,
                source_url = EXCLUDED.source_url,
                language = EXCLUDED.language,
                farmer_line = EXCLUDED.farmer_line,
                body = EXCLUDED.body,
                search_tsv = EXCLUDED.search_tsv,
                updated_at = now();
            """,
            [
                {"name": "id", "value": {"stringValue": doc["id"]}},
                {"name": "country", "value": {"stringValue": doc.get("country") or "KE"}},
                {"name": "value_chains", "value": {"stringValue": "|".join(doc.get("valueChains") or [])}},
                {"name": "topics", "value": {"stringValue": "|".join(doc.get("topics") or [])}},
                {"name": "source_organisation", "value": {"stringValue": doc["sourceOrganisation"]}},
                {"name": "title", "value": {"stringValue": doc["title"]}},
                {"name": "authority_tier", "value": {"stringValue": doc["authorityTier"]}},
                {"name": "license", "value": {"stringValue": doc.get("license") or "public-guidance"}},
                {"name": "source_url", "value": {"stringValue": doc.get("sourceUrl") or ""}},
                {"name": "language", "value": {"stringValue": doc.get("language") or "en"}},
                {"name": "farmer_line", "value": {"stringValue": doc["farmerLine"]}},
                {"name": "body", "value": {"stringValue": doc["body"]}},
            ],
        )
    return {"ok": True, "documents": len(docs)}


def load_corpus() -> list[dict[str, Any]]:
    for path in (_LOCAL_CORPUS_PATH, _CORPUS_PATH):
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    return []


def _search_corpus(question: str, sector: str | None, limit: int) -> list[dict[str, Any]]:
    content = _content_words(question) or question
    terms = [term for term in re.split(r"[^a-z0-9']+", content.lower()) if len(term) > 2]
    hits: list[dict[str, Any]] = []
    for doc in load_corpus():
        hay = " ".join([
            str(doc.get("title") or ""),
            str(doc.get("farmerLine") or ""),
            str(doc.get("body") or ""),
            " ".join(doc.get("topics") or []),
            " ".join(doc.get("valueChains") or []),
        ]).lower()
        score = sum(2 for term in terms if term in hay)
        if sector and any(str(item).lower() == sector.lower() for item in doc.get("valueChains") or []):
            score += 3
        score += max(0, 7 - (ord(str(doc.get("authorityTier") or "F")[0]) - 64))
        if score >= 4:
            hits.append({
                "id": doc.get("id"),
                "title": doc.get("title"),
                "farmerLine": doc.get("farmerLine"),
                "sourceOrganisation": doc.get("sourceOrganisation"),
                "authorityTier": doc.get("authorityTier"),
                "sourceUrl": doc.get("sourceUrl"),
                "score": score,
            })
    hits.sort(key=lambda item: (-int(item.get("score") or 0), str(item.get("authorityTier") or "Z")))
    return hits[:limit]


def _exec(sql: str, parameters: list[dict[str, Any]] | None = None) -> None:
    kwargs: dict[str, Any] = {
        "resourceArn": CLUSTER_ARN,
        "secretArn": SECRET_ARN,
        "database": DATABASE,
        "sql": sql,
    }
    if parameters:
        kwargs["parameters"] = parameters
    _client().execute_statement(**kwargs)


def _scalar(cell: Any) -> Any:
    if not isinstance(cell, dict):
        return None
    for key in ("stringValue", "longValue", "doubleValue", "booleanValue"):
        if key in cell:
            return cell[key]
    if cell.get("isNull"):
        return None
    return None


