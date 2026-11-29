"""Ui Browser functionality for NFView."""
from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime
import hashlib
import json
import os
import re
import threading
from PIL import Image, ImageTk


from nfview.models import ImageScore
from nfview.imaging import preview_for
from nfview.metadata import read_capture_timestamp

@dataclass
class ThumbnailCard:
    tag: str
    background: int
    image: int
    message: int
    badge: int
    badge_bg: int = 0
    photo: ImageTk.PhotoImage | None = None


_NATURAL_RE = re.compile(r"(\d+)")


def _natural_key(text: str) -> tuple:
    return tuple(int(part) if part.isdigit() else part.casefold() for part in _NATURAL_RE.split(text))


_TIME_BUCKETS = (
    "Any time",
    "Morning (05:00–11:59)",
    "Afternoon (12:00–16:59)",
    "Evening (17:00–19:59)",
    "Night (20:00–04:59)",
)

CUSTOM_DATE_OPTION = "Custom date range…"
CUSTOM_TIME_OPTION = "Custom time range…"


def _format_custom_date_label(start_day: str, end_day: str) -> str:
    return f"Custom: {start_day}..{end_day}"


def _format_custom_time_label(start_min: int, end_min: int) -> str:
    return f"Custom: {start_min // 60:02d}:{start_min % 60:02d}–{end_min // 60:02d}:{end_min % 60:02d}"


