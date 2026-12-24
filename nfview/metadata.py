"""Metadata functionality for NFView."""
from __future__ import annotations

import re
import struct
from pathlib import Path
from typing import Any

import exifread

from nfview.resources import RAW_EXTENSIONS

# EXPEED 7 AFInfo2 v04xx & v03xx bitmap sensor dimensions & grid geometry
_EXPEED7_AF_GEOMETRY: dict[str, tuple[int, int, int, int, int, int]] = {
    # model: (fx_width, fx_height, cols, rows, step_x, step_y)
    "NIKON Z5_2": (6048, 4032, 23, 13, 260, 286),
    "NIKON Z6_3": (6048, 4032, 23, 13, 260, 286),
    "NIKON Z f": (6048, 4032, 23, 13, 260, 286),
    "NIKON Z 8": (8256, 5504, 27, 15, 260, 292),
    "NIKON Z 9": (8256, 5504, 27, 15, 260, 292),
    "NIKON Z50_2": (5568, 3712, 21, 11, 260, 286),
    "NIKON Z 50": (5568, 3712, 18, 11, 260, 286),
}

# Nikon Multi-CAM 4800DX 39-point DSLR layout (D5600, D5500, D5300, D5200, D7000)
# Point index 1..39 -> (col 0..10 across 1..11, row 0..4 across A..E)
_MULTICAM_39_GRID: dict[int, tuple[int, int]] = {
    1: (5, 2), 2: (5, 1), 3: (5, 0), 4: (5, 3), 5: (5, 4),
    6: (6, 2), 7: (6, 1), 8: (6, 0), 9: (6, 3), 10: (6, 4),
    11: (4, 2), 12: (4, 1), 13: (4, 0), 14: (4, 3), 15: (4, 4),
    16: (7, 2), 17: (7, 1), 18: (7, 3),
    19: (8, 2), 20: (8, 1), 21: (8, 3),
    22: (9, 2), 23: (9, 1), 24: (9, 3),
    25: (10, 2), 26: (10, 1), 27: (10, 3),
    28: (3, 2), 29: (3, 1), 30: (3, 3),
    31: (2, 2), 32: (2, 1), 33: (2, 3),
    34: (1, 2), 35: (1, 1), 36: (1, 3),
    37: (0, 2), 38: (0, 1), 39: (0, 3),
}

_TYPE_SIZES = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8}


def _read_ifd(buf: memoryview, tiff_base: int, offset: int, endian: str) -> dict[int, tuple[int, int, bytes | Any]]:
    """Read a single TIFF IFD quickly from an in-memory buffer."""
    pos = tiff_base + offset
    if pos < 0 or pos + 2 > len(buf):
        return {}
    count = struct.unpack_from(endian + "H", buf, pos)[0]
    entries: dict[int, tuple[int, int, Any]] = {}
    for i in range(count):
        ep = pos + 2 + i * 12
        if ep + 12 > len(buf):
            break
        tag, ftype, cnt, raw_val = struct.unpack_from(endian + "HHII", buf, ep)
        tsize = _TYPE_SIZES.get(ftype, 1)
        total = tsize * cnt
        if total <= 4:
            val_bytes = bytes(buf[ep + 8 : ep + 8 + total])
        else:
            vpos = tiff_base + raw_val
            if vpos < 0 or vpos + total > len(buf):
                continue
            val_bytes = bytes(buf[vpos : vpos + total])
        entries[tag] = (ftype, cnt, val_bytes)
    return entries


def _decode_text(val_bytes: bytes) -> str:
    return val_bytes.split(b"\x00", 1)[0].decode("utf-8", errors="replace").strip()


def _decode_rational(val_bytes: bytes, endian: str) -> float | None:
    if len(val_bytes) < 8:
        return None
    num, den = struct.unpack_from(endian + "II", val_bytes, 0)
    return (num / den) if den else None


def _decode_short(val_bytes: bytes, endian: str) -> int | None:
    if len(val_bytes) < 2:
        return None
    return struct.unpack_from(endian + "H", val_bytes, 0)[0]


def _extract_jpeg_exif_slice(data: bytes) -> bytes | None:
    pos = 2
    n = len(data)
    while pos + 4 <= n:
        if data[pos] != 0xFF:
            break
        marker = data[pos + 1]
        if marker == 0xDA or marker == 0xD9:
            break
        if marker == 0x00 or 0xD0 <= marker <= 0xD7:
            pos += 2
            continue
        seg_len = struct.unpack_from(">H", data, pos + 2)[0]
        if marker == 0xE1 and data[pos + 4 : pos + 10] == b"Exif\x00\x00":
            return data[pos + 10 : pos + 2 + seg_len]
        pos += 2 + seg_len
    return None


