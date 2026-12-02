"""MkulimaScore pipeline bridge for farmer-api.

Connects Farmer App submissions to:
1. Idempotency & payload-hash conflict checking (Blueprint §03)
2. Staging QC validation & quarantine (Blueprint §04)
3. Private S3 raw evidence landing + presigned upload authorization (Blueprint §03/§11)
4. Transactional outbox in DynamoDB + SQS queue + DLQ consumer (Blueprint §10/§11)
5. Core API ingestion (/api/v1/evidence/events), geo enrichment (/api/v1/geo/enrich),
   and institution product catalog (/api/v1/institution-products/catalog)
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from email.parser import BytesParser
from email.policy import default as email_policy
from typing import Any

import boto3

RAW_ARTIFACTS_BUCKET = os.environ.get("RAW_ARTIFACTS_BUCKET", "").strip()
OUTBOX_QUEUE_URL = os.environ.get("OUTBOX_QUEUE_URL", "").strip()
CORE_BRIDGE_SECRET_ARN = os.environ.get("CORE_BRIDGE_SECRET_ARN", "").strip()
CORE_API_URL_ENV = os.environ.get("CORE_API_URL", "https://api.mkulimascore.com").rstrip("/")

_s3 = None
_sqs = None
_secrets = None
_bridge_creds_cache: dict[str, Any] = {"at": 0.0, "data": None}
_core_token_cache: dict[str, Any] = {"exp": 0.0, "token": None}


class ConflictError(Exception):
    def __init__(self, detail: str, existing: dict[str, Any] | None = None):
        self.detail = detail
        self.existing = existing or {}
        super().__init__(detail)


def _s3_client():
    global _s3
    if _s3 is None:
        _s3 = boto3.client("s3")
    return _s3


def _sqs_client():
    global _sqs
    if _sqs is None:
        _sqs = boto3.client("sqs")
    return _sqs


def _secrets_client():
    global _secrets
    if _secrets is None:
        _secrets = boto3.client("secretsmanager")
    return _secrets


def _utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _to_item(data: dict[str, Any]) -> dict[str, Any]:
    return json.loads(json.dumps(data, default=str), parse_float=Decimal)


def _coerce(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, list):
        return [_coerce(v) for v in value]
    if isinstance(value, dict):
        return {k: _coerce(v) for k, v in value.items()}
    return value


def _unwrap(item: dict[str, Any] | None) -> dict[str, Any] | None:
    if not item:
        return None
    skip = {"pk", "sk", "ttl"}
    return {k: _coerce(v) for k, v in item.items() if k not in skip}


def parse_submission_request(event: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Parse JSON or multipart/form-data submission body.

    Returns (envelope_dict, uploaded_file_dict | None).
    uploaded_file_dict has keys: filename, content_type, data (bytes), sha256.
    """
    raw = event.get("body")
    if not raw:
        return {}, None
    if event.get("isBase64Encoded"):
        raw_bytes = base64.b64decode(raw)
    elif isinstance(raw, bytes):
        raw_bytes = raw
    else:
        raw_bytes = str(raw).encode("utf-8", "replace")

    headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    ctype = headers.get("content-type", "")
    if "multipart/form-data" not in ctype.lower():
        parsed = json.loads(raw_bytes.decode("utf-8"))
        return (parsed if isinstance(parsed, dict) else {}), None

    mime_msg = BytesParser(policy=email_policy).parsebytes(
        f"Content-Type: {ctype}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii") + raw_bytes
    )
    envelope: dict[str, Any] = {}
    uploaded_file: dict[str, Any] | None = None
    if mime_msg.is_multipart():
        for part in mime_msg.iter_parts():
            name = part.get_param("name", header="content-disposition")
            filename = part.get_filename()
            payload_bytes = part.get_payload(decode=True) or b""
            if name == "envelope" and not filename:
                try:
                    parsed = json.loads(payload_bytes.decode("utf-8"))
                    if isinstance(parsed, dict):
                        envelope = parsed
                except Exception:
                    envelope = {}
            elif name == "file" or filename:
                if len(payload_bytes) > 10 * 1024 * 1024:
                    raise ValueError("FILE_TOO_LARGE")
                part_ctype = part.get_content_type() or "application/octet-stream"
                uploaded_file = {
                    "filename": re.sub(r"[^A-Za-z0-9._-]", "_", filename or "evidence.bin")[:120],
                    "content_type": part_ctype,
                    "data": payload_bytes,
                    "sha256": _sha256_bytes(payload_bytes),
                    "size_bytes": len(payload_bytes),
                }
    return envelope, uploaded_file


