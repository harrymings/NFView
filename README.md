# NFView

NFView is a fast, distraction-free Nikon RAW (`.NEF`) and photo culling viewer for Windows. Browse cached thumbnails in a 3-pane Classic Darkroom workspace, inspect full-resolution previews with live Focus Peaking, recorded Nikon AF point overlays, clipping warnings, customizable grids/angled guides, RGB histogram, and swipe comparison without waiting for a heavy RAW cataloger.

NFView is a preview, inspection, and culling tool; your original files stay untouched unless you explicitly move a photo to the Recycle Bin or copy recommended shots.

<img src="assets/NFView.png" alt="NFView logo" width="128">

## Screenshots

### Classic Darkroom viewer

3-pane darkroom layout with native dark Windows title bar, auto-reflowing thumbnail filmstrip, minimum-thumb `DarkroomScrollbar`, filled RGB histogram with shadow/highlight clipping indicators, and quick **Pick (`P`) / Reject (`X`) / Lock (`L`)** and **Show in Explorer (`Ctrl+E`)** controls.

![NFView Classic Darkroom viewer](assets/screenshots/nikon-raw-viewer.png)

### Focus Peaking & Nikon Autofocus points

Inspect crisp edge sharpness live with **Focus Peaking (`K`)** alongside **Recorded Autofocus Points (`A`)** for Nikon Z5 II, Z 50, and D5600 cameras. Both peaking and AF box colors are customizable in **Edit → Settings** (or **⚙**).

![NFView focus peaking and recorded Nikon autofocus points overlay](assets/screenshots/peaking-and-af.png)

### Custom Grids & Angled X/Y Guides

Configure arbitrary **Columns × Rows** grid divisions (`2×2` up to `20×20`), line width, and custom diagonal/horizon guide lines defined by **X %**, **Y %**, **Angle °**, and color.

![NFView custom grid and angled guide lines](assets/screenshots/custom-grid-and-guides.png)

### Swipe comparison

Pin a reference shot (`C`) and drag the centre split divider to compare sharpness or composition against another photo.

![NFView swipe comparison between two photos](assets/screenshots/swipe-compare.png)

### Offline browser tools

- [Light table](nfview_light_table.html) opens an offline review workspace with NASA sample photos, local JPEG/PNG/WebP import, side-by-side comparison, tonal histograms, and CSV export.
- [Interactive UI template](nfview_ui_template.html) demonstrates keyboard culling, filters, and swipe comparison offline in a browser.

## Highlights & Features

- **Nikon Z5 II, Z 50 & D5600 Autofocus Overlay (`A`)**: Fast single-pass binary EXIF + MakerNote parser supporting `AFInfo2` v`0402` (Z5 II single-area + `23×13` multi-point bitmap + DX-crop remapping), v`0300` (Z 50 `18×11` bitmap), and v`0100` (D5600 39-point Multi-CAM 4800DX).
- **Live Inspection Overlays**: Focus Peaking (`K`), Highlight/Shadow Clipping (`J`), customizable Grid & X/Y/Angle guide lines (`T`), and Swipe Compare (`C`).
- **Date, Time & Custom Range Filters**: Filter by capture day, time-of-day buckets (`Morning`, `Afternoon`, `Evening`, `Night`), individual hour slots, or **Custom date range…** / **Custom time range…** (including overnight ranges like `22:00`–`04:00`) at the bottom of the dropdowns.
- **Responsive Multi-Column Filmstrip**: Resizable filmstrip automatically flows into multiple columns as widened, switches cleanly between **Loupe** and **Grid (`G`)**, and guarantees a draggable scrollbar thumb (`>= 42 px`) even in folders with 1,000+ photos.
- **Fast Previews & Full-Size RAW Support**: Uses native-resolution embedded camera JPEGs when they match RAW dimensions (including Nikon Z5 II HE/HE\* and D5600) and falls back to `rawpy` decoding when needed, backed by a 10-photo LRU full-preview cache with adjacent prefetching.
- **Safe Culling & Export**: Atomic `.part` copy export preserves subfolder structure, copies `.xmp`/`.pp3`/`.dop` sidecars, marks outputs with `.nfview-output`, and uses the OS Recycle Bin for deletions. Click **Show in Explorer (`Ctrl+E`)** anytime to highlight the current original directly in File Explorer.

## Run the Windows beta

