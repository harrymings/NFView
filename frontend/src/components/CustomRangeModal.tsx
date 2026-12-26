import React, { useState } from "react";
import { X } from "lucide-react";
import type { CustomDateRange, CustomTimeRange } from "../types/nfview";
import { formatMinutes } from "../utils/geometry";

export interface CustomRangeModalProps {
  readonly mode: "date" | "time" | null;
  readonly initialDateRange: CustomDateRange | null;
  readonly initialTimeRange: CustomTimeRange | null;
  readonly onClose: () => void;
  readonly onApplyDate: (range: CustomDateRange) => void;
  readonly onApplyTime: (range: CustomTimeRange) => void;
}

export const CustomRangeModal: React.FC<CustomRangeModalProps> = ({
  mode,
  initialDateRange,
  initialTimeRange,
  onClose,
  onApplyDate,
  onApplyTime,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(initialDateRange?.from ?? today);
  const [toDate, setToDate] = useState(initialDateRange?.to ?? today);
  const [fromTime, setFromTime] = useState(initialTimeRange ? formatMinutes(initialTimeRange.fromMin) : "08:00");
  const [toTime, setToTime] = useState(initialTimeRange ? formatMinutes(initialTimeRange.toMin) : "18:00");
  const [error, setError] = useState("");

  if (!mode) return null;

  const parseHhMm = (val: string): number | null => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate.trim()) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate.trim())) {
        setError("Enter valid dates as YYYY-MM-DD.");
        return;
      }
      const d0 = fromDate.trim();
      const d1 = toDate.trim();
      onApplyDate(d0 <= d1 ? { from: d0, to: d1 } : { from: d1, to: d0 });
      onClose();
    } else {
      const m0 = parseHhMm(fromTime);
      const m1 = parseHhMm(toTime);
      if (m0 === null || m1 === null) {
        setError("Enter valid 24-hour times as HH:MM (00:00–23:59).");
        return;
      }
      onApplyTime({ fromMin: m0, toMin: m1 });
      onClose();
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={mode === "date" ? "Custom date range" : "Custom time range"}
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-surface-container/85 liquid-glass overflow-hidden overscroll-contain"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-on-surface">
            {mode === "date" ? "Custom date range" : "Custom time range"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close range dialog"
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          {mode === "time" && (
            <p className="text-[11px] text-on-surface-variant">
              Overnight ranges (e.g. 22:00 to 04:00) are supported.
            </p>
          )}

          {mode === "date" ? (
            <>
              <label className="block space-y-1">
                <span className="text-on-surface-variant">From (YYYY-MM-DD)</span>
                <input
                  type="text"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-on-surface-variant">To (YYYY-MM-DD)</span>
                <input
                  type="text"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
            </>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="text-on-surface-variant">From (HH:MM)</span>
                <input
                  type="text"
                  value={fromTime}
                  onChange={(e) => setFromTime(e.target.value)}
                  className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-on-surface-variant">To (HH:MM)</span>
                <input
                  type="text"
                  value={toTime}
                  onChange={(e) => setToTime(e.target.value)}
                  className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
                />
              </label>
            </>
          )}

          {error && <p className="text-[11px] text-error">{error}</p>}
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-xs text-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8 px-5 rounded-full bg-primary-container text-on-primary-fixed text-xs font-semibold"
          >
            Apply range
          </button>
        </div>
      </form>
    </div>
  );
};
