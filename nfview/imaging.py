"""Imaging functionality for NFView."""
from __future__ import annotations
import io
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

try:
    import rawpy
except ImportError:
    rawpy = None

from nfview.metadata import read_photo_metadata, read_xmp_orientation, recorded_focus_boxes
from nfview.resources import RAW_EXTENSIONS


def _apply_exif_orientation(pixels: np.ndarray, orientation: int) -> np.ndarray:
    """Apply TIFF/EXIF Orientation (1..8) identically to PIL ImageOps.exif_transpose."""
    if orientation == 2:
        return np.fliplr(pixels)
    if orientation == 3:
        return np.rot90(pixels, 2)
    if orientation == 4:
        return np.flipud(pixels)
    if orientation == 5:
        return np.fliplr(np.rot90(pixels, 3))
    if orientation == 6:
        return np.rot90(pixels, 3)
    if orientation == 7:
        return np.fliplr(np.rot90(pixels, 1))
    if orientation == 8:
        return np.rot90(pixels, 1)
    return pixels


def _orient_pixels(pixels: np.ndarray, orientation: int, extra_turns: int = 0) -> np.ndarray:
    out = _apply_exif_orientation(pixels, orientation)
    turns = extra_turns % 4
    if turns:
        out = np.rot90(out, k=(-turns) % 4)
    return np.ascontiguousarray(out)


def _resolve_orientation(path: Path, embedded_ori: int) -> int:
    """Resolve display orientation: XMP sidecar -> embedded EXIF -> outer RAW EXIF -> 1."""
    xmp_ori, _ = read_xmp_orientation(path)
    if xmp_ori in range(1, 9):
        return xmp_ori
    if embedded_ori in range(2, 9):
        return embedded_ori
    if path.suffix.lower() in RAW_EXTENSIONS:
        outer_ori = int(read_photo_metadata(path).get("orientation", 1) or 1)
        if outer_ori in range(2, 9):
            return outer_ori
    return 1


def _rgb_preview_unoriented(image: Image.Image, size: int) -> tuple[np.ndarray, int]:
    # Small filmstrip images can use the JPEG decoder's native reduction.
    # Scoring keeps its full JPEG decode to match existing cached rankings.
    emb_ori = int(image.getexif().get(274, 1) or 1)
    if size < PREVIEW_SIZE:
        image.draft("RGB", (size, size))
    if image.mode != "RGB":
        image = image.convert("RGB")
    image.load()
    image.thumbnail((size, size))
    return np.asarray(image), emb_ori


def preview_for(path: Path, size: int = 1600, extra_turns: int = 0) -> np.ndarray:
    """Return a small RGB image, honoring XMP/EXIF vertical orientation and user rotation."""
    if path.suffix.lower() not in RAW_EXTENSIONS:
        with Image.open(path) as image:
            pixels, emb_ori = _rgb_preview_unoriented(image, size)
        return _orient_pixels(pixels, _resolve_orientation(path, emb_ori), extra_turns)

    if rawpy is None:
        raise RuntimeError("RAW support is unavailable. Install dependencies with pip install -r requirements.txt.")

    with rawpy.imread(str(path)) as raw:
        try:
            thumbnail = raw.extract_thumb()
            if thumbnail.format == rawpy.ThumbFormat.JPEG:
                with Image.open(io.BytesIO(thumbnail.data)) as image:
                    pixels, emb_ori = _rgb_preview_unoriented(image, size)
                return _orient_pixels(pixels, _resolve_orientation(path, emb_ori), extra_turns)
            pixels = _fit_preview(thumbnail.data, size)
            return _orient_pixels(pixels, _resolve_orientation(path, 1), extra_turns)
        except rawpy.LibRawNoThumbnailError:
            image = raw.postprocess(half_size=True, use_camera_wb=True, no_auto_bright=True, user_flip=0)
            pixels = _fit_preview(image, size)
            return _orient_pixels(pixels, _resolve_orientation(path, 1), extra_turns)


PREVIEW_SIZE = 1600


def _fit_preview(image: np.ndarray, size: int = PREVIEW_SIZE) -> np.ndarray:
    """Shrink to the standard preview size so sharpness scores stay comparable."""
    height, width = image.shape[:2]
    scale = size / max(height, width)
    if scale >= 1:
        return image
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    return cv2.resize(image, size, interpolation=cv2.INTER_AREA)

