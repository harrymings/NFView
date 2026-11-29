"""Ui Scanning functionality for NFView."""
from __future__ import annotations
import threading
from tkinter import messagebox


from nfview.models import ImageScore, ScanCancelled
from nfview.scanning import discover_images, folder_signature, scan_folder

class ScanningMixin:
    def _scan(self, force=False):
        if self.busy:
            return
        if not self.source.is_dir():
            messagebox.showinfo("Folder unavailable", "This folder is missing or offline. Choose an available photo folder.")
            return
        if not self._apply_keep(refresh=False):
            return
        self.operation=None
        self.busy = True
        self.cancel_event.clear()
        self.cache_hits = self.analyzed = 0
        self.results = []
        self.scan_indices = {}
        self.cutoff = float("inf")
        self.focused_only.set(False)
        self._deselect()
        self._refresh_grid()
        self._update_date_filters()
        self._load_sort_dates(preload=True)
        self.scan_button.state(["disabled"])
        self.open_button.state(["disabled"])
        self.cancel_button.state(["!disabled"])
        self.progress.configure(value=0, maximum=1)
        if not self.progress.winfo_ismapped():
            self.progress.pack(fill="x", before=self.content)
        self._status("Scanning")
        self._save_settings()
        source, keep, mode, reference = self.source, self.keep_percent, self.mode, self.reference_path
        def worker():
            try:
                paths = discover_images(source)
                self.events.put(("inventory", paths))
                signature = folder_signature(source, reference, paths)
                results, cutoff = scan_folder(source, keep, self._scan_progress, mode, reference,
                    cancel=self.cancel_event, on_result=lambda r:self.events.put(("result",r)), force=force, paths=paths)
                self.events.put(("finished", (results,cutoff,signature)))
            except ScanCancelled:
                self.events.put(("cancelled", None))
            except Exception as error:
                self.events.put(("failed", str(error)))
        threading.Thread(target=worker, daemon=True).start()

    def _show_inventory(self, paths):
        self.results = [ImageScore(path, float("-inf")) for path in paths]
        self.scan_indices = {path: i for i, path in enumerate(paths)}
        self._refresh_grid()
        self._update_date_filters()
        self._load_sort_dates(preload=True)
        initial = getattr(self, "initial_photo", None)
        self.initial_photo = None
        index = self.scan_indices.get(initial)
        if index is not None:
            self._select(self.results[index])
        elif self.browser_items:
            self._select(self.browser_items[0])

    def _record_score(self, result):
        self.results[self.scan_indices[result.path]] = result
        index = self.browser_indices.get(result.path)
        if index is not None:
            self.browser_items[index] = result
        card = self.card_widgets.get(result.path)
        if card:
            self.film_canvas.itemconfigure(card.tag + "-score", text=result.score_label)
        if self.current and self.current.path == result.path:
            self.current = result
            self._update_photo_info()

    def _finish_partial_scan(self):
        self.scan_indices = None
        self.results = [r for r in self.results if not r.pending]
        if self.current and self.current.pending:
            self._deselect()
        self._end_busy()
        self._apply_keep()
        self._update_photo_info()

    def _scan_progress(self, completed, total, from_cache):
        self.events.put(("progress", (completed,total,from_cache)))

    def _update_scan_progress(self, completed, total):
        self.progress.configure(maximum=max(1,total), value=completed)
        self._status(f"Scanning {completed}/{total}")

    def _scan_finished(self, results, cutoff, signature=None):
        if signature is not None:
            self.ranking_sessions[self._ranking_key()]=(list(results),signature,self.cache_hits,self.analyzed)
        self.scan_indices = None
        self.results, self.cutoff = results, cutoff
        self._end_busy()
        self.page_index = 0
        self._update_date_filters()
        self._refresh_grid()
        self._load_sort_dates(preload=True)
        self._update_date_filters()
        self._load_sort_dates(preload=True)
        if self.current:
            self._update_photo_info()
            self.root.after_idle(self._ensure_visible)
        elif self.browser_items:
            self._select(self.browser_items[0])
        self._status("Scan complete")
        errors = [r for r in results if r.error]
        if errors:
            messagebox.showinfo("Some files were skipped", f"{len(errors)} of {len(results)} files were unavailable or could not be analyzed. Originals were untouched.\n\n" + "\n".join(r.path.name + ": " + r.error for r in errors[:5]))
        elif not results:
            messagebox.showinfo("No photos found", "No supported photographs were found in this folder or its subfolders.")


