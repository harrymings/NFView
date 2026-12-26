"""Exercise browsing through Tk while the scoring worker is paused."""
import os
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from nfview.ui.app import PreviewApp


class BrowseWhileRanking(unittest.TestCase):
    def wait_for(self, app, ready):
        deadline = time.monotonic() + 10
        while not ready() and time.monotonic() < deadline:
            app.root.update()
            time.sleep(.01)
        self.assertTrue(ready())

    def test_browse_before_first_score_and_keep_selection(self):
        release = threading.Event()

        def score(path):
            if not release.wait(10):
                raise RuntimeError("Test worker timed out")
            return int(path.stem)

        with tempfile.TemporaryDirectory() as temp, tempfile.TemporaryDirectory() as appdata_temp, patch.object(
            PreviewApp, "_save_settings"
        ), patch("nfview.scanning.sharpness_score", side_effect=score):
            prev_appdata = os.environ.get("NFVIEW_APPDATA_DIR")
            os.environ["NFVIEW_APPDATA_DIR"] = appdata_temp
            source = Path(temp)
            for n in range(8):
                Image.new("RGB", (50, 40)).save(source / f"{n}.jpg")
            app = PreviewApp(source, 50, "sharpness", None)
            app.root.withdraw()
            try:
                app.initial_photo = source / "3.jpg"
                self.wait_for(app, lambda: app.selected_image is not None)
                self.assertTrue(app.busy)
                self.assertEqual(len(app.browser_items), 8)
                self.assertEqual(app.current.path, app.initial_photo or source / "3.jpg")
                app._navigate(1)
                chosen = app.current.path
                self.assertNotEqual(chosen, source / "3.jpg")
                self.assertTrue(app.current.pending)
                release.set()
                self.wait_for(app, lambda: not app.busy and app.selected_image is not None)
                self.assertEqual(app.current.path, chosen)
                self.assertFalse(app.current.pending)
                self.assertEqual(app.analyzed, 8)
                app._scan()
                self.wait_for(app, lambda: not app.busy)
                self.assertEqual(app.cache_hits, 8)
            finally:
                release.set()
                app._close()
                app.preview_pool.shutdown(wait=True)
                app.thumb_pool.shutdown(wait=True)
                if prev_appdata is None:
                    os.environ.pop("NFVIEW_APPDATA_DIR", None)
                else:
                    os.environ["NFVIEW_APPDATA_DIR"] = prev_appdata