class BrowserMixin:
    def _photo_timestamp(self, path) -> float:
        cached = self.sort_dates.get(path)
        if cached is not None:
            return float(cached[0])
        try:
            return path.stat().st_mtime
        except OSError:
            return 0.0

    def _update_date_filters(self):
        if not hasattr(self, "date_picker"):
            return
        day_counts: dict[str, int] = {}
        hour_counts: dict[int, int] = {}
        for r in self.results:
            ts = self._photo_timestamp(r.path)
            if ts <= 0:
                continue
            try:
                dt = datetime.fromtimestamp(ts)
            except (OSError, OverflowError, ValueError):
                continue
            day_key = dt.strftime("%Y-%m-%d")
            day_counts[day_key] = day_counts.get(day_key, 0) + 1
            hour_counts[dt.hour] = hour_counts.get(dt.hour, 0) + 1

        date_values = ["All dates"] + [f"{d} ({day_counts[d]})" for d in sorted(day_counts, reverse=True)]
        custom_dates = getattr(self, "custom_date_range", None)
        if custom_dates:
            date_values.append(_format_custom_date_label(*custom_dates))
        date_values.append(CUSTOM_DATE_OPTION)
        self.date_picker.configure(values=date_values)
        cur_date = self.date_filter.get()
        if cur_date == CUSTOM_DATE_OPTION or cur_date not in date_values:
            prefix = cur_date.split(" ", 1)[0]
            match = next((v for v in date_values if v.startswith(prefix + " ")), "All dates")
            self.date_filter.set(match)
        self._last_date_filter = self.date_filter.get()

        time_values = list(_TIME_BUCKETS) + [f"{h:02d}:00–{h:02d}:59 ({hour_counts[h]})" for h in sorted(hour_counts)]
        custom_times = getattr(self, "custom_time_range", None)
        if custom_times:
            time_values.append(_format_custom_time_label(*custom_times))
        time_values.append(CUSTOM_TIME_OPTION)
        self.time_picker.configure(values=time_values)
        cur_time = self.time_filter.get()
        if cur_time == CUSTOM_TIME_OPTION or cur_time not in time_values:
            prefix = cur_time[:6]
            match = next((v for v in time_values if v.startswith(prefix)), "Any time")
            self.time_filter.set(match)
        self._last_time_filter = self.time_filter.get()

    def _on_date_filter_selected(self, event=None):
        if self.date_filter.get() == CUSTOM_DATE_OPTION:
            chosen = self._prompt_custom_date_range()
            if chosen is not None:
                self.custom_date_range = chosen
                label = _format_custom_date_label(*chosen)
                self.date_filter.set(label)
                self._last_date_filter = label
                self._update_date_filters()
                self._refresh_grid()
            else:
                self.date_filter.set(getattr(self, "_last_date_filter", "All dates"))
            return
        self._last_date_filter = self.date_filter.get()
        self._refresh_grid()

    def _on_time_filter_selected(self, event=None):
        if self.time_filter.get() == CUSTOM_TIME_OPTION:
            chosen = self._prompt_custom_time_range()
            if chosen is not None:
                self.custom_time_range = chosen
                label = _format_custom_time_label(*chosen)
                self.time_filter.set(label)
                self._last_time_filter = label
                self._update_date_filters()
                self._refresh_grid()
            else:
                self.time_filter.set(getattr(self, "_last_time_filter", "Any time"))
            return
        self._last_time_filter = self.time_filter.get()
        self._refresh_grid()

    def _browse_results(self):
        """Order and filter the browser without changing analysis order."""
        collection = self.collection.get() if hasattr(self, "collection") else "All photos"
        want_rec = self.focused_only.get() or collection == "Recommended"
        items = [r for r in self.results if not want_rec or (not r.error and r.score >= self.cutoff)]
        if collection == "Favourites":
            items = [r for r in items if self._photo_key(r.path) in self.favourites]
        elif collection == "Rejected":
            items = [r for r in items if self._photo_key(r.path) in self.rejected]
        elif collection == "Locked":
            items = [r for r in items if self._photo_key(r.path) in self.locked_photos]
        elif collection.startswith("List: "):
            members = self.custom_lists.get(collection[6:], set())
            items = [r for r in items if self._photo_key(r.path) in members]

        date_sel = self.date_filter.get() if hasattr(self, "date_filter") else "All dates"
        time_sel = self.time_filter.get() if hasattr(self, "time_filter") else "Any time"
        custom_date = getattr(self, "custom_date_range", None) if date_sel.startswith("Custom: ") else None
        custom_time = getattr(self, "custom_time_range", None) if time_sel.startswith("Custom: ") else None
        has_date_filter = date_sel not in ("All dates", CUSTOM_DATE_OPTION)
        has_time_filter = time_sel not in ("Any time", CUSTOM_TIME_OPTION)
        if has_date_filter or has_time_filter:
            target_day = date_sel.split(" ", 1)[0] if (has_date_filter and not custom_date) else None
            target_hour = int(time_sel[:2]) if (has_time_filter and not custom_time and len(time_sel) >= 2 and time_sel[:2].isdigit()) else None
            filtered_items = []
            for r in items:
                ts = self._photo_timestamp(r.path)
                try:
                    dt = datetime.fromtimestamp(ts)
                except (OSError, OverflowError, ValueError):
                    continue
                if custom_date is not None:
                    day_str = dt.strftime("%Y-%m-%d")
                    if not (custom_date[0] <= day_str <= custom_date[1]):
                        continue
                elif target_day is not None and dt.strftime("%Y-%m-%d") != target_day:
                    continue
                if has_time_filter:
                    if custom_time is not None:
                        mins = dt.hour * 60 + dt.minute
                        start_min, end_min = custom_time
                        if start_min <= end_min:
                            if not (start_min <= mins <= end_min):
                                continue
                        else:
                            if not (mins >= start_min or mins <= end_min):
                                continue
                    else:
                        hr = dt.hour
                        if time_sel.startswith("Morning") and not (5 <= hr <= 11):
                            continue
                        elif time_sel.startswith("Afternoon") and not (12 <= hr <= 16):
                            continue
                        elif time_sel.startswith("Evening") and not (17 <= hr <= 19):
                            continue
                        elif time_sel.startswith("Night") and not (hr >= 20 or hr <= 4):
                            continue
                        elif target_hour is not None and hr != target_hour:
                            continue
                filtered_items.append(r)
            items = filtered_items
        method = self.sort_by.get()
        reverse = self.sort_order.get() == "Descending"
        if method == "Score":
            key = lambda r: (r.score, _natural_key(r.path.name), str(r.path).casefold())
        elif method == "Filename":
            key = lambda r: (_natural_key(r.path.name), str(r.path).casefold())
        elif method == "File modified":
            def mod_key(r):
                cached = self.sort_dates.get(r.path)
                if cached is not None:
                    return (cached[1], _natural_key(r.path.name))
                try:
                    mtime = r.path.stat().st_mtime
                except OSError:
                    mtime = 0
                return (mtime, _natural_key(r.path.name))
            key = mod_key
        else:
            key = lambda r: (self.sort_dates.get(r.path, (0, 0))[0], _natural_key(r.path.name))
        return sorted(items, key=key, reverse=reverse)

    def _toggle_sort_order(self):
        new_order = "Ascending" if self.sort_order.get() == "Descending" else "Descending"
        self.sort_order.set(new_order)
        if hasattr(self, "order_button"):
            self.order_button.configure(text="↓ Desc" if new_order == "Descending" else "↑ Asc")
        self._change_sort()

    def _change_sort(self):
        self._load_sort_dates()
        self._reorder_cards()
        self.film_canvas.yview_moveto(0)
        self._schedule_film_visibility()
        self._save_settings()

    def _film_xscroll(self,first,last):
        self.film_scroll.set(first,last)
        self._schedule_film_visibility()

    def _schedule_film_visibility(self):
        if not self.closed and self.film_visibility_job is None:
            self.film_visibility_job=self.root.after_idle(self._update_visible_film_windows)

    def _update_visible_film_windows(self):
        self.film_visibility_job=None
        if self.closed:
            return
        canvas = self.film_canvas
        columns = self.browser_columns
        stride = self.card_row_height
        top = max(0, int(canvas.canvasy(0)))
        first = max(0, top // stride - 1) * columns
        stop = ((top + canvas.winfo_height()) // stride + 2) * columns
        visible = self.browser_items[first:stop]
        wanted = {item.path for item in visible}
        for path in self.card_widgets.keys() - wanted:
            canvas.delete(self.card_widgets.pop(path).tag)
            self.thumb_states.pop(path)
            key = self.thumb_keys.pop(path, None)
            future = self.thumb_pending.get(key)
            if future is not None and future.cancel():
                del self.thumb_pending[key]
        missing = []
        offset_x = getattr(self, "card_grid_offset_x", 4)
        for index, item in enumerate(visible, first):
            row, column = divmod(index, columns)
            x = offset_x + column * self.card_column_width
            y = 4 + row * stride
            card = self.card_widgets.get(item.path)
            if card is None:
                self._create_thumbnail_card(item, x, y)
                missing.append(item)
            else:
                old_x, old_y = canvas.coords(card.background)[:2]
                if (old_x, old_y) != (x, y):
                    canvas.move(card.tag, x - old_x, y - old_y)
        self._load_thumbnails(missing, self.thumbnail_generation)
        self._thumbnail_status()

    def _reorder_cards(self):
        self.browser_items = self._browse_results()
        self.browser_indices = {item.path: index for index, item in enumerate(self.browser_items)}
        self._arrange_thumbnails()
        self._sync_controls()

    def _load_sort_dates(self, preload=False):
        method = self.sort_by.get()
        if not preload and method not in ("Capture date / time", "File modified"):
            return
        capture = method == "Capture date / time" or preload
        missing = [r.path for r in self.results if r.path not in self.sort_dates or (capture and self.sort_dates[r.path][2] is False)]
        if not missing:
            return
        if self.sort_task is not None and not preload:
            # Supersede a background preload so explicit user sort gets priority
            self.sort_task = None
        elif self.sort_task is not None:
            return
        self.sort_token += 1
        token = self.sort_token
        self.sort_task = token
        if method == "Capture date / time":
            self.sort_status.set("Reading dates…")

        def worker():
            dates = {}
            target = self.source / ".image-screener-dates.json"
            try:
                saved = json.loads(target.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                saved = {}
            updated = dict(saved) if isinstance(saved, dict) else {}
            batch = {}
            for idx, path in enumerate(missing, 1):
                if self.closed or token != self.sort_token:
                    return
                try:
                    info = path.stat()
                    modified = info.st_mtime
                    signature = [info.st_size, info.st_mtime_ns]
                except OSError:
                    modified = 0
                    signature = None
                key = self._photo_key(path)
                cached = updated.get(key, {})
                if isinstance(cached, dict) and signature is not None and cached.get("signature") == signature and isinstance(cached.get("taken"), (int, float)):
                    entry = (cached["taken"], modified, True)
                else:
                    taken = modified
                    if capture:
                        parsed = read_capture_timestamp(path)
                        if parsed is not None:
                            taken = parsed
                    entry = (taken, modified, True)
                    updated[key] = {"signature": signature, "taken": taken}
                dates[path] = entry
                batch[path] = entry
                if len(batch) >= 120 and idx < len(missing):
                    self.events.put(("sort_dates_partial", (token, batch)))
                    batch = {}
            if token != self.sort_token or self.closed:
                return
            try:
                temporary = target.with_suffix(".tmp")
                temporary.write_text(json.dumps(updated), encoding="utf-8")
                temporary.replace(target)
            except OSError:
                pass
            self.events.put(("sort_dates", (token, dates)))

        threading.Thread(target=worker, daemon=True).start()

    def _refresh_grid(self) -> None:
        self.film_canvas.delete("thumbnail")
        self.film_canvas.delete("empty-state")
        self.card_widgets.clear()
        for key, future in list(self.thumb_pending.items()):
            if future.cancel():
                del self.thumb_pending[key]
        self.thumb_keys.clear()
        self.thumb_states.clear()
        self.thumbnail_generation += 1
        self._load_sort_dates()
        self.film_canvas.yview_moveto(0)
        self._reorder_cards()
        count = len(self.browser_items)
        if self.current is not None and self.current.path not in self.browser_indices:
            if self.browser_items:
                self._select(self.browser_items[0])
            else:
                self._deselect()
        self.page_text.set(
            f"{count} of {len(self.results)} shown"
            if len(self.results) and count != len(self.results)
            else f"{count} photos"
        )
        if not count and self.results:
            text="No photos match these filters.\nChoose All photos or reset Date/Time to see the folder."
            if self.collection.get().startswith("List: "):
                text="This list is empty.\nSelect a photo and use Lists → Add current photo to."
            cw = max(180, self.film_canvas.winfo_width())
            ch = max(120, self.film_canvas.winfo_height())
            self.film_canvas.create_text(cw / 2, min(ch * 0.35, 160), anchor="center", justify="center", text=text, fill="#8a96a6", font=("Segoe UI", 9), width=max(160, cw - 32), tags="empty-state")

    def _visible_page_count(self) -> int:
        visible_count = sum(
            1 for result in self.results
            if not self.focused_only.get() or (not result.error and result.score >= self.cutoff)
        )
        return max(1, (visible_count + self.page_size - 1) // self.page_size)

    def _previous_page(self) -> None:
        if self.page_index > 0:
            self.page_index -= 1
            self._refresh_grid()

    def _next_page(self) -> None:
        if self.page_index + 1 < self._visible_page_count():
            self.page_index += 1
            self._refresh_grid()

    def _thumbnail_click(self, event, enlarge=False):
        canvas = self.film_canvas
        offset_x = getattr(self, "card_grid_offset_x", 4)
        x = int(canvas.canvasx(event.x)) - offset_x
        y = int(canvas.canvasy(event.y)) - 4
        column, dx = divmod(x, self.card_column_width)
        row, dy = divmod(y, self.card_row_height)
        if not (0 <= column < self.browser_columns and row >= 0):
            return
        index = row * self.browser_columns + column
        if dx >= self.card_column_width - 8 or dy >= self.card_row_height - 8 or index >= len(self.browser_items):
            return
        item = self.browser_items[index]
        self._dismiss_hint()
        if enlarge:
            self._thumbnail_zoom(item)
        else:
            self._select(item)

    @staticmethod
    def _card_caption(result):
        name = result.path.name
        if len(name) > 25:
            name = result.path.stem[:20] + "…" + result.path.suffix
        return f"{name}\n{result.score_label}"

    def _create_thumbnail_card(self, result, x, y):
        canvas = self.film_canvas
        scale = self.display_scale
        canvas.delete("empty-state")
        cw = self.card_column_width - 8
        ch = self.card_row_height - 8
        background = canvas.create_rectangle(x, y, x + cw, y + ch, width=1, outline="#2c2c2c", fill="#202020", tags="thumbnail")
        tag = f"card-{background}"
        canvas.addtag_withtag(tag, background)
        tags = ("thumbnail", tag)
        footer_h = round(26 * scale)
        pad = round(6 * scale)
        well_bottom = y + ch - footer_h
        canvas.create_rectangle(x + pad, y + pad, x + cw - pad, well_bottom, width=0, fill="#131313", tags=tags)
        center = x + cw / 2
        image_y = y + pad + (well_bottom - (y + pad)) / 2
        image = canvas.create_image(center, image_y, tags=tags)
        message = canvas.create_text(center, image_y, text="Loading…", fill="#7d7d7d", font=("Segoe UI", 9), tags=tags)
        short = result.path.stem[:14] + ("…" if len(result.path.stem) > 14 else "")
        footer_y = y + ch - footer_h / 2
        canvas.create_text(x + round(8 * scale), footer_y, anchor="w", text=short,
                           fill="#d8d8d8", font=("Segoe UI", 9), tags=(*tags, tag + "-name"))
        canvas.create_text(x + cw - round(8 * scale), footer_y, anchor="e", text=result.score_label,
                           fill="#8e8e8e", font=("Segoe UI", 9), tags=(*tags, tag + "-score"))
        badge_bg = canvas.create_rectangle(x + cw - round(36 * scale), y + round(10 * scale),
                                           x + cw - round(10 * scale), y + round(25 * scale),
                                           width=1, outline="#4e4e4e", fill="#252525", tags=tags)
        badge = canvas.create_text(x + cw - round(23 * scale), y + round(17.5 * scale), text="", fill="#cccccc",
                                   font=("Segoe UI", 8, "bold"), tags=tags)
        canvas.create_text(x + round(10 * scale), y + round(10 * scale), anchor="nw", text="🔒",
                           fill="#e5e5e5", font=("Segoe UI", 9), tags=(*tags, tag + "-lock"))
        self.card_widgets[result.path] = ThumbnailCard(tag, background, image, message, badge, badge_bg)
        self.thumb_states[result.path] = "loading"
        self._style_card(result)

    def _load_thumbnails(self, visible_results, generation):
        cache_root=self.source/".image-screener-previews"
        def load(result,key):
            try:
                name=hashlib.sha256(repr(key).encode("utf-8")).hexdigest()
                cached_path=cache_root/(name+".thumb")
                try:
                    with Image.open(cached_path) as cached:
                        image=cached.convert("RGB")
                except (OSError,ValueError):
                    image=Image.fromarray(preview_for(result.path, round(174*self.display_scale)))
                    image.thumbnail((round(174*self.display_scale),round(104*self.display_scale)),Image.Resampling.LANCZOS)
                    try:
                        cache_root.mkdir(exist_ok=True)
                        temporary=cached_path.with_name(name+f".{os.getpid()}.{threading.get_ident()}.tmp")
                        image.save(temporary,format="PNG")
                        temporary.replace(cached_path)
                    except OSError:
                        pass  # Read-only photo folders still support memory caching.
                # .thumb files cannot enter discover_images' supported extensions.
                # This display cache is independent of version 3 analysis scores.
                self.events.put(("thumb_cached",(result,key,image)))
            except Exception as error:
                self.events.put(("thumb_failed",(result,key,str(error))))
        for result in visible_results:
            try:
                stat=result.path.stat()
                key=(result.path,stat.st_size,stat.st_mtime_ns,round(self.display_scale,2))
            except OSError:
                self._set_thumbnail_error(result,generation)
                continue
            self.thumb_keys[result.path]=key
            cached=self.thumb_cache.get(key)
            if cached is not None:
                self._set_thumbnail(result,cached,generation)
            elif key in self.thumb_errors:
                self._set_thumbnail_error(result,generation)
            elif key not in self.thumb_pending:
                self.thumb_pending[key] = self.thumb_pool.submit(load,result,key)

    def _set_thumbnail(self, result: ImageScore, image: Image.Image, generation: int) -> None:
        if generation != self.thumbnail_generation:
            return
        card = self.card_widgets.get(result.path)
        if card is None:
            return
        card.photo = ImageTk.PhotoImage(image)
        self.film_canvas.itemconfigure(card.image, image=card.photo)
        self.film_canvas.itemconfigure(card.message, text="")
        self.thumb_states[result.path]="ready"
        self._thumbnail_status()

    def _set_thumbnail_error(self, result: ImageScore, generation: int) -> None:
        if generation != self.thumbnail_generation:
            return
        card = self.card_widgets.get(result.path)
        if card is not None:
            self.film_canvas.itemconfigure(card.message, text="Preview unavailable")
            self.thumb_states[result.path]="error"
            self._thumbnail_status()

    def _thumbnail_status(self):
        ready=sum(state=="ready" for state in self.thumb_states.values())
        failed=sum(state=="error" for state in self.thumb_states.values())
        total=len(self.thumb_states)
        self.thumbnail_progress.set(f"Visible previews: {ready}/{total}"+(f" · {failed} unavailable" if failed else ""))

    def _style_card(self, result: ImageScore) -> None:
        card = self.card_widgets.get(result.path)
        if card is None:
            return
        selected = self.current is not None and self.current.path == result.path
        focused = not result.error and result.score >= self.cutoff
        key = self._photo_key(result.path)
        picked = key in self.favourites
        rejected = key in getattr(self, "rejected", ())
        fill = "#262c36" if selected else "#202020"
        outline = "#4c8bf5" if selected else "#2c2c2c"
        width = 2 if selected else 1
        self.film_canvas.itemconfigure(card.background, fill=fill, outline=outline, width=width)
        self.film_canvas.itemconfigure(card.tag + "-lock", state="normal" if key in self.locked_photos else "hidden")

        if picked:
            b_text, b_bg, b_out, b_fg = "✓", "#233829", "#4e8e61", "#9de0b0"
        elif rejected:
            b_text, b_bg, b_out, b_fg = "✕", "#3d2424", "#a84c48", "#eb9d99"
        elif focused:
            b_text, b_bg, b_out, b_fg = ("STK" if self.mode == "stacking" else "REC"), "#2b2b2b", "#4e4e4e", "#cccccc"
        else:
            b_text = ""

        if b_text:
            self.film_canvas.itemconfigure(card.badge_bg, state="normal", fill=b_bg, outline=b_out)
            self.film_canvas.itemconfigure(card.badge, state="normal", text=b_text, fill=b_fg)
        else:
            self.film_canvas.itemconfigure(card.badge_bg, state="hidden")
            self.film_canvas.itemconfigure(card.badge, state="hidden")
