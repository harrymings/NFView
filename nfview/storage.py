"""Centralized per-user application storage, universal collections, and legacy dot-file migration."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import threading
from typing import Any

_STORAGE_LOCK = threading.RLock()

LEGACY_SETTINGS_NAME = ".image-screener-settings.json"
LEGACY_CACHE_NAME = ".image-screener-cache.json"
LEGACY_DATES_NAME = ".image-screener-dates.json"
LEGACY_REVIEW_NAME = ".image-screener-review.json"
LEGACY_PREVIEWS_DIR = ".image-screener-previews"


def get_appdata_dir() -> Path:
    """Return NFView's central per-user data directory (supports NFVIEW_APPDATA_DIR override for tests)."""
    override = os.environ.get("NFVIEW_APPDATA_DIR", "").strip()
    if override:
        return Path(override).resolve()
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(base) / "NFView"
    base = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(base) / "NFView"


def canonical_path(path: Path | str) -> str:
    """Normalize a filesystem path to its canonical absolute string."""
    return os.path.normpath(str(Path(path).resolve()))


def norm_key(path_or_str: Path | str) -> str:
    """Case-normalized canonical key suitable for Windows/POSIX path deduplication."""
    return os.path.normcase(canonical_path(path_or_str))


def folder_storage_id(source: Path) -> str:
    """Stable short hash identifying a photo folder inside %LOCALAPPDATA%/NFView."""
    return hashlib.sha256(norm_key(source).encode("utf-8")).hexdigest()[:24]


def app_settings_path() -> Path:
    return get_appdata_dir() / "settings.json"


def collections_path() -> Path:
    return get_appdata_dir() / "collections.json"


def exports_registry_path() -> Path:
    return get_appdata_dir() / "exports.json"


def studio_profile_dir() -> Path:
    return get_appdata_dir() / "studio-profile"


def folder_data_dir(source: Path) -> Path:
    return get_appdata_dir() / "folders" / folder_storage_id(source)


def folder_review_path(source: Path) -> Path:
    return folder_data_dir(source) / "review.json"


def folder_scores_path(source: Path) -> Path:
    return folder_data_dir(source) / "scores.json"


def folder_dates_path(source: Path) -> Path:
    return folder_data_dir(source) / "dates.json"


def folder_settings_path(source: Path) -> Path:
    return folder_data_dir(source) / "settings.json"


def folder_thumbs_dir(source: Path) -> Path:
    return get_appdata_dir() / "thumbnails" / folder_storage_id(source)


def read_json_dict(path: Path) -> dict[str, Any]:
    """Read a JSON object safely, auto-healing accidental trailing double-brace corruption."""
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return {}
    try:
        data = json.loads(text)
    except ValueError:
        stripped = text.rstrip()
        if stripped.endswith("}}"):
            try:
                data = json.loads(stripped[:-1])
            except ValueError:
                return {}
        else:
            return {}
    return data if isinstance(data, dict) else {}


def write_json_atomic(path: Path, payload: dict[str, Any]) -> bool:
    """Write a JSON object atomically using a unique temporary file."""
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        tmp.replace(path)
        return True
    except OSError:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        return False


def _dedupe_paths(items: list[str]) -> list[str]:
    by_norm: dict[str, str] = {}
    for item in items:
        text = str(item).strip()
        if not text:
            continue
        try:
            canon = canonical_path(text)
        except OSError:
            canon = os.path.normpath(text)
        nk = os.path.normcase(canon)
        if nk not in by_norm:
            by_norm[nk] = canon
    return [by_norm[k] for k in sorted(by_norm)]


def load_universal_lists() -> dict[str, list[str]]:
    """Load global custom collections shared across all folders."""
    with _STORAGE_LOCK:
        data = read_json_dict(collections_path())
        raw = data.get("lists", {})
        if not isinstance(raw, dict):
            return {}
        result: dict[str, list[str]] = {}
        for name, members in raw.items():
            clean_name = str(name).strip()
            if not clean_name or not isinstance(members, list):
                continue
            result[clean_name] = _dedupe_paths([str(m) for m in members])
        return result


def save_universal_lists(lists_map: dict[str, list[str]]) -> bool:
    """Persist global custom collections to %LOCALAPPDATA%/NFView/collections.json."""
    with _STORAGE_LOCK:
        cleaned: dict[str, list[str]] = {}
        for name in sorted(lists_map, key=lambda n: n.casefold()):
            clean_name = str(name).strip()
            if not clean_name:
                continue
            cleaned[clean_name] = _dedupe_paths(list(lists_map[name]))
        return write_json_atomic(collections_path(), {"version": 1, "lists": cleaned})


def merge_folder_lists_into_universal(source: Path, raw_lists: dict[str, Any]) -> None:
    """Merge per-folder legacy relative/absolute list memberships into the universal store."""
    with _STORAGE_LOCK:
        u_lists = load_universal_lists()
        changed = False
        for raw_name, members in raw_lists.items():
            clean_name = str(raw_name).strip()
            if not clean_name or not isinstance(members, list):
                continue
            target_name = next((n for n in u_lists if n.casefold() == clean_name.casefold()), clean_name)
            existing = list(u_lists.get(target_name, []))
            existing_norms = {os.path.normcase(os.path.normpath(p)) for p in existing}
            if target_name not in u_lists:
                u_lists[target_name] = existing
                changed = True
            for member in members:
                if not isinstance(member, str) or not member.strip():
                    continue
                mp = Path(member)
                abs_p = canonical_path(mp if mp.is_absolute() else (source / mp))
                nk = os.path.normcase(abs_p)
                if nk not in existing_norms:
                    existing.append(abs_p)
                    existing_norms.add(nk)
                    changed = True
            u_lists[target_name] = existing
        if changed:
            save_universal_lists(u_lists)


