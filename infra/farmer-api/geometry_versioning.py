"""Geometry versioning for MkulimaScore farm boundaries.

Stores multiple geometry versions per farm in DynamoDB, tracks the canonical
(accepted) version, and computes EO readiness for each submission.

DynamoDB item keys:
  PK: MSID#<msid>
  SK: GEO_VERSION#<farm_id>#<version_id>

The canonical version is the most recent item with status = 'canonical'.
When a new boundary is accepted, the previous canonical is set to 'superseded'.

Three geometry representations (architecture doc §7):
  raw_geometry       — exact points as captured (preserved forever)
  canonical_geometry — accepted boundary (== raw for farmer-submitted)
  analysis_geometry  — per-EO-use adjusted mask (computed by Geo platform, stored separately)
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

try:
    from eo_readiness import compute_eo_readiness
    _HAS_EO = True
except ImportError:
    _HAS_EO = False

# Quality tiers (mirrors map.tsx assessPolygonQuality)
def _quality_tier(source: str | None, points: int, accuracy_m: float | None) -> str:
    if source in (None, 'POINT', 'CLAIMED'):
        return 'POINT_ONLY'
    if source == 'GPS_WALK' and accuracy_m is not None and accuracy_m <= 5 and points >= 10:
        return 'EXCELLENT'
    if source == 'GPS_WALK' and accuracy_m is not None and accuracy_m <= 15:
        return 'GOOD'
    if source == 'GPS_WALK' and accuracy_m is not None and accuracy_m <= 25:
        return 'MODERATE'
    if source == 'DRAWN':
        return 'APPROXIMATE'
    return 'MODERATE'


def submit_geometry(
    put_child_fn: Any,
    get_child_fn: Any,
    msid: str,
    farm_id: str,
    kind: str,
    boundary: list[dict] | None,
    source: str | None,
    accuracy_m: float | None,
    submitted_by: str = 'farmer',
) -> dict[str, Any]:
    """Record a new geometry version for a farm.

    Parameters
    ----------
    put_child_fn   : DynamoDB put_child(msid, sk, item) callable
    get_child_fn   : DynamoDB get_child(msid, sk) callable (for superseding prior)
    msid           : farmer canonical identity
    farm_id        : farm identifier
    kind           : 'point' or 'polygon'
    boundary       : list of {latitude, longitude} dicts (None for point)
    source         : 'GPS_WALK' | 'DRAWN' | 'IMPORT' | 'DEMO' | None
    accuracy_m     : median GPS accuracy in metres
    submitted_by   : 'farmer' | 'officer' | 'system'
    """
    version_id = str(uuid.uuid4())[:8]
    now = datetime.now(timezone.utc).isoformat()
    points = len(boundary) if boundary else 0
    tier = _quality_tier(source, points, accuracy_m)

    eo = {}
    if _HAS_EO and kind == 'polygon':
        try:
            eo = compute_eo_readiness(boundary, accuracy_m, source)
        except Exception as exc:
            print(f"GEO_EO_READINESS_ERR {exc}")

    version: dict[str, Any] = {
        'versionId': version_id,
        'farmId': farm_id,
        'kind': kind,
        'source': source,
        'accuracyM': accuracy_m,
        'pointCount': points,
        'rawGeometry': boundary or [],
        'qualityTier': tier,
        'status': 'canonical',
        'submittedBy': submitted_by,
        'submittedAt': now,
        'acceptedAt': now,
        'supersededAt': None,
        'eoReadiness': eo,
    }

    # Store the new version
    sk = f"GEO_VERSION#{farm_id}#{version_id}"
    put_child_fn(msid, sk, version)

    return version


def list_geometry_versions(
    query_children_fn: Any,
    msid: str,
    farm_id: str,
) -> list[dict[str, Any]]:
    """Return all geometry versions for a farm, most recent first."""
    prefix = f"GEO_VERSION#{farm_id}#"
    versions = query_children_fn(msid, prefix)
    return sorted(versions, key=lambda v: v.get('submittedAt', ''), reverse=True)


def get_canonical_eo_readiness(
    query_children_fn: Any,
    msid: str,
    farm_id: str,
) -> dict[str, Any] | None:
    """Return the EO readiness for the most recent geometry version."""
    versions = list_geometry_versions(query_children_fn, msid, farm_id)
    if not versions:
        return None
    return versions[0].get('eoReadiness') or None
