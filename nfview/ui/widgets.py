"""Custom Darkroom UI widgets for NFView."""
from __future__ import annotations
import tkinter as tk


class DarkroomScrollbar(tk.Canvas):
    """Vertical scrollbar with a guaranteed minimum draggable thumb height.

    Standard ttk/Win32 scrollbars shrink to ~8 px on folders with 700+ photos.
    This widget enforces ``min_thumb`` pixels so the thumb stays easy to grab.
    """

    def __init__(self, master, command=None, width=12, min_thumb=42, **kwargs):
        bg = kwargs.pop("bg", "#191919")
        super().__init__(
            master,
            width=width,
            bg=bg,
            highlightthickness=0,
            bd=0,
            cursor="arrow",
            **kwargs,
        )
        self._command = command
        self._min_thumb = max(24, int(min_thumb))
        self._first = 0.0
        self._last = 1.0
        self._thumb_top = 0.0
        self._thumb_bottom = 1.0
        self._hover = False
        self._dragging = False
        self._drag_offset = 0.0
        self._thumb_id = self.create_rectangle(2, 0, max(4, width - 2), 0, fill="#484848", outline="", width=0)

        self.bind("<Configure>", lambda e: self._redraw())
        self.bind("<Enter>", self._on_enter)
        self.bind("<Leave>", self._on_leave)
        self.bind("<ButtonPress-1>", self._on_press)
        self.bind("<B1-Motion>", self._on_drag)
        self.bind("<ButtonRelease-1>", self._on_release)

    def set(self, first, last):
        try:
            f = max(0.0, min(1.0, float(first)))
            l = max(f, min(1.0, float(last)))
        except (TypeError, ValueError):
            return
        if abs(f - self._first) < 1e-6 and abs(l - self._last) < 1e-6:
            return
        self._first = f
        self._last = l
        self._redraw()

    def _thumb_color(self):
        if self._dragging:
            return "#8a8a8a"
        if self._hover:
            return "#666666"
        return "#444444"

    def _thumb_geometry(self):
        h = max(1, self.winfo_height())
        pad = 2
        usable = max(1, h - 2 * pad)
        span = max(0.0, self._last - self._first)
        if span >= 0.9999:
            return pad, pad + usable, False
        thumb_h = max(min(usable, self._min_thumb), round(span * usable))
        max_travel = max(0, usable - thumb_h)
        denom = max(1e-9, 1.0 - span)
        frac = min(1.0, max(0.0, self._first / denom))
        top = pad + round(frac * max_travel)
        return top, top + thumb_h, True

    def _redraw(self):
        w = max(8, self.winfo_width() or int(self["width"]))
        top, bottom, visible = self._thumb_geometry()
        self._thumb_top = top
        self._thumb_bottom = bottom
        if not visible:
            self.itemconfigure(self._thumb_id, state="hidden")
        else:
            self.itemconfigure(self._thumb_id, state="normal", fill=self._thumb_color())
            self.coords(self._thumb_id, 3, top, max(5, w - 3), bottom)

    def _on_enter(self, _event):
        self._hover = True
        self._redraw()

    def _on_leave(self, _event):
        self._hover = False
        self._redraw()

    def _on_press(self, event):
        top, bottom, visible = self._thumb_geometry()
        if not visible or not self._command:
            return
        if top <= event.y <= bottom:
            self._dragging = True
            self._drag_offset = event.y - top
            self._redraw()
        else:
            # Jump so thumb centers on click
            h = max(1, self.winfo_height())
            pad = 2
            usable = max(1, h - 2 * pad)
            thumb_h = bottom - top
            max_travel = max(1, usable - thumb_h)
            target_top = max(pad, min(pad + max_travel, event.y - thumb_h / 2))
            span = max(0.0, self._last - self._first)
            frac = (target_top - pad) / max_travel
            self._command("moveto", max(0.0, min(1.0 - span, frac * (1.0 - span))))
            self._dragging = True
            self._drag_offset = thumb_h / 2

    def _on_drag(self, event):
        if not self._dragging or not self._command:
            return
        h = max(1, self.winfo_height())
        pad = 2
        usable = max(1, h - 2 * pad)
        thumb_h = self._thumb_bottom - self._thumb_top
        max_travel = max(1, usable - thumb_h)
        target_top = max(pad, min(pad + max_travel, event.y - self._drag_offset))
        span = max(0.0, self._last - self._first)
        frac = (target_top - pad) / max_travel
        self._command("moveto", max(0.0, min(1.0 - span, frac * (1.0 - span))))

    def _on_release(self, _event):
        self._dragging = False
        self._redraw()


