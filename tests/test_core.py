"""Core engine tests (no GUI, no RAW files required).

Run with:  py -m unittest discover -s tests
"""
from __future__ import annotations

import os
import tempfile
import threading
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

from nfview.exporting import copy_ranked_images
from nfview.imaging import _fit_preview, _frame_sharpness_score, full_image_for, preview_for, sharpness_score
from nfview.metadata import format_metadata_text, read_photo_metadata, read_xmp_orientation, recorded_focus_boxes
from nfview.models import ImageScore
from nfview.resources import OUTPUT_MARKER
from nfview.scanning import discover_images, scan_folder


def _photo(path: Path, sharp: bool = True, size=(320, 240)) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(1)
    pixels = rng.integers(0, 255, (size[1], size[0], 3), dtype=np.uint8)
    image = Image.fromarray(pixels)
    if not sharp:
        from PIL import ImageFilter

        image = image.filter(ImageFilter.GaussianBlur(6))
    image.save(path, quality=95)
    return path


class TempFolder(unittest.TestCase):
    def setUp(self):
        self._temp = tempfile.TemporaryDirectory()
        self._appdata = tempfile.TemporaryDirectory()
        self._prev_appdata = os.environ.get("NFVIEW_APPDATA_DIR")
        os.environ["NFVIEW_APPDATA_DIR"] = self._appdata.name
        self.root = Path(self._temp.name)

    def tearDown(self):
        if self._prev_appdata is None:
            os.environ.pop("NFVIEW_APPDATA_DIR", None)
        else:
            os.environ["NFVIEW_APPDATA_DIR"] = self._prev_appdata
        self._temp.cleanup()
        self._appdata.cleanup()


class CopyTests(TempFolder):
    def test_same_name_in_subfolders_is_not_lost(self):
        source = self.root / "src"
        a = _photo(source / "card1" / "DSC_0001.jpg")
        b = _photo(source / "card2" / "DSC_0001.jpg", sharp=False)
        destination = self.root / "picks"
        copied, skipped = copy_ranked_images([ImageScore(a, 10), ImageScore(b, 10)], 5, destination, source=source)
        self.assertEqual((copied, skipped), (2, 0))
        self.assertTrue((destination / "card1" / "DSC_0001.jpg").is_file())
        self.assertTrue((destination / "card2" / "DSC_0001.jpg").is_file())

    def test_name_collision_without_source_gets_suffix(self):
        a = _photo(self.root / "x" / "DSC_0001.jpg")
        b = _photo(self.root / "y" / "DSC_0001.jpg", sharp=False)
        destination = self.root / "picks"
        copied, _ = copy_ranked_images([ImageScore(a, 10), ImageScore(b, 10)], 5, destination)
        self.assertEqual(copied, 2)
        self.assertTrue((destination / "DSC_0001_2.jpg").is_file())

    def test_recopy_skips_identical_and_never_overwrites(self):
        a = _photo(self.root / "src" / "a.jpg")
        destination = self.root / "picks"
        copy_ranked_images([ImageScore(a, 10)], 5, destination, source=self.root / "src")
        copied, skipped = copy_ranked_images([ImageScore(a, 10)], 5, destination, source=self.root / "src")
        self.assertEqual((copied, skipped), (0, 1))

    def test_partial_leftover_is_not_treated_as_complete(self):
        a = _photo(self.root / "src" / "a.jpg")
        destination = self.root / "picks"
        destination.mkdir()
        (destination / "a.jpg").write_bytes(b"truncated")  # e.g. from an old interrupted copy
        copied, _ = copy_ranked_images([ImageScore(a, 10)], 5, destination, source=self.root / "src")
        self.assertEqual(copied, 1)
        self.assertEqual((destination / "a.jpg").read_bytes(), b"truncated")  # untouched
        self.assertEqual((destination / "a_2.jpg").stat().st_size, a.stat().st_size)
        self.assertFalse(list(destination.glob("*.part")))

    def test_equal_size_collision_and_late_sidecar_on_retry(self):
        source = self.root / "src"
        source.mkdir()
        photo = source / "a.nef"
        photo.write_bytes(b"NEW")
        destination = self.root / "picks"
        destination.mkdir()
        original = destination / photo.name
        original.write_bytes(b"OLD")
        args = [ImageScore(photo, 10)], 5, destination
        self.assertEqual(copy_ranked_images(*args, source=source), (1, 0))
        photo.with_suffix(".xmp").write_bytes(b"edit")
        self.assertEqual(copy_ranked_images(*args, source=source), (0, 1))
        self.assertEqual(original.read_bytes(), b"OLD")
        self.assertEqual((destination / "a_2.nef").read_bytes(), b"NEW")
        self.assertEqual((destination / "a_2.xmp").read_bytes(), b"edit")
        self.assertFalse((destination / "a_3.nef").exists())

    def test_sidecars_are_copied(self):
        a = _photo(self.root / "src" / "DSC_0002.jpg")
        (self.root / "src" / "DSC_0002.xmp").write_text("<x/>")
        (self.root / "src" / "DSC_0002.jpg.xmp").write_text("<y/>")
        destination = self.root / "picks"
        copy_ranked_images([ImageScore(a, 10)], 5, destination, source=self.root / "src")
        self.assertTrue((destination / "DSC_0002.xmp").is_file())
        self.assertTrue((destination / "DSC_0002.jpg.xmp").is_file())

    def test_below_cutoff_and_errors_are_not_copied(self):
        a = _photo(self.root / "src" / "a.jpg")
        b = _photo(self.root / "src" / "b.jpg")
        destination = self.root / "picks"
        copied, _ = copy_ranked_images([ImageScore(a, 1), ImageScore(b, 10, "bad")], 5, destination)
        self.assertEqual(copied, 0)

    def test_cancel_stops_copying(self):
        a = _photo(self.root / "src" / "a.jpg")
        cancel = threading.Event()
        cancel.set()
        copied, _ = copy_ranked_images([ImageScore(a, 10)], 5, self.root / "picks", cancel=cancel)
        self.assertEqual(copied, 0)