def check_idempotency(
    table,
    msid: str,
    idempotency_key: str | None,
    payload_hash: str,
) -> dict[str, Any] | None:
    """Return existing receipt if identical repeat; raise ConflictError on hash mismatch."""
    if not idempotency_key:
        return None
    key_hash = _sha256_text(f"{msid}:{idempotency_key}")
    res = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": f"IDEMPOTENCY#{key_hash}"})
    existing = _unwrap(res.get("Item"))
    if not existing:
        return None
    if existing.get("payload_hash") and existing["payload_hash"] != payload_hash:
        raise ConflictError("IDEMPOTENCY_CONFLICT", existing=existing.get("receipt"))
    return existing.get("receipt")


def record_idempotency(
    table,
    msid: str,
    idempotency_key: str | None,
    payload_hash: str,
    receipt: dict[str, Any],
) -> None:
    if not idempotency_key:
        return
    key_hash = _sha256_text(f"{msid}:{idempotency_key}")
    now = _utcnow()
    table.put_item(
        Item=_to_item({
            "pk": f"FARMER#{msid}",
            "sk": f"IDEMPOTENCY#{key_hash}",
            "idempotency_key": idempotency_key,
            "payload_hash": payload_hash,
            "receipt": receipt,
            "created_at": now,
            "ttl": int(time.time()) + 60 * 60 * 24 * 30,
        })
    )


def validate_staging_qc(
    msid: str,
    operation_type: str,
    payload: dict[str, Any],
    consents: list[dict[str, Any]],
) -> tuple[bool, str | None, str | None]:
    """Operational staging QC boundary (Blueprint §04).

    Returns (passed, reason_code, detail).
    """
    op = operation_type.upper()

    # Spatial checks
    if "FARM" in op:
        lat = payload.get("latitude")
        lng = payload.get("longitude")
        if lat is not None or lng is not None:
            try:
                lat_f = float(lat)
                lng_f = float(lng)
                if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0):
                    return False, "QC_SPATIAL_INVALID_COORDS", "Coordinates out of WGS84 bounds."
            except (TypeError, ValueError):
                return False, "QC_SPATIAL_INVALID_COORDS", "Coordinates must be numeric."
        for area_key in ("reportedArea", "reported_area", "measuredArea", "measured_area", "areaHa"):
            if payload.get(area_key) is not None:
                try:
                    if float(payload[area_key]) < 0:
                        return False, "QC_SEMANTIC_NEGATIVE_AREA", f"{area_key} cannot be negative."
                except (TypeError, ValueError):
                    return False, "QC_STRUCTURAL_INVALID_TYPE", f"{area_key} must be numeric."

    # Planting checks
    if "PLANTING" in op:
        if payload.get("area") is not None:
            try:
                area_val = float(payload["area"])
                if area_val <= 0 or area_val > 10_000:
                    return False, "QC_PLANTING_AREA_INVALID", f"Planting area {area_val} is outside acceptable range (0–10000)."
            except (TypeError, ValueError):
                return False, "QC_STRUCTURAL_INVALID_TYPE", "area must be numeric."

    # Financial / production semantic checks
    if any(k in op for k in ("PRODUCTION", "SALE", "COST")):
        for num_key in ("quantity", "amount"):
            if payload.get(num_key) is not None:
                try:
                    if float(payload[num_key]) < 0:
                        return False, "QC_SEMANTIC_NEGATIVE_VALUE", f"{num_key} cannot be negative."
                except (TypeError, ValueError):
                    return False, "QC_STRUCTURAL_INVALID_TYPE", f"{num_key} must be numeric."

    # Authorization / consent check for external sharing
    if "INSTITUTION" in op:
        target_inst = str(payload.get("institutionName") or payload.get("institution") or "").strip().lower()
        for c in consents:
            if str(c.get("status") or "").lower() == "revoked":
                c_inst = str(c.get("institution") or "").strip().lower()
                if target_inst and c_inst == target_inst:
                    return False, "QC_AUTH_CONSENT_REVOKED", f"Consent for {c.get('institution')} is revoked."

    return True, None, None


