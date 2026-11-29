"""Resources functionality for NFView."""
from __future__ import annotations
import base64
from pathlib import Path



RAW_EXTENSIONS = {
    ".nef", ".nrw",  # Nikon
    ".cr2", ".cr3",  # Canon
    ".arw", ".dng", ".raf", ".orf", ".rw2", ".pef", ".srw",
}

# HEIF (Nikon Z8/Z9/Zf HLG .HIF files) is optional: pip install pillow-heif
HEIF_EXTENSIONS = {".hif", ".heic", ".heif"}
try:
    import pillow_heif as _pillow_heif

    _pillow_heif.register_heif_opener()
    HEIF_AVAILABLE = True
except Exception:  # Optional dependency; absence simply hides HEIF files.
    HEIF_AVAILABLE = False

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff"} | RAW_EXTENSIONS | (HEIF_EXTENSIONS if HEIF_AVAILABLE else set())

# Editor sidecars copied alongside originals.
SIDECAR_EXTENSIONS = (".xmp", ".pp3", ".dop")

# Written into copy destinations; folders containing it are skipped by scans.
OUTPUT_MARKER = ".nfview-output"

CACHE_FILENAME = ".image-screener-cache.json"

APP_NAME = "NFView"

APP_ICON_ICO = base64.b64encode((Path(__file__).parent / "assets" / "NFView.ico").read_bytes()).decode("ascii")

APP_ICON_PNG = base64.b64encode((Path(__file__).parent / "assets" / "NFView.png").read_bytes()).decode("ascii")

CACHE_VERSION = 3

CONFIG_FILENAME = ".image-screener-settings.json"
