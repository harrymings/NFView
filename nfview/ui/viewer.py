"""Ui Viewer functionality for NFView."""
from __future__ import annotations
import math
from pathlib import Path
import cv2
import exifread
import numpy as np
from PIL import Image, ImageTk


from nfview.models import ImageScore
from nfview.imaging import full_image_for
from nfview.metadata import format_metadata_text, read_photo_metadata, recorded_focus_boxes


def hex_to_rgb(color: str, fallback: tuple[int, int, int] = (230, 185, 76)) -> tuple[int, int, int]:
    """Parse a #RRGGBB (or #RGB) color string into an (R, G, B) tuple."""
    if not isinstance(color, str):
        return fallback
    raw = color.strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(ch * 2 for ch in raw)
    if len(raw) != 6:
        return fallback
    try:
        return (int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16))
    except ValueError:
        return fallback


def clip_guide_line(
    cx: float,
    cy: float,
    angle_deg: float,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
) -> tuple[float, float, float, float] | None:
    """Clip an infinite guide line passing through (cx, cy) at angle_deg to [x0, y0, x1, y1]."""
    if x1 <= x0 or y1 <= y0:
        return None
    rad = math.radians(angle_deg)
    dx = math.cos(rad)
    dy = math.sin(rad)
    t_min = -math.inf
    t_max = math.inf

    if abs(dx) < 1e-12:
        if cx < x0 or cx > x1:
            return None
    else:
        tx0 = (x0 - cx) / dx
        tx1 = (x1 - cx) / dx
        t_min = max(t_min, min(tx0, tx1))
        t_max = min(t_max, max(tx0, tx1))

    if abs(dy) < 1e-12:
        if cy < y0 or cy > y1:
            return None
    else:
        ty0 = (y0 - cy) / dy
        ty1 = (y1 - cy) / dy
        t_min = max(t_min, min(ty0, ty1))
        t_max = min(t_max, max(ty0, ty1))

    if t_min >= t_max or not math.isfinite(t_min) or not math.isfinite(t_max):
        return None
    return (cx + t_min * dx, cy + t_min * dy, cx + t_max * dx, cy + t_max * dy)