def quarantine_submission(
    table,
    msid: str,
    operation_id: str,
    operation_type: str,
    reason_code: str,
    detail: str,
    raw_key: str | None,
) -> None:
    now = _utcnow()
    table.put_item(
        Item=_to_item({
            "pk": f"FARMER#{msid}",
            "sk": f"QUARANTINE#{operation_id}",
            "entity": "quarantine",
            "id": operation_id,
            "operation_type": operation_type,
            "reason_code": reason_code,
            "detail": detail,
            "raw_object_key": raw_key,
            "status": "QUARANTINED",
            "created_at": now,
        })
    )


def land_raw_evidence(
    msid: str,
    operation_id: str,
    envelope: dict[str, Any],
    uploaded_file: dict[str, Any] | None = None,
) -> tuple[str | None, str | None]:
    """Store immutable raw envelope (and optional binary attachment) in private S3.

    Returns (raw_envelope_s3_key, attachment_s3_key).
    """
    if not RAW_ARTIFACTS_BUCKET:
        return None, None
    now = datetime.now(timezone.utc)
    date_prefix = now.strftime("%Y/%m/%d")
    attachment_key: str | None = None

    if uploaded_file and uploaded_file.get("data"):
        attachment_key = f"farmer-app/attachments/{msid}/{date_prefix}/{operation_id}/{uploaded_file['filename']}"
        try:
            _s3_client().put_object(
                Bucket=RAW_ARTIFACTS_BUCKET,
                Key=attachment_key,
                Body=uploaded_file["data"],
                ContentType=uploaded_file.get("content_type") or "application/octet-stream",
                ServerSideEncryption="AES256",
                Metadata={
                    "msid": msid,
                    "operation_id": operation_id,
                    "sha256": str(uploaded_file.get("sha256") or ""),
                    "source": "FARMER_APP",
                },
            )
        except Exception as exc:
            print(f"S3_ATTACHMENT_PUT_ERR op={operation_id} {type(exc).__name__} {exc}")
            attachment_key = None

    raw_key = f"farmer-app/raw/{msid}/{date_prefix}/{operation_id}.json"
    safe_envelope = _sanitize_for_raw_landing(envelope, attachment_key, uploaded_file)
    raw_bytes = json.dumps(safe_envelope, ensure_ascii=True, separators=(",", ":"), default=str).encode("utf-8")
    try:
        _s3_client().put_object(
            Bucket=RAW_ARTIFACTS_BUCKET,
            Key=raw_key,
            Body=raw_bytes,
            ContentType="application/json",
            ServerSideEncryption="AES256",
            Metadata={
                "msid": msid,
                "operation_id": operation_id,
                "payload_sha256": _sha256_bytes(raw_bytes),
                "source": "FARMER_APP",
            },
        )
        return raw_key, attachment_key
    except Exception as exc:
        print(f"S3_RAW_PUT_ERR op={operation_id} {type(exc).__name__} {exc}")
        return None, attachment_key


def _sanitize_for_raw_landing(
    envelope: dict[str, Any],
    attachment_key: str | None,
    uploaded_file: dict[str, Any] | None,
) -> dict[str, Any]:
    out = dict(envelope)
    payload = dict(out.get("payload") or {}) if isinstance(out.get("payload"), dict) else {}
    # Never land raw national IDs in generic raw JSON; keep masked/hashed only
    if "nationalId" in payload:
        digits = re.sub(r"\D", "", str(payload.pop("nationalId") or ""))
        if digits and not payload.get("nationalIdHash"):
            payload["nationalIdHash"] = _sha256_text(digits)
        if digits and not payload.get("nationalIdMasked"):
            payload["nationalIdMasked"] = f"****{digits[-4:]}"
    if attachment_key:
        payload["attachment_s3_key"] = attachment_key
    if uploaded_file:
        payload["attachment_sha256"] = uploaded_file.get("sha256")
        payload["attachment_size_bytes"] = uploaded_file.get("size_bytes")
        payload["attachment_content_type"] = uploaded_file.get("content_type")
    out["payload"] = payload
    return out