Download and extract the Windows beta ZIP from [GitHub Releases](https://github.com/harrymings/NFView/releases), then double-click `NFView.exe`. No Python installation is required. On first launch, choose a photo folder. Use **Help → User guide** (`?`) for the built-in manual.

## Run from source

Tested with Python 3.11 and Python 3.13 on Windows. Tkinter must be available.

```powershell
py -m pip install -r requirements.txt
py -m nfview
```

If your Python launcher is unavailable, replace `py` with `python`.

## Review workflow & shortcuts

1. Open a photo folder (`Ctrl+O`). Subfolders are scanned automatically (skipping hidden folders and `.nfview-output` exports).
2. Set your **Keep sharpest %** threshold using the slider or spinbox. Use **Show**, **Date**, **Time**, and **Sort** (Score, Filename, Capture date / time, File modified + Ascending/Descending) without rescanning.
3. Review in **Loupe** or **Grid (`G`)** view, mark **Pick (`P`)**, **Reject (`X`)**, **Lock (`L`)**, or add to **Custom Lists**.
4. Use **Copy photos…** to copy recommended originals cleanly, **Photoshop** (or your configured editor in **Edit → Settings**) to open for editing, or **Show in Explorer (`Ctrl+E`)** to reveal the selected file directly in Windows File Explorer.

| Shortcut | Action |
|---|---|
| `←` / `→` / `↑` / `↓` | Previous / next photo (row-aware in multi-column / Grid view) |
| `P` / `X` / `L` | Pick / Reject / Lock review choices |
| `A` / `K` / `J` / `T` | Toggle Autofocus overlay / Focus Peaking / Clipping / Grid & Guides |
| `C` | Pin reference A and start/end Swipe Compare |
| `G` | Switch between Loupe and Grid view |
| `Ctrl+E` | Show current photo selected in File Explorer |
| `+` / `−` / `0` | Zoom in / Zoom out / Fit photo |
| `F` / `S` / `Ctrl+O` | Toggle Recommended filter / Rescan / Open folder |
| `Delete` | Move unlocked selected original to Recycle Bin (with confirmation) |
| `Esc` / `?` | Deselect / Open User Guide |

Drag the dividers between the filmstrip, viewer, and inspector to resize; widths persist automatically. Customize mouse controls, external editor, AF point color, peaking color, grid dimensions, and custom X/Y angled guides in **Edit → Settings** (or **View → Overlays → Customize overlays & grids…** / **⚙**).

## Scoring and limitations

Sharpness uses variance of the Laplacian in the centre/subject region. High-frequency texture and noise can raise scores; compare similar shots side by side. Stacking suitability uses ORB matching and RANSAC homography and is intended as a screening aid rather than a guarantee of perfect alignment.

The main viewer uses a native-size camera JPEG when it matches the RAW sensor dimensions; otherwise it decodes RAW pixels via `rawpy`. The inspector clearly labels the **Image source** (`Full-size camera JPEG`, `Decoded RAW`, or `Limited-resolution`). Choose **View → Zoom → 100% (actual pixels)** for pixel-level inspection.

## Cache and settings

Version-3 `.image-screener-cache.json` reuses scores for unchanged files. Thumbnail previews, capture dates, folder settings, and review choices are stored in `.image-screener-*` files beside the folder (app-wide settings fall back to `%LOCALAPPDATA%\NFView\settings.json`). Keep `.image-screener-review.json` when moving a folder to retain Picks, Rejects, Locks, and Lists.

## Command-line options

```powershell
py -m nfview "C:\Photos" --keep-percent 60
py -m nfview "C:\Photos" --mode stacking --reference "C:\Photos\reference.NEF"
py -m nfview "C:\Photos" --keep-percent 60 --copy-to "C:\Picks"
```

Use `--stack-to` to save an aligned median stack from the CLI, or launch stacking/CSV/HTML exports from the **Tools** menu.

## Testing & building the executable

Run the automated test suite:

```powershell
py -m unittest discover -s tests -v
```

Build the standalone Windows executable:

```powershell
py -m pip install -r requirements-build.txt
py -m PyInstaller --noconfirm NFView.spec
```

The one-file windowed executable is written to `dist/NFView.exe` with the icon and dependencies (`Send2Trash`, `rawpy`, `OpenCV`, `Pillow`, `ExifRead`) bundled.

## Help and feedback

See [REVIEW_GUIDE.md](REVIEW_GUIDE.md), or open **Help → User guide** (`?`) in the app.

GitHub: [harrymings](https://github.com/harrymings).

## License

NFView is released under the [MIT License](LICENSE). Bundled dependencies retain their respective licenses; see [THIRD_PARTY.md](THIRD_PARTY.md).

## Project structure

- `nfview/`: image loading, fast binary Nikon MakerNote/EXIF metadata & AF decoding, scoring, scan cache, atomic copy exports, stacking, platform helpers, and CLI entry point.
- `nfview/ui/`: Classic Darkroom Tkinter UI (viewer, custom `DarkroomSlider`/`DarkroomScrollbar` widgets, browser, collections, tabbed settings/guide dialogs, panel sash layout, and scan lifecycle).
- `tests/`: automated core engine & UI regression tests (`test_core.py`, `test_scan_browsing.py`).
- `assets/`: app branding, live screenshots, and offline Light Table assets.
- `image_screener.py`: compatibility launcher.
- `NFView.spec` and `build.cmd`: Windows PyInstaller build configuration.