_XMP_ORIENTATION_RE = re.compile(
    r'(?:tiff:Orientation\s*=\s*["\']([1-8])["\']|<tiff:Orientation>\s*([1-8])\s*</tiff:Orientation>)'
)


def read_xmp_orientation(path: Path) -> tuple[int | None, int]:
    """Read authoritative ``tiff:Orientation`` (1..8) and mtime_ns from an adjacent .xmp sidecar."""
    for candidate in (path.with_suffix(".xmp"), path.with_name(path.name + ".xmp")):
        try:
            st = candidate.stat()
        except OSError:
            continue
        try:
            with candidate.open("rb") as f:
                text = f.read(65536).decode("utf-8", errors="ignore")
            match = _XMP_ORIENTATION_RE.search(text)
            if match:
                val = int(match.group(1) or match.group(2))
                return val, st.st_mtime_ns
            return None, st.st_mtime_ns
        except (OSError, ValueError):
            return None, st.st_mtime_ns
    return None, 0


def read_photo_metadata(path: Path) -> dict[str, Any]:
    """Fast single-pass metadata & Nikon MakerNote reader (< 2 ms for typical NEF/JPEG).

    Falls back to ``exifread`` only for non-standard containers.
    """
    meta: dict[str, Any] = {}
    try:
        with path.open("rb") as f:
            head = f.read(16)
            if head[:2] == b"\xff\xd8":
                # JPEG: read first 128 KB (enough for APP1 EXIF)
                f.seek(0)
                raw_bytes = f.read(131072)
                tiff_bytes = _extract_jpeg_exif_slice(raw_bytes)
                if not tiff_bytes:
                    return _read_metadata_fallback(path)
            elif head[:4] in (b"II*\x00", b"MM\x00*"):
                # NEF/TIFF: IFDs + MakerNote sit in the first ~512 KB (or up to 2 MB)
                f.seek(0)
                tiff_bytes = f.read(524288)
            else:
                return _read_metadata_fallback(path)
    except OSError:
        return meta

    if len(tiff_bytes) < 8 or tiff_bytes[:4] not in (b"II*\x00", b"MM\x00*"):
        return _read_metadata_fallback(path)

    endian = "<" if tiff_bytes[:2] == b"II" else ">"
    buf = memoryview(tiff_bytes)
    ifd0_off = struct.unpack_from(endian + "I", buf, 4)[0]
    if ifd0_off + 2 > len(buf):
        try:
            with path.open("rb") as f:
                tiff_bytes = f.read(2097152)
            buf = memoryview(tiff_bytes)
        except OSError:
            return meta

    ifd0 = _read_ifd(buf, 0, ifd0_off, endian)
    if 0x0110 in ifd0:
        meta["model"] = _decode_text(ifd0[0x0110][2])
    if 0x0112 in ifd0:
        ori = _decode_short(ifd0[0x0112][2], endian)
        if ori is not None:
            meta["orientation"] = ori

    exif_off_entry = ifd0.get(0x8769)
    if exif_off_entry and len(exif_off_entry[2]) >= 4:
        exif_off = struct.unpack_from(endian + "I", exif_off_entry[2], 0)[0]
        exif_ifd = _read_ifd(buf, 0, exif_off, endian)
        if 0x9003 in exif_ifd:
            meta["datetime"] = _decode_text(exif_ifd[0x9003][2])
        elif 0x0132 in ifd0:
            meta["datetime"] = _decode_text(ifd0[0x0132][2])
        if 0x829A in exif_ifd:
            val = _decode_rational(exif_ifd[0x829A][2], endian)
            if val is not None:
                meta["exposure_time"] = val
        if 0x829D in exif_ifd:
            val = _decode_rational(exif_ifd[0x829D][2], endian)
            if val is not None:
                meta["fnumber"] = val
        if 0x8827 in exif_ifd:
            iso = _decode_short(exif_ifd[0x8827][2], endian)
            if iso is not None:
                meta["iso"] = iso
        if 0x920A in exif_ifd:
            val = _decode_rational(exif_ifd[0x920A][2], endian)
            if val is not None:
                meta["focal_length"] = val
        if 0xA434 in exif_ifd:
            meta["lens"] = _decode_text(exif_ifd[0xA434][2])

        # Nikon MakerNote (tag 0x927C)
        if 0x927C in exif_ifd:
            mn_bytes = exif_ifd[0x927C][2]
            if mn_bytes[:6] == b"Nikon\x00" and len(mn_bytes) >= 18:
                mn_tiff = memoryview(mn_bytes[10:])
                mn_endian = "<" if mn_bytes[10:12] == b"II" else (">" if mn_bytes[10:12] == b"MM" else endian)
                meta["maker_endian"] = mn_endian
                mn_off = struct.unpack_from(mn_endian + "I", mn_tiff, 4)[0]
                mn_ifd = _read_ifd(mn_tiff, 0, mn_off, mn_endian)
                if 0x0007 in mn_ifd:
                    meta["focus_mode"] = _decode_text(mn_ifd[0x0007][2])
                if 0x00B7 in mn_ifd:
                    meta["af_info2"] = mn_ifd[0x00B7][2]
                if 0x0002 in mn_ifd and "iso" not in meta and len(mn_ifd[0x0002][2]) >= 4:
                    iso2 = struct.unpack_from(mn_endian + "2H", mn_ifd[0x0002][2], 0)[1]
                    if iso2:
                        meta["iso"] = iso2

    if not meta:
        return _read_metadata_fallback(path)
    xmp_ori, _ = read_xmp_orientation(path)
    if xmp_ori is not None:
        meta["exif_orientation"] = meta.get("orientation", 1)
        meta["orientation"] = xmp_ori
    meta.setdefault("endian", endian)
    return meta


