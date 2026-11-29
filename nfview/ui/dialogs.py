"""Ui Dialogs functionality for NFView."""
from __future__ import annotations
import base64
from datetime import datetime
import webbrowser
import io
import time
import json
import sys
from pathlib import Path
import tkinter as tk
from tkinter import colorchooser, filedialog, messagebox, ttk
from PIL import Image, ImageTk


from nfview.resources import APP_ICON_PNG, CACHE_FILENAME, CONFIG_FILENAME
from nfview.exporting import export_report
from nfview.platform import enable_dark_titlebar, write_launch_config

class DialogsMixin:
    def _prompt_custom_date_range(self) -> tuple[str, str] | None:
        days = []
        for r in self.results:
            ts = self._photo_timestamp(r.path)
            if ts > 0:
                try:
                    days.append(datetime.fromtimestamp(ts).strftime("%Y-%m-%d"))
                except (OSError, OverflowError, ValueError):
                    pass
        today = datetime.now().strftime("%Y-%m-%d")
        default_from = min(days) if days else today
        default_to = max(days) if days else today
        cur = getattr(self, "custom_date_range", None)
        if cur:
            default_from, default_to = cur

        dialog = tk.Toplevel(self.root)
        dialog.title("Custom date range")
        dialog.configure(bg="#1e1e1e")
        dialog.transient(self.root)
        dialog.resizable(False, False)
        enable_dark_titlebar(dialog)
        body = ttk.Frame(dialog, padding=18)
        body.pack(fill="both", expand=True)

        ttk.Label(body, text="Filter photos by capture date range", font=("Segoe UI", 10, "bold")).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 8))
        ttk.Label(body, text="From date (YYYY-MM-DD)").grid(row=1, column=0, sticky="w", padx=(0, 12), pady=5)
        from_var = tk.StringVar(value=default_from)
        from_entry = ttk.Entry(body, textvariable=from_var, width=16)
        from_entry.grid(row=1, column=1, sticky="ew", pady=5)

        ttk.Label(body, text="To date (YYYY-MM-DD)").grid(row=2, column=0, sticky="w", padx=(0, 12), pady=5)
        to_var = tk.StringVar(value=default_to)
        to_entry = ttk.Entry(body, textvariable=to_var, width=16)
        to_entry.grid(row=2, column=1, sticky="ew", pady=5)

        err_var = tk.StringVar()
        ttk.Label(body, textvariable=err_var, foreground="#eb9d99").grid(row=3, column=0, columnspan=2, sticky="w", pady=(4, 6))

        result: list[tuple[str, str] | None] = [None]

        def confirm():
            s0, s1 = from_var.get().strip(), to_var.get().strip()
            try:
                d0 = datetime.strptime(s0, "%Y-%m-%d").strftime("%Y-%m-%d")
                d1 = datetime.strptime(s1, "%Y-%m-%d").strftime("%Y-%m-%d")
            except ValueError:
                err_var.set("Enter valid dates formatted as YYYY-MM-DD.")
                return
            if d0 > d1:
                d0, d1 = d1, d0
            result[0] = (d0, d1)
            dialog.destroy()

        btns = ttk.Frame(body)
        btns.grid(row=4, column=0, columnspan=2, sticky="e", pady=(6, 0))
        ttk.Button(btns, text="Cancel", command=dialog.destroy).pack(side="left", padx=4)
        ttk.Button(btns, text="Apply", command=confirm, style="Primary.TButton").pack(side="left", padx=4)
        dialog.bind("<Return>", lambda e: confirm())
        dialog.bind("<Escape>", lambda e: dialog.destroy())
        dialog.grab_set()
        from_entry.focus_set()
        from_entry.selection_range(0, "end")
        dialog.wait_window()
        return result[0]

    def _prompt_custom_time_range(self) -> tuple[int, int] | None:
        cur = getattr(self, "custom_time_range", None)
        default_from = f"{cur[0] // 60:02d}:{cur[0] % 60:02d}" if cur else "08:00"
        default_to = f"{cur[1] // 60:02d}:{cur[1] % 60:02d}" if cur else "18:00"

        dialog = tk.Toplevel(self.root)
        dialog.title("Custom time range")
        dialog.configure(bg="#1e1e1e")
        dialog.transient(self.root)
        dialog.resizable(False, False)
        enable_dark_titlebar(dialog)
        body = ttk.Frame(dialog, padding=18)
        body.pack(fill="both", expand=True)

        ttk.Label(body, text="Filter photos by time of day", font=("Segoe UI", 10, "bold")).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 4))
        ttk.Label(body, text="Overnight ranges (e.g. 22:00 to 04:00) are supported.", foreground="#9a9a9a").grid(row=1, column=0, columnspan=2, sticky="w", pady=(0, 8))

        ttk.Label(body, text="From time (HH:MM)").grid(row=2, column=0, sticky="w", padx=(0, 12), pady=5)
        from_var = tk.StringVar(value=default_from)
        from_entry = ttk.Entry(body, textvariable=from_var, width=14)
        from_entry.grid(row=2, column=1, sticky="ew", pady=5)

        ttk.Label(body, text="To time (HH:MM)").grid(row=3, column=0, sticky="w", padx=(0, 12), pady=5)
        to_var = tk.StringVar(value=default_to)
        to_entry = ttk.Entry(body, textvariable=to_var, width=14)
        to_entry.grid(row=3, column=1, sticky="ew", pady=5)

        err_var = tk.StringVar()
        ttk.Label(body, textvariable=err_var, foreground="#eb9d99").grid(row=4, column=0, columnspan=2, sticky="w", pady=(4, 6))

        result: list[tuple[int, int] | None] = [None]

        def parse_hhmm(text: str) -> int:
            parts = text.strip().split(":")
            if len(parts) != 2:
                raise ValueError
            h, m = int(parts[0]), int(parts[1])
            if not (0 <= h <= 23 and 0 <= m <= 59):
                raise ValueError
            return h * 60 + m

        def confirm():
            try:
                m0 = parse_hhmm(from_var.get())
                m1 = parse_hhmm(to_var.get())
            except ValueError:
                err_var.set("Enter valid 24-hour times formatted as HH:MM (00:00–23:59).")
                return
            result[0] = (m0, m1)
            dialog.destroy()

        btns = ttk.Frame(body)
        btns.grid(row=5, column=0, columnspan=2, sticky="e", pady=(6, 0))
        ttk.Button(btns, text="Cancel", command=dialog.destroy).pack(side="left", padx=4)
        ttk.Button(btns, text="Apply", command=confirm, style="Primary.TButton").pack(side="left", padx=4)
        dialog.bind("<Return>", lambda e: confirm())
        dialog.bind("<Escape>", lambda e: dialog.destroy())
        dialog.grab_set()
        from_entry.focus_set()
        from_entry.selection_range(0, "end")
        dialog.wait_window()
        return result[0]

    def _mouse_preferences(self, initial_tab: str = "controls"):
        dialog=tk.Toplevel(self.root)
        dialog.title("Settings")
        dialog.configure(bg="#1e1e1e")
        dialog.transient(self.root)
        dialog.resizable(False,False)
        enable_dark_titlebar(dialog)

        tabs=ttk.Notebook(dialog,style="Guide.TNotebook")
        tabs.pack(fill="both",expand=True,padx=12,pady=(10,6))

        # ── Tab 1: Controls & Editor ─────────────────────────────────────────
        controls_tab=ttk.Frame(tabs,padding=16)
        tabs.add(controls_tab,text="Controls & Editor")
        values={}
        choices=(("Left-drag tool","left_tool",("zoom","pan")),
                 ("Right button","right_action",("Pan + click to fit","Pan only","Fit only")),
                 ("Double left-click","double_click",("Zoom in","Fit","No action")))
        for row,(label,key,options) in enumerate(choices):
            ttk.Label(controls_tab,text=label).grid(row=row,column=0,sticky="w",padx=(0,18),pady=7)
            values[key]=tk.StringVar(value=self.preview_tool.get() if key=="left_tool" else self.mouse_settings[key])
            ttk.Combobox(controls_tab,textvariable=values[key],values=options,state="readonly",width=24).grid(row=row,column=1,sticky="ew",pady=7)
        wheel=tk.BooleanVar(value=self.mouse_settings["wheel_zoom"])
        ttk.Checkbutton(controls_tab,text="Mouse wheel zooms toward the pointer",variable=wheel).grid(row=3,column=0,columnspan=2,sticky="w",pady=10)
        ttk.Label(controls_tab,text="Middle-drag always pans. Fit button and 0 always reset zoom.").grid(row=4,column=0,columnspan=2,sticky="w",pady=8)
        ttk.Separator(controls_tab).grid(row=5,column=0,columnspan=2,sticky="ew",pady=10)
        ttk.Label(controls_tab,text="Open photos with").grid(row=6,column=0,sticky="w")
        editor_value=tk.StringVar(value=self.editor_path)
        editor_field=ttk.Entry(controls_tab,textvariable=editor_value,width=38)
        editor_field.grid(row=6,column=1,sticky="ew",pady=5)
        editor_actions=ttk.Frame(controls_tab);editor_actions.grid(row=7,column=1,sticky="w")
        def choose_editor():
            chosen=filedialog.askopenfilename(title="Choose photo application",filetypes=[("Applications","*.exe"),("All files","*.*")],parent=dialog)
            if chosen:editor_value.set(chosen)
        ttk.Button(editor_actions,text="Choose app…",command=choose_editor).pack(side="left",padx=(0,4))
        ttk.Button(editor_actions,text="Default: Photoshop",command=lambda:editor_value.set("")).pack(side="left")
        ttk.Label(controls_tab,text="Leave blank for automatic Photoshop detection and association fallback.").grid(row=8,column=0,columnspan=2,sticky="w",pady=8)

        # ── Tab 2: Overlays & Grids ──────────────────────────────────────────
        overlays_tab=ttk.Frame(tabs,padding=16)
        tabs.add(overlays_tab,text="Overlays & Grids")

        af_color_var=tk.StringVar(value=getattr(self,"af_color","#e6b94c"))
        peaking_color_var=tk.StringVar(value=getattr(self,"peaking_color","#e6b94c"))
        grid_color_var=tk.StringVar(value=getattr(self,"grid_color","#d4d4d4"))
        grid_cols_var=tk.IntVar(value=int(getattr(self,"grid_cols",3)))
        grid_rows_var=tk.IntVar(value=int(getattr(self,"grid_rows",3)))
        grid_width_var=tk.IntVar(value=int(getattr(self,"grid_width",1)))

        def make_color_row(parent, row_idx, title, color_var, presets):
            ttk.Label(parent,text=title).grid(row=row_idx,column=0,sticky="w",padx=(0,12),pady=6)
            row_box=ttk.Frame(parent)
            row_box.grid(row=row_idx,column=1,sticky="w",pady=6)
            swatch=tk.Label(row_box,width=3,bg=color_var.get(),relief="solid",bd=1)
            swatch.pack(side="left",padx=(0,8))
            def apply_color(hex_code):
                color_var.set(hex_code)
                try:
                    swatch.configure(bg=hex_code)
                except tk.TclError:
                    pass
            for name,code in presets:
                b=tk.Button(row_box,text=name,bg="#2b2b2b",fg="#e5e5e5",activebackground="#3a3a3a",activeforeground="#ffffff",relief="flat",padx=7,pady=2,font=("Segoe UI",8),command=lambda c=code:apply_color(c))
                b.pack(side="left",padx=2)
            def pick():
                _,chosen=colorchooser.askcolor(color=color_var.get(),title=f"Choose {title.lower()}",parent=dialog)
                if chosen:
                    apply_color(chosen)
            ttk.Button(row_box,text="Choose…",command=pick).pack(side="left",padx=(6,0))
            return apply_color

        make_color_row(overlays_tab,0,"Focus point color",af_color_var,(("Amber","#e6b94c"),("Red","#ff3b30"),("Green","#30d158"),("Cyan","#38b6ff"),("White","#ffffff")))
        make_color_row(overlays_tab,1,"Focus peaking color",peaking_color_var,(("Amber","#e6b94c"),("Red","#ff3b30"),("Green","#30d158"),("Cyan","#38b6ff"),("Magenta","#ff4fd8")))
        set_grid_swatch=make_color_row(overlays_tab,2,"Grid line color",grid_color_var,(("Light","#d4d4d4"),("Cyan","#38b6ff"),("Amber","#e6b94c"),("Red","#ff3b30")))

        ttk.Label(overlays_tab,text="Grid size (Cols × Rows)").grid(row=3,column=0,sticky="w",padx=(0,12),pady=6)
        grid_size_box=ttk.Frame(overlays_tab)
        grid_size_box.grid(row=3,column=1,sticky="w",pady=6)
        ttk.Spinbox(grid_size_box,from_=2,to=20,textvariable=grid_cols_var,width=4).pack(side="left")
        ttk.Label(grid_size_box,text="×").pack(side="left",padx=5)
        ttk.Spinbox(grid_size_box,from_=2,to=20,textvariable=grid_rows_var,width=4).pack(side="left")
        ttk.Label(grid_size_box,text="Width").pack(side="left",padx=(14,4))
        ttk.Spinbox(grid_size_box,from_=1,to=4,textvariable=grid_width_var,width=3).pack(side="left")
        def reset_grid():
            grid_cols_var.set(3);grid_rows_var.set(3);grid_width_var.set(1)
            set_grid_swatch("#d4d4d4")
        ttk.Button(grid_size_box,text="Reset 3×3",command=reset_grid).pack(side="left",padx=(10,0))

        ttk.Separator(overlays_tab).grid(row=4,column=0,columnspan=2,sticky="ew",pady=10)
        ttk.Label(overlays_tab,text="Custom guide lines (X %, Y %, Angle °)",font=("Segoe UI",9,"bold")).grid(row=5,column=0,columnspan=2,sticky="w",pady=(0,6))

        guide_add_row=ttk.Frame(overlays_tab)
        guide_add_row.grid(row=6,column=0,columnspan=2,sticky="ew",pady=(0,6))
        guide_x_var=tk.StringVar(value="50")
        guide_y_var=tk.StringVar(value="50")
        guide_angle_var=tk.StringVar(value="45")
        guide_color_var=tk.StringVar(value="#38b6ff")
        ttk.Label(guide_add_row,text="X %").pack(side="left")
        ttk.Entry(guide_add_row,textvariable=guide_x_var,width=6).pack(side="left",padx=(4,10))
        ttk.Label(guide_add_row,text="Y %").pack(side="left")
        ttk.Entry(guide_add_row,textvariable=guide_y_var,width=6).pack(side="left",padx=(4,10))
        ttk.Label(guide_add_row,text="Angle °").pack(side="left")
        ttk.Entry(guide_add_row,textvariable=guide_angle_var,width=7).pack(side="left",padx=(4,10))
        guide_swatch=tk.Label(guide_add_row,width=3,bg=guide_color_var.get(),relief="solid",bd=1)
        guide_swatch.pack(side="left",padx=(0,4))
        def pick_guide_color():
            _,chosen=colorchooser.askcolor(color=guide_color_var.get(),title="Choose guide line color",parent=dialog)
            if chosen:
                guide_color_var.set(chosen)
                guide_swatch.configure(bg=chosen)
        ttk.Button(guide_add_row,text="Color…",command=pick_guide_color).pack(side="left",padx=(0,8))

        working_guides=[dict(g) for g in getattr(self,"custom_guides",[])]
        guides_modified=[False]

        guide_list_frame=ttk.Frame(overlays_tab)
        guide_list_frame.grid(row=7,column=0,columnspan=2,sticky="ew",pady=(2,6))
        guide_listbox=tk.Listbox(guide_list_frame,height=5,width=56,bg="#161616",fg="#e5e5e5",selectbackground="#2d5d8f",selectforeground="#ffffff",highlightthickness=1,highlightbackground="#333333",relief="flat",font=("Consolas",9))
        guide_listbox.pack(side="left",fill="both",expand=True)
        guide_err=tk.StringVar()

        def sync_guide_listbox():
            guide_listbox.delete(0,"end")
            for g in working_guides:
                guide_listbox.insert("end",f"X={g['x']:g}%   Y={g['y']:g}%   Angle={g['angle']:g}°   Color={g['color']}")

        def add_guide():
            try:
                gx=float(guide_x_var.get())
                gy=float(guide_y_var.get())
                ga=float(guide_angle_var.get())
            except ValueError:
                guide_err.set("Enter valid numbers for X %, Y %, and Angle °.")
                return
            if not (0 <= gx <= 100 and 0 <= gy <= 100):
                guide_err.set("X % and Y % must be between 0 and 100.")
                return
            if not (-180 <= ga <= 180):
                guide_err.set("Angle ° must be between -180 and 180.")
                return
            guide_err.set("")
            working_guides.append({"x":round(gx,2),"y":round(gy,2),"angle":round(ga,2),"color":guide_color_var.get()})
            guides_modified[0]=True
            sync_guide_listbox()

        def remove_selected_guide():
            sel=list(guide_listbox.curselection())
            if not sel:
                return
            for idx in reversed(sel):
                del working_guides[idx]
            guides_modified[0]=True
            sync_guide_listbox()

        def clear_guides():
            if working_guides:
                working_guides.clear()
                guides_modified[0]=True
                sync_guide_listbox()

        ttk.Button(guide_add_row,text="Add guide",command=add_guide,style="Primary.TButton").pack(side="left")
        guide_list_btns=ttk.Frame(guide_list_frame)
        guide_list_btns.pack(side="left",fill="y",padx=(8,0))
        ttk.Button(guide_list_btns,text="Remove selected",command=remove_selected_guide).pack(fill="x",pady=(0,4))
        ttk.Button(guide_list_btns,text="Clear all",command=clear_guides).pack(fill="x")
        ttk.Label(overlays_tab,textvariable=guide_err,foreground="#eb9d99").grid(row=8,column=0,columnspan=2,sticky="w")
        sync_guide_listbox()

        if initial_tab=="overlays":
            tabs.select(overlays_tab)

        actions=ttk.Frame(dialog,padding=(12,4,12,14))
        actions.pack(fill="x")
        def apply():
            chosen=editor_value.get().strip()
            if chosen and (not Path(chosen).is_file() or (sys.platform=="win32" and Path(chosen).suffix.lower()!=".exe")):
                tabs.select(controls_tab)
                messagebox.showerror("Choose an application","Choose an existing application (.exe), or leave blank to use Photoshop.",parent=dialog)
                return
            self.editor_path=chosen
            self.mouse_settings.update({key:value.get() for key,value in values.items()})
            self.mouse_settings["wheel_zoom"]=wheel.get()
            self.preview_tool.set(self.mouse_settings["left_tool"])
            self._set_preview_tool()

            self.af_color=af_color_var.get()
            self.peaking_color=peaking_color_var.get()
            self.grid_color=grid_color_var.get()
            try:
                self.grid_cols=max(2,min(20,int(grid_cols_var.get())))
            except (tk.TclError,ValueError):
                self.grid_cols=3
            try:
                self.grid_rows=max(2,min(20,int(grid_rows_var.get())))
            except (tk.TclError,ValueError):
                self.grid_rows=3
            try:
                self.grid_width=max(1,min(4,int(grid_width_var.get())))
            except (tk.TclError,ValueError):
                self.grid_width=1
            self.custom_guides=[dict(g) for g in working_guides]
            if guides_modified[0] and self.custom_guides and hasattr(self,"show_grid") and not self.show_grid.get():
                self.show_grid.set(True)

            self._sync_controls()
            self._fit_main_preview()
            self._save_settings()
            dialog.destroy()
        ttk.Button(actions,text="Save",command=apply,style="Primary.TButton").pack(side="right",padx=4)
        ttk.Button(actions,text="Cancel",command=dialog.destroy).pack(side="right",padx=4)
        dialog.bind("<Escape>",lambda e:dialog.destroy())
        dialog.grab_set()

    def _cache_age(self):
        try:
            hours = max(0,(time.time()-(self.source/CACHE_FILENAME).stat().st_mtime)/3600)
            self.cache_text.set(f"Cache: {hours:.1f}h old")
        except OSError:
            self.cache_text.set("No folder cache yet")

    def _save_settings(self):
        if hasattr(self, "details") and getattr(self, "details_visible", False) and str(self.details) in [str(p) for p in self.content.panes()]:
            actual = self.details.winfo_width()
            if actual > 100:
                self.details_width = round(actual / self.display_scale)
        if hasattr(self, "film_panel") and getattr(self, "filmstrip_visible", False) and self.view_var.get() != "grid" and str(self.film_panel) in [str(p) for p in self.content.panes()]:
            film_actual = self.film_panel.winfo_width()
            if film_actual > 120:
                self.filmstrip_width = max(210, min(720, round(film_actual / self.display_scale)))
        self.settings.update(
            editor_path=self.editor_path,
            show_grid=self.show_grid.get(),
            show_reference=self.show_reference.get(),
            mouse_controls=dict(self.mouse_settings,left_tool=self.preview_tool.get()),
            details_width=self.details_width,
            filmstrip_width=getattr(self,"filmstrip_width",222),
            last_folder=str(self.source),
            keep_percent=self.keep_percent,
            mode=self.mode,
            geometry=self.root.geometry(),
            filmstrip_visible=self.filmstrip_visible,
            sort_by=self.sort_by.get(),
            sort_order=self.sort_order.get(),
            af_color=getattr(self,"af_color","#e6b94c"),
            peaking_color=getattr(self,"peaking_color","#e6b94c"),
            grid_cols=int(getattr(self,"grid_cols",3)),
            grid_rows=int(getattr(self,"grid_rows",3)),
            grid_width=int(getattr(self,"grid_width",1)),
            grid_color=getattr(self,"grid_color","#d4d4d4"),
            custom_guides=list(getattr(self,"custom_guides",[])),
        )
        target = self.source/CONFIG_FILENAME
        folder_saved = True
        try:
            temporary = target.with_suffix(".tmp")
            temporary.write_text(json.dumps(self.settings,indent=2),encoding="utf-8")
            temporary.replace(target)
        except OSError:
            folder_saved = False
        # A small launch locator restores the last folder when no CLI folder is supplied.
        # Saved separately so a read-only photo folder or app folder never blocks it.
        app_saved = write_launch_config(CONFIG_FILENAME, self.settings, skip=target if folder_saved else None)
        if not folder_saved:
            self.cache_text.set("Settings not saved: folder is read-only" if app_saved else "Settings could not be saved")

    def _close(self):
        if self.busy and getattr(self,"operation",None) in ("copy","stack"):
            what = "copying photos" if self.operation=="copy" else "creating the stacked image"
            if not messagebox.askyesno("Still working",f"NFView is still {what}.\n\nClose anyway? The unfinished file will be discarded; files already completed are kept.",parent=self.root):
                return
        self._save_settings()
        self.closed = True
        self.cancel_event.set()
        # Tk retains timer scripts after destroying widgets; remove them first.
        for job in self.root.tk.splitlist(self.root.tk.call("after", "info")):
            self.root.after_cancel(job)
        self.thumb_pool.shutdown(wait=False,cancel_futures=True)
        self.preview_pool.shutdown(wait=False,cancel_futures=True)
        self.root.destroy()

    def _export(self):
        if self.busy or not self.results:
            messagebox.showinfo("Export report","Finish a scan before exporting a report.")
            return
        filename = filedialog.asksaveasfilename(title="Choose report name",initialdir=str(self.source),initialfile="culling-report.csv",defaultextension=".csv",filetypes=[("CSV report","*.csv")])
        if filename:
            try:
                path = Path(filename)
                reports = export_report(self.results,self.cutoff,path.with_suffix(""),self.mode,report_base=path.with_suffix(""))
                # export_report adds a descriptive suffix for copy destinations.
                messagebox.showinfo("Report saved", "\n".join(map(str,reports)))
            except OSError as error:
                messagebox.showerror("Could not save report",str(error))

    def _help(self,tab="Start here"):
        existing=getattr(self,"help_window",None)
        if existing is not None and existing.winfo_exists():
            existing.lift()
            self.help_tabs.select(self.help_pages[tab])
            return
        dialog=tk.Toplevel(self.root)
        self.help_window=dialog
        dialog.title("NFView — User guide")
        dialog.configure(bg="#1e1e1e")
        dialog.transient(self.root)
        enable_dark_titlebar(dialog)
        width=min(round(760*self.display_scale),dialog.winfo_screenwidth()-80)
        height=min(round(560*self.display_scale),dialog.winfo_screenheight()-100)
        dialog.geometry(f"{width}x{height}")
        dialog.minsize(min(width,600),min(height,420))
        header=ttk.Frame(dialog,padding=(20,16,20,10));header.pack(fill="x")
        ttk.Label(header,text="NFView",font=("Segoe UI",20,"bold")).pack(anchor="w")
        ttk.Label(header,text="Review quickly. Keep the photos that matter.",font=("Segoe UI",12)).pack(anchor="w",pady=(4,0))
        footer=ttk.Frame(dialog,padding=(16,4,16,12));footer.pack(side="bottom",fill="x")
        ttk.Button(footer,text="Close",command=dialog.destroy).pack(side="right")
        tabs=ttk.Notebook(dialog,style="Guide.TNotebook")
        tabs.pack(fill="both",expand=True,padx=16,pady=8)
        self.help_tabs=tabs;self.help_pages={}
        pages={
            "Start here": [
                ("1  Open a folder","File → Open folder, or Ctrl+O. Photos in subfolders are included."),
                ("2  Filter & sort","Use Keep sharpest to set the cutoff %, Show for collections (Recommended, Favourites, Rejected, Locked, Lists), Date/Time dropdowns (including Custom date/time ranges), and Sort (Score, Filename, Capture date / time, File modified)."),
                ("3  Export or locate originals","Copy photos creates a new folder containing recommended originals without touching the source folder. Use Show in Explorer (Ctrl+E) to highlight any selected photo directly in File Explorer."),
                ("Deleting a photo","Select a photo and press Delete. Confirm to move its original to the Recycle Bin. Unlock protected photos first.")],
            "Controls": [
                ("Zoom and pan","Choose Zoom or Pan in the viewport bar. Zoom: left-drag down to enlarge, up to reduce. Pan: left-drag to move an enlarged photo. Release keeps the view."),
                ("Mouse & view shortcuts","Wheel zooms toward the pointer. Double-click enlarges by 50%. Middle- or right-drag pans; right-click fits the photo. Switch between Loupe and Grid view with G."),
                ("Custom overlays & settings","Edit → Settings (or the ⚙ button next to Grid) lets you customize mouse behavior, external editor, AF box color, Focus Peaking color, Grid rows/columns/width, and custom X/Y angled guide lines."),
                ("Workspace panels","Drag the dividers between the filmstrip, viewer, and inspector to resize. Widening the filmstrip automatically flows cards into multiple columns. Use Hide strip / Inspector or View → Panels to toggle.")],
            "Shortcuts": [
                ("Browse & Filter","← / → / ↑ / ↓  Navigate photos     G  Loupe / Grid view\nCtrl+O  Open folder     S  Rescan     Ctrl+E  Show in Explorer\nF  Recommended filter     Esc  Deselect"),
                ("Inspect & Overlays","+ / −  Zoom in / out     0  Fit photo     C  Swipe compare\nA  Autofocus points     K  Focus peaking     J  Highlight/shadow clipping\nT  Grid & custom guides     ?  User guide"),
                ("Organise & Culling","P  Pick / unpick     X  Reject / unreject     L  Lock / unlock\nDelete  Move selected original to Recycle Bin (confirmation required)")],
            "Review tools": [
                ("Swipe compare","Select a photo and click Compare (C). It becomes reference A; browse a second photo B. Drag the centre divider to reveal either photo. Double-click the small reference preview to centre the divider; × hides the preview."),
                ("Favourites, rejects, locks and lists","Show filters Favourites, Rejected, Locked photos and custom lists. Lists manages memberships. Lock protects review status and list memberships; unlock before editing or deleting."),
                ("Understanding scores","A higher sharpness score means more fine contrast in the centre/subject region. Unchanged files reuse cached scores automatically. Tools → Ranking method offers Stacking suitability (ORB + RANSAC)."),
                ("Histogram, focus & custom guides","The RGB histogram shows shadow and highlight clipping indicators in its corners. Focus points, Focus peaking, Clipping, and custom angled guides are live inspection aids that do not alter sharpness scores.")],
            "About": [("NFView","A desktop photo-review and culling app for Nikon RAW and image folders. Analysis uses fast embedded previews; copying preserves originals. Deleting moves files to the Recycle Bin."),
                      ("GitHub","https://github.com/harrymings")]
        }
        for name,sections in pages.items():
            page=ttk.Frame(tabs,padding=12)
            tabs.add(page,text=name);self.help_pages[name]=page
            if name=="About":
                self.help_about_icon=ImageTk.PhotoImage(Image.open(io.BytesIO(base64.b64decode(APP_ICON_PNG))).resize((round(80*self.display_scale),round(80*self.display_scale)),Image.Resampling.LANCZOS))
                ttk.Label(page,image=self.help_about_icon).pack(anchor="w",pady=(0,8))
                ttk.Button(page,text="GitHub · harrymings ↗",command=lambda:webbrowser.open("https://github.com/harrymings")).pack(anchor="w",pady=(0,10))
            scroll=ttk.Scrollbar(page)
            scroll.pack(side="right",fill="y")
            text=tk.Text(page,wrap="word",bg="#1e1e1e",fg="#e7ecf4",font=("Segoe UI",11),relief="flat",highlightthickness=0,padx=6,pady=6,spacing1=3,spacing3=9,yscrollcommand=scroll.set,cursor="arrow")
            text.pack(fill="both",expand=True);scroll.configure(command=text.yview)
            text.tag_configure("heading",font=("Segoe UI",13,"bold"),foreground="#88c5ff",spacing1=12,spacing3=5)
            for heading,body in sections:
                text.insert("end",heading+"\n","heading")
                text.insert("end",body+"\n\n")
            text.configure(state="disabled")
        tabs.select(self.help_pages[tab])
        dialog.bind("<Escape>",lambda e:dialog.destroy())

    def _setup_drop(self):
        try:
            import tkinterdnd2
            from tkinterdnd2 import DND_FILES
            self.root.TkdndVersion = tkinterdnd2.TkinterDnD._require(self.root)
            self.root.drop_target_register(DND_FILES)
            self.root.dnd_bind("<<Drop>>", lambda e: self._open_folder(Path(self.root.tk.splitlist(e.data)[0])))
        except (ImportError, tk.TclError, RuntimeError):
            pass


