"""Ui Lifecycle functionality for NFView."""
from __future__ import annotations
import queue
import time
import os
from tkinter import messagebox
from nfview.platform import native_menu_is_active



class LifecycleMixin:
    def _poll(self):
        if self.closed:
            return
        # Windows runs Tk callbacks inside its native popup menu loop. Painting
        # scan progress underneath that popup corrupts/flashes its text. Keep
        # workers running, but apply their queued UI updates after dismissal.
        if native_menu_is_active():
            self.root.after(40, self._poll)
            return
        deadline = time.monotonic()+0.012
        progress = None
        while time.monotonic()<deadline:
            try:
                kind, data = self.events.get_nowait()
            except queue.Empty:
                break
            if kind == "inventory":
                self._show_inventory(data)
            elif kind == "result":
                self._record_score(data)
            elif kind == "progress":
                completed, total, cached = data
                self.cache_hits += int(cached)
                self.analyzed += int(not cached)
                progress = (completed, total)
            elif kind == "finished":
                progress = None
                self._scan_finished(*data)
            elif kind == "mode_restore":
                selected_path=self.current.path if self.current else None
                self._end_busy()
                if data is None:
                    self._scan()
                else:
                    self.results=list(data[0])
                    self.current=None
                    self.cache_hits,self.analyzed=data[2:4]
                    self._apply_keep(refresh=False)
                    self.page_index=0
                    self._refresh_grid()
                    item=next((r for r in self.results if r.path==selected_path),None) or next((r for r in self.results if not r.error),None)
                    if item:
                        self._select(item)
                    self._status("Saved ranking restored; no rescan")
                    self._save_settings()
            elif kind == "cancelled":
                self._finish_partial_scan()
                self._status("Cancelled; partial results available")
                progress = None
            elif kind == "failed":
                progress = None
                if self.scan_indices is not None:
                    self._finish_partial_scan()
                else:
                    self._end_busy()
                messagebox.showerror("Could not finish", data)
                self._status("Ready")
            elif kind == "thumb_cached":
                result,key,preview=data
                self.thumb_pending.pop(key, None)
                self.thumb_cache[key]=preview
                if len(self.thumb_cache) > 256:
                    del self.thumb_cache[next(iter(self.thumb_cache))]
                if self.thumb_keys.get(result.path)==key:
                    self._set_thumbnail(result,preview,self.thumbnail_generation)
            elif kind == "thumb_failed":
                result,key,error=data
                self.thumb_pending.pop(key, None)
                self.thumb_errors[key]=error
                if self.thumb_keys.get(result.path)==key:
                    self._set_thumbnail_error(result,self.thumbnail_generation)
            elif kind == "thumb":
                self._set_thumbnail(*data)
            elif kind == "thumb_error":
                self._set_thumbnail_error(*data)
            elif kind == "sort_dates_partial":
                token, dates = data
                if token == self.sort_token:
                    self.sort_dates.update(dates)
                    self._update_date_filters()
                    if self.sort_by.get() == "Capture date / time" or (hasattr(self, "date_filter") and (self.date_filter.get() != "All dates" or self.time_filter.get() != "Any time")):
                        self._reorder_cards()
            elif kind == "sort_dates":
                token,dates=data
                if token==self.sort_token:
                    self.sort_task=None
                    self.sort_dates.update(dates)
                    self.sort_status.set("")
                    self._update_date_filters()
                    if self.sort_by.get() in ("Capture date / time","File modified") or (hasattr(self, "date_filter") and (self.date_filter.get() != "All dates" or self.time_filter.get() != "Any time")):
                        self._reorder_cards()
                        self.root.after(60,self._ensure_visible)
            elif kind == "inspection":
                token, result, image = data
                if token == self.preview_token:
                    self._set_large_preview(result, image)
            elif kind == "preview":
                token, result, image, info, focus, *rest = data
                if rest and len(rest) == 2:
                    cache_key, rgb_arr = rest
                    if cache_key is not None and hasattr(self, "full_preview_cache"):
                        self.full_preview_inflight.discard(cache_key)
                        self.full_preview_cache[cache_key] = (image, rgb_arr, info, focus, None)
                        self.full_preview_cache.move_to_end(cache_key)
                        while len(self.full_preview_cache) > 10:
                            self.full_preview_cache.popitem(last=False)
                if token == self.preview_token:
                    self.focus_boxes, self.focus_note = focus
                    self.photo_details = info + "\n\nAutofocus: " + self.focus_note
                    self._update_photo_info()
                    if self.selected_image is not image:
                        self._set_large_preview(result, image)
                    else:
                        self._refresh_focus_overlay()
            elif kind == "prefetch":
                cache_key, payload = data
                self.full_preview_inflight.discard(cache_key)
                if payload is not None and hasattr(self, "full_preview_cache"):
                    self.full_preview_cache[cache_key] = payload
                    self.full_preview_cache.move_to_end(cache_key)
                    while len(self.full_preview_cache) > 10:
                        self.full_preview_cache.popitem(last=False)
            elif kind == "histogram":
                token, counts, *rest = data
                if rest and rest[0] in getattr(self, "full_preview_cache", {}):
                    entry = self.full_preview_cache[rest[0]]
                    self.full_preview_cache[rest[0]] = (entry[0], entry[1], entry[2], entry[3], counts)
                if token == self.preview_token:
                    self.histogram_data = counts
                    self._draw_histogram()
            elif kind == "preview_error":
                if data[0] == self.preview_token:
                    self._show_preview_error()
                    self.info_text.set("Photo unavailable or offline.\n\n"+data[1])
            elif kind == "photo_deleted":
                self._finish_photo_delete(data)
            elif kind == "delete_error":
                self._end_busy()
                self._status("Photo was not deleted")
                messagebox.showerror("Could not move photo to Recycle Bin",data+"\n\nNo permanent-delete fallback was attempted.",parent=self.root)
            elif kind == "copy_done":
                self._end_busy()
                self._status("Photos copied")
                if messagebox.askyesno("Photos copied",data[0]+"\n\nOpen the new folder?",parent=self.root):
                    try:
                        os.startfile(str(data[1]))
                    except OSError as error:
                        messagebox.showerror("Folder unavailable",str(error),parent=self.root)
            elif kind == "operation_done":
                self._end_busy()
                self._status("Complete")
                messagebox.showinfo("Complete",data)
            elif kind == "stack_progress":
                done,total,detail = data
                if not self.progress.winfo_ismapped():
                    self.progress.pack(fill="x", before=self.content)
                self.progress.configure(maximum=max(1,total),value=done)
                self._status(f"Stacking {done}/{total}: {detail}")
        if progress is not None:
            self._update_scan_progress(*progress)
        self.root.after(20,self._poll)

    def _status(self, state):
        selected=f" · {self.current.path.name}" if self.current else ""
        self.status.set(f"{state} · {self.source.name} · {len(self.results)} photos{selected}")
        self._sync_controls()

    def _end_busy(self):
        self.busy = False
        self.operation=None
        self.scan_button.state(["!disabled"])
        self.open_button.state(["!disabled"])
        self.cancel_button.state(["disabled"])
        if hasattr(self, "progress") and self.progress.winfo_ismapped():
            self.progress.pack_forget()
        self._reorder_cards()
        self._cache_age()

    def _cancel(self):
        self.cancel_event.set()
        self.cancel_button.state(["disabled"])
        self._status("Cancelling after current file")

    def _apply_keep(self, refresh=True):
        try:
            value = float(self.keep_var.get())
            if not 0<value<=100:
                raise ValueError()
        except ValueError:
            messagebox.showinfo("Keep percentage", "Enter a number greater than 0 and up to 100.")
            return False
        self.keep_percent = value
        if hasattr(self, "keep_slider_var") and abs(self.keep_slider_var.get() - value) > 0.4:
            self.keep_slider_var.set(value)
        if hasattr(self, "keep_slider"):
            self.keep_slider.set(value)
        good = sorted((r.score for r in self.results if not r.error),reverse=True)
        self.cutoff = good[max(1,round(len(good)*value/100))-1] if good else float("inf")
        if refresh:
            self._refresh_grid()
            self._save_settings()
        return True

    def _open_folder(self, path):
        if self.busy or not path.is_dir():
            return
        self.thumb_cache.clear()
        self.thumb_errors.clear()
        self.source = path
        self._load_review_state()
        self.collection.set("All photos")
        self.custom_date_range = None
        self.custom_time_range = None
        self._last_date_filter = "All dates"
        self._last_time_filter = "Any time"
        if hasattr(self, "date_filter"):
            self.date_filter.set("All dates")
        if hasattr(self, "time_filter"):
            self.time_filter.set("Any time")
        self._update_collections()
        self._update_date_filters()
        self.compare_image=None
        self.sort_token+=1;self.sort_task=None;self.sort_dates.clear();self.sort_status.set("")
        self.reference_path = None
        self.page_index = 0
        self._scan()