def _read_metadata_fallback(path: Path) -> dict[str, Any]:
    meta: dict[str, Any] = {}
    try:
        with path.open("rb") as stream:
            endian_bytes = stream.read(2)
            stream.seek(0)
            tags = exifread.process_file(stream, details=False, stop_tag="UNDEF")
    except (OSError, ValueError):
        return meta
    meta["endian"] = ">" if endian_bytes == b"MM" else "<"
    if "Image Model" in tags:
        meta["model"] = str(tags["Image Model"]).strip()
    if "Image Orientation" in tags:
        try:
            meta["orientation"] = int(tags["Image Orientation"].values[0])
        except (AttributeError, IndexError, TypeError, ValueError):
            pass
    dt = tags.get("EXIF DateTimeOriginal") or tags.get("Image DateTime")
    if dt:
        meta["datetime"] = str(dt).strip()
    if "EXIF LensModel" in tags:
        meta["lens"] = str(tags["EXIF LensModel"]).strip()
    for key, field in (("EXIF FNumber", "fnumber"), ("EXIF FocalLength", "focal_length"), ("EXIF ExposureTime", "exposure_time")):
        if key in tags:
            try:
                vals = tags[key].values
                first = vals[0] if isinstance(vals, list) else vals
                meta[field] = float(first.num) / first.den if hasattr(first, "num") else float(first)
            except (AttributeError, ValueError, TypeError, ZeroDivisionError):
                pass
    if "EXIF ISOSpeedRatings" in tags:
        try:
            vals = tags["EXIF ISOSpeedRatings"].values
            meta["iso"] = int(vals[0] if isinstance(vals, list) else vals)
        except (AttributeError, IndexError, TypeError, ValueError):
            pass
    xmp_ori, _ = read_xmp_orientation(path)
    if xmp_ori is not None:
        meta["exif_orientation"] = meta.get("orientation", 1)
        meta["orientation"] = xmp_ori
    return meta


def read_capture_timestamp(path: Path) -> float | None:
    """Fast EXIF DateTimeOriginal UNIX timestamp (< 2 ms), or None if unavailable."""
    from datetime import datetime

    dt = read_photo_metadata(path).get("datetime")
    if not dt:
        return None
    try:
        return datetime.strptime(str(dt)[:19], "%Y:%m:%d %H:%M:%S").timestamp()
    except (ValueError, TypeError, OverflowError):
        return None


def format_metadata_text(meta: dict[str, Any]) -> str:
    """Format camera EXIF lines from a metadata dictionary."""
    if not meta:
        return "Camera metadata unavailable"
    lines: list[str] = []
    dt = meta.get("datetime", "")
    if dt:
        lines.append("Image DateTime: " + (dt[:10].replace(":", "-") + dt[10:] if len(dt) >= 10 else dt))
    if meta.get("model"):
        lines.append(f"Camera: {meta['model']}")
    if meta.get("lens"):
        lines.append(f"Lens: {meta['lens']}")
    if meta.get("focal_length") is not None:
        lines.append(f"Focal Length: {meta['focal_length']:g} mm")
    if meta.get("focus_mode"):
        lines.append(f"Focus Mode: {meta['focus_mode']}")
    if meta.get("fnumber") is not None:
        lines.append(f"Aperture: f/{meta['fnumber']:g}")
    if meta.get("exposure_time") is not None:
        t = meta["exposure_time"]
        lines.append("Shutter Speed: " + (f"1/{round(1/t)} s" if 0 < t < 1 else f"{t:g} s"))
    if meta.get("iso") is not None:
        lines.append(f"ISO: {meta['iso']}")
    return "\n".join(lines) if lines else "Camera metadata unavailable"


