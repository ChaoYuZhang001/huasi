"""Regression coverage for the WorkBuddy policy and the bounded upstream hooks."""

from __future__ import annotations

from copy import deepcopy
import hashlib
import json
from pathlib import Path
import struct
import tempfile
import unittest

from upstream_contract import DEFAULT_SCRIPTS, load_contract
from validate_room import PROVIDER, WAVE_ASSETS, validate_room


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
ROOM = "fenzhou-tavern"


def write_json(path: Path, document: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(document), encoding="utf-8")


def triangle_glb(identity: str) -> bytes:
    document = {
        "asset": {"version": "2.0", "generator": "room-gates test fixture"},
        "extras": {"identity": identity},
        "buffers": [{"byteLength": 36}],
        "bufferViews": [{"buffer": 0, "byteLength": 36}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
    }
    encoded = json.dumps(document).encode("utf-8")
    encoded += b" " * (-len(encoded) % 4)
    binary = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0)
    return (
        struct.pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(binary))
        + struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
        + struct.pack("<II", len(binary), 0x004E4942) + binary
    )


def touch_artifacts(room: Path, value) -> None:
    if isinstance(value, list):
        for item in value:
            touch_artifacts(room, item)
    elif isinstance(value, dict):
        for item in value.values():
            touch_artifacts(room, item)
    elif isinstance(value, str) and Path(value).suffix:
        path = (room / value).resolve()
        if not path.is_relative_to(room.resolve()):
            raise ValueError("test artifact must stay inside its temporary room")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch(exist_ok=True)


class CompatibilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.templates = {}
        for room_id in WAVE_ASSETS:
            cls.templates[room_id] = {
                path.name: json.loads(path.read_text(encoding="utf-8-sig"))
                for path in (REPO / "rooms" / room_id).glob("*.json")
                if path.name in {
                    "room-brief.json", "plan-metadata.json", "props.json",
                    "room-layout.json", "openings.json", "milestone-reviews.json",
                    "final-report.json",
                }
            }

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix=".test-", dir=HERE)
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.package = self.root / "rooms" / ROOM
        for room_id, source in self.templates.items():
            room = self.root / "rooms" / room_id
            documents = deepcopy(source)
            props = documents["props.json"]
            props["generation"] = {
                "provider": PROVIDER, "apiModel": "hunyuan3d",
                "creditsPerTexturedTask": 0, "hardCreditCeiling": 0,
                "maxChargedAttemptsPerAsset": 0, "consumedCredits": 0,
                "meshyCallsAllowed": False, "assetMergingAllowed": False,
                "independentAssetCount": 5, "totalIndependentAssets": 20,
            }
            for asset in props["assets"]:
                asset["image"].update(approved=True, approvedBy="human-approved")
                asset.pop("acceptedMesh", None)
                asset["attempts"] = []
                if room_id == ROOM:
                    data = triangle_glb(asset["id"])
                    path = f"assets/{asset['id']}.glb"
                    (room / path).parent.mkdir(parents=True, exist_ok=True)
                    (room / path).write_bytes(data)
                    task_id = f"workbuddy-test-{asset['id']}"
                    asset["attempts"] = [{
                        "provider": PROVIDER, "taskId": task_id,
                        "status": "SUCCEEDED", "consumedCredits": 0,
                    }]
                    asset["acceptedMesh"] = {
                        "path": path, "taskId": task_id,
                        "sha256": hashlib.sha256(data).hexdigest(),
                    }
            reviews = documents["milestone-reviews.json"]
            reviews["function"].update(
                status="approved", approvedBy="human-approved", approvedAt="2026-12-04"
            )
            reviews["form"] = {
                "status": "pending", "approvedBy": "", "approvedAt": "",
                "strangestElement": "Documented review focus.",
                "evidence": ["renders/corner-nw.png"],
            }
            report = documents["final-report.json"]
            report["gates"] = {"function": True, "form": False, "runtime": False}
            report["formChecks"] = {key: True for key in report["formChecks"]}
            for name, document in documents.items():
                write_json(room / name, document)
            brief = documents["room-brief.json"]
            touch_artifacts(room, brief["artifacts"])
            touch_artifacts(room, [asset["image"]["source"] for asset in props["assets"]])
            touch_artifacts(room, [
                [opening["mask"], opening["cutter"]]
                for opening in documents["openings.json"]["openings"]
            ])
            touch_artifacts(room, reviews["function"]["evidence"])
            touch_artifacts(room, reviews["form"]["evidence"])
            touch_artifacts(room, report["reviewRenders"])

    def edit(self, name: str, mutate, room_id: str = ROOM):
        path = self.root / "rooms" / room_id / name
        document = json.loads(path.read_text(encoding="utf-8"))
        mutate(document)
        write_json(path, document)

    def validate(self, **kwargs):
        return validate_room(self.package, "form", **kwargs)

    def assert_failure(self, text: str, **kwargs):
        result = self.validate(**kwargs)
        self.assertFalse(result["passed"], result)
        self.assertIn(text, "\n".join(result["errors"]))

    def test_preflight_passes_with_fifteen_waiting_and_unchanged_pending_review(self):
        before = {path: path.read_bytes() for path in self.root.rglob("*") if path.is_file()}
        official_source = DEFAULT_SCRIPTS / "room_contracts.py"
        official_before = official_source.read_bytes()
        result = self.validate()
        self.assertTrue(result["passed"], result)
        self.assertEqual(result["message"], "PASS: form gate")
        self.assertEqual(result["mode"], "machine-preflight")
        self.assertEqual(result["humanFormApproval"], "pending")
        self.assertEqual(result["wave"]["independentAssetCount"], 20)
        self.assertEqual(result["wave"]["verifiedAcceptedMeshCount"], 5)
        self.assertEqual(result["upstream"]["formApprovalChecksDeferred"], 2)
        self.assertEqual(before, {path: path.read_bytes() for path in before})
        self.assertEqual(official_before, official_source.read_bytes())

    def test_strict_mode_requires_actual_human_form_signoff(self):
        self.assert_failure("explicit approval", preflight=False)
        self.edit("milestone-reviews.json", lambda doc: doc["form"].update(
            status="approved", approvedBy="human-approved", approvedAt="2026-12-04"
        ))
        self.edit("final-report.json", lambda doc: doc["gates"].update(form=True))
        result = self.validate(preflight=False)
        self.assertTrue(result["passed"], result)
        self.assertEqual(result["humanFormApproval"], "approved")

    def test_agent_approval_and_pending_review_stamps_are_rejected(self):
        for update in (
            {"status": "approved", "approvedBy": "agent:preflight", "approvedAt": "2026-12-04"},
            {"status": "pending", "approvedBy": "human-approved"},
        ):
            with self.subTest(update=update):
                self.edit("milestone-reviews.json", lambda doc: doc["form"].update(update))
                self.assert_failure("unstamped pending")

    def test_credit_types_missing_and_nonzero_values_are_rejected(self):
        for value in (1, -1, False, 0.0, None):
            with self.subTest(value=value):
                self.edit("props.json", lambda doc: doc["generation"].update(consumedCredits=value))
                self.assert_failure("integer zero")
        self.edit("props.json", lambda doc: doc["generation"].pop("consumedCredits"))
        self.assert_failure("integer zero")

    def test_attempt_credit_and_provider_cannot_be_hidden_by_generation_policy(self):
        self.edit("props.json", lambda doc: doc["assets"][0]["attempts"][0].update(
            provider="meshy", consumedCredits=5
        ))
        self.assert_failure("WorkBuddy provenance")

    def test_meshy_submission_in_waiting_room_is_rejected(self):
        self.edit("props.json", lambda doc: doc["generation"].update(meshySubmissions=1), "sansi-teahouse")
        self.assert_failure("Meshy authorization/submission")

    def test_workbuddy_provider_is_required_in_each_room(self):
        self.edit("props.json", lambda doc: doc["generation"].update(provider="meshy"), "sansi-teahouse")
        self.assert_failure("provider/model must be")

    def test_incense_and_brazier_must_remain_separate_original_assets(self):
        self.edit("props.json", lambda doc: doc["assets"].pop(2), "shaolin-great-hall")
        self.assert_failure("five original independent asset IDs")
        self.assert_failure("exactly 20 independent")

    def test_human_function_and_image_signoff_required_for_all_twenty(self):
        self.edit("milestone-reviews.json", lambda doc: doc["function"].update(approvedBy="agent"), "water-curtain-cave")
        self.edit("props.json", lambda doc: doc["assets"][0]["image"].update(approvedBy="agent"), "sansi-teahouse")
        self.assert_failure("Function requires dated human-approved")
        self.assert_failure("image approval must be human-approved")

    def test_hash_mismatch_and_non_glb_are_rejected(self):
        self.edit("props.json", lambda doc: doc["assets"][0]["acceptedMesh"].update(sha256="0" * 64))
        self.assert_failure("does not match GLB bytes")
        data = b"not a GLB file"
        self.edit("props.json", lambda doc: doc["assets"][0]["acceptedMesh"].update(sha256=hashlib.sha256(data).hexdigest()))
        document = json.loads((self.package / "props.json").read_text())
        (self.package / document["assets"][0]["acceptedMesh"]["path"]).write_bytes(data)
        self.assert_failure("invalid accepted GLB")

    def test_duplicate_task_and_shared_asset_bytes_are_rejected(self):
        def share_mesh(doc):
            first, second = doc["assets"][:2]
            second["acceptedMesh"] = deepcopy(first["acceptedMesh"])
            second["attempts"] = deepcopy(first["attempts"])
        self.edit("props.json", share_mesh)
        self.assert_failure("taskId is duplicated or shared")
        self.assert_failure("independent asset shares accepted")

    def test_distinct_tasks_and_paths_cannot_share_accepted_mesh_bytes(self):
        path = self.package / "props.json"
        props = json.loads(path.read_text(encoding="utf-8"))
        first, second = props["assets"][:2]
        data = (self.package / first["acceptedMesh"]["path"]).read_bytes()
        (self.package / second["acceptedMesh"]["path"]).write_bytes(data)
        second["acceptedMesh"]["sha256"] = first["acceptedMesh"]["sha256"]
        write_json(path, props)
        self.assert_failure("shares accepted sha256")

    def test_target_room_requires_all_five_accepted_meshes(self):
        self.edit("props.json", lambda doc: doc["assets"][0].pop("acceptedMesh"))
        self.assert_failure("acceptedMesh is required")

    def test_accepted_mesh_requires_completed_matching_attempt(self):
        self.edit("props.json", lambda doc: doc["assets"][0]["attempts"][0].update(status="IN_PROGRESS"))
        self.assert_failure("successful WorkBuddy attempt")
        self.assert_failure("unresolved Meshy work")  # Official diagnostic is preserved.

    def test_accepted_path_cannot_escape_room(self):
        self.edit("props.json", lambda doc: doc["assets"][0]["acceptedMesh"].update(path="../outside.glb"))
        self.assert_failure("room-local GLB")

    def test_unrelated_official_contract_errors_remain_enforced(self):
        cases = (
            ("plan-metadata.json", lambda doc: doc.update(layers=[]), "reflected-ceiling layers"),
            ("room-brief.json", lambda doc: doc.update(purpose=""), "purpose is required"),
            ("room-layout.json", lambda doc: doc["instances"][0].update(assetId="missing"), "unknown asset"),
            ("openings.json", lambda doc: doc["openings"][0].update(approved=False), "not approved"),
            ("final-report.json", lambda doc: doc["formChecks"].update(shell=False), "formChecks.shell"),
            ("milestone-reviews.json", lambda doc: doc["form"].update(evidence=[]), "existing evidence"),
            ("milestone-reviews.json", lambda doc: doc["form"].update(strangestElement=""), "strangestElement"),
        )
        for name, mutate, diagnostic in cases:
            with self.subTest(diagnostic=diagnostic):
                path = self.package / name
                before = path.read_bytes()
                self.edit(name, mutate)
                self.assert_failure(diagnostic)
                path.write_bytes(before)
        (self.package / "renders/corner-nw.png").unlink()
        self.assert_failure("corner renders")

    def test_runtime_cannot_use_form_preflight(self):
        with self.assertRaisesRegex(ValueError, "only for --gate form"):
            validate_room(self.package, "runtime", preflight=True)
        result = validate_room(self.package, "runtime")
        self.assertFalse(result["passed"])
        self.assertEqual(result["mode"], "strict")
        self.assertIn("runtimeChecks.performance", "\n".join(result["errors"]))

    def test_function_uses_original_function_evidence_requirements(self):
        result = validate_room(self.package, "function")
        self.assertTrue(result["passed"], result)
        self.edit("milestone-reviews.json", lambda doc: doc["function"].update(evidence=[]))
        result = validate_room(self.package, "function")
        self.assertFalse(result["passed"])
        self.assertIn("Function gate: existing evidence", "\n".join(result["errors"]))

    def test_changed_upstream_contract_fails_closed(self):
        source = (DEFAULT_SCRIPTS / "room_contracts.py").read_text(encoding="utf-8")
        source = source.replace("props.json: generation must use Meshy model meshy-5", "upstream changed")
        scripts = self.root / "official-scripts"
        scripts.mkdir()
        (scripts / "room_contracts.py").write_text(source, encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "unsupported official contract"):
            load_contract(scripts, preflight=True)
        self.assert_failure("unsupported official contract", scripts=scripts)


if __name__ == "__main__":
    unittest.main()
