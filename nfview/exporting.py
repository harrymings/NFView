"""Exporting functionality for NFView."""
from __future__ import annotations
import csv
import html
import os
import shutil
import tempfile
import threading
from pathlib import Path


from nfview.models import ImageScore
from nfview.resources import OUTPUT_MARKER, SIDECAR_EXTENSIONS
from nfview.storage import register_export_folder

def export_report(results, cutoff, destination, mode, report_base=None):
    """Write reports beside the copied folder without modifying originals."""
    destination = Path(destination)
    base = Path(report_base) if report_base else destination.parent / (destination.name + "-culling-report")
    rows = [{"filename": str(r.path), "score": r.score,
             "selected": not r.error and r.score >= cutoff,
             "stackable": (not r.error if mode == "stacking" else ""),
             "error": r.error} for r in results]
    with base.with_suffix(".csv").open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=["filename", "score", "selected", "stackable", "error"])
        writer.writeheader()
        writer.writerows(rows)
    headings = "".join("<th>" + k + "</th>" for k in rows[0]) if rows else ""
    body = "".join("<tr>" + "".join("<td>" + html.escape(str(v)) + "</td>" for v in row.values()) + "</tr>" for row in rows)
    base.with_suffix(".html").write_text("<!doctype html><meta charset=utf-8><title>Culling report</title><style>body{background:#11151b;color:#eee;font:15px system-ui;padding:24px}td,th{text-align:left;padding:10px;border-bottom:1px solid #39414e}table{border-collapse:collapse}</style><h1>Culling report</h1><p>Selected means at or above the keep-percent cutoff. Stackable is blank when alignment was not evaluated.</p><table>" + headings + body + "</table>", encoding="utf-8")
    return base.with_suffix(".csv"), base.with_suffix(".html")

def _sidecars_for(path: Path) -> list[Path]:
    """Editor sidecars such as DSC_0001.xmp or DSC_0001.NEF.xmp next to a photo."""
    found = []
    for extension in SIDECAR_EXTENSIONS:
        for candidate in (path.with_suffix(extension), path.with_name(path.name + extension)):
            if candidate.is_file() and candidate not in found:
                found.append(candidate)
    return found


def _same_file_contents(source: Path, target: Path) -> bool:
    if source.stat().st_size != target.stat().st_size:
        return False
    with source.open("rb") as original, target.open("rb") as existing:
        while True:
            chunk = original.read(1024 * 1024)
            if chunk != existing.read(1024 * 1024):
                return False
            if not chunk:
                return True


def _atomic_copy(source: Path, target: Path) -> None:
    """Publish a complete copy without replacing an existing destination."""
    with tempfile.NamedTemporaryFile(dir=target.parent, suffix=".part", delete=False) as handle:
        partial = Path(handle.name)
    try:
        shutil.copy2(source, partial)
        if os.name == "nt":
            partial.rename(target)
        else:
            os.link(partial, target)
    finally:
        partial.unlink(missing_ok=True)


def _copy_photo(source: Path, target: Path) -> tuple[Path, bool]:
    candidate = target
    number = 1
    while True:
        if not candidate.exists():
            try:
                _atomic_copy(source, candidate)
                return candidate, True
            except FileExistsError:
                pass  # Another copy published this name first.
        if candidate.is_file() and _same_file_contents(source, candidate):
            return candidate, False
        number += 1
        candidate = target.with_name(f"{target.stem}_{number}{target.suffix}")


def copy_ranked_images(
    results: list[ImageScore],
    cutoff: float,
    destination: Path,
    source: Path | None = None,
    cancel: threading.Event | None = None,
    *,
    include_sidecars: bool = True,
    write_marker: bool = False,
) -> tuple[int, int]:
    """Copy recommended originals without overwriting anything.

    Subfolders below ``source`` are preserved so photos sharing a filename in
    different folders are all copied. Sidecar files (.xmp/.pp3/.dop) are copied
    only when ``include_sidecars`` is True. No marker file is written unless
    ``write_marker`` is explicitly requested; the destination is recorded in
    NFView's central export registry so scans skip it cleanly.
    """
    destination = Path(destination)
    root = Path(source).resolve() if source else None
    if root and root == destination.resolve():
        raise ValueError("Choose a copy folder separate from the active source folder.")
    destination.mkdir(parents=True, exist_ok=True)
    register_export_folder(destination)
    if write_marker:
        (destination / OUTPUT_MARKER).touch(exist_ok=True)
    copied = 0
    skipped = 0
    for result in results:
        if result.error or result.score < cutoff:
            continue
        if cancel is not None and cancel.is_set():
            break
        relative = Path(result.path.name)
        if root is not None:
            try:
                relative = result.path.resolve().relative_to(root)
            except ValueError:
                pass
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target, created = _copy_photo(result.path, target)
        if created:
            copied += 1
        else:
            skipped += 1
        if include_sidecars:
            for sidecar in _sidecars_for(result.path):
                suffix = sidecar.name[len(result.path.stem):]
                sidecar_target = target.with_name(target.stem + suffix)
                if not sidecar_target.exists():
                    try:
                        _atomic_copy(sidecar, sidecar_target)
                    except FileExistsError:
                        pass
    return copied, skipped
