"""Local HTTP + JSON API server bridging the NFView Python RAW engine to the React Obsidian Studio UI."""
from __future__ import annotations

from collections import OrderedDict
import hashlib
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import math
import mimetypes
import os
from pathlib import Path
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse
import webbrowser

import numpy as np
from PIL import Image

from nfview.exporting import copy_ranked_images, export_report
from nfview.imaging import full_image_for, preview_for
from nfview.metadata import format_metadata_text, read_capture_timestamp, read_photo_metadata, read_xmp_orientation, recorded_focus_boxes
from nfview.models import ImageScore
from nfview.platform import find_photoshop, open_in_editor, open_in_photoshop, read_launch_config, reveal_in_explorer, write_launch_config
from nfview.resources import CONFIG_FILENAME, SUPPORTED_EXTENSIONS
from nfview.scanning import discover_images, load_score_cache, scan_folder
from nfview.storage import (
    canonical_path,
    clear_recent_folders,
    folder_dates_path,
    folder_review_path,
    folder_settings_path,
    folder_thumbs_dir,
    list_directory_browser,
    load_recent_folders,
    load_universal_lists,
    migrate_legacy_folder_files,
    norm_key,
    read_json_dict,
    record_recent_folder,
    remove_photo_from_universal_lists,
    remove_recent_folder,
    save_universal_lists,
    studio_profile_dir,
    write_json_atomic,
)
from nfview.ui.collections import _move_to_recycle_bin


DEFAULT_OVERLAY_SETTINGS: dict[str, Any] = {
    "af_color": "#30d158",
    "peaking_color": "#e6b94c",
    "grid_cols": 3,
    "grid_rows": 3,
    "grid_width": 1,
    "grid_color": "#d4d4d4",
    "custom_guides": [],
    "editor_path": "",
    "auto_scan": True,
}


def _resolve_assets_dir() -> Path:
    """Locate bundled nfview/assets directory (supports source checkout & PyInstaller _MEIPASS)."""
    candidates: list[Path] = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "nfview" / "assets")
        candidates.append(Path(meipass) / "assets")
    candidates.append(Path(__file__).resolve().parent / "assets")
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return candidates[-1]


def resolve_web_dist() -> Path:
    """Locate compiled React frontend assets (supports source checkout & PyInstaller _MEIPASS)."""
    candidates: list[Path] = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "nfview" / "web_dist")
        candidates.append(Path(meipass) / "web_dist")
    candidates.append(Path(__file__).resolve().parent / "web_dist")
    for candidate in candidates:
        if (candidate / "index.html").is_file():
            return candidate
    return candidates[-1]


def _encode_jpeg(image: Image.Image, quality: int = 88) -> bytes:
    buf = io.BytesIO()
    rgb = image.convert("RGB") if image.mode != "RGB" else image
    rgb.save(buf, format="JPEG", quality=quality)
    return buf.getvalue()


_DIALOG_LOCK = threading.Lock()


def _choose_directory_native(title: str, initial_dir: Path | None = None) -> Path | None:
    import tkinter as tk
    from tkinter import filedialog

    if not _DIALOG_LOCK.acquire(blocking=False):
        return None
    try:
        root = tk.Tk()
        root.withdraw()
        try:
            root.attributes("-topmost", True)
            root.lift()
        except tk.TclError:
            pass
        root.update_idletasks()
        try:
            chosen = filedialog.askdirectory(
                parent=root,
                title=title,
                initialdir=str(initial_dir) if (initial_dir and initial_dir.is_dir()) else None,
            )
        finally:
            root.destroy()
        return Path(chosen) if chosen else None
    finally:
        _DIALOG_LOCK.release()


