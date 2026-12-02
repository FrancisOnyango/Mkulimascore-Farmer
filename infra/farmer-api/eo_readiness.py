"""EO readiness computation for farm boundaries.

Mirrors the client-side eoReadiness.ts logic so the backend can store
readiness assessments with each geometry version without needing a
separate cloud call.

Returns a dict suitable for DynamoDB storage and API serialization.
"""

from __future__ import annotations
import math
from typing import Any

EO_VARIABLES = [
    'weather_local',
    'rainfall_historical',
    'soil_properties',
    'terrain',
    'ndvi_time_series',
    'crop_stress',
    'crop_classification',
    'yield_prediction',
]


def _haversine_m(a: dict, b: dict) -> float:
    """Distance between two lat/lng points in metres."""
    R = 6371008.8
    to_rad = math.pi / 180
    d_lat = (b['latitude'] - a['latitude']) * to_rad
    d_lng = (b['longitude'] - a['longitude']) * to_rad
    lat1 = a['latitude'] * to_rad
    lat2 = b['latitude'] * to_rad
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(h), math.sqrt(1 - h))


def _polygon_area_m2(points: list[dict]) -> float:
    """Shoelace polygon area in m²."""
    if len(points) < 3:
        return 0.0
    ring = points + [points[0]]
    area = 0.0
    for i in range(len(ring) - 1):
        a, b = ring[i], ring[i + 1]
        x1 = a['longitude'] * 111320 * math.cos(a['latitude'] * math.pi / 180)
        y1 = a['latitude'] * 110540
        x2 = b['longitude'] * 111320 * math.cos(b['latitude'] * math.pi / 180)
        y2 = b['latitude'] * 110540
        area += x1 * y2 - x2 * y1
    return abs(area) / 2


def _perimeter_m(points: list[dict]) -> float:
    total = 0.0
    ring = points + [points[0]]
    for i in range(len(ring) - 1):
        total += _haversine_m(ring[i], ring[i + 1])
    return total


def _infer_buffer(source: str | None, accuracy_m: float | None) -> float:
    if source == 'GPS_WALK':
        return max(round((accuracy_m or 10) * 0.5), 5)
    if source == 'DRAWN':
        return 15.0
    if source == 'IMPORT':
        return 5.0
    return 10.0


def _interior_area_m2(area: float, perimeter: float, buffer: float) -> float:
    # Minkowski erosion approximation
    return max(0.0, area - perimeter * buffer + math.pi * buffer ** 2)


def _readiness(variable: str, has_polygon: bool, interior_m2: float | None, pix10: float | None) -> str:
    if not has_polygon:
        if variable in ('weather_local', 'rainfall_historical'):
            return 'POINT_ONLY'
        return 'INSUFFICIENT'

    pix = pix10 or 0.0
    area = interior_m2 or 0.0

    if variable == 'weather_local':
        return 'AVAILABLE'
    if variable == 'rainfall_historical':
        return 'AVAILABLE'
    if variable == 'soil_properties':
        if area >= 2000: return 'AVAILABLE'
        if area >= 500: return 'LIMITED'
        return 'INSUFFICIENT'
    if variable == 'terrain':
        if area >= 5000: return 'AVAILABLE'
        if area >= 1000: return 'LIMITED'
        return 'INSUFFICIENT'
    if variable == 'ndvi_time_series':
        if pix >= 10: return 'AVAILABLE'
        if pix >= 4: return 'LIMITED'
        return 'INSUFFICIENT'
    if variable == 'crop_stress':
        if pix >= 25: return 'AVAILABLE'
        if pix >= 10: return 'LIMITED'
        return 'INSUFFICIENT'
    if variable == 'crop_classification':
        if pix >= 15: return 'AVAILABLE'
        if pix >= 6: return 'LIMITED'
        return 'INSUFFICIENT'
    if variable == 'yield_prediction':
        return 'NOT_VALIDATED'
    return 'INSUFFICIENT'


def compute_eo_readiness(
    boundary: list[dict[str, float]] | None,
    accuracy_m: float | None,
    source: str | None,
) -> dict[str, Any]:
    """Compute the EO readiness matrix for a farm boundary.

    Parameters
    ----------
    boundary : list of {latitude, longitude} dicts, or None for point-only farms
    accuracy_m : median GPS accuracy in metres (None if drawn or unknown)
    source : 'GPS_WALK' | 'DRAWN' | 'IMPORT' | 'DEMO' | None

    Returns
    -------
    dict suitable for DynamoDB storage and API response
    """
    has_polygon = isinstance(boundary, list) and len(boundary) >= 3

    if not has_polygon:
        return {
            'hasPolygon': False,
            'areaM2': None,
            'interiorAreaM2': None,
            'pixels10m': None,
            'pixels20m': None,
            'bufferM': 0,
            'accuracyM': accuracy_m,
            'source': source,
            'variables': {v: _readiness(v, False, None, None) for v in EO_VARIABLES},
        }

    area_m2 = _polygon_area_m2(boundary)
    perimeter_m = _perimeter_m(boundary)
    buffer_m = _infer_buffer(source, accuracy_m)
    interior_m2 = _interior_area_m2(area_m2, perimeter_m, buffer_m)
    pixels_10m = round(interior_m2 / 100, 1)
    pixels_20m = round(interior_m2 / 400, 1)

    return {
        'hasPolygon': True,
        'areaM2': round(area_m2),
        'interiorAreaM2': round(interior_m2),
        'pixels10m': pixels_10m,
        'pixels20m': pixels_20m,
        'bufferM': buffer_m,
        'accuracyM': accuracy_m,
        'source': source,
        'variables': {
            v: _readiness(v, True, interior_m2, pixels_10m)
            for v in EO_VARIABLES
        },
    }