class ViewerMixin:
    def _toggle_grid(self):
        self._fit_main_preview()
        self._save_settings()

    def _hide_reference(self):
        self.show_reference.set(False)
        self._reference_visibility()

    def _reference_visibility(self):
        self._sync_reference_preview()
        self._save_settings()

    def _sync_reference_preview(self):
        if self.compare_image is None or not self.show_reference.get() or self.view_var.get()=="grid":
            self.reference_panel.place_forget()
            return
        if self.reference_thumbnail_source is not self.compare_image:
            thumbnail=self.compare_image.copy()
            thumbnail.thumbnail((round(150*self.display_scale),round(105*self.display_scale)),Image.Resampling.LANCZOS)
            self.reference_thumbnail=ImageTk.PhotoImage(thumbnail)
            self.reference_preview.configure(image=self.reference_thumbnail)
            self.reference_thumbnail_source=self.compare_image
        self.reference_caption.configure(text="A · "+self.compare_name)
        self.reference_panel.place(relx=1,rely=1,x=-12,y=-12,anchor="se")
        self.reference_panel.lift()

    def _center_compare(self,event=None):
        if self.compare_image is not None:
            self.compare_split=max(.02,min(.98,.5+self.offset[0]/max(1,self.main_view.winfo_width())))
            self._fit_main_preview()
        return "break"

    def _toggle_compare(self):
        if self.compare_image is not None:
            self.compare_image=None;self.compare_name="";self.compare_drag=False
        elif self.selected_image is not None and self.current is not None:
            self.compare_image=self.selected_image
            self.compare_name=self.current.path.name
            self.compare_split=0.5
            if self.view_var.get()=="grid":
                self.view_var.set("photo");self._change_view()
            items=self._browse_results()
            if len(items)>1:
                index=next((i for i,r in enumerate(items) if r.path==self.current.path),-1)
                self._select(items[(index+1)%len(items)])
        self._fit_main_preview()
        self._sync_controls()

    def _preview_cache_key(self, path: Path) -> tuple[Path, int, int] | None:
        try:
            st = path.stat()
            return (path, st.st_mtime_ns, st.st_size)
        except OSError:
            return None

    def _compute_histogram_fast(self, rgb: np.ndarray) -> list[np.ndarray]:
        sample = rgb[::4, ::4]
        return [np.bincount(sample[:, :, ch].ravel(), minlength=256) for ch in range(3)]

    def _decode_full_payload(self, result: ImageScore):
        pixels, source = full_image_for(result.path)
        image = Image.fromarray(pixels)
        rgb = pixels if (pixels.ndim == 3 and pixels.shape[2] == 3 and pixels.dtype == np.uint8) else np.asarray(image.convert("RGB"))
        meta = read_photo_metadata(result.path)
        info = self._image_info(result, image.size, source, meta=meta)
        focus = recorded_focus_boxes(result.path, image.size, meta=meta)
        hist = self._compute_histogram_fast(rgb)
        return image, rgb, info, focus, hist

    def _prefetch_adjacent(self, result: ImageScore) -> None:
        if self.closed or not hasattr(self, "full_preview_cache"):
            return
        items = self._browse_results()
        idx = next((i for i, r in enumerate(items) if r.path == result.path), -1)
        if idx < 0:
            return
        for neighbor_idx in (idx + 1, idx - 1):
            if 0 <= neighbor_idx < len(items):
                neighbor = items[neighbor_idx]
                if neighbor.error:
                    continue
                key = self._preview_cache_key(neighbor.path)
                if key is None or key in self.full_preview_cache or key in self.full_preview_inflight:
                    continue
                self.full_preview_inflight.add(key)
                def prefetch(item=neighbor, ckey=key):
                    if self.closed:
                        self.events.put(("prefetch", (ckey, None)))
                        return
                    try:
                        payload = self._decode_full_payload(item)
                        self.events.put(("prefetch", (ckey, payload)))
                    except Exception:
                        self.events.put(("prefetch", (ckey, None)))
                self.preview_pool.submit(prefetch)
                break

    def _refresh_focus_overlay(self) -> None:
        if self.selected_image is None or self.current is None:
            return
        w = max(1, self.main_view.winfo_width())
        h = max(1, self.main_view.winfo_height())
        iw, ih = self.selected_image.size
        fit = min(max(1, w - 20) / iw, max(1, h - 20) / ih, 1.0)
        scale = fit * self.zoom
        left = w / 2 + self.offset[0] - iw * scale / 2
        top = h / 2 + self.offset[1] - ih * scale / 2
        self._draw_focus_points(left, top, iw * scale, ih * scale)

    def _select(self, result):
        if self.current and self.current.path == result.path and self.selected_image is not None:
            return
        if self.zoom_job:
            self.root.after_cancel(self.zoom_job)
            self.zoom_job = None
        self.hold_view = None
        self.compare_drag = False
        if self.main_view.grab_current() == self.main_view:
            self.main_view.grab_release()
        self.last_fit = None
        self.preview_rgb = None
        self.preview_item = None
        self.zoom_target = 1.0
        self.pending_zoom = None
        self.current = result
        self.zoom = 1.0
        self.offset = (0.0, 0.0)
        self.preview_token += 1
        token = self.preview_token

        cache_key = self._preview_cache_key(result.path)
        cached = self.full_preview_cache.get(cache_key) if cache_key is not None else None
        if cached is not None:
            self.full_preview_cache.move_to_end(cache_key)
            image, rgb, info, focus, hist = cached
            self.preview_rgb = rgb
            self.focus_boxes, self.focus_note = focus
            self.photo_details = info + "\n\nAutofocus: " + self.focus_note
            self._update_photo_info()
            self.histogram_data = hist
            self._draw_histogram()
            self._set_large_preview(result, image)
            self._status("Scanning" if self.busy else "Ready")
            for item in self.results:
                self._style_card(item)
            self.root.after_idle(self._ensure_visible)
            self.root.after_idle(lambda r=result: self._prefetch_adjacent(r))
            return

        self.focus_boxes = []
        self.focus_note = "Loading recorded autofocus information…"
        self.photo_details = ""
        self.histogram_data = None
        self.histogram_message = "Loading histogram…"
        self._draw_histogram()
        self.selected_image = None
        self.main_view.delete("all")
        self.info_text.set("Decoding photo…")
        self._status("Scanning" if self.busy else "Ready")

        def load():
            if token != self.preview_token or self.closed:
                return
            try:
                pixels, source = full_image_for(result.path)
                image = Image.fromarray(pixels)
                rgb = pixels if (pixels.ndim == 3 and pixels.shape[2] == 3 and pixels.dtype == np.uint8) else np.asarray(image.convert("RGB"))
                if token != self.preview_token or self.closed:
                    return
                self.events.put(("inspection", (token, result, image)))
                meta = read_photo_metadata(result.path)
                info = self._image_info(result, image.size, source, meta=meta)
                focus = recorded_focus_boxes(result.path, image.size, meta=meta)
                if token != self.preview_token or self.closed:
                    return
                self.events.put(("preview", (token, result, image, info, focus, cache_key, rgb)))
                counts = self._compute_histogram_fast(rgb)
                self.events.put(("histogram", (token, counts, cache_key)))
            except Exception as error:
                self.events.put(("preview_error", (token, str(error))))

        self.preview_pool.submit(load)
        for item in self.results:
            self._style_card(item)
        self.root.after_idle(self._ensure_visible)
        self.root.after_idle(lambda r=result: self._prefetch_adjacent(r))

    def _image_info(self, result: ImageScore, image_size=None, image_source="Unavailable", meta=None) -> str:
        try:
            file_size = result.path.stat().st_size / (1024 * 1024)
        except OSError:
            file_size = 0
        dimensions = f"{image_size[0]} x {image_size[1]} pixels" if image_size else "Unavailable"
        metadata = format_metadata_text(meta) if meta is not None else self._metadata_text(result.path)
        return (
            f"Dimensions: {dimensions}\n"
            f"Image source: {image_source}\n"
            f"File size: {file_size:.1f} MB\n\n"
            f"{metadata}"
        )

    def _update_photo_info(self):
        result = self.current
        if result is None or not getattr(self, "photo_details", ""):
            return
        state = "Ranking in progress" if self.scan_indices is not None else (
            "Recommended" if not result.error and result.score >= self.cutoff else "Review")
        label = "Alignment" if self.mode == "stacking" else "Sharpness"
        self.info_text.set(f"{result.path.name}\n\nRecommendation: {state}\n"
                           f"{label} score (preview): {result.score_label}\n{self.photo_details}")

    def _metadata_text(self, path: Path) -> str:
        try:
            with path.open("rb") as image_file:
                tags = exifread.process_file(image_file, details=False, stop_tag="UNDEF")
        except (OSError, ValueError):
            return "Camera metadata unavailable"

        fields = (
            ("Image DateTime", "EXIF DateTimeOriginal"),
            ("Camera", "Image Model"),
            ("Lens", "EXIF LensModel"),
            ("Focal Length", "EXIF FocalLength"),
            ("Focus Mode", "MakerNote FocusMode"),
            ("Aperture", "EXIF FNumber"),
            ("Shutter Speed", "EXIF ExposureTime"),
            ("ISO", "EXIF ISOSpeedRatings"),
        )
        def readable(tag, value):
            text = str(value)
            try:
                values = value.values
                first = values[0] if isinstance(values, list) else values
                number = float(first.num) / first.den if hasattr(first, "num") else float(first)
                if tag == "EXIF FNumber":
                    return f"f/{number:g}"
                if tag == "EXIF FocalLength":
                    return f"{number:g} mm"
                if tag == "EXIF ExposureTime":
                    return f"1/{round(1/number)} s" if 0 < number < 1 else f"{number:g} s"
            except (AttributeError, ValueError, TypeError, ZeroDivisionError):
                pass
            if tag == "EXIF DateTimeOriginal" and len(text) >= 10:
                return text[:10].replace(":", "-") + text[10:]
            return text
        lines = [f"{label}: {readable(tag,tags[tag])}" for label, tag in fields if tag in tags]
        return "\n".join(lines) if lines else "Camera metadata unavailable"

    def _load_large_preview(self, result: ImageScore) -> None:
        try:
            pixels, source = full_image_for(result.path)
            image = Image.fromarray(pixels)
            self.events.put(("preview", (self.preview_token, result, image, self._image_info(result, image.size, source))))
        except Exception:
            self.events.put(("preview_error", (self.preview_token,"Preview unavailable")))

    def _set_large_preview(self, result: ImageScore, image: Image.Image) -> None:
        if self.current is None or self.current.path != result.path:
            return
        self.selected_image = image
        if getattr(self,"pending_zoom",None)==result.path:
            self.pending_zoom=None
            self._animate_zoom(2)
        self._fit_main_preview()
        self._sync_controls()

    def _fit_main_preview(self):
        if self.selected_image is None or self.current is None:
            return

        self._clamp_pan()
        w,h=max(1,self.main_view.winfo_width()),max(1,self.main_view.winfo_height())
        iw,ih=self.selected_image.size
        fit=min(max(1,w-20)/iw,max(1,h-20)/ih,1.0)
        if self.last_fit is not None and abs(fit-self.last_fit)>1e-8 and abs(self.zoom-1)>.005 and not self.zoom_job:
            ratio=self.last_fit/fit
            self.zoom*=ratio
            self.zoom_target=self.zoom
            if self.hold_view:
                saved=self.hold_view
                self.hold_view=(saved[0]*ratio,*saved[1:])
        self.last_fit=fit
        scale=fit*self.zoom
        self.zoom_text.set("Fit" if abs(self.zoom-1)<.005 else f"{scale*100:.0f}%")
        left=w/2+self.offset[0]-iw*scale/2
        top=h/2+self.offset[1]-ih*scale/2
        if self.preview_rgb is None:
            self.preview_rgb=np.asarray(self.selected_image.convert("RGB"))
        transform=np.array(((scale,0,left),(0,scale,top)),dtype=np.float64)
        pixels=cv2.warpAffine(self.preview_rgb,transform,(w,h),
            flags=cv2.INTER_LINEAR if self.zoom_job or self.pan_origin or self.hold_view or self.compare_drag else cv2.INTER_LANCZOS4,
            borderMode=cv2.BORDER_CONSTANT,borderValue=(18,18,18))
        if self.compare_image is not None:
            rw,rh=self.compare_image.size
            reference_scale=min(max(1,w-20)/rw,max(1,h-20)/rh,1.0)*self.zoom
            reference_transform=np.array(((reference_scale,0,w/2+self.offset[0]-rw*reference_scale/2),(0,reference_scale,h/2+self.offset[1]-rh*reference_scale/2)),dtype=np.float64)
            reference=cv2.warpAffine(np.asarray(self.compare_image.convert("RGB")),reference_transform,(w,h),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=(18,18,18))
            boundary=round(w*self.compare_split)
            pixels[:,:boundary]=reference[:,:boundary]
        if getattr(self,"show_peaking",None) and self.show_peaking.get():
            px0,py0=max(0,int(left)),max(0,int(top))
            px1,py1=min(w,int(left+iw*scale)),min(h,int(top+ih*scale))
            if px1-px0>4 and py1-py0>4:
                roi=pixels[py0:py1,px0:px1]
                gray=cv2.cvtColor(roi,cv2.COLOR_RGB2GRAY)
                gx=cv2.Sobel(gray,cv2.CV_16S,1,0,ksize=3)
                gy=cv2.Sobel(gray,cv2.CV_16S,0,1,ksize=3)
                mag=cv2.convertScaleAbs(gx)+cv2.convertScaleAbs(gy)
                roi[mag>135]=hex_to_rgb(getattr(self,"peaking_color","#e6b94c"))
        if getattr(self,"show_clipping",None) and self.show_clipping.get():
            px0,py0=max(0,int(left)),max(0,int(top))
            px1,py1=min(w,int(left+iw*scale)),min(h,int(top+ih*scale))
            if px1-px0>2 and py1-py0>2:
                roi=pixels[py0:py1,px0:px1]
                hi=(roi[:,:,0]>=250)&(roi[:,:,1]>=250)&(roi[:,:,2]>=250)
                lo=(roi[:,:,0]<=4)&(roi[:,:,1]<=4)&(roi[:,:,2]<=4)
                roi[hi]=(220,65,60)
                roi[lo]=(55,130,225)
        # Keep one stable, opaque canvas-sized image. Replace it before releasing
        # the previous PhotoImage, so Windows never sees an empty/partial frame.
        self.main_view.delete("empty-viewer")
        image=ImageTk.PhotoImage(Image.fromarray(pixels))
        item=getattr(self,"preview_item",None)
        if item is None or not self.main_view.type(item):
            item=self.main_view.create_image(0,0,image=image,anchor="nw",tags="photo")
            self.preview_item=item
        else:
            self.main_view.itemconfigure(item,image=image)
        self.selected_preview=image
        self.main_view.tag_lower(item)
        self._draw_focus_points(left,top,iw*scale,ih*scale)
        self.main_view.delete("photo-grid")
        if self.show_grid.get():
            gx0, gy0 = max(0.0, left), max(0.0, top)
            gx1, gy1 = min(float(w), left + iw * scale), min(float(h), top + ih * scale)
            if gx1 > gx0 and gy1 > gy0:
                cols = max(2, int(getattr(self, "grid_cols", 3)))
                rows = max(2, int(getattr(self, "grid_rows", 3)))
                gw = max(1, int(getattr(self, "grid_width", 1)))
                gcol = getattr(self, "grid_color", "#d4d4d4") or "#d4d4d4"
                for col_i in range(1, cols):
                    x = left + iw * scale * (col_i / cols)
                    if gx0 <= x <= gx1:
                        for color, width in (("#121212", gw + 2), (gcol, gw)):
                            self.main_view.create_line(x, gy0, x, gy1, fill=color, width=width, tags="photo-grid")
                for row_i in range(1, rows):
                    y = top + ih * scale * (row_i / rows)
                    if gy0 <= y <= gy1:
                        for color, width in (("#121212", gw + 2), (gcol, gw)):
                            self.main_view.create_line(gx0, y, gx1, y, fill=color, width=width, tags="photo-grid")
                for guide in getattr(self, "custom_guides", ()):
                    try:
                        cx = left + iw * scale * (float(guide.get("x", 50.0)) / 100.0)
                        cy = top + ih * scale * (float(guide.get("y", 50.0)) / 100.0)
                        angle = float(guide.get("angle", 0.0))
                    except (TypeError, ValueError):
                        continue
                    seg = clip_guide_line(cx, cy, angle, gx0, gy0, gx1, gy1)
                    if seg is not None:
                        guide_col = guide.get("color") or gcol
                        for color, width in (("#121212", gw + 2), (guide_col, gw)):
                            self.main_view.create_line(*seg, fill=color, width=width, tags="photo-grid")
        self.main_view.delete("compare-overlay")
        if self.compare_image is not None:
            boundary=round(w*self.compare_split)
            self.main_view.create_line(boundary,0,boundary,h,fill="#f2f2f2",width=2,tags="compare-overlay")
            self.main_view.create_text(14,14,anchor="nw",text="A · "+self.compare_name,fill="#f2f2f2",tags="compare-overlay")
            self.main_view.create_text(w-14,14,anchor="ne",text="B · "+self.current.path.name,fill="#f2f2f2",tags="compare-overlay")
            self.main_view.create_rectangle(boundary-10,h/2-16,boundary+10,h/2+16,fill="#222222",outline="#e5e5e5",tags="compare-overlay")

    def _draw_histogram(self):
        if not hasattr(self,"histogram"):return
        canvas=self.histogram
        canvas.delete("all")
        w=max(100,canvas.winfo_width());h=max(60,canvas.winfo_height())
        left,right,top,bottom=8,w-8,20,h-20
        if self.histogram_data is None:
            canvas.create_text(w/2,h/2,text=self.histogram_message,fill="#7f7f7f",font=("Segoe UI",9))
            return
        maximum=max(1,max(int(channel.max()) for channel in self.histogram_data))
        for fraction in (.25,.5,.75):
            y=bottom-(bottom-top)*fraction
            canvas.create_line(left,y,right,y,fill="#222222")
            x=left+(right-left)*fraction
            canvas.create_line(x,top,x,bottom,fill="#222222")
        for values,fill_color in zip(self.histogram_data,("#361a1a","#193221","#1a293d")):
            poly=[left,bottom]
            for value,count in enumerate(values):
                poly.extend((left+(right-left)*value/255,bottom-(bottom-top)*float(count)/maximum))
            poly.extend((right,bottom))
            canvas.create_polygon(*poly,fill=fill_color,outline="",stipple="gray50")
        for index,(values,color,label) in enumerate(zip(self.histogram_data,("#e06262","#58c47d","#5d99e8"),("R","G","B"))):
            points=[]
            for value,count in enumerate(values):
                points.extend((left+(right-left)*value/255,bottom-(bottom-top)*float(count)/maximum))
            canvas.create_line(*points,fill=color,width=1.4)
            canvas.create_text(left+index*26,9,text=label,anchor="w",fill=color,font=("Segoe UI",8,"bold"))
        sh_clip=any(int(ch[0])>10 for ch in self.histogram_data)
        hi_clip=any(int(ch[-1])>10 for ch in self.histogram_data)
        canvas.create_oval(right-16,6,right-10,12,fill="#4b89dc" if sh_clip else "#262626",outline="")
        canvas.create_oval(right-6,6,right,12,fill="#e05656" if hi_clip else "#262626",outline="")
        canvas.create_line(left,bottom,right,bottom,fill="#3e3e3e")
        canvas.create_text(left,h-8,text="Shadows",anchor="w",fill="#787878",font=("Segoe UI",8))
        canvas.create_text(right,h-8,text="Highlights",anchor="e",fill="#787878",font=("Segoe UI",8))

    def _toggle_peaking(self):
        self._fit_main_preview()

    def _toggle_clipping(self):
        self._fit_main_preview()

    def _show_preview_error(self) -> None:
        self.histogram_data=None
        self.histogram_message="Preview unavailable"
        self._draw_histogram()
        self.main_view.delete("all")
        self.main_view.create_text(
            self.main_view.winfo_width() // 2,
            self.main_view.winfo_height() // 2,
            text="Preview unavailable",
            fill="#d8dee9",
        )

    def _zoom_in(self, event):
        self._animate_zoom(self.zoom*1.35, (event.x,event.y))
        return "break"

    def _reset_zoom(self, event=None):
        self._set_magnifier_cursor()
        self.hold_view=None
        self.compare_drag=False
        if self.main_view.grab_current()==self.main_view:
            self.main_view.grab_release()
        if self.zoom_job:
            self.root.after_cancel(self.zoom_job)
            self.zoom_job = None
        self.zoom = 1.0
        self.zoom_target=1.0
        self.offset = (0.0,0.0)
        if event is not None:
            self._dismiss_hint()
        self._fit_main_preview()
        return "break"

    def _zoom_wheel(self,event):
        if not self.mouse_settings["wheel_zoom"]:return "break"
        target=self.zoom_target if self.zoom_job else self.zoom
        self._animate_zoom(target*(1.2 if event.delta>0 else 1/1.2),(event.x,event.y))
        return "break"

    def _draw_focus_points(self,left,top,width,height):
        self.main_view.delete("af-overlay")
        if not self.show_focus.get():
            return
        if not self.focus_boxes:
            self.main_view.create_text(14,14,anchor="nw",text=self.focus_note,fill="#d4a86a",font=("Segoe UI",10),width=max(100,self.main_view.winfo_width()-28),tags="af-overlay")
            return
        af_color = getattr(self, "af_color", "#e6b94c") or "#e6b94c"
        for x0,y0,x1,y1 in self.focus_boxes:
            rect=(left+x0*width,top+y0*height,left+x1*width,top+y1*height)
            if rect[2]<0 or rect[3]<0 or rect[0]>self.main_view.winfo_width() or rect[1]>self.main_view.winfo_height():
                continue
            self.main_view.create_rectangle(*rect,outline=af_color,width=max(2,round(self.display_scale*1.5)),tags="af-overlay")


