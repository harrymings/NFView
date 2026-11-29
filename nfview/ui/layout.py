"""Ui Layout functionality for NFView (Classic Darkroom 3-Pane PanedWindow)."""
from __future__ import annotations
from pathlib import Path
import tkinter as tk
from tkinter import messagebox, ttk


from nfview.resources import APP_NAME
from nfview.ui.widgets import DarkroomScrollbar, DarkroomSlider


class LayoutMixin:
    def _build_ui(self):
        self.root.configure(bg="#141414")
        self.root.option_add("*TCombobox*Listbox.background", "#252525")
        self.root.option_add("*TCombobox*Listbox.foreground", "#dcdcdc")
        self.root.option_add("*TCombobox*Listbox.selectBackground", "#2d5d8f")
        self.root.option_add("*TCombobox*Listbox.selectForeground", "#ffffff")

        style = ttk.Style(self.root)
        style.theme_use("clam")
        style.configure(".", background="#1e1e1e", foreground="#d8d8d8", font=("Segoe UI", 9))
        style.configure("TFrame", background="#1e1e1e")
        style.configure("Menu.TFrame", background="#222222")
        style.configure("Menu.TLabel", background="#222222", foreground="#8f8f8f")
        style.configure("Bar.TFrame", background="#272727")
        style.configure("Bar.TLabel", background="#272727", foreground="#a0a0a0")
        style.configure("Strip.TFrame", background="#1d1d1d")
        style.configure("Strip.TLabel", background="#1d1d1d", foreground="#dcdcdc")
        style.configure("Insp.TFrame", background="#232323")
        style.configure("Insp.TLabel", background="#232323", foreground="#8f8f8f")
        style.configure("Footer.TFrame", background="#1c1c1c")
        style.configure("Footer.TLabel", background="#1c1c1c", foreground="#9a9a9a")

        style.configure("Guide.TNotebook", background="#141414", borderwidth=0, tabmargins=(0, 6, 0, 0))
        style.configure("Guide.TNotebook.Tab", background="#262626", foreground="#d8d8d8", font=("Segoe UI", 10), padding=(12, 6))
        style.map("Guide.TNotebook.Tab", background=[("selected", "#2d5d8f"), ("active", "#363636")], foreground=[("selected", "#ffffff")])

        style.configure("TButton", padding=(7, 3), borderwidth=1, relief="flat", width=0, background="#2b2b2b", foreground="#dadada", bordercolor="#3b3b3b", lightcolor="#2b2b2b", darkcolor="#222222", focuscolor="#2d5d8f")
        style.map("TButton", background=[("active", "#363636"), ("disabled", "#202020")], foreground=[("disabled", "#686868")])
        style.configure("TCheckbutton", padding=(5, 3), background="#1e1e1e")
        style.map("TCheckbutton", background=[("active", "#323232")])
        style.configure("TRadiobutton", padding=(5, 3), background="#1e1e1e")
        style.map("TRadiobutton", background=[("active", "#323232")])
        style.configure("Toolbutton", padding=(7, 3), background="#262626", foreground="#b8b8b8", borderwidth=0, lightcolor="#262626", darkcolor="#262626", bordercolor="#262626", focuscolor="#2d5d8f")
        style.map("Toolbutton", background=[("selected", "#3c3c3c"), ("active", "#323232")], foreground=[("selected", "#ffffff")])
        style.configure("Peak.Toolbutton", padding=(7, 3), background="#262626", foreground="#b8b8b8", borderwidth=0, lightcolor="#262626", darkcolor="#262626", bordercolor="#262626", focuscolor="#2d5d8f")
        style.map("Peak.Toolbutton", background=[("selected", "#3b3220"), ("active", "#323232")], foreground=[("selected", "#ebd08d")])
        style.configure("Clip.Toolbutton", padding=(7, 3), background="#262626", foreground="#b8b8b8", borderwidth=0, lightcolor="#262626", darkcolor="#262626", bordercolor="#262626", focuscolor="#2d5d8f")
        style.map("Clip.Toolbutton", background=[("selected", "#3d2424"), ("active", "#323232")], foreground=[("selected", "#eb9d99")])

        style.configure("TEntry", fieldbackground="#1a1a1a", foreground="#e5e5e5", bordercolor="#3b3b3b", lightcolor="#272727", darkcolor="#1a1a1a", insertcolor="#ffffff", padding=(4, 2))
        style.configure("TCombobox", fieldbackground="#1c1c1c", background="#2b2b2b", foreground="#dadada", arrowcolor="#a8a8a8", bordercolor="#3b3b3b", lightcolor="#272727", darkcolor="#1c1c1c", focuscolor="#2d5d8f", padding=(4, 2))
        style.map("TCombobox", fieldbackground=[("readonly", "#1c1c1c")], foreground=[("readonly", "#dadada")], selectbackground=[("readonly", "#1c1c1c")], selectforeground=[("readonly", "#dadada")], arrowcolor=[("disabled", "#555555")])
        style.configure("Horizontal.TProgressbar", background="#2d5d8f", troughcolor="#141414", borderwidth=0, thickness=3)
        style.configure("Horizontal.TScale", background="#272727", troughcolor="#3b3b3b", sliderthickness=11, sliderlength=12)
        style.configure("TSpinbox", fieldbackground="#1c1c1c", background="#2b2b2b", foreground="#e5e5e5", arrowcolor="#a8a8a8", bordercolor="#3b3b3b", lightcolor="#272727", darkcolor="#1c1c1c", insertcolor="#ffffff", padding=(3, 2))

        style.configure("Primary.TButton", background="#2d5d8f", foreground="#ffffff", padding=(10, 3), font=("Segoe UI", 9, "bold"))
        style.map("Primary.TButton", background=[("active", "#356ba3"), ("disabled", "#213244")], foreground=[("disabled", "#73879c")])
        style.layout("AppMenu.TMenubutton", [("Menubutton.padding", {"sticky": "nswe", "children": [("Menubutton.label", {"sticky": "nswe"})]})])
        style.configure("AppMenu.TMenubutton", padding=(7, 2), background="#222222", foreground="#d4d4d4")
        style.map("AppMenu.TMenubutton", background=[("active", "#353535")], foreground=[("active", "#ffffff")])
        style.configure("Browser.TMenubutton", padding=(6, 3), borderwidth=0, background="#2b2b2b", foreground="#dadada")
        style.map("Browser.TMenubutton", background=[("active", "#363636")])
        style.configure("Browser.TButton", padding=(7, 3), borderwidth=0, background="#2b2b2b", foreground="#dadada")
        style.map("Browser.TButton", background=[("active", "#363636"), ("disabled", "#202020")], foreground=[("disabled", "#666666")])
        style.configure("PickActive.TButton", padding=(7, 3), borderwidth=0, background="#233829", foreground="#9de0b0")
        style.map("PickActive.TButton", background=[("active", "#2b4733")])
        style.configure("RejectActive.TButton", padding=(7, 3), borderwidth=0, background="#3d2424", foreground="#eb9d99")
        style.map("RejectActive.TButton", background=[("active", "#4d2c2c")])

        def button(parent, text, command, tip, primary=False, style_name=None):
            st = style_name or ("Primary.TButton" if primary else "TButton")
            widget = ttk.Button(parent, text=text, command=command, style=st)
            widget.pack(side="left", padx=2)
            self._tooltip(widget, tip)
            return widget

        # ── Row 1: Menu Strip + Always-Visible Export CTA (#222222) ──────────
        self.toolbar = ttk.Frame(self.root, style="Menu.TFrame", padding=(6, 3))
        self.toolbar.pack(fill="x")
        self.toolbar.columnconfigure(1, weight=1)
        self.menu_bar_host = ttk.Frame(self.toolbar, style="Menu.TFrame")
        self.menu_bar_host.grid(row=0, column=0, sticky="w")

        self.open_button = button(self.menu_bar_host, "Open folder…", self._choose_folder, "Choose a folder of photos (Ctrl+O)")
        self.scan_button = button(self.menu_bar_host, "Rescan", self._scan, "Check for new or changed photos (S)")
        self.cancel_button = button(self.menu_bar_host, "Cancel scan", self._cancel, "Stop scanning after current photo")
        for control in (self.open_button, self.scan_button, self.cancel_button):
            control.pack_forget()

        self.cache_text = tk.StringVar()
        self.thumbnail_progress = tk.StringVar()
        ttk.Label(self.toolbar, textvariable=self.thumbnail_progress, style="Menu.TLabel").grid(row=0, column=1, sticky="e", padx=10)

        top_actions = ttk.Frame(self.toolbar, style="Menu.TFrame")
        top_actions.grid(row=0, column=2, sticky="e")
        self.explorer_button = button(top_actions, "Show in Explorer", self._reveal_current, "Open File Explorer with this photo selected (Ctrl+E)", style_name="Browser.TButton")
        self.photoshop_button = button(top_actions, "Photoshop", self._open_current, lambda: "Open original in " + (Path(self.editor_path).stem if self.editor_path else "Photoshop"), style_name="Browser.TButton")
        self.copy_button = ttk.Button(top_actions, textvariable=self.copy_button_text, command=self._copy_ranked, style="Primary.TButton")
        self.copy_button.pack(side="left", padx=(4, 2))
        self._tooltip(self.copy_button, "Copy recommended originals into a new folder")

        tk.Frame(self.root, height=1, bg="#313131").pack(fill="x")

        # ── Row 2: Unified Culling & Inspection Toolbar (#272727) ────────────
        self.film_header = ttk.Frame(self.root, style="Bar.TFrame", padding=(8, 4))
        self.film_header.pack(fill="x")

        grp_screen = ttk.Frame(self.film_header, style="Bar.TFrame")
        self.keep_label = ttk.Label(grp_screen, text="Keep sharpest", style="Bar.TLabel")
        self.keep_label.pack(side="left", padx=(0, 6))
        self.keep_slider_var = tk.DoubleVar(value=float(self.keep_percent))
        def on_slider(val):
            v = max(5, min(100, round(float(val) / 5) * 5))
            self.keep_var.set(f"{v:g}")
            self.keep_slider_var.set(float(v))
            self._apply_keep()
        self.keep_slider = DarkroomSlider(grp_screen, from_=5, to=100, step=5, value=float(self.keep_percent), width=86, height=22, bg="#272727", command=on_slider)
        self.keep_slider.pack(side="left", padx=(0, 5))
        self._tooltip(self.keep_slider, "Drag to adjust top sharpness cutoff percentage")
        self.keep_var = tk.StringVar(value=f"{self.keep_percent:g}")
        self.keep_entry = ttk.Spinbox(grp_screen, from_=1, to=100, increment=5, textvariable=self.keep_var, width=4, command=self._apply_keep)
        self.keep_entry.pack(side="left", padx=(0, 2))
        self.keep_entry.bind("<Return>", lambda e: self._apply_keep())
        self.keep_entry.bind("<FocusOut>", lambda e: self._apply_keep())
        self._tooltip(self.keep_entry, "Percent of photos to recommend (Enter to apply)")
        ttk.Label(grp_screen, text="%", style="Bar.TLabel").pack(side="left", padx=(0, 6))
        self.summary_label = ttk.Label(grp_screen, textvariable=self.count_text, style="Bar.TLabel")
        self.summary_label.pack(side="left", padx=(0, 2))

        grp_filter = ttk.Frame(self.film_header, style="Bar.TFrame")
        tk.Frame(grp_filter, width=1, height=16, bg="#3c3c3c").pack(side="left", padx=(2, 6))
        ttk.Label(grp_filter, text="Show", style="Bar.TLabel").pack(side="left", padx=(0, 4))
        self.collection = tk.StringVar(value="All photos")
        def on_collection_change(_event=None):
            self.focused_only.set(self.collection.get() == "Recommended")
            self._refresh_grid()
        self.collection_picker = ttk.Combobox(grp_filter, textvariable=self.collection, state="readonly", width=12)
        self.collection_picker.pack(side="left", padx=2)
        self.collection_picker.bind("<<ComboboxSelected>>", on_collection_change)
        self._tooltip(self.collection_picker, "Show All, Recommended (F), Favourites, Rejected, Locked, or a custom list")
        self.list_button = ttk.Menubutton(grp_filter, text="Lists ▾", style="Browser.TMenubutton")
        self.list_button.pack(side="left", padx=2)
        self.list_menu = tk.Menu(self.list_button, tearoff=False, bg="#252525", fg="#dcdcdc", activebackground="#383838", activeforeground="white")
        self.list_button.configure(menu=self.list_menu)
        self._tooltip(self.list_button, "Create or manage custom lists")
        ttk.Label(grp_filter, text="Date", style="Bar.TLabel").pack(side="left", padx=(6, 3))
        self.date_filter = tk.StringVar(value="All dates")
        self.date_picker = ttk.Combobox(grp_filter, textvariable=self.date_filter, state="readonly", width=17)
        self.date_picker.pack(side="left", padx=2)
        self.date_picker.bind("<<ComboboxSelected>>", self._on_date_filter_selected)
        self._tooltip(self.date_picker, "Filter photos by capture date or custom range")
        ttk.Label(grp_filter, text="Time", style="Bar.TLabel").pack(side="left", padx=(4, 3))
        self.time_filter = tk.StringVar(value="Any time")
        self.time_picker = ttk.Combobox(grp_filter, textvariable=self.time_filter, state="readonly", width=16)
        self.time_picker.pack(side="left", padx=2)
        self.time_picker.bind("<<ComboboxSelected>>", self._on_time_filter_selected)
        self._tooltip(self.time_picker, "Filter photos by time of day, hour, or custom range")

        grp_sort = ttk.Frame(self.film_header, style="Bar.TFrame")
        tk.Frame(grp_sort, width=1, height=16, bg="#3c3c3c").pack(side="left", padx=(2, 6))
        ttk.Label(grp_sort, text="Sort", style="Bar.TLabel").pack(side="left", padx=(0, 4))
        choices = ("Score", "Filename", "Capture date / time", "File modified")
        saved_sort = self.settings.get("sort_by", "Score")
        self.sort_by = tk.StringVar(value=saved_sort if saved_sort in choices else "Score")
        self.sort_order = tk.StringVar(value=self.settings.get("sort_order", "Descending"))
        if self.sort_order.get() not in ("Ascending", "Descending"):
            self.sort_order.set("Descending")
        self.sort_picker = ttk.Combobox(grp_sort, textvariable=self.sort_by, values=choices, state="readonly", width=14)
        self.sort_picker.pack(side="left", padx=2)
        self.sort_picker.bind("<<ComboboxSelected>>", lambda e: self._change_sort())
        self._tooltip(self.sort_picker, "Sort photos by Score, Filename, Capture date, or Modified time")
        order_lbl = "↓ Desc" if self.sort_order.get() == "Descending" else "↑ Asc"
        self.order_button = button(grp_sort, order_lbl, self._toggle_sort_order, "Toggle Ascending / Descending order", style_name="Browser.TButton")
        self.sort_status = tk.StringVar()
        ttk.Label(grp_sort, textvariable=self.sort_status, style="Bar.TLabel").pack(side="left", padx=3)

        grp_overlay = ttk.Frame(self.film_header, style="Bar.TFrame")
        tk.Frame(grp_overlay, width=1, height=16, bg="#3c3c3c").pack(side="left", padx=(2, 6))
        self.show_grid = tk.BooleanVar(value=self.settings.get("show_grid", False))
        self.show_reference = tk.BooleanVar(value=self.settings.get("show_reference", True))
        af_btn = ttk.Checkbutton(grp_overlay, text="AF", variable=self.show_focus, style="Toolbutton", command=self._toggle_focus_points)
        af_btn.pack(side="left", padx=1)
        self._tooltip(af_btn, "Nikon recorded autofocus point/area overlay (A)")
        peak_btn = ttk.Checkbutton(grp_overlay, text="Peaking", variable=self.show_peaking, style="Peak.Toolbutton", command=self._toggle_peaking)
        peak_btn.pack(side="left", padx=1)
        self._tooltip(peak_btn, "Highlight sharp in-focus edges (K)")
        clip_btn = ttk.Checkbutton(grp_overlay, text="Clip", variable=self.show_clipping, style="Clip.Toolbutton", command=self._toggle_clipping)
        clip_btn.pack(side="left", padx=1)
        self._tooltip(clip_btn, "Highlight blown whites (red) and crushed blacks (blue) (J)")
        self.grid_button = ttk.Checkbutton(grp_overlay, text="Grid", variable=self.show_grid, style="Toolbutton", command=self._toggle_grid)
        self.grid_button.pack(side="left", padx=(1, 0))
        self._tooltip(self.grid_button, "Grid & custom guides overlay (T) — customize with ⚙")
        self.overlay_prefs_button = ttk.Button(grp_overlay, text="⚙", width=2, command=lambda: self._mouse_preferences("overlays"), style="Browser.TButton")
        self.overlay_prefs_button.pack(side="left", padx=(1, 3))
        self._tooltip(self.overlay_prefs_button, "Customize AF color, peaking color, grid size, and custom guides")
        self.compare_button = button(grp_overlay, "Compare", self._toggle_compare, "Pin shot A and swipe compare (C)", style_name="Browser.TButton")

        # Keep More menu for Tools dropdown
        self.more_button = ttk.Menubutton(grp_overlay, text="More ▾")
        self.more_menu = tk.Menu(self.more_button, tearoff=False, bg="#252525", fg="#dcdcdc", activebackground="#383838", activeforeground="white")
        self.more_button.configure(menu=self.more_menu)
        mode_menu = tk.Menu(self.more_menu, tearoff=False, bg="#252525", fg="#dcdcdc", activebackground="#383838", activeforeground="white")
        mode_menu.add_radiobutton(label="Focus sharpness", variable=self.mode_var, value="sharpness", command=self._change_mode)
        mode_menu.add_radiobutton(label="Stacking suitability", variable=self.mode_var, value="stacking", command=self._change_mode)
        self.more_menu.add_cascade(label="Ranking method", menu=mode_menu)
        self.more_menu.add_command(label="Create stacked image…", command=self._create_stack)
        self.more_menu.add_separator()
        self.more_menu.add_command(label="Export CSV / HTML report…", command=self._export)
        self.more_menu.add_command(label="Reanalyze every photo…", command=self._force_rescan)
        self.more_menu.add_command(label="Scan and cache information…", command=self._scan_info)
        self.more_menu.add_separator()
        self.more_menu.add_command(label="Help and shortcuts    ?", command=self._help)

        self._wrap_controls(self.film_header, [grp_screen, grp_filter, grp_sort, grp_overlay])

        tk.Frame(self.root, height=1, bg="#343434").pack(fill="x")

        # ── Row 3: Full-Width Slim Viewport Control Strip (#1d1d1d) ──────────
        preview_tools = ttk.Frame(self.root, style="Strip.TFrame", padding=(8, 3))
        preview_tools.pack(fill="x")
        self.preview_tools = preview_tools
        preview_tools.columnconfigure(0, weight=0)
        preview_tools.columnconfigure(1, weight=1)
        preview_tools.columnconfigure(2, weight=0)

        view_tools = ttk.Frame(preview_tools, style="Strip.TFrame")
        view_tools.grid(row=0, column=0, sticky="w")
        navigation = ttk.Frame(preview_tools, style="Strip.TFrame")
        navigation.grid(row=0, column=1)
        zoom_tools = ttk.Frame(preview_tools, style="Strip.TFrame")
        zoom_tools.grid(row=0, column=2, sticky="e")

        self.filmstrip_text = tk.StringVar(value="Hide strip" if self.filmstrip_visible else "Show strip")
        self.filmstrip_button = ttk.Button(view_tools, textvariable=self.filmstrip_text, command=self._toggle_filmstrip, style="Browser.TButton")
        self.filmstrip_button.pack(side="left", padx=(0, 6))
        self._tooltip(self.filmstrip_button, "Collapse or restore left thumbnail strip")

        seg_view = tk.Frame(view_tools, bg="#141414", highlightthickness=1, highlightbackground="#343434", padx=1, pady=1)
        seg_view.pack(side="left")
        for label, value in (("Loupe", "photo"), ("Grid", "grid")):
            choice = ttk.Radiobutton(seg_view, text=label, value=value, variable=self.view_var, style="Toolbutton", command=self._change_view)
            choice.pack(side="left", padx=1)
            self._tooltip(choice, "Switch between Loupe and Grid view (G)")

        self.previous_photo_button = button(navigation, "‹", lambda: self._navigate(-1), "Previous photo (←)", style_name="Browser.TButton")
        self.photo_title = tk.StringVar(value="Choose a photo")
        self.photo_label = ttk.Label(navigation, textvariable=self.photo_title, width=18, anchor="center", style="Strip.TLabel")
        self.photo_label.pack(side="left", padx=6)
        self._tooltip(self.photo_label, lambda: str(self.current.path) if self.current else "Select a thumbnail")
        self.next_photo_button = button(navigation, "›", lambda: self._navigate(1), "Next photo (→)", style_name="Browser.TButton")

        self.preview_tool = tk.StringVar(value=self.mouse_settings.get("left_tool", "zoom"))
        self.preview_tool_buttons = []
        seg_tool = tk.Frame(zoom_tools, bg="#141414", highlightthickness=1, highlightbackground="#343434", padx=1, pady=1)
        seg_tool.pack(side="left", padx=(0, 4))
        for label, value, tip in (("Zoom", "zoom", "Left-drag zooms"), ("Pan", "pan", "Left-drag pans")):
            tool = ttk.Radiobutton(seg_tool, text=label, variable=self.preview_tool, value=value, style="Toolbutton", command=self._set_preview_tool)
            tool.pack(side="left", padx=1)
            self._tooltip(tool, tip)
            self.preview_tool_buttons.append(tool)
        self.zoom_out_button = button(zoom_tools, "−", lambda: self._animate_zoom(self.zoom / 1.25), "Zoom out (−)", style_name="Browser.TButton")
        self.zoom_text = tk.StringVar(value="Fit")
        self.fit_button = ttk.Button(zoom_tools, textvariable=self.zoom_text, command=self._reset_zoom, width=5, style="Browser.TButton")
        self.fit_button.pack(side="left", padx=1)
        self._tooltip(self.fit_button, "Click to fit (0)")
        self.zoom_in_button = button(zoom_tools, "+", lambda: self._animate_zoom(self.zoom * 1.25), "Zoom in (+)", style_name="Browser.TButton")
        self.details_button = button(zoom_tools, "Inspector", self._toggle_details, "Show or hide right inspector", style_name="Browser.TButton")
        self.viewer_tool_groups = (view_tools, navigation, zoom_tools)

        tk.Frame(self.root, height=1, bg="#313131").pack(fill="x")

        self.hint = None

        # ── Slim 24px Status Bar (#1c1c1c) pinned at bottom before content ───
        footer = ttk.Frame(self.root, style="Footer.TFrame", padding=(10, 3))
        footer.pack(side="bottom", fill="x")
        tk.Frame(self.root, height=1, bg="#313131").pack(side="bottom", fill="x")
        self.status_label = ttk.Label(footer, textvariable=self.status, width=32, anchor="w", style="Footer.TLabel")
        self.status_label.pack(side="left", fill="x", expand=True)
        self._tooltip(self.status_label, lambda: str(self.source))
        tk.Label(footer, text="P Pick · X Reject · A AF · K Peak · T Grid · Ctrl+E Explorer", bg="#1c1c1c", fg="#646464", font=("Segoe UI", 8)).pack(side="left", padx=10)
        self.page_text = tk.StringVar()
        ttk.Label(footer, textvariable=self.page_text, style="Footer.TLabel").pack(side="right", padx=4)

        # ── 3-Pane Classic Darkroom PanedWindow ──────────────────────────────
        scale = self.display_scale
        content = tk.PanedWindow(
            self.root,
            orient="horizontal",
            bg="#2e2e2e",
            sashwidth=5,
            sashrelief="flat",
            bd=0,
            opaqueresize=True,
        )
        content.pack(fill="both", expand=True)
        content.bind("<Configure>", lambda e: self._on_content_resize(), add="+")
        content.bind("<ButtonRelease-1>", self._record_sash_widths, add="+")
        self.content = content

        # Pane 1: Left Thumbnail Rail (#191919) with minimum 42px draggable scrollbar
        film = tk.Frame(content, bg="#191919")
        self.film_panel = film
        self.film_canvas = tk.Canvas(film, bg="#191919", width=round(208 * scale), highlightthickness=0)
        self.film_canvas.pack(side="left", fill="both", expand=True)
        film_scroll = DarkroomScrollbar(film, command=self.film_canvas.yview, width=round(13 * scale), min_thumb=round(42 * scale), bg="#191919")
        self.film_scroll = film_scroll
        film_scroll.pack(side="right", fill="y")
        self._tooltip(film_scroll, "Drag to scroll thumbnails quickly")
        self.film_canvas.configure(yscrollcommand=self._film_xscroll)
        self.film_canvas.tag_bind("thumbnail", "<Button-1>", self._thumbnail_click)
        self.film_canvas.tag_bind("thumbnail", "<Double-Button-1>", lambda event: self._thumbnail_click(event, enlarge=True))
        self._bind_filmstrip_scroll(self.film_canvas)
        self.film_canvas.bind("<Configure>", lambda e: self._schedule_arrange())

        # Pane 2: Center Matte Viewport (#121212)
        viewer_pane = tk.Frame(content, bg="#121212")
        self.viewer_pane = viewer_pane
        self.main_view = tk.Canvas(viewer_pane, bg="#121212", highlightthickness=0, cursor="crosshair")
        self.main_view.pack(fill="both", expand=True)
        self._set_magnifier_cursor()
        self.main_view.bind("<Configure>", lambda e: self._fit_main_preview())
        self.main_view.bind("<Button-1>", self._hold_zoom_start)
        self.main_view.bind("<B1-Motion>", self._hold_zoom_move)
        self.main_view.bind("<Button-2>", self._pan_start)
        self.main_view.bind("<B2-Motion>", self._pan_move)
        self.main_view.bind("<ButtonRelease-1>", self._hold_zoom_end)
        self.main_view.bind("<ButtonRelease-2>", self._pan_end)
        self.main_view.bind("<Double-Button-1>", self._double_zoom)
        self.main_view.bind("<Button-3>", self._right_start)
        self.main_view.bind("<B3-Motion>", self._right_move)
        self.main_view.bind("<ButtonRelease-3>", self._right_end)
        self.main_view.bind("<MouseWheel>", self._zoom_wheel)
        self._tooltip(self.main_view, "Left-drag down to zoom in, up to zoom out; double-click to zoom in; middle/right-drag to pan; right-click to fit (0)")

        self.reference_panel = ttk.Frame(self.main_view, padding=4, relief="solid", borderwidth=1)
        ref_header = ttk.Frame(self.reference_panel); ref_header.pack(fill="x")
        self.reference_caption = ttk.Label(ref_header, text="Reference A", width=18)
        self.reference_caption.pack(side="left")
        hide_ref = ttk.Button(ref_header, text="×", width=2, command=self._hide_reference)
        hide_ref.pack(side="right")
        self.reference_preview = ttk.Label(self.reference_panel, anchor="center", cursor="hand2")
        self.reference_preview.pack()
        self.reference_preview.bind("<Double-Button-1>", self._center_compare)
        self.reference_thumbnail_source = None

        # Pane 3: Right Inspector (#232323) — draggable via PanedWindow sash, unclipped
        self.details = tk.Frame(content, bg="#232323", padx=10, pady=8)
        cull_row = tk.Frame(self.details, bg="#232323")
        cull_row.pack(fill="x", pady=(0, 8))
        self.favourite_button = ttk.Button(cull_row, text="✓ Pick", command=self._toggle_favourite, style="Browser.TButton")
        self.favourite_button.pack(side="left", fill="x", expand=True, padx=(0, 2))
        self._tooltip(self.favourite_button, "Pick / keep photo (P)")
        self.reject_button = ttk.Button(cull_row, text="✕ Reject", command=self._toggle_reject, style="Browser.TButton")
        self.reject_button.pack(side="left", fill="x", expand=True, padx=2)
        self._tooltip(self.reject_button, "Reject photo (X)")
        self.lock_button = ttk.Button(cull_row, text="Lock", command=self._toggle_lock, style="Browser.TButton")
        self.lock_button.pack(side="left", fill="x", expand=True, padx=(2, 0))
        self._tooltip(self.lock_button, "Protect choices (L)")

        ttk.Label(self.details, text="RGB HISTOGRAM", font=("Segoe UI", 8, "bold"), style="Insp.TLabel").pack(anchor="w", pady=(0, 4))
        self.histogram = tk.Canvas(self.details, height=round(94 * scale), bg="#111111", highlightthickness=1, highlightbackground="#333333")
        self.histogram.pack(fill="x", pady=(0, 8))
        self.histogram.bind("<Configure>", lambda e: self._draw_histogram())
        self._draw_histogram()

        ttk.Label(self.details, text="DETAILS & METADATA", font=("Segoe UI", 8, "bold"), style="Insp.TLabel").pack(anchor="w", pady=(0, 4))
        info_box = tk.Frame(self.details, bg="#232323")
        info_box.pack(fill="both", expand=True)
        self.info_text = tk.StringVar(value="Select a photo to see its camera settings.")
        self.info_view = tk.Text(info_box, wrap="word", width=22, bg="#232323", fg="#dcdcdc", font=("Segoe UI", 9), relief="flat", padx=2, pady=2, highlightthickness=0, state="disabled", cursor="arrow")
        info_scroll = DarkroomScrollbar(info_box, command=self.info_view.yview, width=round(11 * scale), min_thumb=round(32 * scale), bg="#232323")
        info_scroll.pack(side="right", fill="y")
        self.info_view.pack(side="left", fill="both", expand=True)
        self.info_view.configure(yscrollcommand=info_scroll.set)
        self.info_text.trace_add("write", lambda *args: self._update_info_view())
        self._update_info_view()

        self._sync_panes()
        self.root.after_idle(self._on_content_resize)

        self._refresh_grid()
        for key, action in {
            "<Left>": lambda: self._navigate(-1),
            "<Right>": lambda: self._navigate(1),
            "<Up>": lambda: self._navigate(-max(1, getattr(self, "browser_columns", 1))),
            "<Down>": lambda: self._navigate(max(1, getattr(self, "browser_columns", 1))),
            "<plus>": lambda: self._animate_zoom(self.zoom * 1.25),
            "<equal>": lambda: self._animate_zoom(self.zoom * 1.25),
            "<minus>": lambda: self._animate_zoom(self.zoom / 1.25),
            "<Key-0>": self._reset_zoom,
            "<Key-f>": self._toggle_filter, "<Key-F>": self._toggle_filter,
            "<Key-s>": self._scan, "<Key-S>": self._scan,
            "<Control-o>": self._choose_folder,
            "<Control-e>": self._reveal_current,
            "<Control-E>": self._reveal_current,
            "<Escape>": self._deselect,
            "<question>": self._help,
        }.items():
            self.root.bind(key, lambda e, fn=action: self._shortcut(e, fn))

        def toggle_view_shortcut():
            self.view_var.set("grid" if self.view_var.get() == "photo" else "photo")
            self._change_view()

        def toggle_var_shortcut(var, fn):
            var.set(not var.get())
            fn()

        for key, action in (
            ("<Key-p>", self._toggle_favourite), ("<Key-P>", self._toggle_favourite),
            ("<Key-x>", self._toggle_reject), ("<Key-X>", self._toggle_reject),
            ("<Key-l>", self._toggle_lock), ("<Key-L>", self._toggle_lock),
            ("<Key-c>", self._toggle_compare), ("<Key-C>", self._toggle_compare),
            ("<Key-g>", toggle_view_shortcut), ("<Key-G>", toggle_view_shortcut),
            ("<Key-a>", lambda: toggle_var_shortcut(self.show_focus, self._toggle_focus_points)),
            ("<Key-A>", lambda: toggle_var_shortcut(self.show_focus, self._toggle_focus_points)),
            ("<Key-k>", lambda: toggle_var_shortcut(self.show_peaking, self._toggle_peaking)),
            ("<Key-K>", lambda: toggle_var_shortcut(self.show_peaking, self._toggle_peaking)),
            ("<Key-j>", lambda: toggle_var_shortcut(self.show_clipping, self._toggle_clipping)),
            ("<Key-J>", lambda: toggle_var_shortcut(self.show_clipping, self._toggle_clipping)),
            ("<Key-t>", lambda: toggle_var_shortcut(self.show_grid, self._toggle_grid)),
            ("<Key-T>", lambda: toggle_var_shortcut(self.show_grid, self._toggle_grid)),
        ):
            self.root.bind(key, lambda e, fn=action: self._shortcut(e, fn))
        self.root.bind("<Delete>", lambda e: self._shortcut(e, self._delete_photo))

        self._build_menu_bar()
        self._update_collections()
        self._update_date_filters()
        self.root.protocol("WM_DELETE_WINDOW", self._close)
        self.root.report_callback_exception = lambda kind, error, tb: messagebox.showerror(APP_NAME, "That action could not finish.\n\n" + str(error), parent=self.root)
        self._cache_age()
        self._sync_controls()

    def _build_menu_bar(self):
        bar = self.menu_bar_host

        def menu(title, existing=None):
            control = ttk.Menubutton(bar, text=title, style="AppMenu.TMenubutton", width=0)
            control.pack(side="left", padx=(0, 2))
            value = existing or tk.Menu(control, tearoff=False, bg="#252525", fg="#dcdcdc", activebackground="#383838", activeforeground="white")
            value.configure(font=("Segoe UI", 9))
            control.configure(menu=value)
            self._tooltip(control, title + " menu (Alt+" + title[0] + ")")
            self.root.bind("<Alt-" + title[0].lower() + ">", lambda event, control=control, value=value: value.tk_popup(control.winfo_rootx(), control.winfo_rooty() + control.winfo_height()))
            return value

        file = menu("File")
        self.file_menu = file
        for label, command, shortcut in (("Open folder…", self._choose_folder, "Ctrl+O"), ("Rescan", self._scan, "S"), ("Cancel scan", self._cancel, ""), ("Copy recommended photos…", self._copy_ranked, ""), ("Open in editor", self._open_current, ""), ("Show in Explorer", self._reveal_current, "Ctrl+E"), ("Export report…", self._export, "")):
            file.add_command(label=label, command=command, accelerator=shortcut)
        file.add_separator()
        file.add_command(label="Exit", command=self._close)

        edit = menu("Edit")
        edit.add_command(label="Pick / unpick photo", command=self._toggle_favourite, accelerator="P")
        edit.add_command(label="Reject / unreject photo", command=self._toggle_reject, accelerator="X")
        edit.add_command(label="Lock / unlock review choices", command=self._toggle_lock, accelerator="L")
        edit.add_command(label="Create photo list…", command=self._create_list)
        edit.add_cascade(label="Lists", menu=self.list_menu)
        edit.add_command(label="Delete selected photo…", command=self._delete_photo, accelerator="Delete")
        edit.add_separator()
        edit.add_command(label="Settings…", command=self._mouse_preferences)

        def view_mode(value):
            self.view_var.set(value)
            self._change_view()

        view = menu("View")
        view.add_radiobutton(label="Loupe", variable=self.view_var, value="photo", command=lambda: view_mode("photo"))
        view.add_radiobutton(label="Grid", variable=self.view_var, value="grid", command=lambda: view_mode("grid"))
        view.add_separator()

        def submenu(label):
            child = tk.Menu(view, tearoff=False, bg="#252525", fg="#dcdcdc", activebackground="#383838", activeforeground="white", font=("Segoe UI", 9))
            view.add_cascade(label=label, menu=child)
            return child

        filters = submenu("Photo filters")
        filters.add_command(label="All photos", command=self._show_all_photos)
        filters.add_command(label="Toggle recommended", command=self._toggle_filter, accelerator="F")
        zoom = submenu("Zoom")
        zoom.add_command(label="Fit photo", command=self._reset_zoom, accelerator="0")
        zoom.add_command(label="100% (actual pixels)", command=lambda: self._animate_zoom(1 / self._preview_fit_scale()))
        zoom.add_command(label="50%", command=lambda: self._animate_zoom(.5 / self._preview_fit_scale()))
        zoom.add_command(label="Zoom in", command=lambda: self._animate_zoom(self.zoom * 1.25), accelerator="+")
        zoom.add_command(label="Zoom out", command=lambda: self._animate_zoom(self.zoom / 1.25), accelerator="−")
        overlays = submenu("Overlays")
        overlays.add_checkbutton(label="Recorded focus points", variable=self.show_focus, command=self._toggle_focus_points, accelerator="A")
        overlays.add_checkbutton(label="Focus peaking", variable=self.show_peaking, command=self._toggle_peaking, accelerator="K")
        overlays.add_checkbutton(label="Highlight / shadow clipping", variable=self.show_clipping, command=self._toggle_clipping, accelerator="J")
        overlays.add_checkbutton(label="Grid & custom guides", variable=self.show_grid, command=self._toggle_grid, accelerator="T")
        overlays.add_separator()
        overlays.add_command(label="Customize overlays & grids…", command=lambda: self._mouse_preferences("overlays"))
        panels = submenu("Panels")
        panels.add_command(label="Show / hide thumbnail strip", command=self._toggle_filmstrip)
        panels.add_command(label="Show / hide inspector", command=self._toggle_details)
        panels.add_checkbutton(label="Reference preview", variable=self.show_reference, command=self._reference_visibility)
        view.add_separator()
        view.add_command(label="Swipe compare / end compare", command=self._toggle_compare, accelerator="C")

        menu("Tools", self.more_menu)
        help_menu = menu("Help")
        help_menu.add_command(label="User guide", command=self._help, accelerator="?")
        help_menu.add_command(label="About NFView", command=lambda: self._help("About"))
