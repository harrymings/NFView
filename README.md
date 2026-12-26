# NFView

NFView is a fast, distraction-free Nikon RAW (`.NEF`) and photo culling viewer for Windows built around a **Liquid Glass Cinema** workspace. Browse cached thumbnails, inspect full-resolution previews with zero-drift Focus Peaking, clean green Nikon AF point rectangles, clipping warnings, customizable grids and angled guides, auto-scaled RGB histograms, Marquee Box POI zoom with Navigator minimap, and swipe comparison without waiting for a heavy RAW cataloger.

NFView is a preview, inspection, and culling tool; your original files stay untouched unless you explicitly move a photo to the Recycle Bin or copy recommended shots.

<img src="assets/NFView.png" alt="NFView logo" width="128">

## Screenshots

### Liquid Glass Cinema Viewer

Full-bleed floating glass UI with an inset-aware photo stage, collapsible/pinnable **Filter & Sharpness (`B`)** and **Inspector (`I`)** cards, full-height RGB histogram, draggable **Filmstrip (`H`)** scrollbar, and direct **Photoshop** launch detection.

![NFView Liquid Glass Cinema viewer](assets/screenshots/nikon-raw-viewer.png)

### Pinnable Non-Blocking Panels

Pin either side panel (`Pin` icon) to dock the preview cleanly between **Filter & Sharpness** and **Inspector** with zero photo overlap, or collapse both to edge pull-tabs for distraction-free viewing.

![NFView dual-pinned non-blocking panels](assets/screenshots/pinned-panels.png)

### Marquee Box POI Zoom & Interactive Navigator Minimap

Drag any region in Zoom mode to frame a point of interest with a live zoom preview badge, then release to zoom straight into that area while tracking and panning via the bottom-right **Navigator** minimap.

![NFView Marquee Box POI Zoom](assets/screenshots/marquee-zoom-poi.png)

![NFView Zoomed Navigator Minimap](assets/screenshots/navigator-minimap.png)

### Focus Peaking, Clean AF Points & Custom Grids

Inspect crisp edge sharpness live with GPU-locked **Focus Peaking (`K`)** (zero drift while panning or zooming), crisp green **Recorded Autofocus Rectangles (`A`)** for Nikon Z5 II, Z6 III, Zf, Z8, Z9, Z50 II, Z 50, and D5600, Highlight/Shadow **Clipping (`J`)**, and **Custom Grids & Angled X/Y Guides (`T`)**.

![NFView focus peaking and custom grids overlay](assets/screenshots/peaking-and-af.png)

### Swipe Comparison

Pin a reference shot (`C`) and drag the center split divider to compare sharpness or composition against another photo.

![NFView swipe comparison between two photos](assets/screenshots/swipe-compare.png)

### Offline Browser Tools

- [Light table](nfview_light_table.html) opens an offline review workspace with NASA sample photos, local JPEG/PNG/WebP import, side-by-side comparison, tonal histograms, and CSV export.
- [Interactive UI template](nfview_ui_template.html) demonstrates keyboard culling, filters, and swipe comparison offline in a browser.

## Highlights & Features