class DarkroomSlider(tk.Canvas):
    """Flat, sleek darkroom horizontal slider replacing legacy clam ttk.Scale."""

    def __init__(
        self,
        master,
        from_: float = 5.0,
        to: float = 100.0,
        step: float = 5.0,
        value: float = 60.0,
        width: int = 92,
        height: int = 22,
        bg: str = "#272727",
        command=None,
    ):
        super().__init__(
            master,
            width=width,
            height=height,
            bg=bg,
            highlightthickness=0,
            bd=0,
            cursor="hand2",
        )
        self._from = float(from_)
        self._to = float(to)
        self._step = max(0.0, float(step))
        self._value = self._clamp(value)
        self._command = command
        self._enabled = True
        self._hover = False
        self._dragging = False

        self._track_bg = self.create_rectangle(0, 0, 1, 1, fill="#3b3b3b", outline="")
        self._track_fill = self.create_rectangle(0, 0, 1, 1, fill="#2d5d8f", outline="")
        self._thumb = self.create_oval(0, 0, 1, 1, fill="#e4e4e4", outline="#161616", width=1)

        self.bind("<Configure>", lambda _e: self._redraw())
        self.bind("<Enter>", self._on_enter)
        self.bind("<Leave>", self._on_leave)
        self.bind("<ButtonPress-1>", self._on_press)
        self.bind("<B1-Motion>", self._on_drag)
        self.bind("<ButtonRelease-1>", self._on_release)
        self._redraw()

    def _clamp(self, value: float) -> float:
        v = max(self._from, min(self._to, float(value)))
        if self._step > 0:
            v = self._from + round((v - self._from) / self._step) * self._step
            v = max(self._from, min(self._to, v))
        return v

    def get(self) -> float:
        return self._value

    def set(self, value: float) -> None:
        try:
            clamped = self._clamp(float(value))
        except (TypeError, ValueError):
            return
        if abs(clamped - self._value) > 1e-6:
            self._value = clamped
            self._redraw()

    def set_enabled(self, enabled: bool) -> None:
        self._enabled = bool(enabled)
        self.configure(cursor="hand2" if self._enabled else "arrow")
        self._redraw()

    def _redraw(self):
        w = max(24, self.winfo_width() or int(self["width"]))
        h = max(14, self.winfo_height() or int(self["height"]))
        pad = 7
        cy = h / 2.0
        half_t = 2.0
        span = max(1e-9, self._to - self._from)
        frac = max(0.0, min(1.0, (self._value - self._from) / span))
        x = pad + frac * max(1.0, w - 2 * pad)

        self.coords(self._track_bg, pad, cy - half_t, w - pad, cy + half_t)
        self.coords(self._track_fill, pad, cy - half_t, x, cy + half_t)
        r = 5.5 if (self._hover or self._dragging) and self._enabled else 5.0
        self.coords(self._thumb, x - r, cy - r, x + r, cy + r)

        fill_col = "#3b82f6" if self._enabled else "#3a4552"
        thumb_col = (
            "#686868"
            if not self._enabled
            else ("#ffffff" if (self._hover or self._dragging) else "#dcdcdc")
        )
        self.itemconfigure(self._track_fill, fill=fill_col)
        self.itemconfigure(self._thumb, fill=thumb_col)

    def _value_from_x(self, px: float) -> float:
        w = max(24, self.winfo_width() or int(self["width"]))
        pad = 7
        usable = max(1.0, w - 2 * pad)
        frac = max(0.0, min(1.0, (px - pad) / usable))
        return self._clamp(self._from + frac * (self._to - self._from))

    def _update_from_pointer(self, event) -> None:
        if not self._enabled:
            return
        new_val = self._value_from_x(event.x)
        if abs(new_val - self._value) > 1e-6:
            self._value = new_val
            self._redraw()
            if self._command is not None:
                self._command(self._value)

    def _on_enter(self, _event):
        self._hover = True
        self._redraw()

    def _on_leave(self, _event):
        self._hover = False
        self._redraw()

    def _on_press(self, event):
        if not self._enabled:
            return
        self._dragging = True
        self._update_from_pointer(event)
        self._redraw()

    def _on_drag(self, event):
        if not self._dragging or not self._enabled:
            return
        self._update_from_pointer(event)

    def _on_release(self, _event):
        self._dragging = False
        self._redraw()