def remove_photo_from_universal_lists(photo_path: Path) -> None:
    """Drop a deleted photo path from every universal collection."""
    target_norm = norm_key(photo_path)
    with _STORAGE_LOCK:
        u_lists = load_universal_lists()
        changed = False
        for name in list(u_lists):
            filtered = [p for p in u_lists[name] if os.path.normcase(os.path.normpath(p)) != target_norm]
            if len(filtered) != len(u_lists[name]):
                u_lists[name] = filtered
                changed = True
        if changed:
            save_universal_lists(u_lists)


def register_export_folder(destination: Path) -> None:
    """Record an export folder in exports.json so recursive scans skip it without a marker file."""
    dest_canon = canonical_path(destination)
    dest_norm = os.path.normcase(dest_canon)
    with _STORAGE_LOCK:
        data = read_json_dict(exports_registry_path())
        raw = data.get("folders", [])
        folders = [str(p) for p in raw if isinstance(p, str)] if isinstance(raw, list) else []
        if not any(os.path.normcase(os.path.normpath(p)) == dest_norm for p in folders):
            folders.append(dest_canon)
            write_json_atomic(exports_registry_path(), {"version": 1, "folders": _dedupe_paths(folders)})


def load_registered_export_norms() -> set[str]:
    """Return case-normalized paths of registered export destinations."""
    with _STORAGE_LOCK:
        data = read_json_dict(exports_registry_path())
        raw = data.get("folders", [])
        if not isinstance(raw, list):
            return set()
        return {
            os.path.normcase(os.path.normpath(str(p)))
            for p in raw
            if isinstance(p, str) and p.strip()
        }


def migrate_legacy_folder_files(source: Path) -> None:
    """Migrate old .image-screener-* files out of a photo folder into central AppData and remove them."""
    if not source.is_dir():
        return
    with _STORAGE_LOCK:
        legacy_settings = source / LEGACY_SETTINGS_NAME
        if legacy_settings.is_file():
            data = read_json_dict(legacy_settings)
            if data and not folder_settings_path(source).is_file():
                write_json_atomic(folder_settings_path(source), data)
            try:
                legacy_settings.unlink(missing_ok=True)
            except OSError:
                pass

        legacy_cache = source / LEGACY_CACHE_NAME
        if legacy_cache.is_file():
            data = read_json_dict(legacy_cache)
            if data and not folder_scores_path(source).is_file():
                write_json_atomic(folder_scores_path(source), data)
            try:
                legacy_cache.unlink(missing_ok=True)
            except OSError:
                pass

        legacy_dates = source / LEGACY_DATES_NAME
        if legacy_dates.is_file():
            data = read_json_dict(legacy_dates)
            if data and not folder_dates_path(source).is_file():
                write_json_atomic(folder_dates_path(source), data)
            try:
                legacy_dates.unlink(missing_ok=True)
            except OSError:
                pass

        legacy_review = source / LEGACY_REVIEW_NAME
        if legacy_review.is_file():
            data = read_json_dict(legacy_review)
            if data:
                if isinstance(data.get("lists"), dict) and data["lists"]:
                    merge_folder_lists_into_universal(source, data["lists"])
                existing = read_json_dict(folder_review_path(source))
                merged_rot = {}
                for src_map in (existing.get("rotations", {}), data.get("rotations", {})):
                    if isinstance(src_map, dict):
                        for k, deg in src_map.items():
                            if isinstance(deg, (int, float)) and int(deg) % 360 in (90, 180, 270):
                                merged_rot[str(k)] = int(deg) % 360
                merged_review: dict[str, Any] = {
                    "version": 2,
                    "folder": canonical_path(source),
                    "favourites": sorted(
                        set(existing.get("favourites", []) if isinstance(existing.get("favourites"), list) else [])
                        | set(data.get("favourites", []) if isinstance(data.get("favourites"), list) else [])
                    ),
                    "rejected": sorted(
                        set(existing.get("rejected", []) if isinstance(existing.get("rejected"), list) else [])
                        | set(data.get("rejected", []) if isinstance(data.get("rejected"), list) else [])
                    ),
                    "locked": sorted(
                        set(existing.get("locked", []) if isinstance(existing.get("locked"), list) else [])
                        | set(data.get("locked", []) if isinstance(data.get("locked"), list) else [])
                    ),
                }
                if merged_rot:
                    merged_review["rotations"] = {k: merged_rot[k] for k in sorted(merged_rot)}
                write_json_atomic(folder_review_path(source), merged_review)
            try:
                legacy_review.unlink(missing_ok=True)
            except OSError:
                pass

        legacy_previews = source / LEGACY_PREVIEWS_DIR
        if legacy_previews.is_dir():
            shutil.rmtree(legacy_previews, ignore_errors=True)
