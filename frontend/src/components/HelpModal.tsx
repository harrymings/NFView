import React from "react";
import { X } from "lucide-react";

export interface HelpModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const SHORTCUTS: Array<[string, string]> = [
  ["← / → / ↑ / ↓", "Navigate photos"],
  ["Shift + ← / →", "Jump to previous / next burst group"],
  ["P / X / L", "Favourite / Reject / Lock review choices"],
  ["Shift + P / X", "Favourite / Reject and advance to next photo"],
  ["M", "Add current photo to a list or create a new list"],
  ["[ / ]", "Rotate photo 90° left / right"],
  ["A / K / J / T", "Autofocus points / Focus Peaking / Clipping / Grid & Guides"],
  ["I", "Show or hide right inspector card"],
  ["C", "Pin reference A & toggle Swipe Compare"],
  ["G", "Switch between Loupe and Grid view"],
  ["Ctrl+E", "Open File Explorer with current photo selected"],
  ["+ / − / 0", "Zoom in / Zoom out / Fit photo"],
  ["Drag ↘ / Drag ↖", "Box zoom in / Drag out to zoom out (or Alt+Drag)"],
  ["Delete", "Move unlocked selected original to Recycle Bin"],
  ["Ctrl+O / S / Esc", "OS folder dialog / Rescan / Close popovers & modals"],
  ["Folder Pill / Left Panel", "Switch recent folders or browse drives in-app"],
];

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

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
        aria-label="NFView keyboard shortcuts"
        className="w-full max-w-lg rounded-2xl bg-surface-container/85 liquid-glass overflow-hidden overscroll-contain"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-on-surface">NFView Keyboard Shortcuts</h3>
            <p className="text-[11px] text-on-surface-variant">Quick culling &amp; inspection controls</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts dialog"
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-2.5 max-h-[70vh] overflow-y-auto glass-scroll">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between gap-4 py-1.5 border-b border-white/[0.06] last:border-0 text-xs"
            >
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-surface-container-lowest/70 text-primary shrink-0">
                {keys}
              </span>
              <span className="text-on-surface-variant text-right">{desc}</span>
            </div>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-5 rounded-full bg-primary-container text-on-primary-fixed text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