class StudioState:
    """Thread-safe controller owning scan, preview cache, metadata, and review state."""

    def __init__(
        self,
        source: Path,
        keep_percent: float = 60.0,
        mode: str = "sharpness",
        reference_path: Path | None = None,
        initial_photo: Path | None = None,
    ) -> None:
        self.source = source.resolve()
        self.keep_percent = float(keep_percent)
        self.mode = mode
        self.reference_path = reference_path
        self.initial_photo = initial_photo
        self.lock = threading.RLock()
        self.closed = False

        self.results: list[ImageScore] = []
        self.cutoff = float("inf")
        self.busy = False
        self.scan_done = 0
        self.scan_total = 0
        self.status_message = "Ready"
        self.cancel_event = threading.Event()
        self.scan_token = 0
        self.dates_token = 0

        self.sort_dates: dict[Path, tuple[float, float, bool]] = {}
        self.initial_mtimes: dict[Path, float] = {}
        self._detected_editor: str = str(find_photoshop() or "")
        self.favourites: set[str] = set()
        self.rejected: set[str] = set()
        self.locked: set[str] = set()
        self.custom_lists: dict[str, set[str]] = {}
        self.rotations: dict[str, int] = {}
        self.settings: dict[str, Any] = {}

        self.thumb_mem: OrderedDict[tuple[Path, int, int, int, int], bytes] = OrderedDict()
        self.preview_mem: OrderedDict[tuple[Path, int, int, int, int], tuple[bytes, dict[str, Any]]] = OrderedDict()
        self._inflight_previews: dict[tuple[Path, int, int, int, int], threading.Event] = {}
        self.last_ping = time.monotonic()
        self.shutdown_requested_at: float | None = None

        migrate_legacy_folder_files(self.source)
        self._load_folder_config()
        self._load_review_state()
        if self.source.is_dir():
            record_recent_folder(self.source)

    def photo_key(self, path: Path) -> str:
        try:
            return path.relative_to(self.source).as_posix()
        except ValueError:
            return str(path)

    def resolve_photo(self, rel_key: str) -> Path:
        if not rel_key:
            raise ValueError("Missing photo key.")
        root_resolved = self.source.resolve()
        candidate = (root_resolved / rel_key).resolve()
        if not candidate.is_relative_to(root_resolved):
            raise PermissionError("Path outside active folder.")
        if not candidate.is_file():
            raise FileNotFoundError(rel_key)
        return candidate

    def _load_folder_config(self) -> None:
        merged = dict(DEFAULT_OVERLAY_SETTINGS)
        launch_cfg = read_launch_config(CONFIG_FILENAME)
        if isinstance(launch_cfg, dict):
            merged.update(launch_cfg)
        folder_cfg = read_json_dict(folder_settings_path(self.source))
        if folder_cfg:
            merged.update(folder_cfg)
        self.settings = merged

    def _save_settings(self) -> None:
        with self.lock:
            self.settings.update(
                last_folder=str(self.source),
                keep_percent=self.keep_percent,
                mode=self.mode,
            )
            payload = dict(self.settings)
            source = self.source
        write_json_atomic(folder_settings_path(source), payload)
        write_launch_config(CONFIG_FILENAME, payload)

    def _load_review_state(self) -> None:
        with self.lock:
            state = read_json_dict(folder_review_path(self.source))
            self.favourites = set(state.get("favourites", []) if isinstance(state.get("favourites"), list) else [])
            self.rejected = set(state.get("rejected", []) if isinstance(state.get("rejected"), list) else [])
            self.locked = set(state.get("locked", []) if isinstance(state.get("locked"), list) else [])
            raw_rot = state.get("rotations", {})
            self.rotations = (
                {
                    str(k): int(deg) % 360
                    for k, deg in raw_rot.items()
                    if isinstance(deg, (int, float)) and int(deg) % 360 in (90, 180, 270)
                }
                if isinstance(raw_rot, dict)
                else {}
            )
            # Custom lists live universally in %LOCALAPPDATA%/NFView/collections.json
            self.custom_lists = {}

    def _save_review_state(self) -> None:
        with self.lock:
            state: dict[str, Any] = {
                "version": 2,
                "folder": canonical_path(self.source),
                "favourites": sorted(self.favourites),
                "rejected": sorted(self.rejected),
                "locked": sorted(self.locked),
            }
            if self.rotations:
                state["rotations"] = {k: self.rotations[k] for k in sorted(self.rotations)}
            source = self.source
        write_json_atomic(folder_review_path(source), state)

    def start_scan(self, force: bool = False) -> None:
        with self.lock:
            if self.busy:
                return
            if not self.source.is_dir():
                self.status_message = "Folder unavailable"
                return
            self.busy = True
            cancel_event = threading.Event()
            self.cancel_event = cancel_event
            self.scan_done = 0
            self.scan_total = 0
            self.scan_token += 1
            token = self.scan_token
            self.dates_token += 1
            dates_tok = self.dates_token
            self.results = []
            self.cutoff = float("inf")
            self.status_message = "Scanning folder…"
            source = self.source
            keep = self.keep_percent
            mode = self.mode
            reference = self.reference_path

        def scan_worker() -> None:
            try:
                paths = discover_images(source)
                mtimes: dict[Path, float] = {}
                for p in paths:
                    try:
                        mtimes[p] = p.stat().st_mtime
                    except OSError:
                        mtimes[p] = 0.0
                with self.lock:
                    if token != self.scan_token or self.closed:
                        return
                    self.results = [ImageScore(p, float("-inf")) for p in paths]
                    self.initial_mtimes = mtimes
                    self.scan_total = len(paths)
                    index_map = {p: idx for idx, p in enumerate(paths)}
                threading.Thread(target=self._load_dates_worker, args=(dates_tok, paths), daemon=True).start()

                def on_progress(completed: int, total: int, _cached: bool) -> None:
                    with self.lock:
                        if token == self.scan_token:
                            self.scan_done = completed
                            self.scan_total = total
                            self.status_message = f"Scanning {completed}/{total}"

                scored_count = 0

                def on_result(res: ImageScore) -> None:
                    nonlocal scored_count
                    with self.lock:
                        if token == self.scan_token and res.path in index_map:
                            self.results[index_map[res.path]] = res
                            scored_count += 1
                            if scored_count == 1 or scored_count % 16 == 0:
                                self.recompute_cutoff_locked()

                results, cutoff = scan_folder(
                    source,
                    keep,
                    on_progress,
                    mode,
                    reference,
                    cancel=cancel_event,
                    on_result=on_result,
                    force=force,
                    paths=paths,
                )
                with self.lock:
                    if token == self.scan_token:
                        self.results = results
                        self.cutoff = cutoff
                        self.busy = False
                        self.status_message = "Ready"
            except Exception as exc:
                with self.lock:
                    if token == self.scan_token:
                        if cancel_event.is_set():
                            # Keep all discovered photos browsable instead of dropping unscored ones
                            self.recompute_cutoff_locked()
                            self.busy = False
                            self.status_message = "Ready (scan stopped)"
                        else:
                            self.results = [r for r in self.results if not r.pending]
                            self.recompute_cutoff_locked()
                            self.busy = False
                            self.status_message = f"Error: {exc}"

        threading.Thread(target=scan_worker, daemon=True).start()

    def load_folder_fast(self) -> None:
        """Load all discovered photos immediately without running background sharpness scoring."""
        with self.lock:
            self.cancel_event.set()
            self.busy = False
            self.scan_token += 1
            self.dates_token += 1
            dates_tok = self.dates_token
            source = self.source
            mode = self.mode
            reference = self.reference_path

        paths = discover_images(source)
        cached_entries = load_score_cache(source)
        mtimes: dict[Path, float] = {}
        results: list[ImageScore] = []
        scored_count = 0
        ref_str = str(reference) if reference else ""
        for path in paths:
            try:
                st = path.stat()
                mtimes[path] = st.st_mtime
                rel_key = str(path.relative_to(source))
                cached = cached_entries.get(rel_key)
                if (
                    cached
                    and cached.get("size") == st.st_size
                    and cached.get("modified_ns") == st.st_mtime_ns
                    and cached.get("mode") == mode
                    and (mode != "stacking" or cached.get("reference") == ref_str)
                ):
                    results.append(ImageScore(path, float(cached.get("score", 0)), str(cached.get("error", ""))))
                    scored_count += 1
                    continue
            except OSError:
                mtimes[path] = 0.0
            results.append(ImageScore(path, float("-inf")))

        with self.lock:
            if self.source != source or self.closed:
                return
            self.results = results
            self.initial_mtimes = mtimes
            self.scan_done = scored_count
            self.scan_total = len(paths)
            self.recompute_cutoff_locked()
            self.busy = False
            self.status_message = "Ready"
        threading.Thread(target=self._load_dates_worker, args=(dates_tok, paths), daemon=True).start()

    def _load_dates_worker(self, token: int, paths: list[Path]) -> None:
        dates_file = folder_dates_path(self.source)
        saved = read_json_dict(dates_file)
        updated = dict(saved)
        batch: dict[Path, tuple[float, float, bool]] = {}
        for idx, path in enumerate(paths, 1):
            if self.closed or token != self.dates_token:
                return
            try:
                st = path.stat()
                modified = st.st_mtime
                sig = [st.st_size, st.st_mtime_ns]
            except OSError:
                modified = 0.0
                sig = None
            key = self.photo_key(path)
            cached = updated.get(key, {})
            if (
                isinstance(cached, dict)
                and sig is not None
                and cached.get("signature") == sig
                and isinstance(cached.get("taken"), (int, float))
            ):
                taken = float(cached["taken"])
                if isinstance(cached.get("has_exif"), bool):
                    has_exif = cached["has_exif"]
                else:
                    has_exif = abs(taken - modified) > 1e-6
            else:
                parsed = read_capture_timestamp(path)
                has_exif = parsed is not None
                taken = float(parsed) if has_exif else modified
                updated[key] = {"signature": sig, "taken": taken, "has_exif": has_exif}
            batch[path] = (taken, modified, has_exif)
            if len(batch) >= 80 or idx == len(paths):
                with self.lock:
                    if token == self.dates_token:
                        self.sort_dates.update(batch)
                batch = {}
        if token == self.dates_token and not self.closed:
            write_json_atomic(dates_file, updated)

    def recompute_cutoff_locked(self) -> None:
        good = sorted(
            (r.score for r in self.results if not r.error and not r.pending and math.isfinite(r.score)),
            reverse=True,
        )
        if good:
            idx = max(1, round(len(good) * self.keep_percent / 100.0)) - 1
            self.cutoff = good[min(idx, len(good) - 1)]
        else:
            self.cutoff = float("inf")

    def open_folder(self, folder: Path) -> None:
        resolved = folder.resolve()
        if not resolved.is_dir():
            raise FileNotFoundError(f"Folder not found: {resolved}")
        with self.lock:
            self.cancel_event.set()
            self.busy = False
            self.source = resolved
            self.initial_photo = None
            self.sort_dates.clear()
            self.initial_mtimes.clear()
            self.thumb_mem.clear()
            self.preview_mem.clear()
            self._inflight_previews.clear()
        migrate_legacy_folder_files(resolved)
        self._load_folder_config()
        self._load_review_state()
        self._save_settings()
        record_recent_folder(resolved)
        if self.get_overlay_settings().get("auto_scan", True):
            self.start_scan(force=False)
        else:
            self.load_folder_fast()

    def set_keep_percent(self, value: float) -> None:
        if not (0 < value <= 100):
            raise ValueError("Keep percentage must be between 0 and 100.")
        with self.lock:
            self.keep_percent = float(value)
            self.recompute_cutoff_locked()
        self._save_settings()

    def set_mode(self, mode: str) -> None:
        if mode not in ("sharpness", "stacking"):
            raise ValueError("Invalid mode.")
        with self.lock:
            changed = mode != self.mode
            self.mode = mode
            if changed:
                self.cancel_event.set()
                self.busy = False
        if changed:
            self._save_settings()
            self.start_scan(force=False)

    def update_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            for key in ("af_color", "peaking_color", "grid_color", "editor_path"):
                if key in patch and isinstance(patch[key], str):
                    self.settings[key] = patch[key].strip()
            for key, lo, hi, default in (
                ("grid_cols", 2, 20, 3),
                ("grid_rows", 2, 20, 3),
                ("grid_width", 1, 4, 1),
            ):
                if key in patch:
                    try:
                        self.settings[key] = max(lo, min(hi, int(patch[key])))
                    except (TypeError, ValueError):
                        self.settings[key] = default
            if "custom_guides" in patch and isinstance(patch["custom_guides"], list):
                cleaned: list[dict[str, Any]] = []
                for g in patch["custom_guides"]:
                    if isinstance(g, dict):
                        try:
                            cleaned.append(
                                {
                                    "x": round(max(0.0, min(100.0, float(g.get("x", 50.0)))), 2),
                                    "y": round(max(0.0, min(100.0, float(g.get("y", 50.0)))), 2),
                                    "angle": round(max(-180.0, min(180.0, float(g.get("angle", 0.0)))), 2),
                                    "color": str(g.get("color", "#38b6ff")),
                                }
                            )
                        except (TypeError, ValueError):
                            pass
                self.settings["custom_guides"] = cleaned
            if "editor_path" in patch:
                self._detected_editor = str(find_photoshop() or "")
            if "auto_scan" in patch:
                enabled = bool(patch["auto_scan"])
                self.settings["auto_scan"] = enabled
                if not enabled and self.busy:
                    self.cancel_event.set()
        self._save_settings()
        return self.get_overlay_settings()

    def get_overlay_settings(self) -> dict[str, Any]:
        with self.lock:
            return {
                "af_color": str(self.settings.get("af_color", "#30d158")),
                "peaking_color": str(self.settings.get("peaking_color", "#e6b94c")),
                "grid_cols": max(2, min(20, int(self.settings.get("grid_cols", 3)))),
                "grid_rows": max(2, min(20, int(self.settings.get("grid_rows", 3)))),
                "grid_width": max(1, min(4, int(self.settings.get("grid_width", 1)))),
                "grid_color": str(self.settings.get("grid_color", "#d4d4d4")),
                "custom_guides": list(self.settings.get("custom_guides", [])),
                "editor_path": str(self.settings.get("editor_path", "")),
                "auto_scan": bool(self.settings.get("auto_scan", True)),
            }

    def _universal_lists_view(self) -> tuple[dict[str, list[str]], dict[str, int]]:
        u_lists = load_universal_lists()
        with self.lock:
            root_resolved = self.source.resolve()
            result_key_by_norm = {norm_key(r.path): self.photo_key(r.path) for r in self.results}
        folder_lists: dict[str, list[str]] = {}
        list_totals: dict[str, int] = {}
        for name in sorted(u_lists, key=lambda n: n.casefold()):
            abs_members = u_lists[name]
            local_keys: set[str] = set()
            total_existing = 0
            for m in abs_members:
                mp = Path(m)
                nk = norm_key(mp)
                if nk in result_key_by_norm:
                    local_keys.add(result_key_by_norm[nk])
                else:
                    try:
                        resolved_m = mp.resolve()
                        if resolved_m.is_relative_to(root_resolved):
                            local_keys.add(resolved_m.relative_to(root_resolved).as_posix())
                    except OSError:
                        pass
                if mp.is_file():
                    total_existing += 1
            folder_lists[name] = sorted(local_keys)
            list_totals[name] = total_existing
        return folder_lists, list_totals

    def review_action(self, body: dict[str, Any]) -> dict[str, Any]:
        action = str(body.get("action", ""))
        key = str(body.get("key", ""))
        list_name = str(body.get("listName", "")).strip()
        save_folder_review = False
        if action in ("create_list", "add_to_list", "remove_from_list", "rename_list", "delete_list"):
            with self.lock:
                if action in ("add_to_list", "remove_from_list") and key in self.locked:
                    raise PermissionError("Photo is locked. Unlock it before changing review choices.")
                if action == "create_list" and key and key in self.locked:
                    raise PermissionError("Photo is locked. Unlock it before changing review choices.")
            u_lists = load_universal_lists()
            if action == "create_list":
                if not list_name or len(list_name) > 60:
                    raise ValueError("Use a list name between 1 and 60 characters.")
                if any(n.casefold() == list_name.casefold() for n in u_lists):
                    raise ValueError("A list with that name already exists.")
                if key:
                    abs_p = canonical_path(self.resolve_photo(key))
                    u_lists[list_name] = [abs_p]
                else:
                    u_lists[list_name] = []
                save_universal_lists(u_lists)
            elif action == "add_to_list":
                if list_name not in u_lists:
                    raise ValueError("Custom list not found.")
                abs_p = canonical_path(self.resolve_photo(key))
                nk = norm_key(abs_p)
                members = list(u_lists[list_name])
                if nk not in {norm_key(p) for p in members}:
                    members.append(abs_p)
                u_lists[list_name] = members
                save_universal_lists(u_lists)
            elif action == "remove_from_list":
                if list_name in u_lists:
                    target_norm = norm_key(self.source / key)
                    u_lists[list_name] = [p for p in u_lists[list_name] if norm_key(p) != target_norm]
                    save_universal_lists(u_lists)
            elif action == "rename_list":
                new_name = str(body.get("newName", "")).strip()
                if list_name not in u_lists or not new_name or len(new_name) > 60:
                    raise ValueError("Invalid list name.")
                if any(n.casefold() == new_name.casefold() and n != list_name for n in u_lists):
                    raise ValueError("A list with that name already exists.")
                u_lists[new_name] = u_lists.pop(list_name)
                save_universal_lists(u_lists)
            elif action == "delete_list":
                if list_name not in u_lists:
                    raise ValueError("List not found.")
                local_members = set(self._universal_lists_view()[0].get(list_name, []))
                with self.lock:
                    if local_members & self.locked:
                        raise PermissionError("Unlock locked photos inside this list before deleting it.")
                del u_lists[list_name]
                save_universal_lists(u_lists)
            return self.review_payload()

        with self.lock:
            if action in ("pick", "reject") and key in self.locked:
                raise PermissionError("Photo is locked. Unlock it before changing review choices.")
            if action == "pick":
                if key in self.favourites:
                    self.favourites.remove(key)
                else:
                    self.favourites.add(key)
                    self.rejected.discard(key)
                save_folder_review = True
            elif action == "reject":
                if key in self.rejected:
                    self.rejected.remove(key)
                else:
                    self.rejected.add(key)
                    self.favourites.discard(key)
                save_folder_review = True
            elif action == "lock":
                if key in self.locked:
                    self.locked.remove(key)
                else:
                    self.locked.add(key)
                save_folder_review = True
            elif action in ("rotate_left", "rotate_right"):
                delta = 270 if action == "rotate_left" else 90
                next_deg = (self.rotations.get(key, 0) + delta) % 360
                if next_deg == 0:
                    self.rotations.pop(key, None)
                else:
                    self.rotations[key] = next_deg
                save_folder_review = True
            else:
                raise ValueError(f"Unknown review action: {action}")
        if save_folder_review:
            self._save_review_state()
        return self.review_payload()

    def review_payload(self) -> dict[str, Any]:
        folder_lists, list_totals = self._universal_lists_view()
        with self.lock:
            return {
                "favourites": sorted(self.favourites),
                "rejected": sorted(self.rejected),
                "locked": sorted(self.locked),
                "lists": folder_lists,
                "listTotals": list_totals,
                "rotations": dict(sorted(self.rotations.items())),
            }

    def state_payload(self) -> dict[str, Any]:
        recent_folders = load_recent_folders()
        with self.lock:
            cutoff_val = None if self.cutoff == float("inf") else self.cutoff
            photos = []
            for r in self.results:
                key = self.photo_key(r.path)
                dates = self.sort_dates.get(r.path)
                if dates is not None:
                    taken, mtime, has_capture_time = dates
                else:
                    mtime = self.initial_mtimes.get(r.path, 0.0)
                    taken = mtime
                    has_capture_time = False
                photos.append(
                    {
                        "key": key,
                        "name": r.path.name,
                        "score": None if (r.score == float("-inf") or r.error) else float(r.score),
                        "scoreLabel": "" if (r.pending and not self.busy) else r.score_label,
                        "pending": bool(r.pending),
                        "error": r.error or "",
                        "recommended": bool((not r.error) and cutoff_val is not None and r.score >= cutoff_val),
                        "timestamp": float(taken),
                        "mtime": float(mtime),
                        "hasCaptureTime": bool(has_capture_time),
                    }
                )
            initial_key = self.photo_key(self.initial_photo) if self.initial_photo else None
            return {
                "folder": str(self.source),
                "folderName": self.source.name or str(self.source),
                "busy": self.busy,
                "scanDone": self.scan_done,
                "scanTotal": self.scan_total,
                "statusMessage": self.status_message,
                "keepPercent": self.keep_percent,
                "cutoff": cutoff_val,
                "mode": self.mode,
                "initialKey": initial_key,
                "detectedEditor": self._detected_editor,
                "settings": self.get_overlay_settings(),
                "review": self.review_payload(),
                "recentFolders": recent_folders,
                "photos": photos,
            }

    def _orientation_cache_state(self, rel_key: str, path: Path) -> tuple[int, int]:
        _, xmp_mtime_ns = read_xmp_orientation(path)
        with self.lock:
            extra_turns = (self.rotations.get(rel_key, 0) // 90) % 4
        return xmp_mtime_ns, extra_turns

    def get_thumbnail_with_etag(self, rel_key: str) -> tuple[bytes, str]:
        path = self.resolve_photo(rel_key)
        st = path.stat()
        xmp_mtime_ns, extra_turns = self._orientation_cache_state(rel_key, path)
        cache_key = (path, st.st_size, st.st_mtime_ns, xmp_mtime_ns, extra_turns)
        etag = f'"{hashlib.sha1(repr(cache_key).encode("utf-8")).hexdigest()[:20]}"'
        with self.lock:
            mem = self.thumb_mem.get(cache_key)
            if mem is not None:
                self.thumb_mem.move_to_end(cache_key)
                return mem, etag

        cache_root = folder_thumbs_dir(self.source)
        digest = hashlib.sha256(
            repr((path, st.st_size, st.st_mtime_ns, xmp_mtime_ns, extra_turns, "web360_v2")).encode("utf-8")
        ).hexdigest()
        disk_path = cache_root / f"{digest}.jpg"
        try:
            data = disk_path.read_bytes()
        except OSError:
            rgb = preview_for(path, 360, extra_turns=extra_turns)
            img = Image.fromarray(rgb)
            img.thumbnail((360, 360), Image.Resampling.LANCZOS)
            data = _encode_jpeg(img, quality=86)
            try:
                cache_root.mkdir(parents=True, exist_ok=True)
                tmp = disk_path.with_name(f"{digest}.{os.getpid()}.{threading.get_ident()}.tmp")
                tmp.write_bytes(data)
                tmp.replace(disk_path)
            except OSError:
                pass

        with self.lock:
            self.thumb_mem[cache_key] = data
            self.thumb_mem.move_to_end(cache_key)
            while len(self.thumb_mem) > 360:
                self.thumb_mem.popitem(last=False)
        return data, etag

    def get_thumbnail_bytes(self, rel_key: str) -> bytes:
        return self.get_thumbnail_with_etag(rel_key)[0]

    def _get_full_entry(self, rel_key: str) -> tuple[bytes, dict[str, Any], str]:
        path = self.resolve_photo(rel_key)
        st = path.stat()
        xmp_mtime_ns, extra_turns = self._orientation_cache_state(rel_key, path)
        cache_key = (path, st.st_size, st.st_mtime_ns, xmp_mtime_ns, extra_turns)
        etag = f'"{hashlib.sha1(repr(cache_key).encode("utf-8")).hexdigest()[:20]}"'
        own_event: threading.Event | None = None
        while True:
            wait_event: threading.Event | None = None
            with self.lock:
                hit = self.preview_mem.get(cache_key)
                if hit is not None:
                    self.preview_mem.move_to_end(cache_key)
                    return hit[0], hit[1], etag
                existing = self._inflight_previews.get(cache_key)
                if existing is not None:
                    wait_event = existing
                else:
                    own_event = threading.Event()
                    self._inflight_previews[cache_key] = own_event
                    break
            if wait_event is not None:
                wait_event.wait(timeout=30.0)
                with self.lock:
                    hit = self.preview_mem.get(cache_key)
                    if hit is not None:
                        self.preview_mem.move_to_end(cache_key)
                        return hit[0], hit[1], etag

        try:
            pixels, source_label = full_image_for(path, extra_turns=extra_turns)
            image = Image.fromarray(pixels)
            rgb = (
                pixels
                if (pixels.ndim == 3 and pixels.shape[2] == 3 and pixels.dtype == np.uint8)
                else np.asarray(image.convert("RGB"))
            )
            jpeg_bytes = _encode_jpeg(image, quality=92)

            meta = read_photo_metadata(path)
            focus_boxes, focus_note = recorded_focus_boxes(path, image.size, meta=meta, extra_turns=extra_turns)
            sample = rgb[::4, ::4]
            hist = [np.bincount(sample[:, :, ch].ravel(), minlength=256).tolist() for ch in range(3)]

            exp_time = meta.get("exposure_time")
            shutter_str = (
                f"1/{round(1 / exp_time)} s"
                if isinstance(exp_time, (int, float)) and 0 < exp_time < 1
                else (f"{exp_time:g} s" if isinstance(exp_time, (int, float)) else "")
            )
            dt_raw = str(meta.get("datetime", "") or "")
            captured_str = (dt_raw[:10].replace(":", "-") + dt_raw[10:]) if len(dt_raw) >= 10 else dt_raw

            details = {
                "key": rel_key,
                "etag": etag,
                "width": int(image.size[0]),
                "height": int(image.size[1]),
                "source": source_label,
                "fileSizeMb": round(st.st_size / (1024 * 1024), 1),
                "metadataText": format_metadata_text(meta),
                "metadata": {
                    "captured": captured_str,
                    "camera": str(meta.get("model", "") or ""),
                    "lens": str(meta.get("lens", "") or ""),
                    "focalLength": f"{meta['focal_length']:g} mm" if meta.get("focal_length") is not None else "",
                    "focusMode": str(meta.get("focus_mode", "") or ""),
                    "aperture": f"f/{meta['fnumber']:g}" if meta.get("fnumber") is not None else "",
                    "shutter": shutter_str,
                    "iso": str(meta["iso"]) if meta.get("iso") is not None else "",
                },
                "focusBoxes": [list(b) for b in focus_boxes],
                "focusNote": focus_note,
                "histogram": {"r": hist[0], "g": hist[1], "b": hist[2]},
            }
            entry = (jpeg_bytes, details)
            with self.lock:
                self.preview_mem[cache_key] = entry
                self.preview_mem.move_to_end(cache_key)
                while len(self.preview_mem) > 10:
                    self.preview_mem.popitem(last=False)
            return jpeg_bytes, details, etag
        finally:
            if own_event is not None:
                with self.lock:
                    if self._inflight_previews.get(cache_key) is own_event:
                        self._inflight_previews.pop(cache_key, None)
                own_event.set()

    def get_preview_with_etag(self, rel_key: str) -> tuple[bytes, str]:
        data, _, etag = self._get_full_entry(rel_key)
        return data, etag

    def get_preview_bytes(self, rel_key: str) -> bytes:
        return self._get_full_entry(rel_key)[0]

    def get_details(self, rel_key: str) -> dict[str, Any]:
        return self._get_full_entry(rel_key)[1]

    def delete_photo(self, rel_key: str) -> None:
        path = self.resolve_photo(rel_key)
        with self.lock:
            if rel_key in self.locked:
                raise PermissionError("Unlock this photo before moving it to the Recycle Bin.")
        _move_to_recycle_bin(str(path.resolve()))
        with self.lock:
            self.favourites.discard(rel_key)
            self.rejected.discard(rel_key)
            self.rotations.pop(rel_key, None)
            self.results = [r for r in self.results if r.path != path]
            self.recompute_cutoff_locked()
        remove_photo_from_universal_lists(path)
        self._save_review_state()

    def copy_recommended(
        self,
        parent_dir: str,
        folder_name: str,
        include_reports: bool,
        source_kind: str = "recommended",
        list_name: str = "",
        *,
        create_subfolder: bool = True,
        include_sidecars: bool = True,
    ) -> dict[str, Any]:
        """Copy originals selected by sharpness cutoff, Favourites, or a universal custom list."""
        if source_kind not in ("recommended", "favourites", "list"):
            raise ValueError(f"Unknown export source: {source_kind}")
        parent = Path(parent_dir).expanduser().resolve()
        if not parent.is_dir():
            raise ValueError("Choose an existing destination folder.")
        if create_subfolder:
            name = folder_name.strip()
            reserved = {"CON", "PRN", "AUX", "NUL"} | {f"COM{i}" for i in range(1, 10)} | {f"LPT{i}" for i in range(1, 10)}
            if (
                not name
                or name in (".", "..")
                or name.split(".")[0].upper() in reserved
                or any(c in name for c in '<>:"/\\|?*')
                or name.endswith((".", " "))
            ):
                raise ValueError("Enter a valid folder name without special characters.")
            destination = (parent / name).resolve()
            if destination.exists():
                raise ValueError(
                    "That destination folder already exists. Uncheck 'Create new subfolder' to export directly into an existing folder."
                )
            if destination == self.source:
                raise ValueError("Choose a destination outside the active photo folder.")
        else:
            destination = parent
            if destination == self.source:
                raise ValueError("Choose a destination folder different from the active photo folder.")

        if source_kind == "list":
            u_lists = load_universal_lists()
            if list_name not in u_lists:
                raise ValueError("Custom list not found.")
            results = [ImageScore(Path(p), 0.0) for p in u_lists[list_name] if Path(p).is_file()]
            cutoff = float("-inf")
            with self.lock:
                mode = self.mode
                root_resolved = self.source.resolve()
            all_inside_source = bool(results) and all(r.path.resolve().is_relative_to(root_resolved) for r in results)
            copy_source: Path | None = root_resolved if all_inside_source else None
            if not results:
                raise ValueError("There are no photos in that list to export.")
        else:
            with self.lock:
                results = list(self.results)
                cutoff = self.cutoff
                mode = self.mode
                copy_source = self.source
                selected_keys: set[str] | None = set(self.favourites) if source_kind == "favourites" else None
            if selected_keys is not None:
                results = [r for r in results if not r.error and self.photo_key(r.path) in selected_keys]
                cutoff = float("-inf")
                if not results:
                    raise ValueError("There are no photos in that selection to export.")

        copied, skipped = copy_ranked_images(
            results,
            cutoff,
            destination,
            source=copy_source,
            include_sidecars=include_sidecars,
            write_marker=False,
        )
        reports: list[str] = []
        if include_reports:
            try:
                reports = [str(p) for p in export_report(results, cutoff, destination, mode)]
            except OSError:
                reports = []
        return {
            "copied": copied,
            "skipped": skipped,
            "destination": str(destination),
            "reports": reports,
        }

    def close(self) -> None:
        self.closed = True
        self.cancel_event.set()


def create_server(
    state: StudioState,
    host: str = "127.0.0.1",
    port: int = 0,
    choose_directory: Callable[[str, Path | None], Path | None] | None = None,
) -> tuple[ThreadingHTTPServer, threading.Event]:
    """Build the threaded local HTTP server serving the React bundle + JSON/media API."""
    web_dist = resolve_web_dist()
    shutdown_event = threading.Event()
    picker = choose_directory or _choose_directory_native

    class StudioHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send_json(self, code: int, payload: Any) -> None:
            raw = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def _send_bytes(
            self,
            code: int,
            content_type: str,
            data: bytes,
            cache_control: str = "no-store",
            etag: str | None = None,
        ) -> None:
            if etag and self.headers.get("If-None-Match") == etag:
                self.send_response(HTTPStatus.NOT_MODIFIED)
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", cache_control)
                self.end_headers()
                return
            self.send_response(code)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache_control)
            if etag:
                self.send_header("ETag", etag)
            self.end_headers()
            self.wfile.write(data)

        def _read_json(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw = self.rfile.read(length) if length > 0 else b"{}"
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else {}

        def do_GET(self) -> None:
            state.last_ping = time.monotonic()
            state.shutdown_requested_at = None
            parsed = urlparse(self.path)
            route = parsed.path
            qs = parse_qs(parsed.query)
            key = qs.get("key", [""])[0]

            try:
                if route == "/api/state":
                    self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/thumb":
                    data, etag = state.get_thumbnail_with_etag(key)
                    self._send_bytes(HTTPStatus.OK, "image/jpeg", data, "private, no-cache", etag=etag)
                    return
                if route == "/api/preview":
                    data, etag = state.get_preview_with_etag(key)
                    self._send_bytes(HTTPStatus.OK, "image/jpeg", data, "private, no-cache", etag=etag)
                    return
                if route == "/api/details":
                    self._send_json(HTTPStatus.OK, state.get_details(key))
                    return
                if route == "/api/fs/list":
                    raw_path = qs.get("path", [""])[0]
                    self._send_json(HTTPStatus.OK, list_directory_browser(raw_path or None, state.source))
                    return
                if route in ("/favicon.ico", "/NFView.png"):
                    asset_name = "NFView.ico" if route == "/favicon.ico" else "NFView.png"
                    mime = "image/x-icon" if route == "/favicon.ico" else "image/png"
                    candidate = web_dist / route.lstrip("/")
                    if not candidate.is_file():
                        candidate = _resolve_assets_dir() / asset_name
                    if candidate.is_file():
                        self._send_bytes(HTTPStatus.OK, mime, candidate.read_bytes(), "public, max-age=86400")
                        return

                # Serve compiled React static files
                rel = route.lstrip("/") or "index.html"
                target = (web_dist / rel).resolve()
                if not target.is_relative_to(web_dist.resolve()) or not target.is_file():
                    target = web_dist / "index.html"
                if not target.is_file():
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Studio web bundle not found. Run npm run build in frontend/."})
                    return
                ctype, _ = mimetypes.guess_type(str(target))
                if target.suffix == ".webmanifest":
                    ctype = "application/manifest+json"
                self._send_bytes(
                    HTTPStatus.OK,
                    ctype or "application/octet-stream",
                    target.read_bytes(),
                    "no-cache" if target.name == "index.html" else "public, max-age=86400",
                )
            except PermissionError as err:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": str(err)})
            except FileNotFoundError as err:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": str(err)})
            except (ValueError, OSError) as err:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(err)})
            except Exception as err:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(err)})

        def do_POST(self) -> None:
            route = urlparse(self.path).path
            if route != "/api/shutdown":
                state.last_ping = time.monotonic()
                state.shutdown_requested_at = None
            try:
                body = self._read_json()
                if route == "/api/ping":
                    self._send_json(HTTPStatus.OK, {"ok": True})
                    return
                if route == "/api/shutdown":
                    state.shutdown_requested_at = time.monotonic()
                    self._send_json(HTTPStatus.OK, {"ok": True})
                    return
                if route == "/api/scan":
                    if body.get("action") == "cancel":
                        state.cancel_event.set()
                        self._send_json(HTTPStatus.OK, {"ok": True})
                    else:
                        state.start_scan(force=bool(body.get("force", False)))
                        self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/keep-percent":
                    state.set_keep_percent(float(body.get("keepPercent", state.keep_percent)))
                    self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/mode":
                    state.set_mode(str(body.get("mode", "sharpness")))
                    self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/settings":
                    updated = state.update_settings(body)
                    self._send_json(HTTPStatus.OK, {"settings": updated})
                    return
                if route == "/api/review":
                    review = state.review_action(body)
                    self._send_json(HTTPStatus.OK, {"review": review})
                    return
                if route == "/api/folder/choose":
                    chosen = picker("Choose photo folder", state.source)
                    state.last_ping = time.monotonic()
                    state.shutdown_requested_at = None
                    if chosen is not None:
                        state.open_folder(chosen)
                    self._send_json(HTTPStatus.OK, {"chosen": str(chosen) if chosen else None, "state": state.state_payload()})
                    return
                if route == "/api/folder/open":
                    state.open_folder(Path(str(body.get("path", ""))))
                    self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/folder/recent/remove":
                    if body.get("clearAll"):
                        updated_recent = clear_recent_folders(keep_folder=state.source)
                    else:
                        updated_recent = remove_recent_folder(str(body.get("path", "")))
                    self._send_json(HTTPStatus.OK, {"recentFolders": updated_recent})
                    return
                if route == "/api/choose-directory":
                    initial = Path(str(body.get("initialDir", state.source.parent)))
                    chosen = picker("Choose destination parent folder", initial)
                    state.last_ping = time.monotonic()
                    state.shutdown_requested_at = None
                    self._send_json(HTTPStatus.OK, {"path": str(chosen) if chosen else None})
                    return
                if route == "/api/reveal":
                    target = state.resolve_photo(str(body.get("key", "")))
                    reveal_in_explorer(target)
                    self._send_json(HTTPStatus.OK, {"ok": True})
                    return
                if route == "/api/open-editor":
                    target = state.resolve_photo(str(body.get("key", "")))
                    editor = state.get_overlay_settings().get("editor_path", "")
                    launched = open_in_editor(target, editor)
                    self._send_json(HTTPStatus.OK, {"ok": True, "launched": launched, "alreadyOpen": not launched})
                    return
                if route == "/api/delete":
                    state.delete_photo(str(body.get("key", "")))
                    self._send_json(HTTPStatus.OK, state.state_payload())
                    return
                if route == "/api/copy":
                    summary = state.copy_recommended(
                        str(body.get("parentDir", state.source.parent)),
                        str(body.get("folderName", "")),
                        bool(body.get("includeReports", False)),
                        source_kind=str(body.get("source", "recommended")),
                        list_name=str(body.get("listName", "")),
                        create_subfolder=bool(body.get("createSubfolder", True)),
                        include_sidecars=bool(body.get("includeSidecars", True)),
                    )
                    self._send_json(HTTPStatus.OK, summary)
                    return

                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Unknown API endpoint: {route}"})
            except PermissionError as err:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": str(err)})
            except FileNotFoundError as err:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": str(err)})
            except (ValueError, OSError, TypeError, RuntimeError) as err:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(err)})
            except Exception as err:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(err)})

    server = ThreadingHTTPServer((host, port), StudioHandler)
    return server, shutdown_event