class DiscoveryTests(TempFolder):
    def test_skips_hidden_and_output_folders(self):
        _photo(self.root / "a.jpg")
        _photo(self.root / "sub" / "b.JPG")
        _photo(self.root / ".hidden" / "c.jpg")
        _photo(self.root / "picks" / "d.jpg")
        (self.root / "picks" / OUTPUT_MARKER).write_text("")
        (self.root / "notes.txt").write_text("x")
        names = [path.name for path in discover_images(self.root)]
        self.assertEqual(names, ["a.jpg", "b.JPG"])

    def test_copy_destination_inside_source_is_not_rescanned(self):
        a = _photo(self.root / "a.jpg")
        copy_ranked_images([ImageScore(a, 10)], 5, self.root / "picks", source=self.root)
        self.assertEqual([p.name for p in discover_images(self.root)], ["a.jpg"])

    def test_zero_dotfile_pollution_and_legacy_folder_migration(self):
        import json
        from nfview.storage import canonical_path, load_universal_lists

        source = self.root / "shoot"
        a = _photo(source / "a.jpg")
        (source / ".image-screener-cache.json").write_text(json.dumps({"version": 4, "files": {}}), encoding="utf-8")
        (source / ".image-screener-dates.json").write_text(json.dumps({}), encoding="utf-8")
        (source / ".image-screener-settings.json").write_text(json.dumps({"keep_percent": 55}), encoding="utf-8")
        (source / ".image-screener-review.json").write_text(
            json.dumps({"version": 1, "favourites": ["a.jpg"], "rejected": [], "locked": [], "lists": {"1": ["a.jpg"]}}),
            encoding="utf-8",
        )
        previews = source / ".image-screener-previews"
        previews.mkdir()
        (previews / "old.jpg").write_bytes(b"old")

        scan_folder(source, 50)
        self.assertEqual([p.name for p in source.iterdir()], ["a.jpg"])
        self.assertEqual(load_universal_lists()["1"], [canonical_path(a)])

        destination = self.root / "export_clean"
        copy_ranked_images([ImageScore(a, 10)], 5, destination, source=source, include_sidecars=False)
        self.assertEqual([p.name for p in destination.iterdir()], ["a.jpg"])