def full_image_for(path: Path, extra_turns: int = 0) -> tuple[np.ndarray, str]:
    """Return inspection pixels and their source, honoring XMP/EXIF vertical orientation."""
    if path.suffix.lower() not in RAW_EXTENSIONS:
        with Image.open(path) as image:
            emb_ori = int(image.getexif().get(274, 1) or 1)
            pixels = np.asarray(image.convert("RGB"))
        return _orient_pixels(pixels, _resolve_orientation(path, emb_ori), extra_turns), "Full-resolution original"
    if rawpy is None:
        raise RuntimeError("RAW support is unavailable. Install rawpy to view RAW files.")
    with rawpy.imread(str(path)) as raw:
        embedded = None
        emb_ori = 1
        try:
            thumbnail = raw.extract_thumb()
            if thumbnail.format == rawpy.ThumbFormat.JPEG:
                with Image.open(io.BytesIO(thumbnail.data)) as image:
                    emb_ori = int(image.getexif().get(274, 1) or 1)
                    embedded = np.asarray(image.convert("RGB"))
            elif thumbnail.format == rawpy.ThumbFormat.BITMAP:
                embedded = thumbnail.data
        except (rawpy.LibRawError, OSError, ValueError):
            pass
        sizes = raw.sizes
        width = getattr(sizes, "crop_width", 0) or sizes.width
        height = getattr(sizes, "crop_height", 0) or sizes.height
        if embedded is not None and width and height:
            eh, ew = sorted(embedded.shape[:2])
            rh, rw = sorted((height, width))
            if eh >= rh * 0.95 and ew >= rw * 0.95:
                return (
                    _orient_pixels(embedded, _resolve_orientation(path, emb_ori), extra_turns),
                    "Full-size camera JPEG (embedded in RAW)",
                )
        try:
            decoded = raw.postprocess(
                half_size=False,
                use_camera_wb=True,
                no_auto_bright=True,
                output_bps=8,
                user_flip=0,
            )
            return _orient_pixels(decoded, _resolve_orientation(path, 1), extra_turns), "Full-resolution RAW decode"
        except rawpy.LibRawError as error:
            if embedded is not None:
                return (
                    _orient_pixels(embedded, _resolve_orientation(path, emb_ori), extra_turns),
                    "Limited-resolution camera JPEG; RAW decoding unavailable",
                )
            raise RuntimeError("RAW decoding failed and no camera JPEG is available. " + str(error)) from error


