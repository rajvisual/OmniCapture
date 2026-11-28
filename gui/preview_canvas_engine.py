"""
OmniCapture — OBS-Style Live Preview Engine for Classic & Studio
Matches OBS Studio preview architecture:
1. Top Toolbar (36 px, directly above the stage, never drawn over the video):
   - Left: Live dot (Green live, Red REC, Orange connecting), source name, resolution & measured fps chip.
   - Right: Snapshot, Fit | Fill | 1:1 segmented, Rotate left/right, Flip H/V, Guides menu, Zoom pill, Fullscreen, Close preview.
2. Stage: Solid black (#000000) in BOTH themes, 1 px border (#3D3D3D), fills remaining space. Content never distorted.
   - 2 px red border (#DC2626) while recording.
3. Overlays:
   - REC badge with live timer at top-left.
   - Guides: Rule of thirds, centre cross, safe areas (90% action safe, 80% title safe), aspect frames (16:9, 9:16, 1:1, 4:5 with dimming).
   - Picture-in-Picture (PiP): 4-corner snap, S/M/L sizes (20/25/33%), 2px white border, draggable, toggle P.
   - Floating zoom label.
4. Right-click context menu: Copy snapshot, Reset transform, Show info, Open recordings folder, Guides, PiP.
5. All 7 States: No device, Connecting, Live, No signal, Error, Recording, Preview off, After recording.
6. Full-resolution snapshot saving to recordings folder with toast "Show in Explorer".
7. Esc leaves fullscreen only — NEVER stops recording.
"""

import os
import sys
import time
import math
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Tuple, Dict, Any, Optional, Callable, List

import tkinter as tk
from tkinter import messagebox
from PIL import Image, ImageTk, ImageOps, ImageEnhance, ImageDraw

from gui.preview_geometry import (
    fit_rect,
    compute_zoom_around_cursor,
    get_visible_source_crop,
    get_rotated_dimensions
)


