"""Ui Panels functionality for NFView."""
from __future__ import annotations



class PanelsMixin:
    def _sync_panes(self):
        if not hasattr(self, "content") or not hasattr(self, "viewer_pane"):
            return
        scale = self.display_scale
        gallery = self.view_var.get() == "grid"
        film_w = round(getattr(self, "filmstrip_width", 222) * scale)
        det_w = round(self.details_width * scale)
        if gallery:
            desired = [self.film_panel]
        else:
            desired = []
            if self.filmstrip_visible:
                desired.append(self.film_panel)
            desired.append(self.viewer_pane)
            if self.details_visible:
                desired.append(self.details)

        current = [str(p) for p in self.content.panes()]
        desired_ids = [str(w) for w in desired]
        changed = current != desired_ids
        if changed:
            for pane in current:
                self.content.forget(pane)
            for widget in desired:
                if widget is self.film_panel:
                    self.content.add(
                        widget,
                        minsize=round(210 * scale) if not gallery else round(240 * scale),
                        width=round(400 * scale) if gallery else film_w,
                        stretch="always" if gallery else "never",
                    )
                elif widget is self.viewer_pane:
                    self.content.add(widget, minsize=round(260 * scale), stretch="always")
                elif widget is self.details:
                    self.content.add(
                        widget,
                        minsize=round(220 * scale),
                        width=det_w,
                        stretch="never",
                    )
        else:
            self.content.paneconfigure(
                self.film_panel,
                minsize=round(210 * scale) if not gallery else round(240 * scale),
                stretch="always" if gallery else "never",
            )
        self._on_content_resize()
        if changed and not gallery and not self.closed:
            self.root.after_idle(self._restore_sashes)

    def _restore_sashes(self):
        if self.closed or self.view_var.get() == "grid":
            return
        total = self.content.winfo_width()
        if total <= 120:
            return
        scale = self.display_scale
        pane_ids = [str(p) for p in self.content.panes()]
        det_w = round(self.details_width * scale)
        min_center = round(260 * scale)
        left_w = 0
        if self.filmstrip_visible and str(self.film_panel) in pane_ids:
            max_left = max(round(210 * scale), total - min_center - (det_w if self.details_visible else 0) - 10)
            left_w = min(round(getattr(self, "filmstrip_width", 222) * scale), max_left)
            left_w = max(round(210 * scale), left_w)
            try:
                self.content.sash_place(0, left_w, 0)
            except Exception:
                pass
        if self.details_visible and str(self.details) in pane_ids:
            max_det = max(round(220 * scale), total - left_w - min_center - 10)
            clamped_det = min(det_w, max_det)
            try:
                if len(pane_ids) == 3:
                    self.content.sash_place(1, max(left_w + min_center, total - clamped_det - 5), 0)
                elif len(pane_ids) == 2 and not self.filmstrip_visible:
                    self.content.sash_place(0, max(min_center, total - clamped_det - 5), 0)
            except Exception:
                pass

    def _record_sash_widths(self, _event=None):
        if self.closed or self.view_var.get() == "grid":
            return
        pane_ids = [str(p) for p in self.content.panes()]
        scale = self.display_scale
        if self.filmstrip_visible and str(self.film_panel) in pane_ids:
            w = self.film_panel.winfo_width()
            if w > 120:
                self.filmstrip_width = max(210, min(720, round(w / scale)))
        if self.details_visible and str(self.details) in pane_ids:
            w = self.details.winfo_width()
            if w > 120:
                self.details_width = max(220, min(600, round(w / scale)))

    def _on_content_resize(self):
        total = self.content.winfo_width()
        scale = self.display_scale
        if total > 120 and self.view_var.get() != "grid":
            pane_ids = [str(p) for p in self.content.panes()]
            min_center = round(260 * scale)
            det_w = round(self.details_width * scale) if (self.details_visible and str(self.details) in pane_ids) else 0
            left_w = 0
            if self.filmstrip_visible and str(self.film_panel) in pane_ids:
                cur_left = self.film_panel.winfo_width()
                if cur_left < 20:
                    cur_left = round(getattr(self, "filmstrip_width", 222) * scale)
                max_left = max(round(210 * scale), total - det_w - min_center - 10)
                left_w = min(cur_left, max_left)
                if cur_left > max_left or cur_left < round(205 * scale):
                    try:
                        self.content.sash_place(0, max(round(210 * scale), left_w), 0)
                    except Exception:
                        pass
            if self.details_visible and str(self.details) in pane_ids:
                max_det = max(round(220 * scale), total - left_w - min_center - 10)
                clamped_det = min(det_w, max_det)
                # Keep right sash positioned cleanly inside window bounds
                try:
                    if len(pane_ids) == 3:
                        self.content.sash_place(1, max(left_w + min_center, total - clamped_det - 5), 0)
                    elif len(pane_ids) == 2 and not self.filmstrip_visible:
                        self.content.sash_place(0, max(min_center, total - clamped_det - 5), 0)
                except Exception:
                    pass
        self._layout_viewer_toolbar()

    def _layout_viewer_toolbar(self):
        if not hasattr(self, "viewer_tool_groups"):
            return
        views, navigation, tools = self.viewer_tool_groups
        width = self.preview_tools.winfo_width() or self.root.winfo_width()
        needed = 2 * max(views.winfo_reqwidth(), tools.winfo_reqwidth()) + navigation.winfo_reqwidth() + 20
        self.preview_tools.columnconfigure(0, weight=1 if width >= needed else 0, uniform="viewer-sides" if width >= needed else "")
        self.preview_tools.columnconfigure(2, weight=1 if width >= needed else 0, uniform="viewer-sides" if width >= needed else "")
        if width < needed:
            navigation.grid_configure(row=1, column=0, columnspan=3, pady=(3, 0))
        else:
            navigation.grid_configure(row=0, column=1, columnspan=1, pady=0)

    def _draw_details_grip(self, event=None):
        pass

    def _start_details_resize(self, event):
        pass

    def _resize_details(self, event):
        pass

    def _toggle_details(self):
        if self.view_var.get() == "grid":
            return
        if self.details_visible and str(self.details) in [str(p) for p in self.content.panes()]:
            actual = self.details.winfo_width()
            if actual > 100:
                self.details_width = round(actual / self.display_scale)
        self.details_visible = not self.details_visible
        self._sync_panes()
        self._save_settings()


