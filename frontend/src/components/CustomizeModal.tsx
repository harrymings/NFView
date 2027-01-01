import React, { useEffect, useState } from "react";
import { Plus, RotateCcw, Trash2, X } from "lucide-react";
import type { CustomGuide, OverlaySettings } from "../types/nfview";

export interface CustomizeModalProps {
  readonly open: boolean;
  readonly settings: OverlaySettings;
  readonly detectedEditor?: string;
  readonly onClose: () => void;
  readonly onSave: (updated: Partial<OverlaySettings>) => void;
}

const PRESET_SWATCHES = [
  { label: "Green", hex: "#30d158" },
  { label: "Amber", hex: "#e6b94c" },
  { label: "Red", hex: "#ff3b30" },
  { label: "Cyan", hex: "#38b6ff" },
  { label: "White", hex: "#ffffff" },
  { label: "Magenta", hex: "#ff4fd8" },
];

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  open,
  settings,
  detectedEditor,
  onClose,
  onSave,
}) => {
  const [afColor, setAfColor] = useState(settings.af_color);
  const [peakingColor, setPeakingColor] = useState(settings.peaking_color);
  const [gridColor, setGridColor] = useState(settings.grid_color);
  const [gridCols, setGridCols] = useState(settings.grid_cols);
  const [gridRows, setGridRows] = useState(settings.grid_rows);
  const [gridWidth, setGridWidth] = useState(settings.grid_width);
  const [guides, setGuides] = useState<CustomGuide[]>(settings.custom_guides);
  const [editorPath, setEditorPath] = useState(settings.editor_path);
  const [autoScan, setAutoScan] = useState(settings.auto_scan ?? true);

  const [newX, setNewX] = useState("50");
  const [newY, setNewY] = useState("50");
  const [newAngle, setNewAngle] = useState("45");
  const [newColor, setNewColor] = useState("#38b6ff");
  const [guideError, setGuideError] = useState("");

  useEffect(() => {
    if (!open) return;
    setAfColor(settings.af_color);
    setPeakingColor(settings.peaking_color);
    setGridColor(settings.grid_color);
    setGridCols(settings.grid_cols);
    setGridRows(settings.grid_rows);
    setGridWidth(settings.grid_width);
    setGuides(settings.custom_guides);
    setEditorPath(settings.editor_path);
    setAutoScan(settings.auto_scan ?? true);
    setGuideError("");
  }, [open, settings]);

  if (!open) return null;

  const addGuide = () => {
    const x = Number.parseFloat(newX);
    const y = Number.parseFloat(newY);
    const angle = Number.parseFloat(newAngle);
    if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(angle)) {
      setGuideError("Enter valid numbers for X %, Y %, and Angle °.");
      return;
    }
    if (x < 0 || x > 100 || y < 0 || y > 100) {
      setGuideError("X % and Y % must be between 0 and 100.");
      return;
    }
    if (angle < -180 || angle > 180) {
      setGuideError("Angle ° must be between -180 and 180.");
      return;
    }
    setGuideError("");
    setGuides((prev) => [
      ...prev,
      {
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        angle: Math.round(angle * 100) / 100,
        color: newColor,
      },
    ]);
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customize overlays, grids, and editor"
        className="w-full max-w-xl rounded-2xl bg-surface-container/85 liquid-glass overflow-hidden overscroll-contain"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-on-surface">
            Customize Overlays, Grids &amp; Editor
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize dialog"
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[74vh] overflow-y-auto glass-scroll text-xs">
          <div className="space-y-2">
            <div className="text-on-surface-variant font-medium">Focus point color</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={afColor}
                onChange={(e) => setAfColor(e.target.value)}
                className="w-7 h-7 rounded-full bg-transparent cursor-pointer border-0"
              />
              {PRESET_SWATCHES.slice(0, 5).map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => setAfColor(sw.hex)}
                  className={`h-7 px-3 rounded-full text-[11px] flex items-center gap-1.5 transition-colors ${
                    afColor.toLowerCase() === sw.hex
                      ? "bg-primary/20 text-primary ring-1 ring-primary/50"
                      : "bg-surface-bright/35 text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <span style={{ backgroundColor: sw.hex }} className="w-2.5 h-2.5 rounded-full" />
                  {sw.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-on-surface-variant font-medium">Focus peaking color</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={peakingColor}
                onChange={(e) => setPeakingColor(e.target.value)}
                className="w-7 h-7 rounded-full bg-transparent cursor-pointer border-0"
              />
              {PRESET_SWATCHES.filter((s) => s.label !== "White").map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => setPeakingColor(sw.hex)}
                  className={`h-7 px-3 rounded-full text-[11px] flex items-center gap-1.5 transition-colors ${
                    peakingColor.toLowerCase() === sw.hex
                      ? "bg-primary/20 text-primary ring-1 ring-primary/50"
                      : "bg-surface-bright/35 text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <span style={{ backgroundColor: sw.hex }} className="w-2.5 h-2.5 rounded-full" />
                  {sw.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant font-medium">Grid dimensions &amp; styling</span>
              <button
                type="button"
                onClick={() => {
                  setGridCols(3);
                  setGridRows(3);
                  setGridWidth(1);
                  setGridColor("#d4d4d4");
                }}
                className="text-[11px] text-on-surface-variant hover:text-on-surface flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset 3×3
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-on-surface-variant">
                Cols
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={gridCols}
                  onChange={(e) => setGridCols(Math.max(2, Math.min(20, Number(e.target.value) || 3)))}
                  className="w-14 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="flex items-center gap-1.5 text-on-surface-variant">
                Rows
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={gridRows}
                  onChange={(e) => setGridRows(Math.max(2, Math.min(20, Number(e.target.value) || 3)))}
                  className="w-14 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="flex items-center gap-1.5 text-on-surface-variant">
                Width
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={gridWidth}
                  onChange={(e) => setGridWidth(Math.max(1, Math.min(4, Number(e.target.value) || 1)))}
                  className="w-12 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="flex items-center gap-1.5 text-on-surface-variant">
                Color
                <input
                  type="color"
                  value={gridColor}
                  onChange={(e) => setGridColor(e.target.value)}
                  className="w-7 h-7 rounded-full bg-transparent cursor-pointer border-0"
                />
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant font-medium">Custom guide lines (X %, Y %, Angle °)</span>
              {guides.length > 0 && (
                <button
                  type="button"
                  onClick={() => setGuides([])}
                  className="text-[11px] text-error hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-on-surface-variant">
                X%
                <input
                  type="text"
                  value={newX}
                  onChange={(e) => setNewX(e.target.value)}
                  className="w-14 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="flex items-center gap-1 text-on-surface-variant">
                Y%
                <input
                  type="text"
                  value={newY}
                  onChange={(e) => setNewY(e.target.value)}
                  className="w-14 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="flex items-center gap-1 text-on-surface-variant">
                Angle°
                <input
                  type="text"
                  value={newAngle}
                  onChange={(e) => setNewAngle(e.target.value)}
                  className="w-16 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-7 h-7 rounded-full bg-transparent cursor-pointer border-0"
              />
              <button
                type="button"
                onClick={addGuide}
                className="h-7 px-3 rounded-full bg-primary-container text-on-primary-fixed font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add guide
              </button>
            </div>
            {guideError && <p className="text-[11px] text-error">{guideError}</p>}

            {guides.length > 0 && (
              <div className="rounded-xl bg-surface-container-lowest/60 divide-y divide-white/[0.06] max-h-32 overflow-y-auto">
                {guides.map((g, idx) => (
                  <div key={idx} className="px-3.5 py-2 flex items-center justify-between font-mono text-[11px]">
                    <div className="flex items-center gap-2.5">
                      <span style={{ backgroundColor: g.color }} className="w-2.5 h-2.5 rounded-full" />
                      <span className="text-on-surface">
                        X={g.x}% · Y={g.y}% · Angle={g.angle}°
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuides((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-on-surface-variant hover:text-error"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
            <label className="block text-on-surface-variant font-medium">
              External editor path (leave blank for Photoshop)
            </label>
            <input
              type="text"
              value={editorPath}
              onChange={(e) => setEditorPath(e.target.value)}
              placeholder={detectedEditor ? `Auto-detected: ${detectedEditor}` : "Automatic Photoshop detection"}
              className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-xs text-on-surface"
            />
            <p className="text-[11px] text-on-surface-variant truncate" title={detectedEditor || ""}>
              {detectedEditor
                ? `Auto-detected: ${detectedEditor}`
                : "Photoshop not found automatically — enter path above"}
            </p>
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
            <div className="text-on-surface-variant font-medium">Sharpness Scanning</div>
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoScan}
                onChange={(e) => setAutoScan(e.target.checked)}
                className="mt-0.5 accent-primary-container w-3.5 h-3.5 rounded shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-xs text-on-surface font-medium">
                  Auto-scan sharpness scores when opening a folder
                </span>
                <span className="block text-[11px] text-on-surface-variant">
                  Turn off to browse folders instantly without CPU scoring; press S or click Rescan anytime to score.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-white/[0.08] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-xs text-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                af_color: afColor,
                peaking_color: peakingColor,
                grid_color: gridColor,
                grid_cols: gridCols,
                grid_rows: gridRows,
                grid_width: gridWidth,
                custom_guides: guides,
                editor_path: editorPath,
                auto_scan: autoScan,
              });
              onClose();
            }}
            className="h-8 px-5 rounded-full bg-primary-container text-on-primary-fixed text-xs font-semibold hover:brightness-110"
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
};