class OBSPreviewEngine(tk.Frame):
    """
    OBS Studio-grade live preview engine for OmniCapture.
    Pure Tkinter Canvas — Zero embedded foreign HWNDs.
    """

    # Zoom Presets (10% to 800%)
    ZOOM_PRESETS = [0.10, 0.25, 0.33, 0.50, 0.67, 0.75, 1.00, 1.25, 1.50, 2.00, 3.00, 4.00, 6.00, 8.00]

    # Engine States
    STATE_NO_DEVICE = "no_device"
    STATE_CONNECTING = "connecting"
    STATE_LIVE = "live"
    STATE_NO_SIGNAL = "no_signal"
    STATE_ERROR = "error"
    STATE_RECORDING = "recording"
    STATE_PREVIEW_OFF = "preview_off"
    STATE_AFTER_RECORDING = "after_recording"

    # PiP Sizes & Positions
    PIP_SIZES = {"small": 0.20, "medium": 0.25, "large": 0.33}
    PIP_POSITIONS = ["bottom_right", "bottom_left", "top_left", "top_right"]

    def __init__(
        self,
        parent,
        on_scan_devices: Optional[Callable[[], None]] = None,
        on_how_to_connect: Optional[Callable[[], None]] = None,
        on_open_phone_window: Optional[Callable[[], None]] = None,
        on_recordings_folder: Optional[Callable[[], None]] = None,
        tokens: Optional[Dict[str, str]] = None,
        recordings_dir: Optional[Path] = None,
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
            "yw": "#EAB308",
            "sl": "#3A3A3A",
        }

        self.on_scan_devices = on_scan_devices
        self.on_how_to_connect = on_how_to_connect
        self.on_open_phone_window = on_open_phone_window
        self.on_recordings_folder = on_recordings_folder
        self.recordings_dir = recordings_dir or (Path.home() / "Videos" / "OmniCapture")
        self.recordings_dir.mkdir(parents=True, exist_ok=True)

        # Engine State
        self._state: str = self.STATE_NO_DEVICE
        self._mode: str = "fit"               # "fit", "fill", "100", "zoom"
        self._zoom: float = 1.0               # 1.0 = native source scale
        self._pan: Tuple[int, int] = (0, 0)
        self._rotation: int = 0               # 0, 90, 180, 270 degrees
        self._flip_h: bool = False
        self._flip_v: bool = False
        self._is_preview_off: bool = False

        # Source State
        self._current_source_name: str = "No Source"
        self._raw_source_frame: Optional[Image.Image] = None
        self._raw_camera_frame: Optional[Image.Image] = None  # For PiP in Screen+Camera mode
        self._last_good_frame: Optional[Image.Image] = None   # For No Signal dimming
        self._source_size: Tuple[int, int] = (1920, 1080)
        self._source_fps_measured: float = 0.0
        self._frame_count: int = 0
        self._last_fps_calc_time: float = time.time()
        self._fps_counter_internal: int = 0
        self._error_message: str = ""
        self._error_fix_cb: Optional[Callable[[], None]] = None

        # Recording Info
        self._record_time_str: str = "00:00:00"

        # Transform memory per source name
        self._source_transforms: Dict[str, Dict[str, Any]] = {}

        # Guides state
        self._guide_rule_of_thirds: bool = False
        self._guide_center_cross: bool = False
        self._guide_safe_areas: bool = False
        self._guide_aspect_frame: Optional[str] = None  # None, "16:9", "9:16", "1:1", "4:5"

        # PiP State (Screen + Camera mode only)
        self._pip_visible: bool = True
        self._pip_position: str = "bottom_right"
        self._pip_size_key: str = "medium"
        self._pip_rect: Optional[Tuple[int, int, int, int]] = None
        self._is_dragging_pip: bool = False
        self._pip_drag_start: Tuple[int, int] = (0, 0)

        # Mouse Drag / Pan state
        self._is_dragging_pan: bool = False
        self._drag_start_x: int = 0
        self._drag_start_y: int = 0
        self._drag_orig_pan: Tuple[int, int] = (0, 0)

        # After recording playback state
        self._after_rec_file: Optional[Path] = None
        self._after_rec_title: str = ""
        self._after_rec_details: str = ""
        self._on_play_cb: Optional[Callable[[], None]] = None
        self._on_open_folder_cb: Optional[Callable[[], None]] = None
        self._on_reset_cb: Optional[Callable[[], None]] = None

        # Interactive canvas hitboxes for state buttons: list of (x1, y1, x2, y2, callback)
        self._hitboxes: List[Tuple[int, int, int, int, Callable[[], None]]] = []

        # Performance & Render cache
        self._cached_rendered_photo: Optional[ImageTk.PhotoImage] = None
        self._cached_pip_photo: Optional[ImageTk.PhotoImage] = None
        self._cached_draw_key: Optional[Tuple] = None
        self._cached_geom: Optional[Dict[str, Any]] = None

        # Fullscreen state
        self._is_fullscreen: bool = False
        self._pre_fs_geometry: Optional[str] = None

        # Build UI layout
        self._build_top_toolbar()
        self._build_stage()
        self._build_context_menu()
        self._build_keybindings()

    # -------------------------------------------------------------------------
    # 1. ANATOMY: Top Toolbar Strip (36 px, strictly above the stage)
    # -------------------------------------------------------------------------

    def _build_top_toolbar(self):
        """Builds 36px top toolbar located outside the video stage."""
        self.toolbar = tk.Frame(self, bg="#181818", height=36)
        self.toolbar.pack(fill="x", side="top")
        self.toolbar.pack_propagate(False)

        # Left: Live dot, Source name, Resolution & FPS Chip, Telemetry
        self.left_box = tk.Frame(self.toolbar, bg="#181818")
        self.left_box.pack(side="left", padx=(10, 6), fill="y")

        self.dot_lbl = tk.Label(self.left_box, text="●", font=("Segoe UI", 10), fg=self.tokens["mu"], bg="#181818")
        self.dot_lbl.pack(side="left", padx=(0, 4))

        self.source_lbl = tk.Label(
            self.left_box,
            text=self._current_source_name,
            font=("Segoe UI", 9, "bold"),
            fg=self.tokens["tx"],
            bg="#181818"
        )
        self.source_lbl.pack(side="left", padx=(0, 6))

        self.chip_lbl = tk.Label(
            self.left_box,
            text="0x0 · 0 fps",
            font=("Cascadia Mono", 9),
            fg=self.tokens["mu"],
            bg="#252525",
            padx=6,
            pady=1
        )
        self.chip_lbl.pack(side="left", padx=(0, 10))

        # Right-aligned Action Controls (packed right to left)
        self.right_box = tk.Frame(self.toolbar, bg="#181818")
        self.right_box.pack(side="right", padx=(6, 10), fill="y")

        # Close / Toggle Preview Button
        self.btn_close_prev = tk.Button(
            self.right_box,
            text="✕ Preview",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=self.toggle_preview_power
        )
        self.btn_close_prev.pack(side="right", padx=2, pady=3)

        # Fullscreen (F11)
        self.btn_fs = tk.Button(
            self.right_box,
            text="⛶",
            font=("Segoe UI", 9),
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

        # Open Phone Window (Decoupled scrcpy standalone window for interactive touch)
        if self.on_open_phone_window:
            self.btn_phone_win = tk.Button(
                self.right_box,
                text="📱 Phone window",
                font=("Segoe UI", 8),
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

        # Snapshot Button (Saves full-resolution PNG)
        self.btn_snap = tk.Button(
            self.right_box,
            text="📸 Snap",
            font=("Segoe UI", 8, "bold"),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=self.capture_snapshot
        )
        self.btn_snap.pack(side="right", padx=2, pady=3)

        # Guides Menu Button [📐 Guides ▾]
        self.btn_guides = tk.Button(
            self.right_box,
            text="📐 Guides ▾",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=1,
            command=self._show_guides_menu
        )
        self.btn_guides.pack(side="right", padx=2, pady=3)

        # Flip: Vertical (↕) and Horizontal (↔)
        self.btn_flip_v = tk.Button(
            self.right_box,
            text="↕",
            font=("Segoe UI", 8),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=1,
            command=self.toggle_flip_v
        )
        self.btn_flip_v.pack(side="right", padx=1, pady=3)

        self.btn_flip_h = tk.Button(
            self.right_box,
            text="↔",
            font=("Segoe UI", 8),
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

        # Rotate Left (↺ 90°) and Rotate Right (🔄 90°)
        self.btn_rot_r = tk.Button(
            self.right_box,
            text="🔄 90°",
            font=("Segoe UI", 8),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=1,
            command=self.rotate_clockwise
        )
        self.btn_rot_r.pack(side="right", padx=1, pady=3)

        self.btn_rot_l = tk.Button(
            self.right_box,
            text="↺ 90°",
            font=("Segoe UI", 8),
            fg=self.tokens["tx"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=1,
            command=self.rotate_counter_clockwise
        )
        self.btn_rot_l.pack(side="right", padx=1, pady=3)

        # Zoom Pill: [ - ] [ Fit 43% ▾ ] [ + ]
        self.zoom_box = tk.Frame(self.right_box, bg=self.tokens["sf"], bd=1, relief="solid")
        self.zoom_box.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        self.zoom_box.pack(side="right", padx=3, pady=3)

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

        # Segmented Mode Controls: [Fit | Fill | 1:1]
        self.mode_frame = tk.Frame(self.right_box, bg=self.tokens["sf"], bd=1, relief="solid")
        self.mode_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        self.mode_frame.pack(side="right", padx=3, pady=3)

        self.btn_fit = tk.Button(
            self.mode_frame,
            text="Fit",
            font=("Segoe UI", 8, "bold"),
            fg="#FFFFFF",
            bg=self.tokens["ac"],
            activebackground="#1D4ED8",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=0,
            command=lambda: self.set_mode("fit")
        )
        self.btn_fit.pack(side="left")

        self.btn_fill = tk.Button(
            self.mode_frame,
            text="Fill",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=0,
            command=lambda: self.set_mode("fill")
        )
        self.btn_fill.pack(side="left")

        self.btn_100 = tk.Button(
            self.mode_frame,
            text="1:1",
            font=("Segoe UI", 8),
            fg=self.tokens["mu"],
            bg=self.tokens["sf"],
            activebackground=self.tokens["hv"],
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=0,
            command=lambda: self.set_mode("100")
        )
        self.btn_100.pack(side="left")

    # -------------------------------------------------------------------------
    # 2. STAGE: Solid Black (#000000) Canvas, 1px Border (#3D3D3D)
    # -------------------------------------------------------------------------

    def _build_stage(self):
        """Builds pure black stage container and Tkinter canvas."""
        self.stage_frame = tk.Frame(self, bg="#000000", bd=1, relief="solid")
        self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        self.stage_frame.pack(fill="both", expand=True, padx=6, pady=(2, 6))

        self.canvas = tk.Canvas(self.stage_frame, bg="#000000", highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)

        # Event bindings
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.bind("<Button-1>", self._on_canvas_click)
        self.canvas.bind("<B1-Motion>", self._on_canvas_drag)
        self.canvas.bind("<ButtonRelease-1>", self._on_canvas_release)

        self.canvas.bind("<Button-3>", self._on_canvas_right_click)
        self.canvas.bind("<Control-MouseWheel>", self._on_mousewheel_zoom)
        self.canvas.bind("<Double-Button-1>", self._on_double_click_toggle)
        self.canvas.bind("<Motion>", self._on_canvas_motion)

    # -------------------------------------------------------------------------
    # 3. CONTEXT & GUIDES MENUS
    # -------------------------------------------------------------------------

    def _build_context_menu(self):
        """Right-click menu on the preview stage."""
        self.ctx_menu = tk.Menu(self, tearoff=0, bg="#202020", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9))
        self.ctx_menu.add_command(label="📸 Copy snapshot", command=self.copy_snapshot_to_clipboard)
        self.ctx_menu.add_command(label="💾 Save full snapshot", command=self.capture_snapshot)
        self.ctx_menu.add_separator()
        self.ctx_menu.add_command(label="↺ Reset transform", command=self.reset_transform)
        self.ctx_menu.add_command(label="🎯 Center pan", command=self.reset_pan)
        self.ctx_menu.add_separator()

        # Guides Submenu
        self.guides_sub = tk.Menu(self.ctx_menu, tearoff=0, bg="#202020", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9))
        self.guides_sub.add_command(label="Toggle All Guides (G)", command=self.toggle_all_guides)
        self.guides_sub.add_separator()
        self.guides_sub.add_command(label="Rule of Thirds", command=lambda: self.toggle_guide("thirds"))
        self.guides_sub.add_command(label="Center Crosshair", command=lambda: self.toggle_guide("cross"))
        self.guides_sub.add_command(label="Safe Areas (90% / 80%)", command=lambda: self.toggle_guide("safe"))
        self.guides_sub.add_separator()
        self.guides_sub.add_command(label="Aspect Frame: 16:9", command=lambda: self.set_aspect_frame("16:9"))
        self.guides_sub.add_command(label="Aspect Frame: 9:16", command=lambda: self.set_aspect_frame("9:16"))
        self.guides_sub.add_command(label="Aspect Frame: 1:1", command=lambda: self.set_aspect_frame("1:1"))
        self.guides_sub.add_command(label="Aspect Frame: 4:5", command=lambda: self.set_aspect_frame("4:5"))
        self.guides_sub.add_command(label="Clear Aspect Frame", command=lambda: self.set_aspect_frame(None))
        self.ctx_menu.add_cascade(label="📐 Guides", menu=self.guides_sub)

        # PiP Submenu
        self.pip_sub = tk.Menu(self.ctx_menu, tearoff=0, bg="#202020", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9))
        self.pip_sub.add_command(label="Toggle PiP Camera (P)", command=self.toggle_pip_visible)
        self.pip_sub.add_command(label="Snap Bottom-Right", command=lambda: self.set_pip_position("bottom_right"))
        self.pip_sub.add_command(label="Snap Bottom-Left", command=lambda: self.set_pip_position("bottom_left"))
        self.pip_sub.add_command(label="Snap Top-Right", command=lambda: self.set_pip_position("top_right"))
        self.pip_sub.add_command(label="Snap Top-Left", command=lambda: self.set_pip_position("top_left"))
        self.pip_sub.add_separator()
        self.pip_sub.add_command(label="Size: Small (20%)", command=lambda: self.set_pip_size("small"))
        self.pip_sub.add_command(label="Size: Medium (25%)", command=lambda: self.set_pip_size("medium"))
        self.pip_sub.add_command(label="Size: Large (33%)", command=lambda: self.set_pip_size("large"))
        self.ctx_menu.add_cascade(label="🖼 Picture-in-Picture", menu=self.pip_sub)

        self.ctx_menu.add_separator()
        self.ctx_menu.add_command(label="ℹ Show Stream Info", command=self.show_stream_info_dialog)
        if self.on_recordings_folder:
            self.ctx_menu.add_command(label="📂 Open recordings folder", command=self.on_recordings_folder)

    def _show_guides_menu(self):
        """Pops up the guides menu from toolbar button."""
        try:
            x = self.btn_guides.winfo_rootx()
            y = self.btn_guides.winfo_rooty() + self.btn_guides.winfo_height()
            self.guides_sub.tk_popup(x, y)
        finally:
            self.guides_sub.grab_release()

    def _show_zoom_menu(self):
        """Pops up zoom menu presets."""
        menu = tk.Menu(self, tearoff=0, bg="#202020", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9))
        menu.add_command(label="Fit to Screen", command=lambda: self.set_mode("fit"))
        menu.add_command(label="Fill to Cover", command=lambda: self.set_mode("fill"))
        menu.add_command(label="100% (Native 1:1)", command=lambda: self.set_mode("100"))
        menu.add_separator()
        for p in self.ZOOM_PRESETS:
            pct = int(p * 100)
            menu.add_command(label=f"{pct}%", command=lambda val=p: self.set_zoom(val))
        menu.add_separator()
        menu.add_command(label="Reset Pan", command=self.reset_pan)
        menu.add_command(label="Reset All Transforms", command=self.reset_transform)

        try:
            x = self.btn_zoom_lbl.winfo_rootx()
            y = self.btn_zoom_lbl.winfo_rooty() + self.btn_zoom_lbl.winfo_height()
            menu.tk_popup(x, y)
        finally:
            menu.grab_release()

    # -------------------------------------------------------------------------
    # 4. KEYBOARD SHORTCUTS
    # -------------------------------------------------------------------------

    def _build_keybindings(self):
        """Global keybindings for preview viewport."""
        self.bind_all("<Key-f>", lambda e: self.set_mode("fit"))
        self.bind_all("<Key-F>", lambda e: self.set_mode("fill"))
        self.bind_all("<Key-1>", lambda e: self.set_mode("100"))
        self.bind_all("<Key-r>", lambda e: self.rotate_clockwise())
        self.bind_all("<Key-R>", lambda e: self.rotate_counter_clockwise())
        self.bind_all("<Key-h>", lambda e: self.toggle_flip_h())
        self.bind_all("<Key-H>", lambda e: self.toggle_flip_h())
        self.bind_all("<Key-v>", lambda e: self.toggle_flip_v())
        self.bind_all("<Key-V>", lambda e: self.toggle_flip_v())
        self.bind_all("<Key-g>", lambda e: self.toggle_all_guides())
        self.bind_all("<Key-G>", lambda e: self.toggle_all_guides())
        self.bind_all("<Key-p>", lambda e: self.cycle_pip_position())
        self.bind_all("<Key-P>", lambda e: self.cycle_pip_position())
        self.bind_all("<Key-plus>", lambda e: self.zoom_in())
        self.bind_all("<Key-equal>", lambda e: self.zoom_in())
        self.bind_all("<Key-minus>", lambda e: self.zoom_out())
        self.bind_all("<F11>", lambda e: self.toggle_fullscreen())
        # Esc leaves fullscreen ONLY — rule: Esc must NEVER stop recording!
        self.bind_all("<Escape>", lambda e: self.exit_fullscreen_only())

        # Arrow keys pan when zoomed
        self.bind_all("<Left>", lambda e: self.pan(25, 0))
        self.bind_all("<Right>", lambda e: self.pan(-25, 0))
        self.bind_all("<Up>", lambda e: self.pan(0, 25))
        self.bind_all("<Down>", lambda e: self.pan(0, -25))

    # -------------------------------------------------------------------------
    # 5. PUBLIC STATE & FRAME INGESTION API
    # -------------------------------------------------------------------------

    def set_state(self, state: str, extra_msg: str = "", fix_callback: Optional[Callable[[], None]] = None):
        """Sets preview stage state (no_device, connecting, live, no_signal, error, recording, preview_off, after_recording)."""
        self._state = state
        self._error_message = extra_msg
        self._error_fix_cb = fix_callback

        # Update Live Dot & Stage Border
        if state == self.STATE_RECORDING:
            self.dot_lbl.config(text="●", fg=self.tokens["rd"])
            self.stage_frame.configure(highlightbackground=self.tokens["rd"], highlightthickness=2)
        elif state == self.STATE_LIVE:
            self.dot_lbl.config(text="●", fg=self.tokens["gn"])
            self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        elif state == self.STATE_CONNECTING:
            self.dot_lbl.config(text="●", fg=self.tokens["yw"])
            self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        elif state == self.STATE_NO_SIGNAL:
            self.dot_lbl.config(text="●", fg=self.tokens["yw"])
            self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)
        elif state == self.STATE_ERROR:
            self.dot_lbl.config(text="●", fg=self.tokens["rd"])
            self.stage_frame.configure(highlightbackground=self.tokens["rd"], highlightthickness=1)
        else:
            self.dot_lbl.config(text="●", fg=self.tokens["mu"])
            self.stage_frame.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)

        self.redraw()

    def update_frame(self, frame: Image.Image, source_name: Optional[str] = None):
        """Ingests a new primary video frame (PC Screen, Camera, or Phone Mirror)."""
        if self._is_preview_off:
            return

        if source_name and source_name != self._current_source_name:
            self._save_source_transform(self._current_source_name)
            self._current_source_name = source_name
            self.source_lbl.config(text=source_name)
            self._restore_source_transform(source_name)

        self._raw_source_frame = frame
        self._last_good_frame = frame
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

        # If previously not live/recording, move to live
        if self._state not in (self.STATE_LIVE, self.STATE_RECORDING, self.STATE_AFTER_RECORDING):
            self._state = self.STATE_LIVE
            self.dot_lbl.config(text="●", fg=self.tokens["gn"])

        self.redraw()

    def update_camera_pip_frame(self, frame: Image.Image):
        """Ingests secondary mobile camera frame for Screen + Camera PiP."""
        if self._is_preview_off:
            return
        self._raw_camera_frame = frame
        if self._pip_visible and self._current_source_name.lower().startswith("screen"):
            self.redraw()

    def update_recording_timer(self, timer_str: str):
        """Updates REC badge timer without full canvas wipe."""
        self._record_time_str = timer_str
        if self._state == self.STATE_RECORDING:
            self.canvas.itemconfigure("rec_timer_text", text=f"REC  {timer_str}")

    def show_recorded_thumbnail(
        self,
        img: Optional[Image.Image],
        file_path: Path,
        duration_sec: float,
        file_size_bytes: int,
        on_play: Optional[Callable[[], None]] = None,
        on_open_folder: Optional[Callable[[], None]] = None,
        on_reset: Optional[Callable[[], None]] = None
    ):
        """Displays recorded thumbnail with action buttons."""
        self._raw_source_frame = img
        self._after_rec_file = file_path
        dur_m = int(duration_sec // 60)
        dur_s = int(duration_sec % 60)
        size_mb = file_size_bytes / (1024 * 1024) if file_size_bytes > 0 else 0.0
        self._after_rec_title = f"{file_path.name}"
        self._after_rec_details = f"Duration: {dur_m:02d}:{dur_s:02d}  ·  Size: {size_mb:.1f} MB  ·  H.264"
        self._on_play_cb = on_play
        self._on_open_folder_cb = on_open_folder
        self._on_reset_cb = on_reset
        self.set_state(self.STATE_AFTER_RECORDING)

    # -------------------------------------------------------------------------
    # 6. REDRAW PIPELINE
    # -------------------------------------------------------------------------

    def redraw(self):
        """Draws the active frame, states, guides and PiP overlays."""
        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        if cw <= 10 or ch <= 10:
            return

        self._hitboxes.clear()

        # Handle Non-Video States
        if self._state == self.STATE_NO_DEVICE:
            self.canvas.delete("all")
            self._draw_no_device_state(cw, ch)
            return

        if self._state == self.STATE_CONNECTING:
            self.canvas.delete("all")
            self._draw_connecting_state(cw, ch)
            return

        if self._state == self.STATE_ERROR:
            self.canvas.delete("all")
            self._draw_error_state(cw, ch)
            return

        if self._state == self.STATE_PREVIEW_OFF or self._is_preview_off:
            self.canvas.delete("all")
            self._draw_preview_off_state(cw, ch)
            return

        if not self._raw_source_frame:
            self.canvas.delete("all")
            self._draw_empty_placeholder(cw, ch)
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

        # Update UI Controls
        self._update_telemetry_ui(geom)

        # 2. Render Main Video Frame
        img = self._raw_source_frame
        if self._state == self.STATE_NO_SIGNAL:
            # Dim last good frame
            if self._last_good_frame:
                img = ImageEnhance.Brightness(self._last_good_frame).enhance(0.25)

        if geom["rotation"] != 0:
            img = img.rotate(-geom["rotation"], expand=True, resample=Image.Resampling.NEAREST)
        if geom["flip_h"]:
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if geom["flip_v"]:
            img = img.transpose(Image.Transpose.FLIP_TOP_BOTTOM)

        eff_src_w, eff_src_h = img.size
        rx, ry, rw, rh = geom["content_rect"]

        # Crop to visible sub-region before resizing
        crop_x, crop_y, crop_w, crop_h = get_visible_source_crop(
            (rx, ry, rw, rh),
            (cw, ch),
            (eff_src_w, eff_src_h)
        )

        if crop_w > 0 and crop_h > 0:
            cropped_src = img.crop((crop_x, crop_y, crop_x + crop_w, crop_y + crop_h))
            slice_scale_x = rw / float(eff_src_w)
            slice_scale_y = rh / float(eff_src_h)
            target_slice_w = max(1, int(round(crop_w * slice_scale_x)))
            target_slice_h = max(1, int(round(crop_h * slice_scale_y)))

            # Box filter for high-res slices to guarantee re-fit time < 100 ms
            resample_filter = Image.Resampling.BOX if (target_slice_w > 900) else Image.Resampling.BILINEAR
            rendered_slice = cropped_src.resize((target_slice_w, target_slice_h), resample=resample_filter)

            draw_x = rx + int(round(crop_x * slice_scale_x))
            draw_y = ry + int(round(crop_y * slice_scale_y))

            self._cached_rendered_photo = ImageTk.PhotoImage(rendered_slice)
            self.canvas.delete("all")
            self.canvas.create_image(draw_x, draw_y, image=self._cached_rendered_photo, anchor="nw")
        else:
            self.canvas.delete("all")

        # 3. Draw Picture-in-Picture (PiP) if present in Screen + Camera mode
        if self._pip_visible and self._raw_camera_frame and ("screen" in self._current_source_name.lower()):
            self._draw_pip_overlay(cw, ch)

        # 4. Draw Guides Overlays
        self._draw_guides_overlay(rx, ry, rw, rh, cw, ch)

        # 5. Draw Recording Overlays
        if self._state == self.STATE_RECORDING:
            self._draw_recording_overlays(cw, ch)

        # 6. Draw No Signal Overlay
        if self._state == self.STATE_NO_SIGNAL:
            self._draw_no_signal_overlay(cw, ch)

        # 7. Draw After Recording Card
        if self._state == self.STATE_AFTER_RECORDING:
            self._draw_after_recording_card(cw, ch)

    # -------------------------------------------------------------------------
    # 7. OVERLAYS: GUIDES, PIP, REC BADGE
    # -------------------------------------------------------------------------

    def _draw_guides_overlay(self, rx: int, ry: int, rw: int, rh: int, cw: int, ch: int):
        """Draws non-recorded guides: Rule of thirds, Center cross, Safe areas, Aspect frames."""
        # 1. Rule of Thirds
        if self._guide_rule_of_thirds:
            x_1_3 = rx + rw // 3
            x_2_3 = rx + (2 * rw) // 3
            y_1_3 = ry + rh // 3
            y_2_3 = ry + (2 * rh) // 3
            guide_color = "#00E5FF"
            self.canvas.create_line(x_1_3, ry, x_1_3, ry + rh, fill=guide_color, dash=(4, 4), width=1)
            self.canvas.create_line(x_2_3, ry, x_2_3, ry + rh, fill=guide_color, dash=(4, 4), width=1)
            self.canvas.create_line(rx, y_1_3, rx + rw, y_1_3, fill=guide_color, dash=(4, 4), width=1)
            self.canvas.create_line(rx, y_2_3, rx + rw, y_2_3, fill=guide_color, dash=(4, 4), width=1)

        # 2. Centre Crosshair
        if self._guide_center_cross:
            cx = rx + rw // 2
            cy = ry + rh // 2
            arm = 14
            self.canvas.create_line(cx - arm, cy, cx + arm, cy, fill="#00E5FF", width=1)
            self.canvas.create_line(cx, cy - arm, cx, cy + arm, fill="#00E5FF", width=1)

        # 3. Safe Areas (90% Action Safe & 80% Title Safe)
        if self._guide_safe_areas:
            # 90% Action Safe
            a_w = int(rw * 0.90)
            a_h = int(rh * 0.90)
            a_x1 = rx + (rw - a_w) // 2
            a_y1 = ry + (rh - a_h) // 2
            self.canvas.create_rectangle(a_x1, a_y1, a_x1 + a_w, a_y1 + a_h, outline="#22C55E", dash=(3, 3), width=1)

            # 80% Title Safe
            t_w = int(rw * 0.80)
            t_h = int(rh * 0.80)
            t_x1 = rx + (rw - t_w) // 2
            t_y1 = ry + (rh - t_h) // 2
            self.canvas.create_rectangle(t_x1, t_y1, t_x1 + t_w, t_y1 + t_h, outline="#EAB308", dash=(3, 3), width=1)

        # 4. Aspect Frame with outer dimming
        if self._guide_aspect_frame:
            target_ratio = 16.0 / 9.0
            if self._guide_aspect_frame == "9:16":
                target_ratio = 9.0 / 16.0
            elif self._guide_aspect_frame == "1:1":
                target_ratio = 1.0
            elif self._guide_aspect_frame == "4:5":
                target_ratio = 4.0 / 5.0

            fw = rw
            fh = int(fw / target_ratio)
            if fh > rh:
                fh = rh
                fw = int(fh * target_ratio)

            fx1 = rx + (rw - fw) // 2
            fy1 = ry + (rh - fh) // 2
            fx2 = fx1 + fw
            fy2 = fy1 + fh

            # Outer dimming strips
            self.canvas.create_rectangle(rx, ry, fx1, ry + rh, fill="#000000", stipple="gray50", outline="")
            self.canvas.create_rectangle(fx2, ry, rx + rw, ry + rh, fill="#000000", stipple="gray50", outline="")
            self.canvas.create_rectangle(fx1, ry, fx2, fy1, fill="#000000", stipple="gray50", outline="")
            self.canvas.create_rectangle(fx1, fy2, fx2, ry + rh, fill="#000000", stipple="gray50", outline="")

            # Frame line
            self.canvas.create_rectangle(fx1, fy1, fx2, fy2, outline="#FFFFFF", width=1)
            self.canvas.create_text(fx1 + 6, fy1 + 10, text=self._guide_aspect_frame, fill="#FFFFFF", font=("Segoe UI", 9, "bold"), anchor="w")

    def _draw_pip_overlay(self, cw: int, ch: int):
        """Draws picture-in-picture mobile camera overlay inside Screen+Camera mode."""
        if not self._raw_camera_frame:
            return

        scale_frac = self.PIP_SIZES.get(self._pip_size_key, 0.25)
        pip_w = max(160, int(cw * scale_frac))
        cam_w, cam_h = self._raw_camera_frame.size
        aspect = cam_h / float(cam_w) if cam_w > 0 else 0.75
        pip_h = max(120, int(pip_w * aspect))

        margin = 16
        if self._pip_position == "bottom_right":
            px1 = cw - pip_w - margin
            py1 = ch - pip_h - margin
        elif self._pip_position == "bottom_left":
            px1 = margin
            py1 = ch - pip_h - margin
        elif self._pip_position == "top_left":
            px1 = margin
            py1 = margin
        else:  # top_right
            px1 = cw - pip_w - margin
            py1 = margin

        px2 = px1 + pip_w
        py2 = py1 + pip_h
        self._pip_rect = (px1, py1, px2, py2)

        # Resize camera frame for PiP
        pip_thumb = self._raw_camera_frame.resize((pip_w, pip_h), resample=Image.Resampling.BILINEAR)
        # 2 px white border with 4 px radius
        bordered = ImageOps.expand(pip_thumb, border=2, fill="#FFFFFF")
        self._cached_pip_photo = ImageTk.PhotoImage(bordered)

        self.canvas.create_image(px1 - 2, py1 - 2, image=self._cached_pip_photo, anchor="nw")

        # PiP drag handle / label
        self.canvas.create_rectangle(px1 + 4, py1 + 4, px1 + 70, py1 + 22, fill="#181818", outline="#3D3D3D")
        self.canvas.create_text(px1 + 10, py1 + 13, text="📷 Camera", fill="#FFFFFF", font=("Segoe UI", 8, "bold"), anchor="w")

    def _draw_recording_overlays(self, cw: int, ch: int):
        """Top-left REC badge with live timer."""
        tally_x = 16
        tally_y = 16
        pill_w = 144
        pill_h = 32

        # Semi-transparent dark pill with red border
        self.canvas.create_rectangle(tally_x, tally_y, tally_x + pill_w, tally_y + pill_h, fill="#181818", outline=self.tokens["rd"], width=1)
        self.canvas.create_oval(tally_x + 10, tally_y + 11, tally_x + 20, tally_y + 21, fill=self.tokens["rd"], outline="", tags="rec_dot")
        self.canvas.create_text(
            tally_x + 26, tally_y + 16,
            text=f"REC  {self._record_time_str}",
            fill="#FFFFFF",
            font=("Cascadia Mono", 12, "bold"),
            anchor="w",
            tags="rec_timer_text"
        )

    def _draw_no_signal_overlay(self, cw: int, ch: int):
        """Dimmed overlay with 'Signal lost. Reconnecting...'."""
        cx = cw // 2
        cy = ch // 2
        self.canvas.create_rectangle(cx - 150, cy - 40, cx + 150, cy + 40, fill="#181818", outline=self.tokens["yw"], width=1)
        self.canvas.create_oval(cx - 120, cy - 8, cx - 104, cy + 8, fill=self.tokens["yw"], outline="")
        self.canvas.create_text(cx - 90, cy, text="Signal lost. Reconnecting...", fill="#FFFFFF", font=("Segoe UI", 12, "bold"), anchor="w")

    def _draw_after_recording_card(self, cw: int, ch: int):
        """Card shown after recording with Play and Open Folder actions."""
        card_h = 64
        c_y2 = ch - 16
        c_y1 = c_y2 - card_h
        c_x1 = 20
        c_x2 = cw - 20
        self.canvas.create_rectangle(c_x1, c_y1, c_x2, c_y2, fill="#1E1E1E", outline=self.tokens["bd"], width=1)

        # Green check circle
        chk_cx = c_x1 + 30
        chk_cy = (c_y1 + c_y2) // 2
        self.canvas.create_oval(chk_cx - 14, chk_cy - 14, chk_cx + 14, chk_cy + 14, fill=self.tokens["gn"], outline="")
        self.canvas.create_text(chk_cx, chk_cy, text="✓", fill="#FFFFFF", font=("Segoe UI", 13, "bold"), anchor="center")

        # Title & Details
        self.canvas.create_text(c_x1 + 56, chk_cy - 10, text=f"Recording Saved: {self._after_rec_title}", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="w")
        self.canvas.create_text(c_x1 + 56, chk_cy + 10, text=self._after_rec_details, fill=self.tokens["mu"], font=("Segoe UI", 9), anchor="w")

        # Buttons on right: [Play Video] [Open Folder] [New Recording]
        btn_w = 96
        btn_h = 30
        by1 = chk_cy - btn_h // 2
        by2 = chk_cy + btn_h // 2

        b3_x2 = c_x2 - 12
        b3_x1 = b3_x2 - btn_w
        b2_x2 = b3_x1 - 8
        b2_x1 = b2_x2 - btn_w
        b1_x2 = b2_x1 - 8
        b1_x1 = b1_x2 - btn_w

        # [Play Video]
        self.canvas.create_rectangle(b1_x1, by1, b1_x2, by2, fill=self.tokens["ac"], outline=self.tokens["ac"])
        self.canvas.create_text((b1_x1 + b1_x2) // 2, chk_cy, text="▶ Play Video", fill="#FFFFFF", font=("Segoe UI", 10, "bold"), anchor="center")
        if self._on_play_cb:
            self._register_hitbox(b1_x1, by1, b1_x2, by2, self._on_play_cb)

        # [Open Folder]
        self.canvas.create_rectangle(b2_x1, by1, b2_x2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"])
        self.canvas.create_text((b2_x1 + b2_x2) // 2, chk_cy, text="📂 Open Folder", fill=self.tokens["tx"], font=("Segoe UI", 10), anchor="center")
        if self._on_open_folder_cb:
            self._register_hitbox(b2_x1, by1, b2_x2, by2, self._on_open_folder_cb)

        # [New Recording]
        self.canvas.create_rectangle(b3_x1, by1, b3_x2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"])
        self.canvas.create_text((b3_x1 + b3_x2) // 2, chk_cy, text="↺ New Rec", fill=self.tokens["tx"], font=("Segoe UI", 10), anchor="center")
        if self._on_reset_cb:
            self._register_hitbox(b3_x1, by1, b3_x2, by2, self._on_reset_cb)

    # -------------------------------------------------------------------------
    # 8. NON-VIDEO STATES (No Device, Connecting, Error, Preview Off)
    # -------------------------------------------------------------------------

    def _draw_no_device_state(self, cw: int, ch: int):
        cx, cy = cw // 2, ch // 2
        # Phone outline icon
        pw, ph = 26, 42
        px1, py1 = cx - pw // 2, cy - 50 - ph // 2
        px2, py2 = cx + pw // 2, cy - 50 + ph // 2
        self.canvas.create_rectangle(px1, py1, px2, py2, outline=self.tokens["mu"], width=2)
        self.canvas.create_oval(cx - 2, py2 - 8, cx + 2, py2 - 4, fill=self.tokens["mu"], outline="")

        self.canvas.create_text(cx, cy - 8, text="Connect your phone to start", fill=self.tokens["mu"], font=("Segoe UI", 14, "bold"), anchor="center")

        bw, bh = 144, 32
        bx1, by1 = cx - bw // 2, cy + 20
        bx2, by2 = cx + bw // 2, cy + 20 + bh
        self.canvas.create_rectangle(bx1, by1, bx2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"], width=1)
        self.canvas.create_text(cx, by1 + bh // 2, text="Scan for devices", fill=self.tokens["tx"], font=("Segoe UI", 11), anchor="center")
        if self.on_scan_devices:
            self._register_hitbox(bx1, by1, bx2, by2, self.on_scan_devices)

        link_y = by2 + 20
        self.canvas.create_text(cx, link_y, text="How to connect phone via USB or Wi-Fi", fill=self.tokens["lk"], font=("Segoe UI", 11, "underline"), anchor="center")
        if self.on_how_to_connect:
            self._register_hitbox(cx - 120, link_y - 10, cx + 120, link_y + 10, self.on_how_to_connect)

    def _draw_connecting_state(self, cw: int, ch: int):
        cx, cy = cw // 2, ch // 2
        self.canvas.create_text(cx, cy - 10, text="Connecting to your phone...", fill=self.tokens["yw"], font=("Segoe UI", 14, "bold"), anchor="center")
        self.canvas.create_text(cx, cy + 18, text="Checking ADB USB / Wi-Fi pairing...", fill=self.tokens["mu"], font=("Segoe UI", 10), anchor="center")

    def _draw_error_state(self, cw: int, ch: int):
        cx, cy = cw // 2, ch // 2
        self.canvas.create_oval(cx - 20, cy - 50, cx + 20, cy - 10, outline=self.tokens["rd"], width=2)
        self.canvas.create_text(cx, cy - 30, text="!", fill=self.tokens["rd"], font=("Segoe UI", 18, "bold"), anchor="center")

        err_text = self._error_message or "Connection failed"
        self.canvas.create_text(cx, cy + 8, text=err_text, fill=self.tokens["tx"], font=("Segoe UI", 13, "bold"), anchor="center")

        bw, bh = 140, 32
        bx1, by1 = cx - bw // 2, cy + 30
        bx2, by2 = cx + bw // 2, cy + 30 + bh
        self.canvas.create_rectangle(bx1, by1, bx2, by2, fill=self.tokens["ac"], outline=self.tokens["ac"])
        self.canvas.create_text(cx, by1 + bh // 2, text="Retry Connection", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="center")
        if self._error_fix_cb:
            self._register_hitbox(bx1, by1, bx2, by2, self._error_fix_cb)

    def _draw_preview_off_state(self, cw: int, ch: int):
        cx, cy = cw // 2, ch // 2
        self.canvas.create_text(cx, cy - 12, text="Preview is off. Recording continues.", fill=self.tokens["mu"], font=("Segoe UI", 14, "bold"), anchor="center")
        bw, bh = 130, 30
        bx1, by1 = cx - bw // 2, cy + 16
        bx2, by2 = cx + bw // 2, cy + 16 + bh
        self.canvas.create_rectangle(bx1, by1, bx2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"])
        self.canvas.create_text(cx, by1 + bh // 2, text="Turn Preview On", fill=self.tokens["tx"], font=("Segoe UI", 10), anchor="center")
        self._register_hitbox(bx1, by1, bx2, by2, self.toggle_preview_power)

    def _draw_empty_placeholder(self, cw: int, ch: int):
        cx, cy = cw // 2, ch // 2
        self.canvas.create_text(cx, cy - 10, text="Waiting for stream frames...", fill=self.tokens["mu"], font=("Segoe UI", 13, "bold"), anchor="center")
        self.canvas.create_text(cx, cy + 14, text=f"Source: {self._current_source_name}", fill=self.tokens["mu"], font=("Segoe UI", 10), anchor="center")

    # -------------------------------------------------------------------------
    # 9. INTERACTIONS & MOUSE / HITBOX HANDLING
    # -------------------------------------------------------------------------

    def _register_hitbox(self, x1: int, y1: int, x2: int, y2: int, callback: Callable[[], None]):
        self._hitboxes.append((x1, y1, x2, y2, callback))

    def _on_canvas_click(self, event):
        x, y = event.x, event.y

        # 1. Check UI hitboxes
        for x1, y1, x2, y2, cb in self._hitboxes:
            if x1 <= x <= x2 and y1 <= y <= y2:
                cb()
                return

        # 2. Check PiP Drag Start
        if self._pip_rect and self._pip_visible:
            px1, py1, px2, py2 = self._pip_rect
            if px1 <= x <= px2 and py1 <= y <= py2:
                self._is_dragging_pip = True
                self._pip_drag_start = (x, y)
                return

        # 3. Canvas Pan Drag Start
        self._is_dragging_pan = True
        self._drag_start_x = x
        self._drag_start_y = y
        self._drag_orig_pan = self._pan

    def _on_canvas_drag(self, event):
        if self._is_dragging_pip:
            # Snap PiP to nearest of the 4 corners
            cw = self.canvas.winfo_width()
            ch = self.canvas.winfo_height()
            if event.x < cw // 2 and event.y < ch // 2:
                self._pip_position = "top_left"
            elif event.x >= cw // 2 and event.y < ch // 2:
                self._pip_position = "top_right"
            elif event.x < cw // 2 and event.y >= ch // 2:
                self._pip_position = "bottom_left"
            else:
                self._pip_position = "bottom_right"
            self.redraw()
            return

        if self._is_dragging_pan:
            dx = event.x - self._drag_start_x
            dy = event.y - self._drag_start_y
            self._pan = (self._drag_orig_pan[0] + dx, self._drag_orig_pan[1] + dy)
            self.redraw()

    def _on_canvas_release(self, event):
        self._is_dragging_pip = False
        self._is_dragging_pan = False

    def _on_canvas_motion(self, event):
        x, y = event.x, event.y
        over_btn = any(x1 <= x <= x2 and y1 <= y <= y2 for x1, y1, x2, y2, _ in self._hitboxes)
        over_pip = False
        if self._pip_rect and self._pip_visible:
            px1, py1, px2, py2 = self._pip_rect
            over_pip = (px1 <= x <= px2 and py1 <= y <= py2)

        if over_btn or over_pip:
            self.canvas.configure(cursor="hand2")
        elif self._zoom > 1.05 or self._mode == "fill":
            self.canvas.configure(cursor="fleur")
        else:
            self.canvas.configure(cursor="")

    def _on_canvas_right_click(self, event):
        try:
            self.ctx_menu.tk_popup(event.x_root, event.y_root)
        finally:
            self.ctx_menu.grab_release()

    def _on_canvas_configure(self, event):
        self.redraw()

    def _on_double_click_toggle(self, event):
        """Double-click toggles between Fit and 1:1 (100%)."""
        if self._mode == "100" or abs(self._zoom - 1.0) < 0.05:
            self.set_mode("fit")
        else:
            self.set_mode("100")

    def _on_mousewheel_zoom(self, event):
        """Ctrl + MouseWheel zoom centered on cursor."""
        zoom_in_flag = (event.delta > 0)
        curr_zoom = self._zoom if self._mode == "zoom" else (self._cached_geom["scale"] if self._cached_geom else 1.0)
        factor = 1.25 if zoom_in_flag else 0.80
        new_zoom = max(0.10, min(8.00, curr_zoom * factor))

        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        content_rect = self._cached_geom["content_rect"] if self._cached_geom else (0, 0, cw, ch)

        new_pan = compute_zoom_around_cursor(
            cursor_pos=(event.x, event.y),
            old_zoom=curr_zoom,
            new_zoom=new_zoom,
            old_pan=self._pan,
            content_rect=content_rect
        )

        self._zoom = new_zoom
        self._pan = new_pan
        self._mode = "zoom"
        self.redraw()

    # -------------------------------------------------------------------------
    # 10. MODES, TRANSFORMS & ORIENTATION CONTROLS
    # -------------------------------------------------------------------------

    def set_mode(self, mode: str):
        self._mode = mode.lower()
        if self._mode in ("fit", "fill"):
            self._pan = (0, 0)
        elif self._mode == "100":
            self._zoom = 1.0
            self._pan = (0, 0)
        self.redraw()

    def set_zoom(self, scale: float):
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

    def reset_transform(self):
        self._mode = "fit"
        self._zoom = 1.0
        self._pan = (0, 0)
        self._rotation = 0
        self._flip_h = False
        self._flip_v = False
        self.redraw()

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
            self._mode = t.get("mode", "fit")
            self._zoom = t.get("zoom", 1.0)
            self._pan = t.get("pan", (0, 0))
            self._rotation = t.get("rotation", 0)
            self._flip_h = t.get("flip_h", False)
            self._flip_v = t.get("flip_v", False)
        else:
            self.reset_transform()

    # -------------------------------------------------------------------------
    # 11. GUIDES & PIP CONTROLS
    # -------------------------------------------------------------------------

    def toggle_all_guides(self):
        any_on = self._guide_rule_of_thirds or self._guide_center_cross or self._guide_safe_areas or (self._guide_aspect_frame is not None)
        if any_on:
            self._guide_rule_of_thirds = False
            self._guide_center_cross = False
            self._guide_safe_areas = False
            self._guide_aspect_frame = None
            self.btn_guides.config(fg=self.tokens["mu"])
        else:
            self._guide_rule_of_thirds = True
            self._guide_center_cross = True
            self.btn_guides.config(fg="#00E5FF")
        self.redraw()

    def toggle_guide(self, guide_type: str):
        if guide_type == "thirds":
            self._guide_rule_of_thirds = not self._guide_rule_of_thirds
        elif guide_type == "cross":
            self._guide_center_cross = not self._guide_center_cross
        elif guide_type == "safe":
            self._guide_safe_areas = not self._guide_safe_areas
        any_on = self._guide_rule_of_thirds or self._guide_center_cross or self._guide_safe_areas or (self._guide_aspect_frame is not None)
        self.btn_guides.config(fg="#00E5FF" if any_on else self.tokens["mu"])
        self.redraw()

    def set_aspect_frame(self, frame_name: Optional[str]):
        self._guide_aspect_frame = frame_name
        any_on = self._guide_rule_of_thirds or self._guide_center_cross or self._guide_safe_areas or (self._guide_aspect_frame is not None)
        self.btn_guides.config(fg="#00E5FF" if any_on else self.tokens["mu"])
        self.redraw()

    def toggle_pip_visible(self):
        self._pip_visible = not self._pip_visible
        self.redraw()

    def set_pip_position(self, pos: str):
        if pos in self.PIP_POSITIONS:
            self._pip_position = pos
            self.redraw()

    def cycle_pip_position(self):
        curr_idx = self.PIP_POSITIONS.index(self._pip_position) if self._pip_position in self.PIP_POSITIONS else 0
        next_idx = (curr_idx + 1) % len(self.PIP_POSITIONS)
        self._pip_position = self.PIP_POSITIONS[next_idx]
        self.redraw()

    def set_pip_size(self, size_key: str):
        if size_key in self.PIP_SIZES:
            self._pip_size_key = size_key
            self.redraw()

    # -------------------------------------------------------------------------
    # 12. FULLSCREEN, SNAPSHOTS, TELEMETRY
    # -------------------------------------------------------------------------

    def toggle_fullscreen(self):
        toplevel = self.winfo_toplevel()
        if not self._is_fullscreen:
            self._is_fullscreen = True
            self._pre_fs_geometry = toplevel.geometry()
            toplevel.attributes("-fullscreen", True)
            self.btn_fs.config(text="🗗", bg=self.tokens["ac"])
        else:
            self.exit_fullscreen_only()

    def exit_fullscreen_only(self):
        """Exits fullscreen ONLY — NEVER stops a recording!"""
        if self._is_fullscreen:
            self._is_fullscreen = False
            toplevel = self.winfo_toplevel()
            toplevel.attributes("-fullscreen", False)
            if self._pre_fs_geometry:
                toplevel.geometry(self._pre_fs_geometry)
            self.btn_fs.config(text="⛶", bg=self.tokens["sf"])

    def toggle_preview_power(self):
        """Toggles preview off/on for Low-CPU budget recording mode."""
        self._is_preview_off = not self._is_preview_off
        if self._is_preview_off:
            self.btn_close_prev.config(text="▶ Preview", fg=self.tokens["yw"])
            self.set_state(self.STATE_PREVIEW_OFF)
        else:
            self.btn_close_prev.config(text="✕ Preview", fg=self.tokens["mu"])
            self.set_state(self.STATE_LIVE if self._raw_source_frame else self.STATE_NO_DEVICE)

    def capture_snapshot(self):
        """Saves a full-resolution PNG (not downscaled preview) with toast notification."""
        if not self._raw_source_frame:
            messagebox.showinfo("Snapshot", "No live frame available to snapshot.")
            return

        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        snap_path = self.recordings_dir / f"SNAPSHOT_{ts}.png"

        try:
            # Full native resolution save
            self._raw_source_frame.save(snap_path, format="PNG")
            self._show_snapshot_toast(snap_path)
        except Exception as e:
            messagebox.showerror("Snapshot Error", f"Could not save snapshot: {e}")

    def copy_snapshot_to_clipboard(self):
        """Copies full-resolution snapshot image to Windows clipboard."""
        if not self._raw_source_frame:
            return
        try:
            import io
            output = io.BytesIO()
            self._raw_source_frame.convert("RGB").save(output, "BMP")
            data = output.getvalue()[14:]
            output.close()

            import win32clipboard  # optional check
            win32clipboard.OpenClipboard()
            win32clipboard.EmptyClipboard()
            win32clipboard.SetClipboardData(win32clipboard.CF_DIB, data)
            win32clipboard.CloseClipboard()
            self._show_toast_message("Snapshot copied to clipboard")
        except Exception:
            # Fallback
            self.capture_snapshot()

    def _show_snapshot_toast(self, snap_path: Path):
        """Shows non-intrusive floating toast at stage bottom."""
        toast = tk.Frame(self.canvas, bg="#1E1E1E", bd=1, relief="solid")
        toast.configure(highlightbackground=self.tokens["bd"], highlightthickness=1)

        lbl = tk.Label(toast, text=f"📸 Snapshot saved: {snap_path.name}", font=("Segoe UI", 9), fg="#FFFFFF", bg="#1E1E1E")
        lbl.pack(side="left", padx=8, pady=4)

        btn = tk.Button(
            toast,
            text="Show in Explorer",
            font=("Segoe UI", 9, "bold"),
            fg=self.tokens["lk"],
            bg="#2B2B2B",
            relief="flat",
            bd=0,
            command=lambda: subprocess.run(["explorer", f"/select,{str(snap_path)}"])
        )
        btn.pack(side="left", padx=(4, 8), pady=4)

        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        window_id = self.canvas.create_window(cw // 2, ch - 40, window=toast)
        # Auto dismiss after 4 seconds
        self.after(4000, lambda: self.canvas.delete(window_id))

    def _show_toast_message(self, text: str):
        toast = tk.Frame(self.canvas, bg="#1E1E1E", bd=1, relief="solid")
        lbl = tk.Label(toast, text=text, font=("Segoe UI", 9), fg="#FFFFFF", bg="#1E1E1E")
        lbl.pack(padx=12, pady=6)
        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        window_id = self.canvas.create_window(cw // 2, ch - 40, window=toast)
        self.after(3000, lambda: self.canvas.delete(window_id))

    def show_stream_info_dialog(self):
        """Displays technical stream metadata and geometry."""
        geom = self._cached_geom or {}
        w, h = self._source_size
        msg = (
            f"Source Name: {self._current_source_name}\n"
            f"Native Resolution: {w}x{h}\n"
            f"Measured FPS: {self._source_fps_measured} fps\n"
            f"Current Mode: {self._mode.upper()}\n"
            f"Real Scale: {geom.get('real_zoom_pct', 100)}%\n"
            f"Rotation: {self._rotation}°\n"
            f"Flip H: {self._flip_h} | Flip V: {self._flip_v}\n"
            f"Stage Canvas: {geom.get('stage_size', (0,0))[0]}x{geom.get('stage_size', (0,0))[1]}\n"
            f"Content Rect: {geom.get('content_rect', (0,0,0,0))}\n"
            f"PiP Camera: {'Visible' if self._pip_visible else 'Hidden'} ({self._pip_position})\n"
        )
        messagebox.showinfo("OBS Preview Stream Info", msg)

    def _update_telemetry_ui(self, geom: Dict[str, Any]):
        mode = geom["mode"]
        scale_pct = geom["real_zoom_pct"]

        # Zoom Button Label
        if mode == "fit":
            self.btn_zoom_lbl.config(text=f"Fit {int(round(scale_pct))}% ▾")
        elif mode == "fill":
            self.btn_zoom_lbl.config(text=f"Fill {int(round(scale_pct))}% ▾")
        else:
            self.btn_zoom_lbl.config(text=f"{int(round(scale_pct))}% ▾")

        # Mode Button Highlights
        self.btn_fit.config(bg=self.tokens["ac"] if mode == "fit" else self.tokens["sf"], fg="#FFFFFF" if mode == "fit" else self.tokens["mu"])
        self.btn_fill.config(bg=self.tokens["ac"] if mode == "fill" else self.tokens["sf"], fg="#FFFFFF" if mode == "fill" else self.tokens["mu"])
        self.btn_100.config(bg=self.tokens["ac"] if mode == "100" else self.tokens["sf"], fg="#FFFFFF" if mode == "100" else self.tokens["mu"])