- **Liquid Glass Cinema Workspace**: React + TypeScript + Tailwind frontend served by a lightweight local Python server (`nfview/web_server.py`) inside a persistent, extension-free native app window with high-DPI Win32 taskbar and titlebar icon injection.
- **Pinnable Panels & Safe Fit Centering (`B` / `I` / `H`)**: Pin or collapse Filter & Sharpness, Inspector, and Filmstrip (persisted automatically); Fit/Reset keeps portrait and narrow shots centered without panel overlap.
- **Marquee Box Zoom & Navigator Minimap**: Drag a rectangle over any detail to zoom straight into it, then click or drag the bottom-right **Navigator** minimap to inspect neighboring details.
- **Nikon Z5 II, Z6 III, Zf, Z8, Z9, Z50 II, Z 50 & D5600 Autofocus Overlay (`A`)**: Fast single-pass binary EXIF + MakerNote parser supporting `AFInfo2` v`0402` (Z5 II single-area + `23×13` multi-point bitmap + DX-crop remapping; Z50 II single-area, verified with a real NEF sample, plus `21×11` multi-point bitmap), v`0401` (Z6 III and Zf single-area, verified with real NEF samples, plus `23×13` multi-point bitmap), v`0400` (Z8 `27×15` multi-point bitmap and Z9 single-area, verified with real NEF samples), v`0300` (Z 50 `18×11` bitmap), and v`0100` (D5600 39-point Multi-CAM 4800DX).
- **Zero-Drift Live Overlays**: 1:1 visible-viewport Focus Peaking (`K`), Highlight/Shadow Clipping (`J`), customizable Grid & X/Y/Angle guide lines (`T`), and Swipe Compare (`C`).
- **Date, Time & Custom Range Filters**: Filter by capture day, time-of-day buckets (`Morning`, `Afternoon`, `Evening`, `Night`), individual hour slots, or **Custom date range…** / **Custom time range…** (including overnight ranges like `22:00`–`04:00`).
- **Fast Previews & Full-Size RAW Support**: Uses native-resolution embedded camera JPEGs when they match RAW dimensions (including Nikon Z5 II HE/HE\* and D5600) and falls back to `rawpy` decoding when needed, backed by an LRU full-preview cache with adjacent prefetching.
- **Safe Culling & Export**: Atomic `.part` copy export preserves subfolder structure when exporting from a folder, optionally copies `.xmp`/`.pp3`/`.dop` sidecars (or **Export images only**), optionally writes directly into an existing folder without creating a subfolder, registers export destinations centrally in `%LOCALAPPDATA%\NFView\exports.json` (no `.nfview-output` files cluttering exports), and uses the OS Recycle Bin for deletions. Auto-detects Photoshop and reveals files directly in Windows Explorer (`Ctrl+E`).
- **Flexible Export**: Export recommended photos, Favourites, or any universal custom list. The export dialog shows photo counts across sources and supports **Create new subfolder** (toggleable for direct export) and **Export images only** (skip sidecars and reports). Favourites and custom lists can be exported while a folder scan finishes; recommended photos are available once scoring completes.
- **Favourites & Universal Custom Lists**: Custom lists are stored globally in `%LOCALAPPDATA%\NFView\collections.json` so your lists stay available across every folder you open. Use the star (`M`) in the top bar to create a list and add the current photo in one step, or toggle membership on any existing list. Star badges on thumbnails show list membership at a glance.
- **Recently Opened Folders & In-App Folder Explorer**: Switch between recently opened shoots or browse drives (`C:`, `D:`, `E:`, …), clickable breadcrumbs, and immediate subfolders in one click directly from the **TopBar folder pill** or the collapsible **FOLDERS** card in the Left Panel—no need to repeatedly open the Windows folder dialog (`Ctrl+O` remains available anytime).

## Run the Windows Beta