def _frame_sharpness_score(
    gray: np.ndarray,
    focus_boxes: list[tuple[float, float, float, float]] | None = None,
) -> float:
    """Rank subject & AF-point crispness higher than sharp background clutter."""
    height, width = gray.shape[:2]
    smooth = cv2.GaussianBlur(gray, (5, 5), 1.1)
    lap = cv2.Laplacian(smooth, cv2.CV_32F)
    energy = lap * lap
    if height < 24 or width < 24:
        return float(energy.mean())

    border_y = max(1, height // 20)
    border_x = max(1, width // 20)
    roi = energy[border_y : height - border_y, border_x : width - border_x]
    rh, rw = roi.shape
    grid = 6
    tiles = np.zeros((grid, grid), dtype=np.float64)
    for row in range(grid):
        for col in range(grid):
            patch = roi[row * rh // grid : (row + 1) * rh // grid, col * rw // grid : (col + 1) * rw // grid]
            tiles[row, col] = float(patch.mean()) if patch.size else 0.0

    inner = tiles[1:5, 1:5]
    center = tiles[2:4, 2:4]
    outer = np.concatenate([tiles[0, :], tiles[5, :], tiles[1:5, 0], tiles[1:5, 5]])
    center_med = float(np.median(center))
    outer_med = float(np.median(outer))
    subject = 0.6 * center_med + 0.4 * float(np.percentile(inner, 70))
    prominence = min(2.5, max(0.35, (subject / (outer_med + 4.0)) ** 0.7))
    backfocus = (center_med / (outer_med + 1e-6)) ** 2.0 if outer_med > 5.0 and center_med < outer_med * 0.95 else 1.0
    frame_score = float(subject * prominence * max(0.15, backfocus))

    if focus_boxes:
        mask = np.zeros((height, width), dtype=bool)
        for x0, y0, x1, y1 in focus_boxes:
            bw = max(0.0, x1 - x0) * width
            bh = max(0.0, y1 - y0) * height
            pad_x = max(12.0, bw * 0.15)
            pad_y = max(12.0, bh * 0.15)
            ix0 = max(0, int(np.floor(x0 * width - pad_x)))
            iy0 = max(0, int(np.floor(y0 * height - pad_y)))
            ix1 = min(width, int(np.ceil(x1 * width + pad_x)))
            iy1 = min(height, int(np.ceil(y1 * height + pad_y)))
            if ix1 > ix0 and iy1 > iy0:
                mask[iy0:iy1, ix0:ix1] = True
        covered = int(mask.sum()) / float(height * width)
        if 0.0005 <= covered <= 0.55:
            af_energy = float(energy[mask].mean())
            af_prom = min(2.5, max(0.35, (af_energy / (outer_med + 4.0)) ** 0.7))
            af_score = af_energy * af_prom
            return float(0.75 * af_score + 0.25 * frame_score)

    return frame_score


def sharpness_score(path: Path) -> float:
    image = preview_for(path)
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    height, width = gray.shape
    try:
        boxes, _ = recorded_focus_boxes(path, (width, height))
    except (OSError, ValueError):
        boxes = []
    return _frame_sharpness_score(gray, boxes)

def _feature_image(image: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    return cv2.resize(gray, (1200, 1200), interpolation=cv2.INTER_AREA)

def _disk_circle(image: np.ndarray) -> tuple[float, float, float, float]:
    """Find a bright, roughly circular disk against a darker background."""
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    _, threshold = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    contours, _ = cv2.findContours(threshold, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        raise RuntimeError("Could not detect a bright disk")

    contour = max(contours, key=cv2.contourArea)
    height, width = gray.shape
    area = cv2.contourArea(contour)
    (center_x, center_y), radius = cv2.minEnclosingCircle(contour)
    if (
        area < height * width * 0.005
        or radius < min(height, width) * 0.03
        or center_x - radius <= 1
        or center_y - radius <= 1
        or center_x + radius >= width - 1
        or center_y + radius >= height - 1
    ):
        raise RuntimeError("Could not detect a complete lunar disk")
    quality = min(1.0, area / (np.pi * radius * radius))
    if quality < 0.55:
        raise RuntimeError("Bright subject is not sufficiently disk-shaped")
    return float(center_x), float(center_y), float(radius), float(quality)

def _feature_alignment_transform(reference: np.ndarray, current: np.ndarray) -> tuple[np.ndarray, int, int]:
    reference_features = _feature_image(reference)
    current_features = _feature_image(current)
    orb = cv2.ORB_create(nfeatures=2400)
    reference_keypoints, reference_descriptors = orb.detectAndCompute(reference_features, None)
    current_keypoints, current_descriptors = orb.detectAndCompute(current_features, None)
    if reference_descriptors is None or current_descriptors is None:
        raise RuntimeError("Too few trackable features")
    pairs = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(current_descriptors, reference_descriptors, k=2)
    good = [first for first, second in pairs if first.distance < 0.75 * second.distance]
    if len(good) < 12:
        raise RuntimeError(f"Only {len(good)} reliable feature matches")
    current_points = np.float32([current_keypoints[match.queryIdx].pt for match in good]).reshape(-1, 1, 2)
    reference_points = np.float32([reference_keypoints[match.trainIdx].pt for match in good]).reshape(-1, 1, 2)
    transform, inlier_mask = cv2.findHomography(current_points, reference_points, cv2.RANSAC, 5.0)
    if transform is None or inlier_mask is None:
        raise RuntimeError("Could not calculate a stable alignment")
    inliers = int(inlier_mask.sum())
    if inliers < 12:
        raise RuntimeError(f"Only {inliers} geometric inliers")

    current_height, current_width = current.shape[:2]
    reference_height, reference_width = reference.shape[:2]
    current_scale = np.diag((1200 / current_width, 1200 / current_height, 1.0))
    reference_scale = np.diag((1200 / reference_width, 1200 / reference_height, 1.0))
    transform = np.linalg.inv(reference_scale) @ transform @ current_scale
    return transform, inliers, len(good)

def stacking_score(path: Path, reference: np.ndarray) -> float:
    """Score how reliably a frame can be aligned to the stacking reference."""
    image = preview_for(path)
    try:
        _, _, _, reference_quality = _disk_circle(reference)
        _, _, _, image_quality = _disk_circle(image)
        return 1_000_000.0 + min(reference_quality, image_quality) * 10_000
    except RuntimeError:
        pass

    _, inliers, matches = _feature_alignment_transform(reference, image)
    return float(inliers * 100 + matches)
