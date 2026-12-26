import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export interface ConfirmModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly destructive?: boolean;
  readonly suppressOptionLabel?: string;
  readonly onConfirm: (suppressed: boolean) => void;
  readonly onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = true,
  suppressOptionLabel,
  onConfirm,
  onCancel,
}) => {
  const [suppressed, setSuppressed] = useState(false);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSuppressed(false);
    const t = window.setTimeout(() => confirmBtnRef.current?.focus(), 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-desc"
        className="w-full max-w-sm rounded-2xl bg-surface-container/90 liquid-glass overflow-hidden overscroll-contain"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <h3 id="confirm-modal-title" className="text-sm font-semibold text-on-surface">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel and close dialog"
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(suppressed);
          }}
        >
          <div className="px-5 py-4 space-y-3 text-xs">
            <p id="confirm-modal-desc" className="text-on-surface-variant leading-relaxed">
              {description}
            </p>
            {suppressOptionLabel && (
              <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={suppressed}
                  onChange={(e) => setSuppressed(e.target.checked)}
                  className="rounded border-white/20 bg-surface-container-lowest"
                />
                <span>{suppressOptionLabel}</span>
              </label>
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-white/[0.08] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-8 px-4 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-xs text-on-surface-variant hover:text-on-surface transition-colors"
            >
              Cancel
            </button>
            <button
              ref={confirmBtnRef}
              type="submit"
              className={`h-8 px-4 rounded-full text-xs font-semibold transition-colors ${
                destructive
                  ? "bg-error/20 text-error hover:bg-error/30 border border-error/30"
                  : "bg-primary-container text-on-primary-fixed hover:brightness-110"
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
