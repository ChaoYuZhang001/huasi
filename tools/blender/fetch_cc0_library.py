"""Fetch the CC0 reference assets used by the Fenzhou Tavern scene.

The script deliberately uses only Python's standard library so it can run from
the Blender Python shipped with the project as well as from a regular Python
installation.  Downloads are written beneath this checkout, never to a user
cache.  A partial file is kept out of the asset tree until the HTTP response
has completed and its SHA-256 has been calculated.

Usage::

    python tools/blender/fetch_cc0_library.py
    python tools/blender/fetch_cc0_library.py --force

The five texture maps for a Poly Haven material are represented as individual
manifest entries.  This keeps the manifest useful to Blender import scripts
and makes a missing map visible during review.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import time
from typing import Any, Iterable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


REPO_ROOT = Path(__file__).resolve().parents[2]
ASSET_ROOT = REPO_ROOT / "assets" / "cc0-library"
MANIFEST_PATH = ASSET_ROOT / "manifest.json"
USER_AGENT = "SansiShanhe-CC0-Fetch/1.0 (+https://github.com/)"
DEFAULT_TIMEOUT = 60
MAX_ATTEMPTS = 3
CHUNK_SIZE = 1024 * 1024


PAINTINGS: tuple[dict[str, str], ...] = (
    {
        "id": "juran_buddhist_retreat_960",
        "title": "Juran, Buddhist Retreat in the Mountains",
        "filename": "juran-buddhist-retreat-960.jpg",
        "sourceUrl": "https://openaccess-cdn.clevelandart.org/1959.348/1959.348_web.jpg",
        "relativeDir": "paintings",
    },
    {
        "id": "dong_qichang_mt_qingbian_1617",
        "title": "Dong Qichang, Mt. Qingbian",
        "filename": "dong-qichang-mt-qingbian-1617.jpg",
        "sourceUrl": "https://openaccess-cdn.clevelandart.org/1980.10/1980.10_web.jpg",
        "relativeDir": "paintings",
    },
    {
        "id": "wang_yuanqi_bamboo_mountains_1694",
        "title": "Wang Yuanqi, Bamboo and Distant Mountains",
        "filename": "wang-yuanqi-bamboo-mountains-1694.jpg",
        "sourceUrl": "https://openaccess-cdn.clevelandart.org/1953.629/1953.629_web.jpg",
        "relativeDir": "paintings",
    },
)


OPTIONAL_REFERENCES: tuple[dict[str, str], ...] = (
    {
        "id": "ming_chair_cma_1955_40_1",
        "title": "Ming dynasty armchair reference photograph",
        "filename": "ming-chair-cma-1955-40-1.jpg",
        "sourceUrl": "https://openaccess-cdn.clevelandart.org/1955.40.1/1955.40.1_web.jpg",
        "relativeDir": "refs",
    },
)


TEXTURE_SETS: tuple[dict[str, str], ...] = (
    {
        "id": "worn_cracked_plaster",
        "title": "Worn Cracked Plaster",
    },
    {
        "id": "monastery_stone_floor",
        "title": "Monastery Stone Floor",
    },
    {
        "id": "dark_wood",
        "title": "Dark Wood",
    },
    {
        "id": "dark_wooden_planks",
        "title": "Dark Wooden Planks",
    },
    {
        "id": "grey_roof_01",
        "title": "Grey Roof 01",
    },
)

TEXTURE_MAPS: tuple[str, ...] = ("diff", "nor_gl", "rough", "disp", "ao")
HDRI: dict[str, str] = {
    "id": "aarfontein_dusk_2k",
    "title": "Aarfontein Dusk 2K",
    "filename": "aarfontein_dusk_2k.exr",
    "sourceUrl": "https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/2k/aarfontein_dusk_2k.exr",
}


def _assert_workspace() -> None:
    """Refuse to write outside the requested D: workspace."""

    if REPO_ROOT.drive.upper() != "D:":
        raise RuntimeError(
            f"CC0 downloads must stay on D:, resolved repository is {REPO_ROOT}"
        )


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(CHUNK_SIZE), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _download(url: str, destination: Path, *, force: bool, attempts: int = MAX_ATTEMPTS) -> str:
    """Download *url* and return the resulting SHA-256.

    Existing non-empty files are reused unless ``force`` is set.  A temporary
    sibling is used for each attempt so an interrupted transfer cannot be
    mistaken for a complete asset on the next run.
    """

    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_file() and destination.stat().st_size > 0 and not force:
        return _sha256(destination)

    partial = destination.with_name(destination.name + ".part")
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            if partial.exists():
                partial.unlink()
            request = Request(url, headers={"User-Agent": USER_AGENT})
            with urlopen(request, timeout=DEFAULT_TIMEOUT) as response, partial.open("wb") as stream:
                status = getattr(response, "status", 200)
                if status != 200:
                    raise RuntimeError(f"HTTP {status} for {url}")
                while True:
                    chunk = response.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    stream.write(chunk)
            if not partial.exists() or partial.stat().st_size == 0:
                raise RuntimeError(f"empty response for {url}")
            os.replace(partial, destination)
            return _sha256(destination)
        except (HTTPError, URLError, OSError, RuntimeError) as error:
            last_error = error
            if attempt < attempts:
                time.sleep(min(2 ** (attempt - 1), 4))
    if partial.exists():
        partial.unlink()
    raise RuntimeError(f"failed to download {url} after {attempts} attempts: {last_error}")


def _entry(
    *,
    asset_id: str,
    title: str,
    source_url: str,
    path: Path,
    sha256: str,
    kind: str,
) -> dict[str, str]:
    return {
        "id": asset_id,
        "title": title,
        "license": "CC0-1.0",
        "sourceUrl": source_url,
        "sha256": sha256,
        "localPath": path.relative_to(REPO_ROOT).as_posix(),
        "kind": kind,
    }


def _fetch_simple_assets(
    specs: Iterable[dict[str, str]], *, force: bool, kind: str
) -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    for spec in specs:
        relative = Path("assets") / "cc0-library" / spec["relativeDir"] / spec["filename"]
        destination = REPO_ROOT / relative
        digest = _download(spec["sourceUrl"], destination, force=force)
        entries.append(
            _entry(
                asset_id=spec["id"],
                title=spec["title"],
                source_url=spec["sourceUrl"],
                path=destination,
                sha256=digest,
                kind=kind,
            )
        )
        print(f"fetched {spec['id']} -> {relative} ({digest[:12]})")
    return entries


def _fetch_textures(*, force: bool) -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    for spec in TEXTURE_SETS:
        for map_name in TEXTURE_MAPS:
            filename = f"{spec['id']}_{map_name}_2k.jpg"
            url = (
                "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/"
                f"{spec['id']}/{filename}"
            )
            destination = ASSET_ROOT / "textures" / spec["id"] / filename
            digest = _download(url, destination, force=force)
            entries.append(
                _entry(
                    asset_id=f"{spec['id']}_{map_name}",
                    title=f"{spec['title']} ({map_name})",
                    source_url=url,
                    path=destination,
                    sha256=digest,
                    kind="texture",
                )
            )
            print(f"fetched {spec['id']}:{map_name} -> {destination.relative_to(REPO_ROOT)} ({digest[:12]})")
    return entries


def _fetch_hdri(*, force: bool) -> dict[str, str]:
    destination = ASSET_ROOT / "hdri" / HDRI["filename"]
    digest = _download(HDRI["sourceUrl"], destination, force=force)
    print(f"fetched {HDRI['id']} -> {destination.relative_to(REPO_ROOT)} ({digest[:12]})")
    return _entry(
        asset_id=HDRI["id"],
        title=HDRI["title"],
        source_url=HDRI["sourceUrl"],
        path=destination,
        sha256=digest,
        kind="hdri",
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--force",
        action="store_true",
        help="redownload files even when a non-empty local copy exists",
    )
    parser.add_argument(
        "--skip-optional-chair",
        action="store_true",
        help="skip the reference chair photograph when the network is unavailable",
    )
    args = parser.parse_args(argv)

    _assert_workspace()
    ASSET_ROOT.mkdir(parents=True, exist_ok=True)

    entries: list[dict[str, str]] = []
    entries.extend(_fetch_simple_assets(PAINTINGS, force=args.force, kind="painting"))
    entries.extend(_fetch_textures(force=args.force))
    entries.append(_fetch_hdri(force=args.force))

    if not args.skip_optional_chair:
        try:
            entries.extend(_fetch_simple_assets(OPTIONAL_REFERENCES, force=args.force, kind="reference"))
        except RuntimeError as error:
            print(f"warning: optional chair reference skipped: {error}", file=sys.stderr)

    manifest = {
        "schemaVersion": 1,
        "generatedBy": "tools/blender/fetch_cc0_library.py",
        "license": "CC0-1.0",
        "assets": sorted(entries, key=lambda item: item["id"]),
    }
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {MANIFEST_PATH.relative_to(REPO_ROOT)} ({len(entries)} assets)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
