"""
OmniCapture Classic — New Preview Engine (Tkinter Canvas)
Pure Canvas implementation with zero foreign HWND embedding.
Supports Fit, Fill, 100%, Zoom (10-800%), Pan, Rotation, Flip, F11 Fullscreen,
Dev Telemetry Readout, and High-Performance Visible Region Cropping.
"""

import tkinter as tk
from typing import Tuple, Dict, Any, Optional, Callable
import time
from PIL import Image, ImageTk

from gui.preview_geometry import (
    fit_rect,
    compute_zoom_around_cursor,
    get_visible_source_crop,
    get_rotated_dimensions
)


class PreviewCanvasEngine(tk.Frame):
    """
    High-performance, pure Tkinter canvas video preview engine.
    Completely replaces old embedded HWND approach.
    """

    ZOOM_PRESETS = [0.10, 0.25, 0.33, 0.50, 0.67, 0.75, 1.00, 1.25, 1.50, 2.00, 3.00, 4.00, 6.00, 8.00]

    def __init__(
        self,
        parent,
        on_snapshot: Optional[Callable[[], None]] = None,
        on_open_phone_window: Optional[Callable[[], None]] = None,
        tokens: Optional[Dict[str, str]] = None,
        **kwargs
    ):
        super().__init__(parent, bg="#181818", **kwargs)

        self.tokens = tokens or {
            "bg": "#202020",
            "sf": "#2B2B2B",
            "hv": "#353535",
            "bd": "#3D3D3D",
            "tx": "#F2F2F2",
            "mu": "#A6A6A6",
            "ac": "#2563EB",
            "lk": "#60A5FA",
            "gn": "#22C55E",
            "rd": "#DC2626",
            "sl": "#3A3A3A",
        }

        self.on_snapshot = on_snapshot
        self.on_open_phone_window = on_open_phone_window

        # Engine State
        self._mode: str = "fit"          # "fit", "fill", "100", "zoom"
        self._zoom: float = 1.0          # 1.0 = 100% native source pixels
        self._pan: Tuple[int, int] = (0, 0)
        self._rotation: int = 0          # 0, 90, 180, 270 degrees
        self._flip_h: bool = False
        self._flip_v: bool = False

        # Source State
        self._current_source_name: str = "Test Source"
        self._raw_source_frame: Optional[Image.Image] = None
        self._source_size: Tuple[int, int] = (1920, 1080)
        self._source_fps_measured: float = 0.0
        self._frame_count: int = 0
        self._last_fps_calc_time: float = time.time()
        self._fps_counter_internal: int = 0

        # Transform memory per source name
        self._source_transforms: Dict[str, Dict[str, Any]] = {}

        # Interaction & Dragging state
        self._is_dragging: bool = False
        self._drag_start_x: int = 0
        self._drag_start_y: int = 0
        self._drag_orig_pan: Tuple[int, int] = (0, 0)

        # Performance cache
        self._cached_rendered_photo: Optional[ImageTk.PhotoImage] = None
        self._cached_draw_key: Optional[Tuple] = None
        self._cached_geom: Optional[Dict[str, Any]] = None

        # Fullscreen state
        self._is_fullscreen: bool = False
        self._pre_fullscreen_geometry: Optional[str] = None

        # Build UI layout: Top Toolbar Strip + Canvas Area
        self._build_top_toolbar()
        self._build_canvas()
        self._build_keybindings()

    # -------------------------------------------------------------------------
    # UI Layout Construction
    # -------------------------------------------------------------------------

    def _build_top_toolbar(self):
        """Top toolbar strip (36px high) OUTSIDE the video rectangle."""
        self.toolbar = tk.Frame(self, bg="#181818", height=36)
        self.toolbar.pack(fill="x", side="top")
        self.toolbar.pack_propagate(False)

        # Left: Live dot, Source Name, Resolution & FPS chip
        self.left_box = tk.Frame(self.toolbar, bg="#181818")
        self.left_box.pack(side="left", padx=(10, 6), fill="y")

        self.dot_lbl = tk.Label(self.left_box, text="●", font=("Segoe UI", 10), fg=self.tokens["gn"], bg="#181818")
        self.dot_lbl.pack(side="left", padx=(0, 4))

        self.source_lbl = tk.Label(self.left_box, text=self._current_source_name, font=("Segoe UI", 9, "bold"), fg=self.tokens["tx"], bg="#181818")
        self.source_lbl.pack(side="left", padx=(0, 6))

        self.chip_lbl = tk.Label(
            self.left_box,
            text="1920x1080 · 0 fps",
            font=("Cascadia Mono", 9),
            fg=self.tokens["mu"],
            bg="#252525",
            padx=6,
            pady=1
        )
        self.chip_lbl.pack(side="left", padx=(0, 10))

        # Center/Dev: Geometry Telemetry Readout
        self.dev_readout_lbl = tk.Label(
            self.toolbar,
            text="Stage: -- | Scale: -- | Rot: 0° | Mode: Fit",
            font=("Cascadia Mono", 8),
            fg="#7E8590",
            bg="#181818"
        )
        self.dev_readout_lbl.pack(side="left", padx=4)

        # Right: Action Buttons and Controls (packed right to left)
        self.right_box = tk.Frame(self.toolbar, bg="#181818")
        self.right_box.pack(side="right", padx=(6, 10), fill="y")

        # Fullscreen Button
        self.btn_fs = tk.Button(
            self.right_box,
            text="⛶",
            font=("Segoe UI", 10),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=self.toggle_fullscreen
        )
        self.btn_fs.pack(side="right", padx=2, pady=3)

        # Open Phone Window (Decoupled scrcpy interactive window)
        if self.on_open_phone_window:
            self.btn_phone_win = tk.Button(
                self.right_box,
                text="📱 Phone window",
                font=("Segoe UI", 9),
                fg=self.tokens["tx"],
                bg=self.tokens["sf"],
                activebackground=self.tokens["hv"],
                activeforeground="#FFFFFF",
                relief="flat",
                bd=0,
                padx=6,
                pady=1,
                command=self.on_open_phone_window
            )
            self.btn_phone_win.pack(side="right", padx=2, pady=3)

        # Snapshot Button
        if self.on_snapshot:
            self.btn_snap = tk.Button(
                self.right_box,
                text="📸 Snap",
                font=("Segoe UI", 9),
                fg=self.tokens["tx"],
                bg=self.tokens["sf"],
                activebackground=self.tokens["hv"],
                activeforeground="#FFFFFF",
                relief="flat",
                bd=0,
                padx=6,
                pady=1,
                command=self.on_snapshot
            )
            self.btn_snap.pack(side="right", padx=2, pady=3)

        # Transform: Reset
        self.btn_reset = tk.Button(
            self.right_box,
            text="↺",
            font=("Segoe UI", 9),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=1,
            command=self.reset_transform
        )
        self.btn_reset.pack(side="right", padx=1, pady=3)

        # Transform: Flip H
        self.btn_flip_h = tk.Button(
            self.right_box,
            text="↔",
            font=("Segoe UI", 9),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=1,
            command=self.toggle_flip_h
        )
        self.btn_flip_h.pack(side="right", padx=1, pady=3)

        # Transform: Rotate 90° Clockwise
        self.btn_rot = tk.Button(
            self.right_box,
            text="🔄 90°",
            font=("Segoe UI", 9),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=self.rotate_clockwise
        )
        self.btn_rot.pack(side="right", padx=2, pady=3)

        # Zoom Pill: [ - ] [ Fit 43% ▾ ] [ + ]
        self.zoom_box = tk.Frame(self.right_box, bg=self.tokens["sf"], bd=1, relief="solid")
        self.zoom_box.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        self.zoom_box.pack(side="right", padx=4, pady=3)

        self.btn_zoom_out = tk.Button(
            self.zoom_box,
            text="－",
            font=("Segoe UI", 8, "bold"),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=0,
            command=self.zoom_out
        )
        self.btn_zoom_out.pack(side="left")

        self.btn_zoom_lbl = tk.Button(
            self.zoom_box,
            text="Fit 100% ▾",
            font=("Cascadia Mono", 8),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=0,
            command=self._show_zoom_menu
        )
        self.btn_zoom_lbl.pack(side="left")

        self.btn_zoom_in = tk.Button(
            self.zoom_box,
            text="＋",
            font=("Segoe UI", 8, "bold"),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=0,
            command=self.zoom_in
        )
        self.btn_zoom_in.pack(side="left")

        # Mode Selector Buttons: [Fit] [Fill] [100%]
        self.btn_100 = tk.Button(
            self.right_box,
            text="1:1",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=lambda: self.set_mode("100")
        )
        self.btn_100.pack(side="right", padx=1, pady=3)

        self.btn_fill = tk.Button(
            self.right_box,
            text="Fill",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=lambda: self.set_mode("fill")
        )
        self.btn_fill.pack(side="right", padx=1, pady=3)

        self.btn_fit = tk.Button(
            self.right_box,
            text="Fit",
            font=("Segoe UI", 8, "bold"),
            fg="#FFFFFF",
            bg=self.tokens["ac"],
            activebackground="#1D4ED8",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=lambda: self.set_mode("fit")
        )
        self.btn_fit.pack(side="right", padx=1, pady=3)

        # Popup Zoom Preset Menu
        self.zoom_menu = tk.Menu(self, tearoff=0, bg="#202020", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9), bd=1)
        for label, val, m in [
            ("Fit to Screen (Fit)", 1.0, "fit"),
            ("Fill to Cover (Fill)", 1.0, "fill"),
            ("10% (Overview)", 0.10, "zoom"),
            ("25%", 0.25, "zoom"),
            ("50%", 0.50, "zoom"),
            ("75%", 0.75, "zoom"),
            ("100% (Native 1:1)", 1.00, "100"),
            ("125%", 1.25, "zoom"),
            ("150%", 1.50, "zoom"),
            ("200%", 2.00, "zoom"),
            ("300%", 3.00, "zoom"),
            ("400%", 4.00, "zoom"),
            ("800% (Pixel-Inspect)", 8.00, "zoom"),
        ]:
            self.zoom_menu.add_command(label=label, command=lambda v=val, mode=m: self._apply_zoom_menu_choice(v, mode))
        self.zoom_menu.add_separator()
        self.zoom_menu.add_command(label="Reset Pan (Center)", command=self.reset_pan)
        self.zoom_menu.add_command(label="Reset All Transforms", command=self.reset_transform)

    def _build_canvas(self):
        """Pure Canvas Stage: 100% black background, 1px border."""
        self.stage_frame = tk.Frame(self, bg="#000000", bd=1, relief="solid")
        self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        self.stage_frame.pack(fill="both", expand=True, padx=8, pady=(4, 8))

        self.canvas = tk.Canvas(self.stage_frame, bg="#000000", highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)

        # Resize and interaction bindings
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.bind("<Button-1>", self._on_drag_start)
        self.canvas.bind("<B1-Motion>", self._on_drag_motion)
        self.canvas.bind("<ButtonRelease-1>", self._on_drag_end)

        self.canvas.bind("<Button-3>", self._on_drag_start)
        self.canvas.bind("<B3-Motion>", self._on_drag_motion)
        self.canvas.bind("<ButtonRelease-3>", self._on_drag_end)

        self.canvas.bind("<Control-MouseWheel>", self._on_mousewheel_zoom)
        self.canvas.bind("<Double-Button-1>", self._on_double_click_toggle)

    def _build_keybindings(self):
        """Global keybindings for preview viewport."""
        self.bind("<Key-f>", lambda e: self.set_mode("fit"))
        self.bind("<Key-F>", lambda e: self.set_mode("fill"))
        self.bind("<Key-1>", lambda e: self.set_mode("100"))
        self.bind("<Key-r>", lambda e: self.rotate_clockwise())
        self.bind("<Key-R>", lambda e: self.rotate_counter_clockwise())
        self.bind("<Key-h>", lambda e: self.toggle_flip_h())
        self.bind("<Key-H>", lambda e: self.toggle_flip_h())
        self.bind("<Key-v>", lambda e: self.toggle_flip_v())
        self.bind("<Key-V>", lambda e: self.toggle_flip_v())
        self.bind("<Key-plus>", lambda e: self.zoom_in())
        self.bind("<Key-equal>", lambda e: self.zoom_in())
        self.bind("<Key-minus>", lambda e: self.zoom_out())
        self.bind("<F11>", lambda e: self.toggle_fullscreen())
        self.bind("<Escape>", lambda e: self.exit_fullscreen_only())

        # Arrow keys to pan
        self.bind("<Left>", lambda e: self.pan(20, 0))
        self.bind("<Right>", lambda e: self.pan(-20, 0))
        self.bind("<Up>", lambda e: self.pan(0, 20))
        self.bind("<Down>", lambda e: self.pan(0, -20))

    # -------------------------------------------------------------------------
    # Frame Ingestion & Redraw Pipeline
    # -------------------------------------------------------------------------

    def update_frame(self, frame: Image.Image, source_name: Optional[str] = None):
        """
        Deliver a new frame to the canvas engine.
        Accepts PIL.Image.
        """
        if source_name and source_name != self._current_source_name:
            self._save_source_transform(self._current_source_name)
            self._current_source_name = source_name
            self.source_lbl.config(text=source_name)
            self._restore_source_transform(source_name)

        self._raw_source_frame = frame
        self._source_size = frame.size

        # Measure FPS
        self._frame_count += 1
        self._fps_counter_internal += 1
        now = time.time()
        dt = now - self._last_fps_calc_time
        if dt >= 1.0:
            self._source_fps_measured = round(self._fps_counter_internal / dt, 1)
            self._fps_counter_internal = 0
            self._last_fps_calc_time = now
            self.chip_lbl.config(text=f"{self._source_size[0]}x{self._source_size[1]} · {self._source_fps_measured} fps")

        self.redraw()

    def set_source_metadata(self, name: str, size: Tuple[int, int]):
        """Sets source parameters without frame."""
        self._current_source_name = name
        self._source_size = size
        self.source_lbl.config(text=name)
        self.chip_lbl.config(text=f"{size[0]}x{size[1]}")

    def redraw(self):
        """
        Renders the active frame according to the pure fit_rect geometry.
        Applies rotation, flip, and high-performance sub-region cropping.
        """
        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        if cw <= 10 or ch <= 10:
            return

        # 1. Compute exact mathematical geometry
        geom = fit_rect(
            stage_size=(cw, ch),
            source_size=self._source_size,
            rotation=self._rotation,
            flip_h=self._flip_h,
            flip_v=self._flip_v,
            mode=self._mode,
            zoom=self._zoom,
            pan=self._pan
        )
        self._cached_geom = geom
        self._pan = geom["clamped_pan"]

        # Update UI Labels
        self._update_telemetry_ui(geom)

        if not self._raw_source_frame:
            # Draw empty stage placeholder
            self.canvas.delete("all")
            self._draw_empty_placeholder(cw, ch)
            return

        # 2. Check cache key to avoid unnecessary PIL transformations
        draw_key = (
            id(self._raw_source_frame),
            cw, ch,
            geom["content_rect"],
            geom["rotation"],
            geom["flip_h"],
            geom["flip_v"]
        )
        if draw_key == self._cached_draw_key and self._cached_rendered_photo:
            return

        # 3. Apply Rotation and Flips to source
        img = self._raw_source_frame
        if geom["rotation"] != 0:
            # Expand=True so rotated bounds match
            img = img.rotate(-geom["rotation"], expand=True, resample=Image.Resampling.NEAREST)
        if geom["flip_h"]:
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if geom["flip_v"]:
            img = img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)

        eff_src_w, eff_src_h = img.size
        rx, ry, rw, rh = geom["content_rect"]

        # 4. Performance Optimization: Crop visible region before resizing when zoomed in
        # If content rectangle extends beyond stage, crop source image slice
        crop_x, crop_y, crop_w, crop_h = get_visible_source_crop(
            (rx, ry, rw, rh),
            (cw, ch),
            (eff_src_w, eff_src_h)
        )

        if crop_w <= 0 or crop_h <= 0:
            self.canvas.delete("all")
            return

        # Sub-region crop
        cropped_src = img.crop((crop_x, crop_y, crop_x + crop_w, crop_y + crop_h))

        # Destination pixel size for the cropped slice
        slice_scale_x = rw / float(eff_src_w)
        slice_scale_y = rh / float(eff_src_h)
        target_slice_w = max(1, int(round(crop_w * slice_scale_x)))
        target_slice_h = max(1, int(round(crop_h * slice_scale_y)))

        # Fast resize
        resample_filter = Image.Resampling.BILINEAR if (target_slice_w < 1200) else Image.Resampling.BOX
        rendered_slice = cropped_src.resize((target_slice_w, target_slice_h), resample=resample_filter)

        # Map back to canvas coordinates
        draw_x = rx + int(round(crop_x * slice_scale_x))
        draw_y = ry + int(round(crop_y * slice_scale_y))

        # 5. Reuse PhotoImage buffer
        self._cached_rendered_photo = ImageTk.PhotoImage(rendered_slice)
        self._cached_draw_key = draw_key

        self.canvas.delete("all")
        self.canvas.create_image(draw_x, draw_y, image=self._cached_rendered_photo, anchor="nw")

    def _draw_empty_placeholder(self, cw: int, ch: int):
        self.canvas.create_text(
            cw // 2, ch // 2 - 12,
            text="Waiting for stream frames...",
            fill=self.tokens["mu"],
            font=("Segoe UI", 13, "bold"),
            anchor="center"
        )
        self.canvas.create_text(
            cw // 2, ch // 2 + 14,
            text=f"Selected Source: {self._current_source_name}",
            fill=self.tokens["mu"],
            font=("Segoe UI", 10),
            anchor="center"
        )

    def _update_telemetry_ui(self, geom: Dict[str, Any]):
        cw, ch = geom["stage_size"]
        scale_pct = geom["real_zoom_pct"]
        rx, ry, rw, rh = geom["content_rect"]
        rot = geom["rotation"]
        mode = geom["mode"]

        # Update Zoom button label
        if mode == "fit":
            zoom_str = f"Fit {int(round(scale_pct))}% ▾"
        elif mode == "fill":
            zoom_str = f"Fill {int(round(scale_pct))}% ▾"
        else:
            zoom_str = f"{int(round(scale_pct))}% ▾"
        self.btn_zoom_lbl.config(text=zoom_str)

        # Update Mode button highlights
        self.btn_fit.config(bg=self.tokens["ac"] if mode == "fit" else self.tokens["sf"], fg="#FFFFFF" if mode == "fit" else self.tokens["mu"])
        self.btn_fill.config(bg=self.tokens["ac"] if mode == "fill" else self.tokens["sf"], fg="#FFFFFF" if mode == "fill" else self.tokens["mu"])
        self.btn_100.config(bg=self.tokens["ac"] if mode == "100" else self.tokens["sf"], fg="#FFFFFF" if mode == "100" else self.tokens["mu"])

        # Dev telemetry string
        flip_str = "H" if geom["flip_h"] else ""
        if geom["flip_v"]:
            flip_str += "V"
        flip_desc = f"Flip: {flip_str}" if flip_str else "Flip: None"

        dpi_scale = 100
        try:
            dpi_scale = int(round(self.winfo_fpixels('1i') / 96.0 * 100))
        except Exception:
            pass

        dev_msg = f"Stage: {cw}x{ch} | Content: {rw}x{rh} @ ({rx},{ry}) | Scale: {scale_pct}% | Rot: {rot}° | {flip_desc} | DPI: {dpi_scale}%"
        self.dev_readout_lbl.config(text=dev_msg)

    # -------------------------------------------------------------------------
    # Mode, Zoom & Pan Controls
    # -------------------------------------------------------------------------

    def set_mode(self, mode: str):
        """Set mode: 'fit', 'fill', '100', 'zoom'."""
        self._mode = mode.lower()
        if self._mode in ("fit", "fill"):
            self._pan = (0, 0)
        elif self._mode == "100":
            self._zoom = 1.0
            self._pan = (0, 0)
        self.redraw()

    def set_zoom(self, scale: float):
        """Set zoom scale (0.10 to 8.00). Switches mode to 'zoom'."""
        self._zoom = max(0.10, min(8.00, float(scale)))
        self._mode = "zoom"
        self.redraw()

    def zoom_in(self, step: float = 0.25):
        curr = self._zoom if self._mode == "zoom" else (self._cached_geom["scale"] if self._cached_geom else 1.0)
        next_val = min(8.0, curr + step)
        for p in self.ZOOM_PRESETS:
            if p > curr + 0.04:
                next_val = p
                break
        self.set_zoom(next_val)

    def zoom_out(self, step: float = 0.25):
        curr = self._zoom if self._mode == "zoom" else (self._cached_geom["scale"] if self._cached_geom else 1.0)
        next_val = max(0.10, curr - step)
        for p in reversed(self.ZOOM_PRESETS):
            if p < curr - 0.04:
                next_val = p
                break
        self.set_zoom(next_val)

    def pan(self, dx: int, dy: int):
        self._pan = (self._pan[0] + dx, self._pan[1] + dy)
        self.redraw()

    def reset_pan(self):
        self._pan = (0, 0)
        self.redraw()

    def reset_transform(self):
        """Reset all zoom, pan, rotation and flips."""
        self._mode = "fit"
        self._zoom = 1.0
        self._pan = (0, 0)
        self._rotation = 0
        self._flip_h = False
        self._flip_v = False
        self.redraw()

    def rotate_clockwise(self):
        self._rotation = (self._rotation + 90) % 360
        self.redraw()

    def rotate_counter_clockwise(self):
        self._rotation = (self._rotation - 90) % 360
        self.redraw()

    def toggle_flip_h(self):
        self._flip_h = not self._flip_h
        self.redraw()

    def toggle_flip_v(self):
        self._flip_v = not self._flip_v
        self.redraw()

    # -------------------------------------------------------------------------
    # Mouse & Event Handlers
    # -------------------------------------------------------------------------

    def _on_canvas_configure(self, event):
        self.redraw()

    def _on_drag_start(self, event):
        self.focus_set()
        self._is_dragging = True
        self._drag_start_x = event.x
        self._drag_start_y = event.y
        self._drag_orig_pan = self._pan

    def _on_drag_motion(self, event):
        if self._is_dragging:
            dx = event.x - self._drag_start_x
            dy = event.y - self._drag_start_y
            self._pan = (self._drag_orig_pan[0] + dx, self._drag_orig_pan[1] + dy)
            self.redraw()

    def _on_drag_end(self, event):
        self._is_dragging = False

    def _on_mousewheel_zoom(self, event):
        """Zoom centered around mouse cursor."""
        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        cursor = (event.x, event.y)

        old_scale = self._cached_geom["scale"] if self._cached_geom else 1.0
        delta = 1.15 if event.delta > 0 else 0.85
        new_scale = max(0.10, min(8.00, old_scale * delta))

        new_pan = compute_zoom_around_cursor(
            stage_point=cursor,
            old_scale=old_scale,
            new_scale=new_scale,
            stage_size=(cw, ch),
            source_size=self._source_size,
            rotation=self._rotation,
            old_pan=self._pan
        )

        self._zoom = new_scale
        self._mode = "zoom"
        self._pan = new_pan
        self.redraw()

    def _on_double_click_toggle(self, event):
        """Double click toggles between Fit and 100% Native."""
        if self._mode == "fit":
            self.set_mode("100")
        else:
            self.set_mode("fit")

    def _show_zoom_menu(self):
        try:
            x = self.btn_zoom_lbl.winfo_rootx()
            y = self.btn_zoom_lbl.winfo_rooty() + 28
            self.zoom_menu.post(x, y)
        except Exception:
            pass

    def _apply_zoom_menu_choice(self, val: float, mode: str):
        if mode in ("fit", "fill", "100"):
            self.set_mode(mode)
        else:
            self.set_zoom(val)

    # -------------------------------------------------------------------------
    # Fullscreen Support
    # -------------------------------------------------------------------------

    def toggle_fullscreen(self):
        top = self.winfo_toplevel()
        if not self._is_fullscreen:
            self._is_fullscreen = True
            self._pre_fullscreen_geometry = top.geometry()
            top.attributes("-fullscreen", True)
            self.btn_fs.config(text="🗗", bg=self.tokens["ac"])
        else:
            self.exit_fullscreen_only()

    def exit_fullscreen_only(self):
        """Exit fullscreen without affecting recording."""
        if self._is_fullscreen:
            self._is_fullscreen = False
            top = self.winfo_toplevel()
            top.attributes("-fullscreen", False)
            if self._pre_fullscreen_geometry:
                top.geometry(self._pre_fullscreen_geometry)
            self.btn_fs.config(text="⛶", bg=self.tokens["sf"])

    # -------------------------------------------------------------------------
    # Per-Source State Memory
    # -------------------------------------------------------------------------

    def _save_source_transform(self, source_name: str):
        self._source_transforms[source_name] = {
            "mode": self._mode,
            "zoom": self._zoom,
            "pan": self._pan,
            "rotation": self._rotation,
            "flip_h": self._flip_h,
            "flip_v": self._flip_v
        }

    def _restore_source_transform(self, source_name: str):
        t = self._source_transforms.get(source_name)
        if t:
            self._mode = t["mode"]
            self._zoom = t["zoom"]
            self._pan = t["pan"]
            self._rotation = t["rotation"]
            self._flip_h = t["flip_h"]
            self._flip_v = t["flip_v"]
        else:
            # Default to fit on new source
            self._mode = "fit"
            self._zoom = 1.0
            self._pan = (0, 0)
            self._rotation = 0
            self._flip_h = False
            self._flip_v = False