def _apply_dx_crop(
    boxes: list[tuple[float, float, float, float]],
    af_width: int,
    af_height: int,
    preview_size: tuple[int, int],
) -> list[tuple[float, float, float, float]]:
    """Remap FX-sensor AF boxes when the image was captured in a centered DX crop."""
    pw, ph = max(preview_size), min(preview_size)
    if af_width <= 0 or af_height <= 0:
        return boxes
    rx, ry = pw / af_width, ph / af_height
    if not (0.55 <= rx <= 0.85 and 0.55 <= ry <= 0.85):
        return boxes
    pad_x = (af_width - pw) / 2.0
    pad_y = (af_height - ph) / 2.0
    mapped: list[tuple[float, float, float, float]] = []
    for x0, y0, x1, y1 in boxes:
        nx0 = (x0 * af_width - pad_x) / pw
        ny0 = (y0 * af_height - pad_y) / ph
        nx1 = (x1 * af_width - pad_x) / pw
        ny1 = (y1 * af_height - pad_y) / ph
        if nx1 <= 0 or nx0 >= 1 or ny1 <= 0 or ny0 >= 1:
            continue
        mapped.append((max(0.0, nx0), max(0.0, ny0), min(1.0, nx1), min(1.0, ny1)))
    return mapped


def recorded_focus_boxes(path, preview_size, meta: dict[str, Any] | None = None, extra_turns: int = 0):
    """Decode Nikon's recorded AF areas; never infer focus from image content.

    Supports Nikon Z5 II / EXPEED 7 (AFInfo2 v04xx single-box & active-point
    bitmaps, including DX-crop remapping) and Z50 / Z6 / Z7 (v03xx).
    Unsupported/missing records return an explicit explanation, never a guess.
    """
    try:
        if meta is None:
            meta = read_photo_metadata(path)
        model = str(meta.get("model", ""))
        data = meta.get("af_info2")
        if data is None and model.upper().startswith("NIKON"):
            # Fallback to full exifread only if fast slice missed MakerNote
            with path.open("rb") as stream:
                tags = exifread.process_file(stream, details=True)
            tag = tags.get("MakerNote AFInfo2")
            data = bytes(tag.values) if tag is not None else None
        if not model.upper().startswith("NIKON") or data is None:
            return [], "No recorded Nikon autofocus coordinates in this file."

        version = data[:4]
        order = meta.get("maker_endian") or meta.get("endian", "<")
        if version in (b"0100", b"0101") and len(data) >= 16:
            # DSLR AFInfo2 (e.g. Nikon D5600 39-point Multi-CAM 4800DX)
            if data[4] == 1:
                return [], "Live View contrast-detect AF was used; viewfinder AF point is not applicable."
            if data[6] == 3:
                active = [pt for pt in range(1, 40) if data[8 + (pt - 1) // 8] & (1 << ((pt - 1) % 8))]
                if not active and 1 <= data[7] <= 39:
                    active = [data[7]]
                if not active:
                    return [], "No autofocus point was recorded for this exposure."
                boxes = []
                bw_n, bh_n = 0.042, 0.048
                for pt in active:
                    col, row = _MULTICAM_39_GRID[pt]
                    cx = 0.22 + col * (0.56 / 10.0)
                    cy = 0.26 + row * (0.48 / 4.0)
                    boxes.append((cx - bw_n / 2, cy - bh_n / 2, cx + bw_n / 2, cy + bh_n / 2))
                width, height = max(preview_size), min(preview_size)
                note = "Recorded Nikon 39-point DSLR AF position (approximate viewfinder layout)."
            else:
                return [], "This DSLR's autofocus point layout is not supported."
        elif version in (b"0400", b"0401", b"0402", b"0403") and len(data) >= 75:
            origin, flag = 62, data[7]
            width, height, x, y, bw, bh = struct.unpack_from(order + "6H", data, origin)
            boxes = []
            if flag == 1 and width and height and 0 < x < width and 0 < y < height:
                box_w = bw or max(160, width // 36)
                box_h = bh or max(120, height // 30)
                boxes.append(((x - box_w / 2) / width, (y - box_h / 2) / height, (x + box_w / 2) / width, (y + box_h / 2) / height))
                note = "Recorded Nikon AF area. It marks the camera's AF area, not a guarantee of sharpness."
            elif flag == 0 and (data[5] in (197, 207) or any(data[10:62])):
                geom = _EXPEED7_AF_GEOMETRY.get(model)
                if geom is None:
                    return [], "Autofocus point grid is not supported for this camera."
                fx_w, fx_h, cols, rows, step_x, step_y = geom
                if not width or not height:
                    width, height = fx_w, fx_h
                for index in range(cols * rows):
                    byte_idx = 10 + index // 8
                    if byte_idx < len(data) and (data[byte_idx] & (1 << (index % 8))):
                        cx = width / 2 + (index % cols - (cols - 1) / 2) * step_x
                        cy = height / 2 + (index // cols - (rows - 1) / 2) * step_y
                        boxes.append(((cx - step_x / 2) / width, (cy - step_y / 2) / height, (cx + step_x / 2) / width, (cy + step_y / 2) / height))
                if not boxes:
                    return [], "The camera recorded no active autofocus points."
                note = "Recorded Nikon AF points; grid-cell positions are approximate."
            else:
                return [], "No autofocus area was recorded for this exposure."
        elif version in (b"0300", b"0301") and len(data) >= 54:
            origin, flag = 42, data[7]
            width, height, x, y, bw, bh = struct.unpack_from(order + "6H", data, origin)
            boxes = []
            if flag == 1 and width and height and 0 < x < width and 0 < y < height:
                box_w = bw or max(160, width // 36)
                box_h = bh or max(120, height // 30)
                boxes.append(((x - box_w / 2) / width, (y - box_h / 2) / height, (x + box_w / 2) / width, (y + box_h / 2) / height))
                note = "Recorded Nikon AF area. It marks the camera's AF area, not a guarantee of sharpness."
            elif flag == 0 and any(data[10:origin]):
                geom = _EXPEED7_AF_GEOMETRY.get(model)
                if geom is None:
                    return [], "Autofocus point grid is not supported for this camera."
                fx_w, fx_h, cols, rows, step_x, step_y = geom
                if not width or not height:
                    width, height = fx_w, fx_h
                for index in range(cols * rows):
                    byte_idx = 10 + index // 8
                    if byte_idx < len(data) and (data[byte_idx] & (1 << (index % 8))):
                        cx = width / 2 + (index % cols - (cols - 1) / 2) * step_x
                        cy = height / 2 + (index // cols - (rows - 1) / 2) * step_y
                        boxes.append(((cx - step_x / 2) / width, (cy - step_y / 2) / height, (cx + step_x / 2) / width, (cy + step_y / 2) / height))
                if not boxes:
                    return [], "The camera recorded no active autofocus points."
                note = "Recorded Nikon AF points; grid-cell positions are approximate."
            else:
                return [], "No autofocus area was recorded for this exposure."
        else:
            return [], "This camera's autofocus metadata layout is not supported."

        boxes = _apply_dx_crop(boxes, width, height, preview_size)
        if not boxes:
            return [], "Recorded autofocus points fall outside the cropped image area."

        orientation = int(meta.get("orientation") or 1)
        # Some RAW previews omit rotation. Match the image actually displayed when unrotated.
        if extra_turns % 4 == 0 and path.suffix.lower() in RAW_EXTENSIONS and orientation in (5, 6, 7, 8):
            if (preview_size[0] > preview_size[1]) == (width > height):
                orientation = 1

        turns = extra_turns % 4

        def orient(u: float, v: float) -> tuple[float, float]:
            ou, ov = {
                1: (u, v), 2: (1 - u, v), 3: (1 - u, 1 - v), 4: (u, 1 - v),
                5: (v, u), 6: (1 - v, u), 7: (1 - v, 1 - u), 8: (v, 1 - u),
            }.get(orientation, (u, v))
            for _ in range(turns):
                ou, ov = 1.0 - ov, ou
            return ou, ov

        oriented = []
        for left, top, right, bottom in boxes:
            corners = [orient(u, v) for u, v in ((left, top), (right, top), (left, bottom), (right, bottom))]
            oriented.append((
                max(0.0, min(c[0] for c in corners)),
                max(0.0, min(c[1] for c in corners)),
                min(1.0, max(c[0] for c in corners)),
                min(1.0, max(c[1] for c in corners)),
            ))
        return oriented, note
    except (OSError, ValueError, TypeError, IndexError, struct.error):
        return [], "Autofocus metadata could not be read."