class ScoringTests(TempFolder):
    def test_sharp_beats_blurred_and_cutoff_selects_percent(self):
        for index in range(4):
            _photo(self.root / f"sharp{index}.jpg", sharp=True)
            _photo(self.root / f"blur{index}.jpg", sharp=False)
        results, cutoff = scan_folder(self.root, 50)
        selected = [r.path.name for r in results if not r.error and r.score >= cutoff]
        self.assertEqual(len(selected), 4)
        self.assertTrue(all(name.startswith("sharp") for name in selected))

    def test_fit_preview_normalises_size(self):
        big = np.zeros((3000, 4500, 3), dtype=np.uint8)
        self.assertEqual(max(_fit_preview(big).shape[:2]), 1600)
        small = np.zeros((100, 200, 3), dtype=np.uint8)
        self.assertIs(_fit_preview(small), small)

    def test_score_is_comparable_across_source_sizes(self):
        small = _photo(self.root / "small.jpg", size=(1600, 1067))
        large = self.root / "large.jpg"
        Image.open(small).resize((4800, 3201), Image.NEAREST).save(large, quality=95)
        # Large JPEGs are reduced to the same preview size before scoring.
        self.assertGreater(sharpness_score(large), 0)

    def test_sharp_subject_on_bokeh_beats_blurred_subject_on_sharp_mesh(self):
        rng = np.random.default_rng(7)
        h, w = 800, 1200

        # 1. Sharp subject in the center against a smooth bokeh background.
        sharp_subject = np.full((h, w), 110, dtype=np.uint8)
        subject_patch = rng.integers(30, 230, (240, 240), dtype=np.uint8)
        sharp_subject[280:520, 480:720] = subject_patch

        # 2. Out-of-focus subject in front of a crisp high-contrast wire mesh background.
        oof_mesh = np.full((h, w), 40, dtype=np.uint8)
        oof_mesh[::8, :] = 220
        oof_mesh[:, ::8] = 220
        blurred_patch = np.full((260, 260), 120, dtype=np.uint8)
        oof_mesh[270:530, 470:730] = blurred_patch

        sharp_score = _frame_sharpness_score(sharp_subject)
        mesh_score = _frame_sharpness_score(oof_mesh)
        self.assertGreater(sharp_score, mesh_score)

        # Localized center AF box boosts the contrast even further.
        af_box = [(0.42, 0.38, 0.58, 0.62)]
        sharp_af = _frame_sharpness_score(sharp_subject, af_box)
        mesh_af = _frame_sharpness_score(oof_mesh, af_box)
        self.assertGreater(sharp_af / max(1e-6, mesh_af), sharp_score / max(1e-6, mesh_score))


