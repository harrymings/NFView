"""Unit & HTTP integration tests for nfview.web_server."""
from __future__ import annotations

import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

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
        self._tmp.cleanup()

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


if __name__ == "__main__":
    unittest.main()
