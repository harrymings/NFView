"""Unit & HTTP integration tests for nfview.web_server."""
from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
from unittest.mock import patch
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

from nfview.platform import reset_editor_launch_state
from nfview.web_server import StudioState, create_server


def _sample_jpg(path: Path, value: int = 120) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(value)
    pixels = rng.integers(0, 255, (240, 320, 3), dtype=np.uint8)
    Image.fromarray(pixels).save(path, quality=92)
    return path


class WebServerTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self._appdata = tempfile.TemporaryDirectory()
        self._prev_appdata = os.environ.get("NFVIEW_APPDATA_DIR")
        os.environ["NFVIEW_APPDATA_DIR"] = self._appdata.name
        self.root = Path(self._tmp.name)
        _sample_jpg(self.root / "DSC_0001.jpg", 1)
        _sample_jpg(self.root / "sub" / "DSC_0002.jpg", 2)
        self.state = StudioState(self.root, keep_percent=50.0)
        self.state.start_scan(force=False)
        # Wait briefly for scan of 2 tiny images
        for _ in range(50):
            if not self.state.busy and len(self.state.results) == 2:
                break
            threading.Event().wait(0.05)
        self.server, self.shutdown_evt = create_server(self.state, host="127.0.0.1", port=0)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.state.close()
        self.server.shutdown()
        self.server.server_close()
        if self._prev_appdata is None:
            os.environ.pop("NFVIEW_APPDATA_DIR", None)
        else:
            os.environ["NFVIEW_APPDATA_DIR"] = self._prev_appdata
        self._tmp.cleanup()
        self._appdata.cleanup()

    def _get(self, path: str):
        with urlopen(f"http://127.0.0.1:{self.port}{path}") as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()

    def _post(self, path: str, body: dict):
        req = Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_state_media_review_settings_and_security(self):
        code, ctype, raw = self._get("/api/state")
        self.assertEqual(code, 200)
        self.assertIn("application/json", ctype)
        payload = json.loads(raw.decode("utf-8"))
        self.assertEqual(len(payload["photos"]), 2)
        first_key = payload["photos"][0]["key"]

        # Thumb & preview & details endpoints
        t_code, t_type, t_bytes = self._get(f"/api/thumb?key={first_key}")
        self.assertEqual(t_code, 200)
        self.assertEqual(t_type, "image/jpeg")
        self.assertGreater(len(t_bytes), 200)

        p_code, p_type, p_bytes = self._get(f"/api/preview?key={first_key}")
        self.assertEqual(p_code, 200)
        self.assertEqual(p_type, "image/jpeg")
        self.assertGreater(len(p_bytes), 500)

        d_code, _, d_raw = self._get(f"/api/details?key={first_key}")
        self.assertEqual(d_code, 200)
        details = json.loads(d_raw.decode("utf-8"))
        self.assertEqual(details["width"], 320)
        self.assertEqual(len(details["histogram"]["r"]), 256)

        # Pick, Lock enforcement, Reject, Lists
        _, rev = self._post("/api/review", {"action": "pick", "key": first_key})
        self.assertIn(first_key, rev["review"]["favourites"])
        _, rev = self._post("/api/review", {"action": "lock", "key": first_key})
        self.assertIn(first_key, rev["review"]["locked"])
        with self.assertRaises(HTTPError) as ctx:
            self._post("/api/review", {"action": "reject", "key": first_key})
        self.assertEqual(ctx.exception.code, 403)
        _, rev = self._post("/api/review", {"action": "lock", "key": first_key})
        self.assertNotIn(first_key, rev["review"]["locked"])

        # Settings update persists custom guides & colors
        _, s_res = self._post(
            "/api/settings",
            {
                "af_color": "#38b6ff",
                "peaking_color": "#30d158",
                "grid_cols": 5,
                "grid_rows": 4,
                "custom_guides": [{"x": 25, "y": 75, "angle": 45, "color": "#38b6ff"}],
            },
        )
        self.assertEqual(s_res["settings"]["af_color"], "#38b6ff")
        self.assertEqual(s_res["settings"]["grid_cols"], 5)
        self.assertEqual(len(s_res["settings"]["custom_guides"]), 1)

        # Keep percent update
        _, kp_res = self._post("/api/keep-percent", {"keepPercent": 100})
        self.assertEqual(kp_res["keepPercent"], 100.0)

        # Directory traversal blocked with 403
        with self.assertRaises(HTTPError) as trav:
            self._get("/api/preview?key=../outside.jpg")
        self.assertEqual(trav.exception.code, 403)

    def test_export_favourites_and_custom_list(self):
        _, payload = self._post("/api/keep-percent", {"keepPercent": 50})
        keys = sorted(p["key"] for p in payload["photos"])
        self.assertEqual(len(keys), 2)
        sub_key = next(k for k in keys if k.startswith("sub/"))
        root_key = next(k for k in keys if not k.startswith("sub/"))

        self._post("/api/review", {"action": "pick", "key": root_key})
        self._post("/api/review", {"action": "create_list", "listName": "List 1"})
        self._post("/api/review", {"action": "add_to_list", "key": sub_key, "listName": "List 1"})

        with tempfile.TemporaryDirectory() as out_tmp:
            out = Path(out_tmp)
            _, fav = self._post(
                "/api/copy",
                {"parentDir": str(out), "folderName": "favs", "includeReports": False, "source": "favourites"},
            )
            self.assertEqual(fav["copied"], 1)
            self.assertTrue((out / "favs" / root_key).is_file())
            self.assertFalse((out / "favs" / sub_key).exists())

            _, lst = self._post(
                "/api/copy",
                {
                    "parentDir": str(out),
                    "folderName": "list1",
                    "includeReports": False,
                    "source": "list",
                    "listName": "List 1",
                },
            )
            self.assertEqual(lst["copied"], 1)
            self.assertTrue((out / "list1" / sub_key).is_file())
            self.assertFalse((out / "list1" / root_key).exists())

            with self.assertRaises(HTTPError) as missing:
                self._post(
                    "/api/copy",
                    {"parentDir": str(out), "folderName": "nope", "source": "list", "listName": "Missing"},
                )
            self.assertEqual(missing.exception.code, 400)

    def test_shutdown_grace_cleared_by_reload_and_folder_choose(self):
        # Transient /api/shutdown sets grace timestamp without immediately stopping server
        code, res = self._post("/api/shutdown", {})
        self.assertEqual(code, 200)
        self.assertTrue(res["ok"])
        self.assertIsNotNone(self.state.shutdown_requested_at)
        self.assertFalse(self.shutdown_evt.is_set())

        # Reloading / polling /api/state cancels the pending shutdown grace timestamp
        code, _, _ = self._get("/api/state")
        self.assertEqual(code, 200)
        self.assertIsNone(self.state.shutdown_requested_at)

        # Custom choose_directory hook switches folder cleanly and returns 500 on unexpected error
        with tempfile.TemporaryDirectory() as other_tmp:
            other_dir = Path(other_tmp).resolve()
            _sample_jpg(other_dir / "OTHER_0001.jpg", 9)

            chooser_mode = {"mode": "pick"}

            def fake_chooser(_title: str, _initial: Path | None) -> Path | None:
                if chooser_mode["mode"] == "boom":
                    raise LookupError("tcl failure")
                return other_dir

            srv, _ = create_server(self.state, host="127.0.0.1", port=0, choose_directory=fake_chooser)
            port = srv.server_address[1]
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            try:
                req = Request(
                    f"http://127.0.0.1:{port}/api/folder/choose",
                    data=b"{}",
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urlopen(req) as resp:
                    self.assertEqual(resp.status, 200)
                    body = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(Path(body["chosen"]).resolve(), other_dir)
                self.assertEqual(Path(body["state"]["folder"]).resolve(), other_dir)

                chooser_mode["mode"] = "boom"
                err_req = Request(
                    f"http://127.0.0.1:{port}/api/folder/choose",
                    data=b"{}",
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with self.assertRaises(HTTPError) as ctx:
                    urlopen(err_req)
                self.assertEqual(ctx.exception.code, 500)
                err_body = json.loads(ctx.exception.read().decode("utf-8"))
                self.assertIn("tcl failure", err_body["error"])
            finally:
                self.state.cancel_event.set()
                srv.shutdown()
                srv.server_close()

    def test_open_editor_deduplicates_rapid_and_active_camera_raw_launches(self):
        reset_editor_launch_state()
        fake_ps = self.root / "Photoshop.exe"
        fake_ps.write_bytes(b"MZ")
        _, _, raw = self._get("/api/state")
        keys = sorted(p["key"] for p in json.loads(raw.decode("utf-8"))["photos"])
        first_key, second_key = keys[0], keys[1]

        windows = {"CameraRaw_WindowClass": 0, "Photoshop": 101}
        spawned: list[list[str]] = []
        focused: list[int] = []
        clock = {"now": 100.0}

        with (
            patch("nfview.platform.find_photoshop", return_value=fake_ps),
            patch("nfview.platform._find_window_by_class", side_effect=lambda cls: windows.get(cls, 0)),
            patch("nfview.platform._focus_window", side_effect=lambda hwnd: focused.append(hwnd) or True),
            patch("nfview.platform._focus_photoshop_async"),
            patch("nfview.platform.subprocess.Popen", side_effect=lambda cmd: spawned.append(list(cmd))),
            patch("nfview.platform.time.monotonic", side_effect=lambda: clock["now"]),
        ):
            # 1. First click launches Photoshop once
            code, res1 = self._post("/api/open-editor", {"key": first_key})
            self.assertEqual(code, 200)
            self.assertTrue(res1["launched"])
            self.assertFalse(res1["alreadyOpen"])
            self.assertEqual(len(spawned), 1)

            # 2. Rapid duplicate click during startup/decode cooldown is suppressed
            clock["now"] = 100.4
            code, res2 = self._post("/api/open-editor", {"key": first_key})
            self.assertEqual(code, 200)
            self.assertFalse(res2["launched"])
            self.assertTrue(res2["alreadyOpen"])
            self.assertEqual(len(spawned), 1)

            # 3. Camera Raw modal opens and remains open past cooldown: same image stays deduplicated
            windows["CameraRaw_WindowClass"] = 555
            clock["now"] = 125.0
            code, res3 = self._post("/api/open-editor", {"key": first_key})
            self.assertEqual(code, 200)
            self.assertFalse(res3["launched"])
            self.assertTrue(res3["alreadyOpen"])
            self.assertEqual(len(spawned), 1)
            self.assertIn(555, focused)

            # 4. Different image while Camera Raw is open still opens once
            code, res4 = self._post("/api/open-editor", {"key": second_key})
            self.assertEqual(code, 200)
            self.assertTrue(res4["launched"])
            self.assertEqual(len(spawned), 2)

            # 5. Once Camera Raw dialog closes, re-opening the first image launches cleanly again
            windows["CameraRaw_WindowClass"] = 0
            clock["now"] = 140.0
            code, res5 = self._post("/api/open-editor", {"key": first_key})
            self.assertEqual(code, 200)
            self.assertTrue(res5["launched"])
            self.assertEqual(len(spawned), 3)

        reset_editor_launch_state()

    def test_vertical_xmp_rotation_actions_and_etag_revalidation(self):
        import io

        key = "DSC_0001.jpg"
        # Initial landscape dimensions 320x240
        _, _, d0_raw = self._get(f"/api/details?key={key}")
        d0 = json.loads(d0_raw.decode("utf-8"))
        self.assertEqual((d0["width"], d0["height"]), (320, 240))

        with urlopen(f"http://127.0.0.1:{self.port}/api/thumb?key={key}") as resp0:
            etag0 = resp0.headers.get("ETag")
            cache_ctl = resp0.headers.get("Cache-Control", "")
            thumb0 = Image.open(io.BytesIO(resp0.read()))
        self.assertTrue(etag0)
        self.assertIn("no-cache", cache_ctl)
        self.assertEqual(thumb0.size, (320, 240))

        # Conditional GET with matching ETag returns 304 Not Modified
        cond_req = Request(
            f"http://127.0.0.1:{self.port}/api/thumb?key={key}",
            headers={"If-None-Match": etag0},
        )
        with self.assertRaises(HTTPError) as not_mod:
            urlopen(cond_req)
        self.assertEqual(not_mod.exception.code, 304)

        # In-app non-destructive Rotate Left -> 270° CW (90° CCW) -> vertical 240x320
        _, rev = self._post("/api/review", {"action": "rotate_left", "key": key})
        self.assertEqual(rev["review"]["rotations"][key], 270)

        _, _, d1_raw = self._get(f"/api/details?key={key}")
        d1 = json.loads(d1_raw.decode("utf-8"))
        self.assertEqual((d1["width"], d1["height"]), (240, 320))
        self.assertNotEqual(d1["etag"], d0["etag"])

        with urlopen(f"http://127.0.0.1:{self.port}/api/thumb?key={key}") as resp1:
            etag1 = resp1.headers.get("ETag")
            thumb1 = Image.open(io.BytesIO(resp1.read()))
        self.assertNotEqual(etag1, etag0)
        self.assertEqual(thumb1.size, (240, 320))

        # Rotate Right returns rotation back to 0 (omitted from rotations map)
        _, rev2 = self._post("/api/review", {"action": "rotate_right", "key": key})
        self.assertNotIn(key, rev2["review"]["rotations"])

        # External XMP sidecar tiff:Orientation="8" automatically flips photo upright to 240x320
        (self.root / "DSC_0001.xmp").write_text('<rdf:Description tiff:Orientation="8"/>', encoding="utf-8")
        _, _, d2_raw = self._get(f"/api/details?key={key}")
        d2 = json.loads(d2_raw.decode("utf-8"))
        self.assertEqual((d2["width"], d2["height"]), (240, 320))

    def test_atomic_create_list_with_photo_lifecycle_and_capture_time_flag(self):
        _, _, raw = self._get("/api/state")
        payload = json.loads(raw.decode("utf-8"))
        self.assertTrue(all(isinstance(p.get("hasCaptureTime"), bool) for p in payload["photos"]))
        first_key = payload["photos"][0]["key"]

        # Create list + add current photo in one atomic request
        _, res = self._post("/api/review", {"action": "create_list", "listName": "Best Birds", "key": first_key})
        self.assertEqual(res["review"]["lists"]["Best Birds"], [first_key])

        # Create empty list without key still works
        _, res_empty = self._post("/api/review", {"action": "create_list", "listName": "Empty List"})
        self.assertEqual(res_empty["review"]["lists"]["Empty List"], [])

        # Locked photo cannot be added via create_list + key
        self._post("/api/review", {"action": "lock", "key": first_key})
        with self.assertRaises(HTTPError) as locked_err:
            self._post("/api/review", {"action": "create_list", "listName": "Blocked", "key": first_key})
        self.assertEqual(locked_err.exception.code, 403)
        self._post("/api/review", {"action": "lock", "key": first_key})

        # Toggle remove, rename, and delete list round-trip
        _, res_rem = self._post("/api/review", {"action": "remove_from_list", "listName": "Best Birds", "key": first_key})
        self.assertEqual(res_rem["review"]["lists"]["Best Birds"], [])

        _, res_ren = self._post("/api/review", {"action": "rename_list", "listName": "Best Birds", "newName": "Keepers"})
        self.assertIn("Keepers", res_ren["review"]["lists"])
        self.assertNotIn("Best Birds", res_ren["review"]["lists"])

        _, res_del = self._post("/api/review", {"action": "delete_list", "listName": "Keepers"})
        self.assertNotIn("Keepers", res_del["review"]["lists"])

    def test_concurrent_preview_and_details_singleflight_decodes_once(self):
        import time
        from nfview.imaging import full_image_for as real_full_image_for

        _, _, raw = self._get("/api/state")
        key = json.loads(raw.decode("utf-8"))["photos"][0]["key"]
        with self.state.lock:
            self.state.preview_mem.clear()
            self.state._inflight_previews.clear()

        def slow_full(path, extra_turns=0):
            time.sleep(0.08)
            return real_full_image_for(path, extra_turns=extra_turns)

        results: dict[str, tuple[int, str, bytes]] = {}
        errors: list[BaseException] = []

        def fetch(name: str, url_path: str):
            try:
                results[name] = self._get(url_path)
            except BaseException as exc:
                errors.append(exc)

        with patch("nfview.web_server.full_image_for", side_effect=slow_full) as mock_full:
            t1 = threading.Thread(target=fetch, args=("preview", f"/api/preview?key={key}"))
            t2 = threading.Thread(target=fetch, args=("details", f"/api/details?key={key}"))
            t1.start()
            t2.start()
            t1.join(timeout=10)
            t2.join(timeout=10)

        self.assertEqual(errors, [])
        self.assertEqual(results["preview"][0], 200)
        self.assertEqual(results["details"][0], 200)
        self.assertGreater(len(results["preview"][2]), 500)
        details = json.loads(results["details"][2].decode("utf-8"))
        self.assertEqual((details["width"], details["height"]), (320, 240))
        self.assertEqual(mock_full.call_count, 1)

    def test_universal_lists_persist_across_folders_and_direct_images_only_export(self):
        (self.root / "DSC_0001.xmp").write_text("<x/>", encoding="utf-8")
        self._post("/api/review", {"action": "create_list", "listName": "1", "key": "DSC_0001.jpg"})

        with tempfile.TemporaryDirectory() as other_tmp, tempfile.TemporaryDirectory() as export_tmp:
            folder_b = Path(other_tmp).resolve()
            export_dir = Path(export_tmp).resolve()
            _sample_jpg(folder_b / "OTHER_0099.jpg", 77)
            (folder_b / "OTHER_0099.xmp").write_text("<y/>", encoding="utf-8")

            _, opened = self._post("/api/folder/open", {"path": str(folder_b)})
            self.assertIn("1", opened["review"]["lists"])
            self.assertEqual(opened["review"]["lists"]["1"], [])
            self.assertEqual(opened["review"]["listTotals"]["1"], 1)

            # Wait briefly for folder_b scan so OTHER_0099.jpg is discovered and no dot-files appear
            for _ in range(50):
                if not self.state.busy and len(self.state.results) == 1:
                    break
                threading.Event().wait(0.05)
            self.assertEqual(sorted(p.name for p in folder_b.iterdir()), ["OTHER_0099.jpg", "OTHER_0099.xmp"])

            _, rev = self._post("/api/review", {"action": "add_to_list", "listName": "1", "key": "OTHER_0099.jpg"})
            self.assertEqual(rev["review"]["lists"]["1"], ["OTHER_0099.jpg"])
            self.assertEqual(rev["review"]["listTotals"]["1"], 2)

            # Export directly into existing export_dir with images only (no subfolder, no sidecars, no marker)
            code, summary = self._post(
                "/api/copy",
                {
                    "parentDir": str(export_dir),
                    "folderName": "",
                    "includeReports": False,
                    "source": "list",
                    "listName": "1",
                    "createSubfolder": False,
                    "includeSidecars": False,
                },
            )
            self.assertEqual(code, 200)
            self.assertEqual(summary["copied"], 2)
            self.assertEqual(sorted(p.name for p in export_dir.iterdir()), ["DSC_0001.jpg", "OTHER_0099.jpg"])

    def test_recent_folders_and_directory_explorer(self):
        from urllib.parse import quote

        code, _, raw_state = self._get("/api/state")
        self.assertEqual(code, 200)
        initial_state = json.loads(raw_state.decode("utf-8"))
        self.assertTrue(initial_state["recentFolders"])
        self.assertEqual(initial_state["recentFolders"][0]["path"], str(self.root.resolve()))

        with tempfile.TemporaryDirectory() as parent_tmp:
            parent_dir = Path(parent_tmp).resolve()
            shoot_040 = parent_dir / "shoot_040"
            shoot_044 = parent_dir / "shoot_044"
            nested_raw = shoot_044 / "raw"
            hidden_dir = parent_dir / ".secret"
            shoot_040.mkdir()
            nested_raw.mkdir(parents=True)
            hidden_dir.mkdir()
            _sample_jpg(parent_dir / "cover.jpg", 12)
            _sample_jpg(shoot_044 / "DSC_0440.jpg", 55)

            code, _, raw_list = self._get(f"/api/fs/list?path={quote(str(parent_dir), safe='')}")
            self.assertEqual(code, 200)
            listing = json.loads(raw_list.decode("utf-8"))
            self.assertEqual([d["name"] for d in listing["folders"]], ["shoot_040", "shoot_044"])
            self.assertEqual(listing["directPhotoCount"], 1)
            self.assertTrue(listing["breadcrumbs"])
            self.assertTrue(listing["drives"])
            self.assertEqual(listing["breadcrumbs"][-1]["path"], str(parent_dir))

            code, opened = self._post("/api/folder/open", {"path": str(shoot_044)})
            self.assertEqual(code, 200)
            for _ in range(50):
                if not self.state.busy and len(self.state.results) == 1:
                    break
                threading.Event().wait(0.05)
            recent_paths = [item["path"] for item in opened["recentFolders"]]
            self.assertEqual(recent_paths[0], str(shoot_044))
            self.assertEqual(recent_paths[1], str(self.root.resolve()))
            self.assertEqual(sorted(p.name for p in shoot_044.iterdir()), ["DSC_0440.jpg", "raw"])

            code, removed = self._post("/api/folder/recent/remove", {"path": str(self.root)})
            self.assertEqual(code, 200)
            remaining_paths = [item["path"] for item in removed["recentFolders"]]
            self.assertEqual(remaining_paths, [str(shoot_044)])

            code, cleared = self._post("/api/folder/recent/remove", {"clearAll": True})
            self.assertEqual(code, 200)
            self.assertEqual([item["path"] for item in cleared["recentFolders"]], [str(shoot_044)])

    def test_cancel_scan_keeps_all_photos_and_auto_scan_off_skips_scoring(self):
        # 1. Cancelling an active scan must keep all discovered photos browsable
        started = threading.Event()
        release = threading.Event()

        def slow_score(path):
            started.set()
            if not release.wait(5):
                raise RuntimeError("timed out")
            return 42.0

        with tempfile.TemporaryDirectory() as tmp_dir:
            folder = Path(tmp_dir).resolve()
            for i in range(4):
                _sample_jpg(folder / f"IMG_{i:04d}.jpg", 20 + i)

            with patch("nfview.scanning.sharpness_score", side_effect=slow_score):
                code, _ = self._post("/api/folder/open", {"path": str(folder)})
                self.assertEqual(code, 200)
                self.assertTrue(started.wait(5))
                code, _ = self._post("/api/scan", {"action": "cancel"})
                self.assertEqual(code, 200)
                release.set()
                for _ in range(80):
                    if not self.state.busy:
                        break
                    threading.Event().wait(0.05)

            code, _, raw = self._get("/api/state")
            self.assertEqual(code, 200)
            after_cancel = json.loads(raw.decode("utf-8"))
            self.assertFalse(after_cancel["busy"])
            self.assertEqual(len(after_cancel["photos"]), 4)
            pending_photos = [p for p in after_cancel["photos"] if p["pending"]]
            self.assertTrue(len(pending_photos) >= 1)
            for p in pending_photos:
                self.assertEqual(p["scoreLabel"], "")

            # 2. Turning auto_scan off skips background scoring when opening a folder
            code, updated = self._post("/api/settings", {"auto_scan": False})
            self.assertEqual(code, 200)
            self.assertFalse(updated["settings"]["auto_scan"])

            with tempfile.TemporaryDirectory() as tmp_dir_2:
                folder_2 = Path(tmp_dir_2).resolve()
                _sample_jpg(folder_2 / "FAST_0001.jpg", 31)
                _sample_jpg(folder_2 / "FAST_0002.jpg", 32)
                code, opened = self._post("/api/folder/open", {"path": str(folder_2)})
                self.assertEqual(code, 200)
                self.assertFalse(opened["busy"])
                self.assertEqual(len(opened["photos"]), 2)
                self.assertTrue(all(p["score"] is None for p in opened["photos"]))
                self.assertTrue(all(p["scoreLabel"] == "" for p in opened["photos"]))

                # Explicit manual scan still scores on demand
                code, _ = self._post("/api/scan", {"force": False})
                self.assertEqual(code, 200)
                for _ in range(80):
                    if not self.state.busy and all(not r.pending for r in self.state.results):
                        break
                    threading.Event().wait(0.05)
                code, _, raw = self._get("/api/state")
                rescanned = json.loads(raw.decode("utf-8"))
                self.assertFalse(rescanned["busy"])
                self.assertTrue(all(p["score"] is not None for p in rescanned["photos"]))


if __name__ == "__main__":
    unittest.main()
