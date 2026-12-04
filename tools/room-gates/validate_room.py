#!/usr/bin/env python3
"""Validate Wave 1 WorkBuddy room contracts with explicit Form preflight status."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
from typing import Any

from upstream_contract import DEFAULT_SCRIPTS, load_contract


PROVIDER = "workbuddy-hunyuan3d"
WAVE_ASSETS = {
    "fenzhou-tavern": {
        "tavern-counter", "ba-xian-table", "shanxi-wine-jar",
        "celadon-service", "palace-lantern",
    },
    "sansi-teahouse": {
        "tea-table", "tea-stove", "tea-cabinet", "changeable-plaque",
        "storyteller-platform",
    },
    "shaolin-great-hall": {
        "vairocana_altar", "bronze_temple_bell", "bronze_incense_burner",
        "ceremonial_vajra", "carved_granite_column",
    },
    "water-curtain-cave": {
        "ruyi-jingu-bang-remnant", "boss-arena-dais", "bronze-ritual-brazier",
        "guardian-stone-pillar", "thunder-jade-talisman",
    },
}
ZERO_FIELDS = (
    "creditsPerTexturedTask", "hardCreditCeiling",
    "maxChargedAttemptsPerAsset", "consumedCredits",
)
SUCCESS_STATUSES = {"SUCCEEDED", "SUCCESS", "COMPLETED"}


def read_object(path: Path) -> dict:
    value = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(value, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return value


def nonempty(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def is_zero(value: Any) -> bool:
    return type(value) is int and value == 0


def check_submission_records(value: Any, label: str, errors: list[str]) -> None:
    """Inspect structured provenance only, without interpreting prose as a call."""
    if isinstance(value, list):
        for index, item in enumerate(value):
            check_submission_records(item, f"{label}[{index}]", errors)
    if not isinstance(value, dict):
        return
    for key, item in value.items():
        field = re.sub(r"[^a-z0-9]", "", key.lower())
        location = f"{label}.{key}"
        if "meshy" in field and item not in (None, False, 0, "", [], {}):
            errors.append(f"{location}: Meshy authorization/submission records are prohibited")
        if field in {"provider", "apimodel", "taskid", "url", "endpoint", "pricingsource"}:
            if isinstance(item, str) and "meshy" in item.lower():
                errors.append(f"{location}: Meshy provenance is prohibited")
        if field in {"consumedcredits", "creditsconsumed", "chargedcredits", "costcredits"}:
            if not is_zero(item):
                errors.append(f"{location}: recorded credit consumption must be integer zero")
        check_submission_records(item, location, errors)


def inspect_glb(path: Path) -> str:
    """Check actual bytes, GLB 2 container metadata, and nonempty mesh positions."""
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        stream.seek(0)
        header = stream.read(20)
        if len(header) != 20:
            raise ValueError("GLB header is truncated")
        magic, version, length, json_length, chunk_type = struct.unpack("<4sIIII", header)
        if magic != b"glTF" or version != 2 or length != path.stat().st_size:
            raise ValueError("expected a complete GLB version 2 container")
        if chunk_type != 0x4E4F534A or json_length % 4 or not 0 < json_length <= length - 20:
            raise ValueError("GLB must start with a correctly sized JSON chunk")
        document = json.loads(stream.read(json_length))
        if not isinstance(document, dict) or document.get("asset", {}).get("version") != "2.0":
            raise ValueError("GLB asset.version must be 2.0")
        accessors = document.get("accessors", [])
        positions = [
            primitive.get("attributes", {}).get("POSITION")
            for mesh in document.get("meshes", [])
            for primitive in mesh.get("primitives", [])
        ]
        if not positions or any(
            type(index) is not int or not 0 <= index < len(accessors)
            or accessors[index].get("type") != "VEC3"
            or type(accessors[index].get("count")) is not int
            or accessors[index]["count"] < 3
            for index in positions
        ):
            raise ValueError("GLB requires nonempty mesh POSITION accessors")
        binary_bytes = 0
        while stream.tell() < length:
            chunk_header = stream.read(8)
            if len(chunk_header) != 8:
                raise ValueError("GLB chunk header is truncated")
            chunk_length, kind = struct.unpack("<II", chunk_header)
            if chunk_length % 4 or stream.tell() + chunk_length > length:
                raise ValueError("GLB chunk length is invalid")
            if kind == 0x004E4942:
                binary_bytes += chunk_length
            stream.seek(chunk_length, 1)
        if binary_bytes == 0:
            raise ValueError("accepted GLB must contain embedded binary geometry")
    return digest


def check_accepted_mesh(
    room: Path, asset: dict, attempts: list[dict], owners: dict, errors: list[str]
) -> bool:
    label = f"{room.name}/{asset.get('id')}"
    accepted = asset.get("acceptedMesh")
    if not isinstance(accepted, dict):
        errors.append(f"{label}: acceptedMesh must be an object")
        return False
    task_id = accepted.get("taskId")
    matching = [attempt for attempt in attempts if attempt.get("taskId") == task_id]
    if not isinstance(task_id, str) or not task_id.strip() or len(matching) != 1:
        errors.append(f"{label}: acceptedMesh.taskId must match exactly one recorded attempt")
    elif matching[0].get("status") not in SUCCESS_STATUSES:
        errors.append(f"{label}: acceptedMesh must reference a successful WorkBuddy attempt")
    if accepted.get("provider", PROVIDER) != PROVIDER:
        errors.append(f"{label}: acceptedMesh.provider must be {PROVIDER}")
    value = accepted.get("path")
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{label}: acceptedMesh.path is required")
        return False
    path = (room / value).resolve()
    if Path(value).is_absolute() or not path.is_relative_to(room.resolve()) or path.suffix.lower() != ".glb":
        errors.append(f"{label}: acceptedMesh.path must be a room-local GLB")
        return False
    expected_hash = accepted.get("sha256")
    if not isinstance(expected_hash, str) or re.fullmatch(r"[0-9a-fA-F]{64}", expected_hash) is None:
        errors.append(f"{label}: acceptedMesh.sha256 must contain 64 hexadecimal characters")
        return False
    try:
        actual_hash = inspect_glb(path)
    except (OSError, ValueError, TypeError, AttributeError, KeyError, struct.error) as error:
        errors.append(f"{label}: invalid accepted GLB: {error}")
        return False
    if actual_hash != expected_hash.lower():
        errors.append(f"{label}: acceptedMesh.sha256 does not match GLB bytes")
        return False
    for kind, identity in (("path", str(path)), ("sha256", actual_hash)):
        previous = owners.setdefault((kind, identity), label)
        if previous != label:
            errors.append(f"{label}: independent asset shares accepted {kind} with {previous}")
    return True


def check_wave(package: Path, gate: str) -> tuple[list[str], dict]:
    errors: list[str] = []
    owners: dict = {}
    accepted_count = 0
    asset_count = 0
    for room_id, expected_ids in WAVE_ASSETS.items():
        room = package.parent / room_id
        try:
            props = read_object(room / "props.json")
            reviews = read_object(room / "milestone-reviews.json")
        except (OSError, ValueError) as error:
            errors.append(str(error))
            continue
        for name, document, schema in (
            ("props.json", props, "game-room.prop-manifest.v1"),
            ("milestone-reviews.json", reviews, "game-room.milestone-reviews.v1"),
        ):
            if document.get("roomId") != room_id or document.get("schema") != schema:
                errors.append(f"{room_id}/{name}: room identity/schema mismatch")
        review = reviews.get("function", {})
        if (
            review.get("status") != "approved"
            or review.get("approvedBy") != "human-approved"
            or not nonempty(review.get("approvedAt"))
        ):
            errors.append(f"{room_id}: Function requires dated human-approved signoff")
        generation = props.get("generation", {})
        if not isinstance(generation, dict):
            errors.append(f"{room_id}: generation must be an object")
            continue
        if generation.get("provider") != PROVIDER or generation.get("apiModel") != "hunyuan3d":
            errors.append(f"{room_id}: provider/model must be {PROVIDER}/hunyuan3d")
        for field in ZERO_FIELDS:
            if not is_zero(generation.get(field)):
                errors.append(f"{room_id}: generation.{field} must be integer zero")
        if generation.get("meshyCallsAllowed") is not False:
            errors.append(f"{room_id}: generation.meshyCallsAllowed must be false")
        if generation.get("assetMergingAllowed") is not False:
            errors.append(f"{room_id}: generation.assetMergingAllowed must be false")
        if type(generation.get("independentAssetCount")) is not int or generation["independentAssetCount"] != 5:
            errors.append(f"{room_id}: generation.independentAssetCount must equal 5")
        if type(generation.get("totalIndependentAssets")) is not int or generation["totalIndependentAssets"] != 20:
            errors.append(f"{room_id}: generation.totalIndependentAssets must equal 20")
        check_submission_records(generation, f"{room_id}.generation", errors)
        assets = props.get("assets", [])
        if not isinstance(assets, list) or any(not isinstance(asset, dict) for asset in assets):
            errors.append(f"{room_id}: assets must be an array of objects")
            continue
        ids = [asset.get("id") for asset in assets]
        if len(ids) != 5 or any(not isinstance(item, str) for item in ids) or set(ids) != expected_ids:
            errors.append(f"{room_id}: all five original independent asset IDs are required")
        asset_count += len(assets)
        for asset in assets:
            label = f"{room_id}/{asset.get('id')}"
            image = asset.get("image", {})
            if image.get("approved") is not True or image.get("approvedBy") != "human-approved":
                errors.append(f"{label}: image approval must be human-approved")
            if asset.get("provider", PROVIDER) != PROVIDER:
                errors.append(f"{label}: asset.provider must be {PROVIDER}")
            check_submission_records(asset, label, errors)
            attempts = asset.get("attempts", [])
            if not isinstance(attempts, list) or any(not isinstance(item, dict) for item in attempts):
                errors.append(f"{label}: attempts must be an array of objects")
                continue
            seen_tasks = set()
            for attempt in attempts:
                task_id = attempt.get("taskId")
                if attempt.get("provider") != PROVIDER or not is_zero(attempt.get("consumedCredits")):
                    errors.append(f"{label}: every attempt requires WorkBuddy provenance and integer zero credits")
                if not isinstance(task_id, str) or not task_id.strip():
                    errors.append(f"{label}: every attempt requires a taskId")
                    continue
                previous = owners.setdefault(("taskId", task_id), label)
                if task_id in seen_tasks or previous != label:
                    errors.append(f"{label}: taskId is duplicated or shared with {previous}")
                seen_tasks.add(task_id)
            required = room.resolve() == package and gate in {"form", "runtime"}
            if asset.get("acceptedMesh") is None:
                if required:
                    errors.append(f"{label}: acceptedMesh is required for the requested gate")
                continue
            accepted_count += check_accepted_mesh(room, asset, attempts, owners, errors)
    if asset_count != 20:
        errors.append("Wave 1 requires exactly 20 independent assets across four rooms")
    return errors, {
        "roomCount": len(WAVE_ASSETS),
        "independentAssetCount": asset_count,
        "verifiedAcceptedMeshCount": accepted_count,
        "provider": PROVIDER,
        "creditPolicy": "integer-zero-only",
        "meshyEvidenceScope": "generation and asset submission records in the four room manifests",
    }


def validate_room(
    package: Path, gate: str, *, scripts: Path = DEFAULT_SCRIPTS, preflight: bool | None = None
) -> dict:
    package = package.resolve()
    if gate not in {"function", "form", "runtime"}:
        raise ValueError(f"unknown gate {gate!r}")
    if preflight is None:
        preflight = gate == "form"
    if preflight and gate != "form":
        raise ValueError("machine preflight is supported only for --gate form")
    result = {
        "schema": "sansi-shanhe.room-gate-validation.v1",
        "package": str(package),
        "gate": gate,
        "mode": "machine-preflight" if preflight else "strict",
        "humanFormApproval": "unknown",
        "passed": False,
        "message": f"FAIL: {gate} gate",
        "errors": [],
    }
    errors = result["errors"]
    if package.name not in WAVE_ASSETS:
        errors.append("package must be one of the four declared Wave 1 rooms")
        return result
    try:
        wave_errors, result["wave"] = check_wave(package, gate)
        errors.extend(wave_errors)
        reviews = read_object(package / "milestone-reviews.json")
        form = reviews.get("form", {})
        approved = (
            form.get("status") == "approved"
            and form.get("approvedBy") == "human-approved"
            and nonempty(form.get("approvedAt"))
        )
        pending = (
            form.get("status") == "pending"
            and form.get("approvedBy") in (None, "")
            and form.get("approvedAt") in (None, "")
        )
        result["humanFormApproval"] = "approved" if approved else "pending" if pending else "invalid"
        if preflight and not pending:
            errors.append("Form preflight requires an unstamped pending human Form review")
        if gate in {"form", "runtime"} and not preflight and not approved:
            errors.append("strict validation requires dated human-approved Form signoff")
        official_validate, result["upstream"] = load_contract(scripts.resolve(), preflight=preflight)
        errors.extend(official_validate(package, gate))
    except (OSError, ValueError, TypeError, AttributeError, KeyError) as error:
        errors.append(f"contract could not be validated: {error}")
    result["passed"] = not errors
    result["message"] = f"{'PASS' if result['passed'] else 'FAIL'}: {gate} gate"
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("--gate", choices=("function", "form", "runtime"), default="runtime")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--preflight", action="store_true", help="Form technical readiness, the default for --gate form")
    mode.add_argument("--strict", action="store_true", help="require actual human Form approval")
    parser.add_argument("--official-scripts", type=Path, default=DEFAULT_SCRIPTS)
    parser.add_argument("--json", action="store_true", help="emit the validation result as JSON on stdout")
    args = parser.parse_args()
    if args.preflight and args.gate != "form":
        parser.error("--preflight requires --gate form")
    preflight = args.gate == "form" and not args.strict
    result = validate_room(args.package, args.gate, scripts=args.official_scripts, preflight=preflight)
    if args.json:
        print(json.dumps(result, ensure_ascii=True, indent=2))
    else:
        print(f"MODE: {result['mode']}")
        print(f"humanFormApproval: {result['humanFormApproval']}")
        if "upstream" in result:
            print(f"officialContract: {result['upstream']['source']}")
            print(f"officialContractSha256: {result['upstream']['sha256']}")
        for error in result["errors"]:
            print(f"FAIL: {error}")
        print(result.get("message", f"FAIL: {args.gate} gate"))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
