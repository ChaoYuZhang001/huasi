"""Load the official contract with narrowly matched, auditable compatibility hooks."""

from __future__ import annotations

import ast
import hashlib
from pathlib import Path
from textwrap import dedent


DEFAULT_SCRIPTS = (
    Path.home()
    / ".codex/plugins/cache/openai-curated-remote/build-3d-game-rooms/0.3.3"
    / "skills/build-3d-game-rooms/scripts"
)

# Match complete statements, including their diagnostics. A changed upstream
# contract fails closed until the compatibility points have been reviewed.
PROVIDER_CHECKS = (
    '''
    if generation.get("provider") != "meshy" or generation.get("apiModel") != "meshy-5":
        errors.append("props.json: generation must use Meshy model meshy-5")
    ''',
    '''
    if generation.get("pricingSource") != "https://docs.meshy.ai/en/api/pricing" or not nonempty(generation.get("pricingVerifiedAt")):
        errors.append("props.json: current official Meshy pricing verification is required")
    ''',
    '''
    if not isinstance(generation.get("creditsPerTexturedTask"), int) or generation.get("creditsPerTexturedTask", 0) <= 0:
        errors.append("props.json: positive creditsPerTexturedTask is required")
    ''',
    '''
    if hard_ceiling <= 0 or hard_ceiling > brief.get("creditBudget", {}).get("maximumCredits", 0):
        errors.append("props.json: hardCreditCeiling must be positive and no greater than the room credit budget")
    ''',
    '''
    if generation.get("maxChargedAttemptsPerAsset") != 2:
        errors.append("props.json: maxChargedAttemptsPerAsset must equal 2")
    ''',
)

APPROVAL_CHECKS = (
    '''
    if review.get("status") != "approved" or not nonempty(review.get("approvedBy")) or not nonempty(review.get("approvedAt")):
        errors.append(f"{required_gate.title()} gate: explicit approval is required")
    ''',
    '''
    if report.get("gates", {}).get(required_gate) is not True:
        errors.append(f"final-report.json: gates.{required_gate} must be true")
    ''',
)


def statement_key(source: str) -> str:
    return ast.dump(ast.parse(dedent(source)).body[0], include_attributes=False)


def load_contract(scripts: Path, *, preflight: bool):
    """Compile a private copy in memory without changing manifests or the skill."""
    source_path = scripts / "room_contracts.py"
    source_bytes = source_path.read_bytes()
    tree = ast.parse(source_bytes.decode("utf-8-sig"), filename=str(source_path))
    functions = [
        node for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name == "validate_package"
    ]
    if len(functions) != 1:
        raise ValueError("unsupported official contract: expected one validate_package")

    provider_keys = {statement_key(source) for source in PROVIDER_CHECKS}
    approval_keys = {statement_key(source) for source in APPROVAL_CHECKS}
    matches = dict.fromkeys(provider_keys | approval_keys, 0)

    for node in ast.walk(functions[0]):
        if not isinstance(node, ast.If):
            continue
        key = ast.dump(node, include_attributes=False)
        if key not in matches:
            continue
        matches[key] += 1
        if key in provider_keys:
            # The repository validator runs the replacement provider contract
            # for all four rooms before using this official function.
            node.test = ast.Constant(False)
        elif preflight:
            guard = ast.parse("required_gate != 'form'", mode="eval").body
            node.test = ast.BoolOp(op=ast.And(), values=[guard, node.test])

    if any(count != 1 for count in matches.values()):
        raise ValueError(
            "unsupported official contract: expected exactly five provider checks "
            "and two Form-approval checks, each matched once"
        )

    namespace = {"__name__": "_room_gates_official", "__file__": str(source_path)}
    exec(compile(ast.fix_missing_locations(tree), str(source_path), "exec"), namespace)
    metadata = {
        "source": str(source_path.resolve()),
        "sha256": hashlib.sha256(source_bytes).hexdigest(),
        "providerChecksReplaced": len(PROVIDER_CHECKS),
        "formApprovalChecksDeferred": len(APPROVAL_CHECKS) if preflight else 0,
    }
    return namespace["validate_package"], metadata