def _find_chromium_app_browser() -> Path | None:
    if sys.platform != "win32":
        return None
    candidates = [
        Path(os.environ.get("ProgramFiles(x86)", "")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("ProgramFiles", "")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("ProgramFiles", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(os.environ.get("ProgramFiles(x86)", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
    ]
    return next((c for c in candidates if c.is_file()), None)


def _apply_native_window_icon(stop_event: threading.Event) -> list[int]:
    """Inject crisp high-DPI native ICO handles onto the Edge/Chrome --app window on Windows."""
    if sys.platform != "win32":
        return []
    ico_path = _resolve_assets_dir() / "NFView.ico"
    if not ico_path.is_file():
        return []

    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.LoadImageW.argtypes = [wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT]
    user32.LoadImageW.restype = wintypes.HANDLE
    user32.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    user32.SendMessageW.restype = wintypes.LPARAM
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.IsWindowVisible.restype = wintypes.BOOL
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetWindowTextW.restype = ctypes.c_int
    user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetClassNameW.restype = ctypes.c_int
    enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user32.EnumWindows.argtypes = [enum_proc_type, wintypes.LPARAM]
    user32.EnumWindows.restype = wintypes.BOOL

    IMAGE_ICON = 1
    LR_LOADFROMFILE = 0x0010
    LR_DEFAULTSIZE = 0x0040
    WM_SETICON = 0x0080
    ICON_SMALL = 0
    ICON_BIG = 1

    hicon_big = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 256, 256, LR_LOADFROMFILE)
    if not hicon_big:
        hicon_big = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
    hicon_small = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 32, 32, LR_LOADFROMFILE) or hicon_big
    handles = [int(h) for h in (hicon_big, hicon_small) if h]
    if not handles:
        return []

    def _worker() -> None:
        title_buf = ctypes.create_unicode_buffer(256)
        class_buf = ctypes.create_unicode_buffer(128)
        deadline = time.monotonic() + 12.0
        while not stop_event.is_set() and time.monotonic() < deadline:
            @enum_proc_type
            def _visit(hwnd: int, _lparam: int) -> bool:
                if not user32.IsWindowVisible(hwnd):
                    return True
                user32.GetClassNameW(hwnd, class_buf, 128)
                if class_buf.value != "Chrome_WidgetWin_1":
                    return True
                user32.GetWindowTextW(hwnd, title_buf, 256)
                t = title_buf.value
                if t == "NFView" or t.startswith("NFView ") or t.startswith("NFView-") or t.startswith("NFView —"):
                    if hicon_big:
                        user32.SendMessageW(hwnd, WM_SETICON, ICON_BIG, hicon_big)
                    if hicon_small:
                        user32.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, hicon_small)
                return True

            user32.EnumWindows(_visit, 0)
            stop_event.wait(0.25)

    threading.Thread(target=_worker, daemon=True).start()
    return list(dict.fromkeys(handles))


def _has_nfview_window() -> bool:
    """Return True on Windows when any visible Chromium --app window titled NFView exists."""
    if sys.platform != "win32":
        return False
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.IsWindowVisible.restype = wintypes.BOOL
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetWindowTextW.restype = ctypes.c_int
    user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetClassNameW.restype = ctypes.c_int
    enum_proc_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user32.EnumWindows.argtypes = [enum_proc_type, wintypes.LPARAM]
    user32.EnumWindows.restype = wintypes.BOOL

    title_buf = ctypes.create_unicode_buffer(256)
    class_buf = ctypes.create_unicode_buffer(128)
    found = False

    @enum_proc_type
    def _visit(hwnd: int, _lparam: int) -> bool:
        nonlocal found
        if not user32.IsWindowVisible(hwnd):
            return True
        user32.GetClassNameW(hwnd, class_buf, 128)
        if class_buf.value != "Chrome_WidgetWin_1":
            return True
        user32.GetWindowTextW(hwnd, title_buf, 256)
        t = title_buf.value
        if t == "NFView" or t.startswith("NFView ") or t.startswith("NFView-") or t.startswith("NFView —"):
            found = True
            return False
        return True

    user32.EnumWindows(_visit, 0)
    return found


def launch_studio_app(
    source: Path,
    keep_percent: float = 60.0,
    mode: str = "sharpness",
    reference_path: Path | None = None,
    initial_photo: Path | None = None,
    port: int = 0,
    open_window: bool = True,
) -> int:
    """Run the Obsidian Studio web server and open a standalone app window."""
    state = StudioState(source, keep_percent, mode, reference_path, initial_photo)
    if state.get_overlay_settings().get("auto_scan", True):
        state.start_scan(force=False)
    else:
        state.load_folder_fast()
    shutdown_event = threading.Event()

    dialog_queue: queue.Queue[
        tuple[str, Path | None, threading.Event, list[Path | None], list[BaseException | None]]
    ] = queue.Queue()

    def dispatch_choose_directory(title: str, initial_dir: Path | None) -> Path | None:
        if shutdown_event.is_set() or state.closed:
            return None
        done = threading.Event()
        result_box: list[Path | None] = [None]
        error_box: list[BaseException | None] = [None]
        dialog_queue.put((title, initial_dir, done, result_box, error_box))
        while not done.wait(0.1):
            if shutdown_event.is_set() or state.closed:
                return None
        if error_box[0] is not None:
            raise error_box[0]
        return result_box[0]

    def _drain_dialog_queue() -> None:
        while True:
            try:
                title, initial_dir, done, result_box, error_box = dialog_queue.get_nowait()
            except queue.Empty:
                break
            try:
                result_box[0] = _choose_directory_native(title, initial_dir)
            except BaseException as err:  # propagate cleanly back to HTTP handler
                error_box[0] = err
            finally:
                done.set()

    server, shutdown_event = create_server(
        state,
        host="127.0.0.1",
        port=port,
        choose_directory=dispatch_choose_directory,
    )
    actual_port = server.server_address[1]
    url = f"http://127.0.0.1:{actual_port}/"

    serve_thread = threading.Thread(target=server.serve_forever, daemon=True)
    serve_thread.start()

    browser_proc: subprocess.Popen | None = None
    icon_handles: list[int] = []
    try:
        if open_window:
            browser_exe = _find_chromium_app_browser()
            if browser_exe is not None:
                profile_dir = studio_profile_dir()
                profile_dir.mkdir(parents=True, exist_ok=True)
                browser_proc = subprocess.Popen(
                    [
                        str(browser_exe),
                        f"--app={url}",
                        f"--user-data-dir={profile_dir}",
                        "--window-size=1480,920",
                        "--no-first-run",
                        "--no-default-browser-check",
                        "--disable-extensions",
                        "--disable-component-extensions-with-background-pages",
                        "--disable-default-apps",
                        "--disable-sync",
                        "--disable-background-timer-throttling",
                        "--disable-backgrounding-occluded-windows",
                        "--disable-renderer-backgrounding",
                        "--disable-features=TranslateUI",
                    ]
                )
                icon_handles = _apply_native_window_icon(shutdown_event)
                # Wait until app window closes or shutdown grace expires with no window open
                while not shutdown_event.is_set():
                    _drain_dialog_queue()
                    req_at = state.shutdown_requested_at
                    if req_at is not None and (time.monotonic() - req_at >= 3.0) and not _has_nfview_window():
                        break
                    if browser_proc.poll() is not None:
                        # Handle case where Edge delegates to existing Edge process or throttles background pings
                        if time.monotonic() - state.last_ping > 15.0 and not _has_nfview_window():
                            break
                    time.sleep(0.08)
            else:
                webbrowser.open(url)
                while not shutdown_event.is_set():
                    _drain_dialog_queue()
                    req_at = state.shutdown_requested_at
                    if req_at is not None and (time.monotonic() - req_at >= 3.0):
                        break
                    time.sleep(0.08)
        else:
            print(f"NFView Obsidian Studio API listening on {url}", flush=True)
            while not shutdown_event.is_set():
                _drain_dialog_queue()
                time.sleep(0.08)
    except KeyboardInterrupt:
        pass
    finally:
        shutdown_event.set()
        if sys.platform == "win32" and icon_handles:
            import ctypes
            from ctypes import wintypes

            user32 = ctypes.windll.user32
            user32.DestroyIcon.argtypes = [wintypes.HICON]
            user32.DestroyIcon.restype = wintypes.BOOL
            for handle in icon_handles:
                user32.DestroyIcon(handle)
        state.close()
        server.shutdown()
        server.server_close()
    return 0