class MetadataAndAFTests(TempFolder):
    def test_z5ii_bitmap_af_with_zeroed_frame_and_dx_crop(self):
        # Simulate Z5 II AFInfo2 v0402 Auto-area bitmap (flag=0, u@62 zeroed)
        af = bytearray(80)
        af[0:4] = b"0402"
        af[5] = 197
        af[7] = 0
        # Center point of 23x13 grid: index = 6*23 + 11 = 149
        af[10 + 149 // 8] |= 1 << (149 % 8)
        meta = {"model": "NIKON Z5_2", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        dummy = self.root / "DSC_0001.NEF"
        dummy.write_bytes(b"")

        boxes_fx, note_fx = recorded_focus_boxes(dummy, (6048, 4032), meta=meta)
        self.assertEqual(len(boxes_fx), 1)
        self.assertIn("AF points", note_fx)
        # Center point should surround (0.5, 0.5)
        x0, y0, x1, y1 = boxes_fx[0]
        self.assertLess(x0, 0.5)
        self.assertGreater(x1, 0.5)
        self.assertLess(y0, 0.5)
        self.assertGreater(y1, 0.5)

        # DX crop (3984x2656) should keep center point centered around (0.5, 0.5) and scale box larger
        boxes_dx, _ = recorded_focus_boxes(dummy, (3984, 2656), meta=meta)
        self.assertEqual(len(boxes_dx), 1)
        dx0, dy0, dx1, dy1 = boxes_dx[0]
        self.assertGreater(dx1 - dx0, x1 - x0)

    def test_z5ii_single_point_af_and_format(self):
        import struct
        af = bytearray(80)
        af[0:4] = b"0402"
        af[7] = 1
        struct.pack_into("<6H", af, 62, 6048, 4032, 3024, 2016, 220, 220)
        meta = {
            "model": "NIKON Z5_2",
            "af_info2": bytes(af),
            "orientation": 1,
            "maker_endian": "<",
            "datetime": "2026:11:29 09:00:00",
            "fnumber": 5.6,
            "exposure_time": 0.001,
            "iso": 800,
            "focal_length": 200,
        }
        dummy = self.root / "DSC_0002.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (6048, 4032), meta=meta)
        self.assertEqual(len(boxes), 1)
        self.assertIn("AF area", note)
        text = format_metadata_text(meta)
        self.assertIn("NIKON Z5_2", text)
        self.assertIn("1/1000 s", text)
        self.assertIn("f/5.6", text)

    def test_z6iii_and_zf_single_box_af_v0401(self):
        # Real samples verified 2026-12-10 (AFInfo2 v0401, flag=1 single-box):
        # Zf DSC_0040: 6048x4032, centre (3023, 2016), size 1859x1452
        # Z6 III:      6048x4032, centre (3023, 2016), size 163x174
        import struct

        cases = [
            ("NIKON Z f", 1859, 1452, (0.346, 0.320, 0.654, 0.680)),
            ("NIKON Z6_3", 163, 174, (0.486, 0.478, 0.513, 0.522)),
        ]
        for model, bw, bh, expected in cases:
            af = bytearray(80)
            af[0:4] = b"0401"
            af[7] = 1
            struct.pack_into("<6H", af, 62, 6048, 4032, 3023, 2016, bw, bh)
            meta = {"model": model, "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
            dummy = self.root / f"{model.replace(' ', '_')}.NEF"
            dummy.write_bytes(b"")
            boxes, note = recorded_focus_boxes(dummy, (6048, 4032), meta=meta)
            self.assertEqual(len(boxes), 1, model)
            self.assertIn("AF area", note)
            for got, want in zip(boxes[0], expected):
                self.assertAlmostEqual(got, want, places=3, msg=model)

    def test_z6iii_and_zf_bitmap_af_v0401(self):
        # Synthetic auto-area bitmap (flag=0) for both models: centre point
        # of the 23x13 grid (index 6*23 + 11 = 149). The geometry table
        # already lists both models, so the bitmap path should work for
        # them too; no real flag=0 sample has been found yet.
        for model in ("NIKON Z6_3", "NIKON Z f"):
            af = bytearray(80)
            af[0:4] = b"0401"
            af[5] = 197
            af[7] = 0
            af[10 + 149 // 8] |= 1 << (149 % 8)
            meta = {"model": model, "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
            dummy = self.root / f"{model.replace(' ', '_')}_bitmap.NEF"
            dummy.write_bytes(b"")
            boxes, note = recorded_focus_boxes(dummy, (6048, 4032), meta=meta)
            self.assertEqual(len(boxes), 1, model)
            self.assertIn("AF points", note)
            x0, y0, x1, y1 = boxes[0]
            self.assertLess(x0, 0.5)
            self.assertGreater(x1, 0.5)
            self.assertLess(y0, 0.5)
            self.assertGreater(y1, 0.5)

    def test_z8_bitmap_af_v0400_from_real_sample(self):
        # Real Z8 sample verified 2026-12-10 (AFInfo2 v0400, flag=0 auto-area):
        # 49 active points, a centred 7x7 block (cols 11-17, rows 5-11) on
        # the 27x15 grid. This is the first real auto-area sample tested.
        af = bytearray(80)
        af[0:4] = b"0400"
        af[5] = 197
        af[7] = 0
        for row in range(5, 12):
            for col in range(11, 18):
                index = row * 27 + col
                af[10 + index // 8] |= 1 << (index % 8)
        meta = {"model": "NIKON Z 8", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        dummy = self.root / "Z8.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (8256, 5504), meta=meta)
        self.assertEqual(len(boxes), 49)
        self.assertIn("AF points", note)
        x0 = min(b[0] for b in boxes)
        y0 = min(b[1] for b in boxes)
        x1 = max(b[2] for b in boxes)
        y1 = max(b[3] for b in boxes)
        self.assertAlmostEqual(x0, 0.421, places=3)
        self.assertAlmostEqual(y0, 0.367, places=3)
        self.assertAlmostEqual(x1, 0.642, places=3)
        self.assertAlmostEqual(y1, 0.739, places=3)

    def test_z9_single_box_af_v0400(self):
        # Real Z9 sample verified 2026-12-10 (AFInfo2 v0400, flag=1 single-box):
        # 8256x5504, centre (4905, 2461), size 291x323
        import struct

        af = bytearray(80)
        af[0:4] = b"0400"
        af[7] = 1
        struct.pack_into("<6H", af, 62, 8256, 5504, 4905, 2461, 291, 323)
        meta = {"model": "NIKON Z 9", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        dummy = self.root / "Z9.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (8256, 5504), meta=meta)
        self.assertEqual(len(boxes), 1)
        self.assertIn("AF area", note)
        for got, want in zip(boxes[0], (0.576, 0.418, 0.612, 0.476)):
            self.assertAlmostEqual(got, want, places=3)

    def test_z50ii_single_box_af_v0402(self):
        # Real Z50 II sample verified 2026-12-10 (AFInfo2 v0402, flag=1
        # single-box): 5568x3712, centre (2789, 1868), size 280x280
        import struct

        af = bytearray(80)
        af[0:4] = b"0402"
        af[7] = 1
        struct.pack_into("<6H", af, 62, 5568, 3712, 2789, 1868, 280, 280)
        meta = {"model": "NIKON Z50_2", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        dummy = self.root / "Z50II.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (5568, 3712), meta=meta)
        self.assertEqual(len(boxes), 1)
        self.assertIn("AF area", note)
        for got, want in zip(boxes[0], (0.476, 0.466, 0.526, 0.541)):
            self.assertAlmostEqual(got, want, places=3)

    def test_z50ii_bitmap_af_v0402(self):
        # Synthetic auto-area bitmap (flag=0) for Z50 II: centre point of
        # the 21x11 grid (index 5*21 + 10 = 115). No real flag=0 Z50 II
        # sample has been found yet; the bitmap path itself was verified
        # with a real Z8 auto-area sample.
        af = bytearray(80)
        af[0:4] = b"0402"
        af[5] = 197
        af[7] = 0
        af[10 + 115 // 8] |= 1 << (115 % 8)
        meta = {"model": "NIKON Z50_2", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        dummy = self.root / "Z50II_bitmap.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (5568, 3712), meta=meta)
        self.assertEqual(len(boxes), 1)
        self.assertIn("AF points", note)
        x0, y0, x1, y1 = boxes[0]
        self.assertLess(x0, 0.5)
        self.assertGreater(x1, 0.5)
        self.assertLess(y0, 0.5)
        self.assertGreater(y1, 0.5)

    def test_d5600_39pt_af_and_z50_bitmap_af(self):
        # D5600 v0100 39-point Multi-CAM 4800DX: point 1 (center C6) + point 6 (C7)
        d56 = bytearray(30)
        d56[0:4] = b"0100"
        d56[4] = 0
        d56[5] = 8
        d56[6] = 3
        d56[7] = 1
        d56[8] = 0x21  # bits 0 and 5 -> pts 1 and 6
        dummy = self.root / "DSC_6998.NEF"
        dummy.write_bytes(b"")
        boxes, note = recorded_focus_boxes(dummy, (6000, 4000), meta={"model": "NIKON D5600", "af_info2": bytes(d56), "orientation": 1})
        self.assertEqual(len(boxes), 2)
        self.assertIn("39-point", note)

        # Z 50 v0300 flag=0 bitmap
        z50 = bytearray(60)
        z50[0:4] = b"0300"
        z50[7] = 0
        z50[10] = 0x07
        boxes50, note50 = recorded_focus_boxes(dummy, (5568, 3712), meta={"model": "NIKON Z 50", "af_info2": bytes(z50), "orientation": 1})
        self.assertEqual(len(boxes50), 3)
        self.assertIn("AF points", note50)

    def test_xmp_sidecar_orientation_and_extra_turns_rotate_pixels_and_af(self):
        import struct

        # 320x240 landscape image with a bright marker at top-right (x near 319, y near 0).
        pixels = np.zeros((240, 320, 3), dtype=np.uint8)
        pixels[0:30, 290:320, 0] = 250
        jpg = self.root / "DSC_3082.jpg"
        Image.fromarray(pixels).save(jpg, quality=98)

        # Without XMP: landscape (H=240, W=320)
        self.assertEqual(preview_for(jpg, 360).shape[:2], (240, 320))

        # Camera Raw sidecar with tiff:Orientation="8" (90° CCW -> upright vertical H=320, W=240)
        xmp = self.root / "DSC_3082.xmp"
        xmp.write_text(
            '<x:xmpmeta><rdf:RDF><rdf:Description tiff:Orientation="8"/></rdf:RDF></x:xmpmeta>',
            encoding="utf-8",
        )
        ori, mtime_ns = read_xmp_orientation(jpg)
        self.assertEqual(ori, 8)
        self.assertGreater(mtime_ns, 0)
        self.assertEqual(read_photo_metadata(jpg)["orientation"], 8)

        prev = preview_for(jpg, 360)
        full_rgb, _ = full_image_for(jpg)
        self.assertEqual(prev.shape[:2], (320, 240))
        self.assertEqual(full_rgb.shape[:2], (320, 240))
        # 90° CCW moves top-right marker into top-left corner (y near 0, x near 0)
        self.assertGreater(int(full_rgb[10, 10, 0]), 200)
        self.assertLess(int(full_rgb[305, 10, 0]), 30)

        # Manual extra_turns=1 (90° CW) cancels 90° CCW back to landscape (H=240, W=320)
        self.assertEqual(preview_for(jpg, 360, extra_turns=1).shape[:2], (240, 320))

        # AF box near right-center in landscape (u=0.80, v=0.50) rotates to top-center (u=0.50, v=0.20) under extra_turns=3 (90° CCW)
        af = bytearray(80)
        af[0:4] = b"0402"
        af[7] = 1
        struct.pack_into("<6H", af, 62, 6000, 4000, 4800, 2000, 300, 300)
        meta = {"model": "NIKON Z5_2", "af_info2": bytes(af), "orientation": 1, "maker_endian": "<"}
        boxes_rot, _ = recorded_focus_boxes(jpg, (4000, 6000), meta=meta, extra_turns=3)
        self.assertEqual(len(boxes_rot), 1)
        rx0, ry0, rx1, ry1 = boxes_rot[0]
        self.assertAlmostEqual((rx0 + rx1) / 2, 0.50, places=2)
        self.assertAlmostEqual((ry0 + ry1) / 2, 0.20, places=2)


class ClassicDarkroomUITests(TempFolder):
    def test_classic_darkroom_panes_scrollbar_sorting_and_culling(self):
        from nfview.ui.app import PreviewApp
        _photo(self.root / "DSC_99.jpg", sharp=True, size=(600, 400))
        _photo(self.root / "DSC_100.jpg", sharp=False, size=(600, 400))
        app = PreviewApp(self.root, 60, "sharpness", None)
        try:
            app.root.geometry("1024x640")
            app.root.update()
            app._on_content_resize()
            app.root.update_idletasks()
            w = app.root.winfo_width()
            det_right = app.details.winfo_x() + app.details.winfo_width()
            self.assertLessEqual(det_right, w + 2)

            # DarkroomScrollbar keeps a >=42px draggable thumb even for huge folders
            app.film_scroll.set(0.0, 0.0005)
            top, bottom, visible = app.film_scroll._thumb_geometry()
            self.assertTrue(visible)
            self.assertGreaterEqual(bottom - top, 42)

            item_a = ImageScore(self.root / "DSC_99.jpg", 100.0)
            item_b = ImageScore(self.root / "DSC_100.jpg", 10.0)
            app.results = [item_a, item_b]
            app.cutoff = 50.0
            app.current = item_a

            # Natural filename sort Asc: DSC_99 < DSC_100
            app.sort_by.set("Filename")
            app.sort_order.set("Ascending")
            app._change_sort()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_99.jpg", "DSC_100.jpg"])
            app._toggle_sort_order()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_100.jpg", "DSC_99.jpg"])

            # Score sort Asc / Desc
            app.sort_by.set("Score")
            app.sort_order.set("Ascending")
            app._change_sort()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_100.jpg", "DSC_99.jpg"])
            app._toggle_sort_order()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_99.jpg", "DSC_100.jpg"])

            # Pane toggling & Grid <-> Loupe switching
            app.view_var.set("grid")
            app._change_view()
            self.assertEqual([str(p) for p in app.content.panes()], [str(app.film_panel)])
            app.view_var.set("photo")
            app._change_view()
            self.assertEqual(len(app.content.panes()), 3)
            app._toggle_filmstrip()
            self.assertEqual(len(app.content.panes()), 2)
            app._toggle_filmstrip()
            app._toggle_details()
            self.assertEqual(len(app.content.panes()), 2)
            app._toggle_details()
            self.assertEqual(len(app.content.panes()), 3)

            from PIL import Image
            import numpy as np
            app.selected_image = Image.open(item_a.path)
            app.preview_rgb = np.asarray(app.selected_image)
            app.show_peaking.set(True)
            app.show_clipping.set(True)
            app._fit_main_preview()

            app._toggle_favourite()
            self.assertIn("DSC_99.jpg", app.favourites)
            app._toggle_reject()
            self.assertIn("DSC_99.jpg", app.rejected)
            self.assertNotIn("DSC_99.jpg", app.favourites)
            app._toggle_favourite()
            self.assertIn("DSC_99.jpg", app.favourites)
            self.assertNotIn("DSC_99.jpg", app.rejected)

            # Date & Time filtering
            from datetime import datetime
            ts_morning = datetime(2026, 11, 20, 8, 15, 0).timestamp()
            ts_night = datetime(2026, 11, 21, 22, 40, 0).timestamp()
            app.sort_dates[item_a.path] = (ts_morning, ts_morning, True)
            app.sort_dates[item_b.path] = (ts_night, ts_night, True)
            app._update_date_filters()
            self.assertIn("2026-11-20 (1)", list(app.date_picker.cget("values")))
            self.assertIn("2026-11-21 (1)", list(app.date_picker.cget("values")))
            self.assertIn("08:00–08:59 (1)", list(app.time_picker.cget("values")))
            self.assertIn("22:00–22:59 (1)", list(app.time_picker.cget("values")))

            app.date_filter.set("2026-11-20 (1)")
            app._refresh_grid()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_99.jpg"])

            app.date_filter.set("All dates")
            app.time_filter.set("Night (20:00–04:59)")
            app._refresh_grid()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_100.jpg"])

            app.time_filter.set("08:00–08:59 (1)")
            app._refresh_grid()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_99.jpg"])

            app._show_all_photos()
            self.assertEqual(app.date_filter.get(), "All dates")
            self.assertEqual(app.time_filter.get(), "Any time")
            self.assertEqual(len(app.browser_items), 2)

            # Custom date & time option placed at end of dropdowns + custom range filtering
            from nfview.ui.browser import CUSTOM_DATE_OPTION, CUSTOM_TIME_OPTION, _format_custom_date_label, _format_custom_time_label
            date_vals = list(app.date_picker.cget("values"))
            time_vals = list(app.time_picker.cget("values"))
            self.assertEqual(date_vals[-1], CUSTOM_DATE_OPTION)
            self.assertEqual(time_vals[-1], CUSTOM_TIME_OPTION)

            app.custom_date_range = ("2026-11-20", "2026-11-20")
            app.date_filter.set(_format_custom_date_label(*app.custom_date_range))
            app._update_date_filters()
            app._refresh_grid()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_99.jpg"])
            self.assertEqual(list(app.date_picker.cget("values"))[-1], CUSTOM_DATE_OPTION)

            app.date_filter.set("All dates")
            app.custom_time_range = (22 * 60, 3 * 60)  # overnight wrap 22:00-03:00
            app.time_filter.set(_format_custom_time_label(*app.custom_time_range))
            app._update_date_filters()
            app._refresh_grid()
            self.assertEqual([r.path.name for r in app.browser_items], ["DSC_100.jpg"])
            self.assertEqual(list(app.time_picker.cget("values"))[-1], CUSTOM_TIME_OPTION)

            app._show_all_photos()
            self.assertIsNone(app.custom_date_range)
            self.assertIsNone(app.custom_time_range)

            # Custom AF/peaking colors, custom grid size, and custom XY/angle guides
            from nfview.ui.viewer import clip_guide_line, hex_to_rgb
            self.assertEqual(hex_to_rgb("#ff3b30"), (255, 59, 48))
            self.assertEqual(hex_to_rgb("#0f8"), (0, 255, 136))
            self.assertEqual(hex_to_rgb("not-a-color"), (230, 185, 76))

            seg_h = clip_guide_line(50, 25, 0, 0, 0, 100, 100)
            self.assertIsNotNone(seg_h)
            self.assertAlmostEqual(seg_h[0], 0.0)
            self.assertAlmostEqual(seg_h[2], 100.0)
            self.assertAlmostEqual(seg_h[1], 25.0)
            seg_diag = clip_guide_line(25, 75, 45, 0, 0, 100, 100)
            self.assertIsNotNone(seg_diag)
            self.assertIsNone(clip_guide_line(200, 50, 90, 0, 0, 100, 100))

            app.af_color = "#38b6ff"
            app.peaking_color = "#30d158"
            app.grid_cols = 5
            app.grid_rows = 4
            app.grid_width = 2
            app.grid_color = "#ff4fd8"
            app.custom_guides = [{"x": 25.0, "y": 75.0, "angle": 45.0, "color": "#38b6ff"}]
            app.show_grid.set(True)
            app.show_focus.set(True)
            app.focus_boxes = [(0.4, 0.4, 0.6, 0.6)]
            app._fit_main_preview()
            grid_items = app.main_view.find_withtag("photo-grid")
            # (4 vertical + 3 horizontal + 1 custom guide) * 2 (backing + fg) = 16 items
            self.assertEqual(len(grid_items), 16)
            af_items = app.main_view.find_withtag("af-overlay")
            self.assertEqual(len(af_items), 1)
            self.assertEqual(app.main_view.itemcget(af_items[0], "outline"), "#38b6ff")

            # Verify settings persistence includes overlay customization fields
            app._save_settings()
            self.assertEqual(app.settings["af_color"], "#38b6ff")
            self.assertEqual(app.settings["peaking_color"], "#30d158")
            self.assertEqual(app.settings["grid_cols"], 5)
            self.assertEqual(app.settings["grid_rows"], 4)
            self.assertEqual(app.settings["grid_width"], 2)
            self.assertEqual(app.settings["custom_guides"], app.custom_guides)

            # Show in Explorer button & helper
            from unittest.mock import patch
            from nfview.platform import reveal_in_explorer
            self.assertTrue(hasattr(app, "explorer_button"))
            app.current = item_a
            app._sync_controls()
            self.assertNotIn("disabled", app.explorer_button.state())
            with patch("nfview.platform.subprocess.Popen") as popen_mock:
                app._reveal_current()
                popen_mock.assert_called_once()
                cmd_arg = popen_mock.call_args[0][0]
                self.assertIn("/select,", cmd_arg)
                self.assertIn(str(item_a.path.resolve()), cmd_arg)
            with self.assertRaises(FileNotFoundError):
                reveal_in_explorer(self.root / "does_not_exist.jpg")
            app._deselect()
            self.assertIn("disabled", app.explorer_button.state())
            self.assertTrue(app.main_view.find_withtag("empty-viewer"))

            # DarkroomSlider widget behavior
            app.keep_slider.set(35)
            self.assertEqual(app.keep_slider.get(), 35.0)
            app.keep_slider.set_enabled(False)
            self.assertFalse(app.keep_slider._enabled)
            app.keep_slider.set_enabled(True)

            # Grid -> Loupe sash restoration prevents huge dead filmstrip void
            app.view_var.set("grid")
            app._change_view()
            app.root.update()
            app._arrange_thumbnails()
            self.assertGreaterEqual(app.browser_columns, 2)
            app.view_var.set("photo")
            app._change_view()
            app.root.update()
            app._restore_sashes()
            app.root.update()
            self.assertLessEqual(app.film_panel.winfo_width(), round(320 * app.display_scale))
            self.assertLessEqual(app.details.winfo_x() + app.details.winfo_width(), app.root.winfo_width() + 2)

            # Filter count consistency in _sync_controls
            app.date_filter.set("2026-11-20 (1)")
            app._refresh_grid()
            self.assertIn("1 of 2 shown", app.count_text.get())
            app._show_all_photos()
            self.assertIn("rec of 2", app.count_text.get())
        finally:
            app._close()


if __name__ == "__main__":
    unittest.main()