Download and extract the Windows beta ZIP from [GitHub Releases](https://github.com/harrymings/NFView/releases), then double-click `NFView.exe`. No Python installation is required. On first launch, choose a photo folder. Press `?` for the keyboard shortcuts guide.

## Run from Source

Tested with Python 3.11 and Python 3.13 on Windows. Node.js 18+ is required only if rebuilding the frontend bundle (`frontend/`).

```powershell
py -m pip install -r requirements.txt
py -m nfview
```

To rebuild the Liquid Glass frontend bundle (`nfview/web_dist`):

```powershell
cd frontend
npm install
npm run build
```

## Review Workflow & Shortcuts

1. Open a photo folder (`Ctrl+O`). Subfolders are scanned automatically (skipping hidden folders and `.nfview-output` exports).
2. Open **Filter & Sharpness (`B`)** to tune your **Keep sharpest %** threshold, switch between Sharpness and Stacking mode, or filter by Collection, Date, Time, Custom Lists, and Sort order without rescanning.
3. Review in **Loupe** or **Grid (`G`)** view, mark **Favourite (`P`)**, **Reject (`X`)**, **Lock (`L`)**, use the top-bar star to add the current photo to a chosen custom list, drag a marquee box to inspect POI details, or pin/collapse panels to maximize canvas space. Turn on **Burst Groups** in Filter & Sharpness to group photos taken close together (default within 2 seconds, adjustable 1–10s) into collapsible bursts with the best shot marked, optionally showing only the best photo per burst; bursts are shown in capture-time order and photos without an EXIF capture time are never grouped.
4. Click **Export**, choose **Recommended**, **Favourites**, or a custom list such as **List: 1**, then choose an output folder name. NFView copies only the photos in that source, preserving subfolders and supported sidecars. Use **Photoshop** (or your configured editor in **Settings**) to edit, or **Show in Explorer (`Ctrl+E`)** to highlight the selected original.

| Shortcut | Action |
|---|---|
| `←` / `→` / `↑` / `↓` | Previous / next photo |
| `Shift` + `←` / `→` | Previous / next burst group |
| `P` / `X` / `L` | Favourite / Reject / Lock review choices |
| `A` / `K` / `J` / `T` | Toggle Autofocus overlay / Focus Peaking / Clipping / Grid & Guides |
| `B` / `I` / `H` | Collapse or expand Left panel / Right Inspector / Filmstrip |
| `C` | Pin reference A and start/end Swipe Compare |
| `G` | Switch between Loupe and Grid view |
| `Ctrl+E` | Show current photo selected in File Explorer |
| `+` / `−` / `0` | Zoom in / Zoom out / Fit photo |
| `F` / `S` / `Ctrl+O` | Toggle Recommended filter / Rescan / Open folder |
| `Delete` | Move unlocked selected original to Recycle Bin (with confirmation) |
| `Esc` / `?` | Collapse unpinned panels / Deselect / Keyboard shortcuts |

Customize external editor, AF point color, peaking color, grid dimensions, and custom X/Y angled guides in **Settings** (bottom Loupe Capsule or TopBar gear icon).

## Scoring and Limitations

Sharpness uses variance of the Laplacian in the centre/subject region. High-frequency texture and noise can raise scores; compare similar shots side by side. Stacking suitability uses ORB matching and RANSAC homography and is intended as a screening aid rather than a guarantee of perfect alignment.

The main viewer uses a native-size camera JPEG when it matches the RAW sensor dimensions; otherwise it decodes RAW pixels via `rawpy`. The inspector clearly labels the **Source** (`Full-size camera JPEG`, `Decoded RAW`, or `Limited-resolution`).

## Cache and Settings

All NFView app data lives centrally in `%LOCALAPPDATA%\NFView\` — your photo folders and export destinations stay completely free of `.image-screener-*` or `.nfview-output` files:

- `settings.json`: App-wide preferences and last opened folder.
- `recent_folders.json`: Recently opened folder history (auto-seeded and deduplicated).
- `collections.json`: Universal custom lists shared across all folders.
- `exports.json`: Registry of exported folders so recursive scans skip them without adding marker files.
- `folders/<hash>/`: Per-folder score cache (`scores.json`), capture dates (`dates.json`), folder settings (`settings.json`), and review state (`review.json`: Favourites, Rejects, Locks, Rotations).
- `thumbnails/<hash>/`: Cached display thumbnails.
- `studio-profile/`: Isolated Chromium app-window profile and layout state.

Any legacy `.image-screener-*` files or `.image-screener-previews/` folder found in an opened folder are automatically migrated into `%LOCALAPPDATA%\NFView\` and removed from the photo folder.

## Command-Line Options

```powershell
py -m nfview "C:\Photos" --keep-percent 60
py -m nfview "C:\Photos" --mode stacking --reference "C:\Photos\reference.NEF"
py -m nfview "C:\Photos" --keep-percent 60 --copy-to "C:\Picks"
```

Use `--port` to bind a specific localhost port, `--no-browser` for headless API mode, and `--stack-to` to save an aligned median stack.

## Testing & Building the Executable

Run the automated test suite:

```powershell
py -m unittest discover -s tests -v
```

Build the standalone Windows executable:

```powershell
py -m pip install -r requirements-build.txt
py -m PyInstaller --noconfirm NFView.spec
```

The one-file windowed executable is written to `dist/NFView.exe` with `nfview/web_dist`, icon, and dependencies (`Send2Trash`, `rawpy`, `OpenCV`, `Pillow`, `ExifRead`) bundled.

## Help and Feedback

See [REVIEW_GUIDE.md](REVIEW_GUIDE.md), or press `?` in the app.

GitHub: [harrymings](https://github.com/harrymings).

## License

NFView is released under the [MIT License](LICENSE). Bundled dependencies retain their respective licenses; see [THIRD_PARTY.md](THIRD_PARTY.md).

## Project Structure

- `frontend/`: React + TypeScript + Vite Liquid Glass Cinema UI (`components/`, `hooks/`, `utils/`, `api/`), compiled to `nfview/web_dist/`.
- `nfview/`: Python local HTTP/API server (`web_server.py`), fast binary Nikon MakerNote/EXIF metadata & AF decoding, scoring, scan cache, atomic copy exports, stacking, platform helpers, and CLI entry point.
- `tests/`: Automated core engine, UI, and Studio server regression tests (`test_core.py`, `test_scan_browsing.py`, `test_web_server.py`).
- `assets/`: App branding, live screenshots, and offline Light Table assets.
- `image_screener.py`: Compatibility launcher.
- `NFView.spec` and `build.cmd`: Windows PyInstaller build configuration.