def presign_evidence_upload(msid: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not RAW_ARTIFACTS_BUCKET:
        raise ValueError("RAW_BUCKET_NOT_CONFIGURED")
    mime = str(payload.get("mimeType") or payload.get("mime_type") or "image/jpeg").lower()
    allowed_mimes = {"image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"}
    if mime not in allowed_mimes:
        raise ValueError("UNSUPPORTED_MIME_TYPE")
    size_bytes = int(payload.get("fileSizeBytes") or payload.get("file_size_bytes") or 0)
    if size_bytes <= 0 or size_bytes > 10 * 1024 * 1024:
        raise ValueError("INVALID_FILE_SIZE")
    evidence_id = str(payload.get("evidenceId") or payload.get("evidence_id") or uuid.uuid4())
    ext = "pdf" if mime == "application/pdf" else ("png" if mime == "image/png" else "jpg")
    date_prefix = datetime.now(timezone.utc).strftime("%Y/%m/%d")
    object_key = f"farmer-app/attachments/{msid}/{date_prefix}/{evidence_id}.{ext}"
    upload_url = _s3_client().generate_presigned_url(
        "put_object",
        Params={
            "Bucket": RAW_ARTIFACTS_BUCKET,
            "Key": object_key,
            "ContentType": mime,
            "ServerSideEncryption": "AES256",
        },
        ExpiresIn=600,
    )
    return {
        "evidenceId": evidence_id,
        "objectKey": object_key,
        "uploadUrl": upload_url,
        "method": "PUT",
        "headers": {
            "Content-Type": mime,
            "x-amz-server-side-encryption": "AES256",
        },
        "expiresIn": 600,
    }


def finalize_evidence_upload(table, msid: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not RAW_ARTIFACTS_BUCKET:
        raise ValueError("RAW_BUCKET_NOT_CONFIGURED")
    object_key = str(payload.get("objectKey") or payload.get("object_key") or "").strip()
    if not object_key or not object_key.startswith(f"farmer-app/attachments/{msid}/"):
        raise ValueError("INVALID_OBJECT_KEY")
    head = _s3_client().head_object(Bucket=RAW_ARTIFACTS_BUCKET, Key=object_key)
    evidence_id = str(payload.get("evidenceId") or payload.get("evidence_id") or uuid.uuid4())
    now = _utcnow()
    record = {
        "id": evidence_id,
        "msid": msid,
        "objectKey": object_key,
        "etag": str(head.get("ETag") or "").strip('"'),
        "contentLength": int(head.get("ContentLength") or 0),
        "contentType": head.get("ContentType") or "application/octet-stream",
        "sha256": payload.get("sha256") or payload.get("fileHash"),
        "category": payload.get("category") or "farm_document",
        "title": payload.get("title") or "Uploaded farm evidence",
        "associatedFarmId": payload.get("farmId") or payload.get("associatedFarmId"),
        "associatedEnterpriseId": payload.get("enterpriseId") or payload.get("associatedEnterpriseId"),
        "status": "received",
        "verification": "SELF_REPORTED",
        "documentDate": now[:10],
        "source": "FARMER_APP",
        "updatedAt": now,
    }
    table.put_item(Item=_to_item({**record, "pk": f"FARMER#{msid}", "sk": f"RECORD#{evidence_id}"}))
    envelope = {
        "operation_id": evidence_id,
        "operation_type": "FARMER_EVIDENCE_FINALIZED",
        "source": "FARMER_APP",
        "farmer_msid": msid,
        "schema_version": "farmer-evidence-v1",
        "captured_at": now,
        "reported_at": now,
        "payload": record,
    }
    raw_key, _ = land_raw_evidence(msid, evidence_id, envelope)
    outbox = enqueue_outbox(table, msid, evidence_id, "FARMER_EVIDENCE_FINALIZED", raw_key or object_key, envelope)
    dispatch_outbox_item(table, outbox, farmer_profile=None, farms=[])
    return {"status": "ACCEPTED", "evidence": record, "outboxStatus": outbox.get("state")}


def enqueue_outbox(
    table,
    msid: str,
    operation_id: str,
    operation_type: str,
    raw_object_key: str | None,
    envelope: dict[str, Any],
) -> dict[str, Any]:
    now = _utcnow()
    outbox_item = {
        "id": operation_id,
        "msid": msid,
        "operation_type": operation_type,
        "raw_object_key": raw_object_key,
        "envelope": _sanitize_for_raw_landing(envelope, None, None),
        "state": "PENDING",
        "attempts": 0,
        "created_at": now,
        "updated_at": now,
    }
    table.put_item(
        Item=_to_item({
            "pk": f"FARMER#{msid}",
            "sk": f"OUTBOX#{operation_id}",
            "entity": "outbox",
            **outbox_item,
        })
    )
    if OUTBOX_QUEUE_URL:
        try:
            _sqs_client().send_message(
                QueueUrl=OUTBOX_QUEUE_URL,
                MessageBody=json.dumps({
                    "msid": msid,
                    "operation_id": operation_id,
                    "operation_type": operation_type,
                    "raw_object_key": raw_object_key,
                }),
                MessageAttributes={
                    "operation_type": {"DataType": "String", "StringValue": operation_type[:80]},
                    "msid": {"DataType": "String", "StringValue": msid[:80]},
                },
            )
        except Exception as exc:
            print(f"SQS_ENQUEUE_ERR op={operation_id} {type(exc).__name__} {exc}")
    return outbox_item


def _load_bridge_creds() -> dict[str, Any]:
    now = time.time()
    if _bridge_creds_cache["data"] and now - _bridge_creds_cache["at"] < 600:
        return _bridge_creds_cache["data"]
    data: dict[str, Any] = {"CORE_API_URL": CORE_API_URL_ENV}
    if CORE_BRIDGE_SECRET_ARN:
        try:
            raw = _secrets_client().get_secret_value(SecretId=CORE_BRIDGE_SECRET_ARN)["SecretString"]
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                data.update(parsed)
        except Exception as exc:
            print(f"BRIDGE_SECRET_ERR {type(exc).__name__} {exc}")
    _bridge_creds_cache["data"] = data
    _bridge_creds_cache["at"] = now
    return data


def _core_access_token() -> tuple[str | None, str]:
    creds = _load_bridge_creds()
    base_url = str(creds.get("CORE_API_URL") or CORE_API_URL_ENV).rstrip("/")
    if not base_url:
        return None, ""
    now = time.time()
    if _core_token_cache["token"] and now < float(_core_token_cache["exp"]) - 60:
        return str(_core_token_cache["token"]), base_url

    # Prefer OAuth2 client_credentials (service token with evidence:write scope)
    client_id = creds.get("CORE_CLIENT_ID")
    client_secret = creds.get("CORE_CLIENT_SECRET")
    if client_id and client_secret:
        credentials = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
        cc_body = urllib.parse.urlencode({
            "grant_type": "client_credentials",
            "scope": "evidence:write evidence:read geo:read catalog:read features:read",
        }).encode("utf-8")
        cc_req = urllib.request.Request(
            f"{base_url}/api/v1/connect/oauth/token",
            data=cc_body,
            method="POST",
            headers={
                "Authorization": f"Basic {credentials}",
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        try:
            with urllib.request.urlopen(cc_req, timeout=5) as resp:
                parsed = json.loads(resp.read().decode("utf-8"))
                token = parsed.get("access_token")
                if token:
                    _core_token_cache["token"] = token
                    _core_token_cache["exp"] = now + int(parsed.get("expires_in") or 1800)
                    print(f"CORE_AUTH_OK method=client_credentials")
                    return token, base_url
        except Exception as exc:
            print(f"CORE_CLIENT_CREDS_ERR {type(exc).__name__} {exc}")

    # Fallback to username/password
    username = creds.get("CORE_SERVICE_USERNAME")
    password = creds.get("CORE_SERVICE_PASSWORD")
    if not username or not password:
        return None, base_url
    body = urllib.parse.urlencode({"username": username, "password": password}).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url}/api/v1/auth/login/access-token",
        data=body,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            token = parsed.get("access_token")
            if token:
                _core_token_cache["token"] = token
                _core_token_cache["exp"] = now + int(parsed.get("expires_in") or 1800)
                print(f"CORE_AUTH_OK method=password")
                return token, base_url
    except Exception as exc:
        print(f"CORE_LOGIN_ERR {type(exc).__name__} {exc}")
    return None, base_url


def _map_core_event_type(op_type: str) -> str:
    mapping = {
        "FARM_CREATED": "FARM_REGISTERED",
        "FARM_UPDATED": "FARM_UPDATED",
        "ENTERPRISE_CREATED": "ENTERPRISE_REGISTERED",
        "FARMER_PLANTING_SUBMITTED": "PLANTING_OBSERVATION",
        "FARMER_PRODUCTION_SUBMITTED": "PRODUCTION_OBSERVATION",
        "FARMER_SALE_SUBMITTED": "SALE_OBSERVATION",
        "FARMER_COST_SUBMITTED": "EXPENSE_OBSERVATION",
        "FARMER_EVIDENCE_SUBMITTED": "DOCUMENT_EVIDENCE_SUBMITTED",
        "FARMER_EVIDENCE_FINALIZED": "DOCUMENT_EVIDENCE_SUBMITTED",
        "CONSENT_GRANTED": "CONSENT_GRANTED",
        "CONSENT_REVOKED": "CONSENT_REVOKED",
        "IDENTITY_CLAIM": "IDENTITY_CLAIM_SUBMITTED",
        "FARMER_CORRECTION_SUBMITTED": "CORRECTION_REQUESTED",
        "INSTITUTION_LINK_REQUESTED": "INSTITUTION_LINK_REQUESTED",
    }
    return mapping.get(op_type.upper(), op_type.upper()[:100] or "FARMER_OBSERVATION")


def _ensure_core_farmer(
    token: str,
    base_url: str,
    msid: str,
    farmer_profile: dict[str, Any] | None = None,
) -> bool:
    """Ensure the farmer record exists in the Core API; create it if not.

    Returns True if the farmer is confirmed to exist (or was just created).
    """
    get_req = urllib.request.Request(
        f"{base_url}/api/v1/farmers/{msid}",
        method="GET",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(get_req, timeout=5):
            return True
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            print(f"CORE_FARMER_CHECK_ERR msid={msid} status={exc.code}")
            return False
    except Exception as exc:
        print(f"CORE_FARMER_CHECK_ERR msid={msid} {type(exc).__name__}: {exc}")
        return False

    # Farmer not found — create it
    p = farmer_profile or {}
    # Profile keys are camelCase from DynamoDB (displayName, phoneMasked, etc.)
    name = (p.get("displayName") or p.get("display_name") or p.get("name") or "").strip()
    phone_masked = p.get("phoneMasked") or p.get("phone_masked") or ""
    farmer_body: dict[str, Any] = {
        "farmer_id": msid,
        "msid": msid,
        "onboarding_channel": "FARMER_APP",
        "source_institution_id": None,
        "identifiers": [
            {
                "identifier_type": "MSID",
                "value": msid,
                "issuer": "MKULIMA_FARMER_API",
                "country": "KE",
                "verification_status": "provisional",
            }
        ],
    }
    if name:
        farmer_body["name"] = name
    if phone_masked:
        farmer_body["phone_masked"] = phone_masked
    county = p.get("county") or p.get("location") or ""
    if county:
        farmer_body["county"] = county
    if p.get("sub_county") or p.get("subcounty"):
        farmer_body["subcounty"] = p.get("sub_county") or p.get("subcounty")
    # Add national ID as an identifier if already on the profile (hashed only)
    if p.get("hasNationalId") and p.get("nationalIdMasked"):
        farmer_body["identifiers"].append({  # type: ignore[attr-defined]
            "identifier_type": "NATIONAL_ID_MASKED",
            "value": p["nationalIdMasked"],
            "issuer": "KE_NRB",
            "country": "KE",
            "verification_status": "self_reported",
        })
    post_req = urllib.request.Request(
        f"{base_url}/api/v1/farmers/",
        data=json.dumps(farmer_body, default=str).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(post_req, timeout=5) as resp:
            created = json.loads(resp.read().decode("utf-8"))
            print(f"CORE_FARMER_CREATED msid={msid} core_id={created.get('id') or created.get('farmer_id')}")
            return True
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")[:200]
        print(f"CORE_FARMER_CREATE_ERR msid={msid} status={exc.code} body={body}")
        return exc.code == 409
    except Exception as exc:
        print(f"CORE_FARMER_CREATE_ERR msid={msid} {type(exc).__name__}: {exc}")
        return False


def dispatch_outbox_item(
    table,
    outbox_item: dict[str, Any],
    farmer_profile: dict[str, Any] | None = None,
    farms: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Forward a farmer outbox event to Core API /api/v1/evidence/events.

    Returns dict with ok, core_event_id, pipeline_state, error.
    """
    msid = str(outbox_item.get("msid") or "")
    op_id = str(outbox_item.get("id") or "")
    op_type = str(outbox_item.get("operation_type") or "FARMER_EVENT")
    envelope = outbox_item.get("envelope") if isinstance(outbox_item.get("envelope"), dict) else {}
    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else {}

    token, base_url = _core_access_token()
    if not token or not base_url:
        return {"ok": False, "error": "CORE_AUTH_UNAVAILABLE"}

    _ensure_core_farmer(token, base_url, msid, farmer_profile)

    # Extract location if available on payload or farmer's first farm
    lat = payload.get("latitude")
    lng = payload.get("longitude")
    acc = payload.get("gpsAccuracyMeters") or payload.get("gps_accuracy_meters")
    if (lat is None or lng is None) and farms:
        f0 = next((f for f in farms if f.get("latitude") is not None and f.get("longitude") is not None), None)
        if f0:
            lat, lng = f0.get("latitude"), f0.get("longitude")

    location = None
    try:
        if lat is not None and lng is not None:
            location = {"latitude": float(lat), "longitude": float(lng)}
            if acc is not None:
                location["gps_accuracy_meters"] = float(acc)
    except (TypeError, ValueError):
        location = None

    identifiers: list[dict[str, Any]] = [
        {
            "identifier_type": "MSID",
            "value": msid,
            "issuer": "MKULIMA_FARMER_API",
            "country": "KE",
            "verification_status": "provisional",
        }
    ]
    if payload.get("nationalIdHash"):
        identifiers.append({
            "identifier_type": "NATIONAL_ID_SHA256",
            "value_hash": str(payload["nationalIdHash"]),
            "issuer": "KE_NRB",
            "country": "KE",
            "verification_status": "self_reported",
        })

    core_event = {
        "event_id": op_id,
        "event_type": _map_core_event_type(op_type),
        "event_version": "1.0",
        "schema_name": str(envelope.get("schema_version") or "farmer-activity-v1"),
        "schema_version": "v1",
        "subject_type": "INDIVIDUAL_FARMER",
        "subject_id": msid,
        "farmer_id": msid,
        "msid": msid,
        "identifiers": identifiers,
        "source_system": "FARMER_APP",
        "source_organization": "Mkulima Farmer App",
        "source_record_id": f"farmer-app:{msid}:{op_id}",
        "reported_at": envelope.get("reported_at") or _utcnow(),
        "observed_at": envelope.get("captured_at") or _utcnow(),
        "received_at": outbox_item.get("created_at") or _utcnow(),
        "device_id": envelope.get("device_id"),
        "consent_id": envelope.get("consent_ref") or "farmer-app-consent-v1",
        "location": location,
        "verification_state": "SELF_REPORTED",
        "payload": payload,
        "metadata": {
            "farmer_location": (farmer_profile or {}).get("location") if farmer_profile else None,
            "local_record_id": envelope.get("local_record_id"),
            "payload_hash": envelope.get("payload_hash"),
        },
        "correlation_id": op_id,
    }

    req = urllib.request.Request(
        f"{base_url}/api/v1/evidence/events",
        data=json.dumps(core_event, default=str).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    attempts = int(outbox_item.get("attempts") or 0) + 1
    now = _utcnow()
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            ack = json.loads(resp.read().decode("utf-8"))
            table.update_item(
                Key={"pk": f"FARMER#{msid}", "sk": f"OUTBOX#{op_id}"},
                UpdateExpression="SET #s = :s, attempts = :a, updated_at = :u, core_ack = :ack",
                ExpressionAttributeNames={"#s": "state"},
                ExpressionAttributeValues=_to_item({
                    ":s": "FORWARDED",
                    ":a": attempts,
                    ":u": now,
                    ":ack": ack,
                }),
            )
            return {
                "ok": True,
                "core_event_id": ack.get("event_id"),
                "pipeline_state": ack.get("pipeline_state"),
                "outbox_event_uid": ack.get("outbox_event_uid"),
                "ack_status": ack.get("status"),
            }
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", "replace")[:400]
        print(f"CORE_EVIDENCE_HTTP_{exc.code} op={op_id} body={err_body}")
        state = "FAILED" if 400 <= exc.code < 500 and exc.code not in (408, 429) else "RETRY"
        _mark_outbox_failure(table, msid, op_id, attempts, state, f"HTTP_{exc.code}: {err_body}", now)
        return {"ok": state == "FAILED", "permanent": state == "FAILED", "error": f"HTTP_{exc.code}"}
    except Exception as exc:
        print(f"CORE_EVIDENCE_ERR op={op_id} {type(exc).__name__} {exc}")
        _mark_outbox_failure(table, msid, op_id, attempts, "RETRY", f"{type(exc).__name__}: {exc}", now)
        return {"ok": False, "error": str(exc)}


def _mark_outbox_failure(table, msid: str, op_id: str, attempts: int, state: str, error: str, now: str) -> None:
    try:
        table.update_item(
            Key={"pk": f"FARMER#{msid}", "sk": f"OUTBOX#{op_id}"},
            UpdateExpression="SET #s = :s, attempts = :a, updated_at = :u, last_error = :e",
            ExpressionAttributeNames={"#s": "state"},
            ExpressionAttributeValues=_to_item({":s": state, ":a": attempts, ":u": now, ":e": error[:400]}),
        )
    except Exception:
        pass


def handle_sqs_batch(table, event: dict[str, Any]) -> dict[str, Any]:
    """Process outbox retry events from SQS; return partial batch failures."""
    failures: list[dict[str, str]] = []
    for record in event.get("Records") or []:
        msg_id = record.get("messageId") or ""
        try:
            msg = json.loads(record.get("body") or "{}")
            msid = str(msg.get("msid") or "")
            op_id = str(msg.get("operation_id") or "")
            if not msid or not op_id:
                continue
            row = _unwrap(table.get_item(Key={"pk": f"FARMER#{msid}", "sk": f"OUTBOX#{op_id}"}).get("Item"))
            if not row:
                continue
            if row.get("state") == "FORWARDED":
                continue
            res = dispatch_outbox_item(table, row)
            if not res.get("ok") and not res.get("permanent"):
                failures.append({"itemIdentifier": msg_id})
        except Exception as exc:
            print(f"SQS_RECORD_ERR msg={msg_id} {type(exc).__name__} {exc}")
            if msg_id:
                failures.append({"itemIdentifier": msg_id})
    return {"batchItemFailures": failures}


def enrich_farm_geo(table, msid: str, farm: dict[str, Any], force: bool = False) -> dict[str, Any] | None:
    """Call Core API /api/v1/geo/enrich for a farm's coordinates and cache in DynamoDB."""
    farm_id = str(farm.get("id") or "")
    lat = farm.get("latitude")
    lng = farm.get("longitude")
    if not farm_id or lat is None or lng is None:
        return None
    if not force:
        cached = _unwrap(table.get_item(Key={"pk": f"FARMER#{msid}", "sk": f"GEO#ENRICH#{farm_id}"}).get("Item"))
        if cached and int(cached.get("fetched_at_epoch") or 0) > int(time.time()) - 86400:
            return cached.get("data")

    creds = _load_bridge_creds()
    base_url = str(creds.get("CORE_API_URL") or CORE_API_URL_ENV).rstrip("/")
    if not base_url:
        return None
    body = {
        "farmer_id": msid,
        "farm_id": farm_id,
        "geometry": {
            "geometry_type": "centroid",
            "centroid": {"latitude": float(lat), "longitude": float(lng)},
            "source": "FARMER_APP",
        },
        "use_postgis": True,
    }
    req = urllib.request.Request(
        f"{base_url}/api/v1/geo/enrich",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            table.put_item(
                Item=_to_item({
                    "pk": f"FARMER#{msid}",
                    "sk": f"GEO#ENRICH#{farm_id}",
                    "farm_id": farm_id,
                    "fetched_at_epoch": int(time.time()),
                    "fetched_at": _utcnow(),
                    "data": data,
                })
            )
            return data
    except Exception as exc:
        print(f"GEO_ENRICH_ERR farm={farm_id} {type(exc).__name__} {exc}")
        return None


def fetch_institution_catalog(table) -> list[dict[str, Any]]:
    """Fetch Core API institution product catalog with 6-hour DynamoDB cache."""
    cached = _unwrap(table.get_item(Key={"pk": "SYSTEM#CATALOG", "sk": "PRODUCTS#V1"}).get("Item"))
    if cached and int(cached.get("fetched_at_epoch") or 0) > int(time.time()) - 21600:
        items = cached.get("items")
        if isinstance(items, list) and items:
            return items

    token, base_url = _core_access_token()
    if token and base_url:
        req = urllib.request.Request(
            f"{base_url}/api/v1/institution-products/catalog",
            method="GET",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                items = json.loads(resp.read().decode("utf-8"))
                if isinstance(items, list) and items:
                    table.put_item(
                        Item=_to_item({
                            "pk": "SYSTEM#CATALOG",
                            "sk": "PRODUCTS#V1",
                            "fetched_at_epoch": int(time.time()),
                            "fetched_at": _utcnow(),
                            "items": items,
                        })
                    )
                    return items
        except Exception as exc:
            print(f"CORE_CATALOG_ERR {type(exc).__name__} {exc}")

    return (cached or {}).get("items") or []
