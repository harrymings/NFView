# Beta — 10 October 2026

- NFView branding and DPI-sized Windows icons.
- Dark viewer, resizable details panel and continuous cached photo browser.
- Persistent drag zoom, Zoom/Pan tools and configurable mouse/editor settings.
- Favourites, protected review choices, custom lists and sorting.
- Swipe comparison, reference preview, histogram and guides.
- Confirmed Recycle Bin deletion.
- Readable tabbed manual and About link.
- Existing sharpness, RAW preview, stacking, version-3 cache and CLI behaviour retained.

## Beta 2

- Reorganised the application into focused engine and UI modules.
- Moved embedded branding into packaged resource files.
- Preserved viewer controls, cached browsing and Nikon RAW preview behaviour.

## Beta 3

- Apply the NFView logo to the initial photo-folder chooser.

## Beta 4

- Fixed blank and partially painted thumbnail rows during fast scrolling in large folders. Scrolling now prioritises the current viewport.
- Added full-size Nikon inspection with the pixel source shown in Photo details.
- Updated the photo sidebar, double-click zoom and opening an image directly from Explorer.


## Beta 5 — Classic Darkroom & Custom Inspection

- Redesigned 3-pane Classic Darkroom UI with native Windows 10/11 dark title bar (`DwmSetWindowAttribute`), flat darkroom surfaces, custom `DarkroomSlider`, minimum-thumb `DarkroomScrollbar`, and segmented controls.
- Fixed Grid → Loupe sash restoration so switching views never leaves wasted filmstrip void, and added automatic multi-column thumbnail reflow as the filmstrip pane widens.
- Added full binary Nikon AF decoding for Nikon Z5 II (`AFInfo2` v`0402` + DX crop), Nikon Z 50 (`AFInfo2` v`0300`), and Nikon D5600 (`AFInfo2` v`0100`), plus Focus Peaking (`K`) and Highlight/Shadow Clipping (`J`) overlays.
- Added customizable **Focus point color**, **Focus peaking color**, **Grid size** (`2×2`..`20×20`), line width/color, and user-defined **Custom guide lines** by **X %**, **Y %**, and **Angle °** in Settings (`⚙`).
- Added **Date** and **Time** filters with **Custom date range…** and **Custom time range…** (including overnight wrap) at the bottom of the dropdowns, natural filename sorting, and immediate capture-date/modified-time sorting.
- Added **Pick (`P`)**, **Reject (`X`)**, **Lock (`L`)**, **Show in Explorer (`Ctrl+E`)**, row-aware `↑`/`↓` navigation, and filled RGB histogram channel curves with clipping indicators.
- Bundled `send2trash` explicitly in `NFView.spec` with a native Windows `SHFileOperationW` Recycle Bin fallback.
- Copying is now safe to interrupt: files are written as `.part` and renamed only when complete. Closing during a copy or stack asks first.
- Copies keep subfolder structure, so same-named photos from different folders (e.g. after DSC_9999 rollover) are no longer skipped. A different file with the same name is kept and the new copy gets a `_2` suffix; nothing is overwritten.
- `.xmp`, `.pp3` and `.dop` sidecars are copied with their photos.
- Copy destinations are marked with `.nfview-output` and, like hidden folders, are skipped by scans.
- Previews without an embedded camera JPEG are resized to the standard 1600 px before scoring, and full-size camera JPEGs within 95% of RAW dimensions load near-instantly (with a 10-photo LRU preview cache + neighbor prefetch).
- Photoshop is found through the Windows registry or any `Adobe Photoshop *` folder (including 2027 and later).
- App-wide settings fall back to `%LOCALAPPDATA%\NFView` when the app folder is read-only, and a read-only photo folder no longer blocks saving them.
- Added `.nrw`, `.cr3`, `.raf`, `.orf`, `.rw2`, `.pef` and `.srw`; `.hif`/`.heic` when the optional `pillow-heif` package is installed.
- Fixed garbled arrows in the README and updated documentation + live screenshots.
- Added engine and UI regression tests: `py -m unittest discover -s tests -v`.
- Adopted the **Classic Darkroom** UI across `nfview/ui/` (neutral darkroom greys `#121212`–`#272727`, slim native menu strip, single unified toolbar, neutral thumbnail cards with top-right `✓`/`✕`/`REC` badges, quick Pick/Reject/Lock buttons in the inspector, and responsive unclipped right inspector).
- Added **Focus Peaking** (`K`), **Highlight/Shadow Clipping** (`J`), and persistent **Reject** (`X`) culling with `.image-screener-review.json`.
- Fixed Nikon Z5 II (`AFInfo2` v`0402`) active-point bitmap decoding, DX-crop AF remapping, stuck autofocus overlay refresh, and fast single-pass binary EXIF/MakerNote loading + 10-photo LRU full-preview cache with adjacent prefetching.
- Relaxed embedded JPEG dimension matching (`>= 95%`) so D5600 and Z5 II HE/HE\* NEFs open from embedded full-size camera JPEGs without multi-second LibRaw demosaicing.
- Replaced the tiny standard scrollbar with `DarkroomScrollbar` (minimum 42 px draggable thumb regardless of folder size).
- Fixed sorting across Score, natural Filename (`DSC_99 < DSC_100`), Capture date/time (fast binary EXIF reader + batch updates), and File modified, with a single compact `↓ Desc` / `↑ Asc` toggle button.
- Rebuilt the 3-pane workspace using `tk.PanedWindow` with an always-visible top-right Export bar and unified `Show` filter so the Inspector is never clipped.
- Added autofocus overlay decoding for Nikon D5600 (39-point `AFInfo2` v`0100`) and Nikon Z 50 (`AFInfo2` v`0300` bitmap mode).

## Unreleased

- Added autofocus overlay support for Nikon Z6 III and Nikon Zf (`AFInfo2` v`0401` single-area, verified with real NEF samples, plus `23×13` multi-point bitmap). Added regression tests for both models.
- Added autofocus overlay support for Nikon Z8 and Nikon Z9 (`AFInfo2` v`0400`, verified with real NEF samples — Z8 auto-area `27×15` multi-point bitmap with 49 active points, Z9 single-area). Added regression tests for both models.
- Added autofocus overlay support for Nikon Z50 II (`AFInfo2` v`0402` single-area, verified with a real NEF sample, plus `21×11` multi-point bitmap). Added regression tests. This completes autofocus overlay coverage for every Nikon Z model in NFView's geometry table.
- Added automatic burst grouping: photos taken within a threshold (default 2 seconds, adjustable 1–10s) are grouped into bursts in the filmstrip and grid view, with group headers showing size and best sharpness score, collapse/expand, a "Best per group only" filter, and Shift+Left/Right to jump between bursts. Photos without an EXIF capture time are never grouped. Pure frontend change; no score cache or review format changes.
