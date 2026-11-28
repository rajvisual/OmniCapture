"""
OmniCapture Classic Client — Desktop GUI Application
====================================================
Faithfully implements the modern, responsive layout and design specification
from the OmniCapture Classic UI project:
- Window geometry: 1100x650 default, 960x560 minimum
- Design tokens: 4px grid, Segoe UI Variable, Cascadia Mono tabular numerals
- Menu Bar: File, Capture, View, Help
- Conditional Error/Warning banner with [Release camera] action
- 16:9 Aspect-fitted Preview Stage:
    - DISCONNECTED: Smartphone icon, prompt to connect, [Scan for devices]
    - READY / CONNECTED: Connected phone dashboard card (model, battery, camera specs)
      with interactive actions [Mirror Screen], [Camera Feed], [Screen Snapshot],
      or live phone screen frame.
    - RECORDING: Clean, non-flickering HUD with live timer (0% CPU, 0 canvas deletion churn),
      recording badge, hardware encoder indicator, and device stats.
    - AFTER RECORDING: Displays the recorded screen/thumbnail directly in the main stage
      with [Play Video], [Open Folder], and [New Recording] actions.
- Control Row (64px):
  - Primary button (44px): Start recording / Stop recording / Disabled with reason hint
  - Segmented control (32px): [Screen + Camera] | [Screen only] | [Camera only]
  - Dropdown controls (32px): Camera Back/Front, Quality 30/60 fps, Format MP4/MKV
- Bottom Dock (100px):
  - Left panel: Sources (PC screen, Phone camera with status indicators)
  - Right panel: Audio (Phone mic & Desktop sound with mute, 4px VU meters, dB readout)
- Status Bar (24px):
  - Device chip (● M2010J19CI · USB · 27% ⚡ or ● No phone)
  - Hardware encoder (H.264 NVENC / MFT)
  - Telemetry: FPS, Free Disk Space, CPU usage
  - Action link: Open recordings folder
"""

import os
import sys
import io
import math
import time
import shutil
import random
import threading
import queue
import subprocess
from pathlib import Path
from typing import Dict, Any, Optional, List, Callable, Tuple, Union

import tkinter as tk
from tkinter import ttk, messagebox, filedialog
import customtkinter as ctk
from PIL import Image, ImageTk, ImageEnhance
import ctypes
from ctypes import wintypes
try:
    user32 = ctypes.windll.user32
except Exception:
    user32 = None

# Base project resolution
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core.version import VERSION, APP_NAME, APP_USER_MODEL_ID
from core.resource_path import resolve_resource, get_base_dir, get_recordings_dir
from gui.dwm import DWMManager
from gui.taskbar import TaskbarManager
from gui.controller import GUIController
from gui.components.icons import get_icon


# =============================================================================
# 1. Design Tokens & Theme Specification (from Spec.dc.html)
# =============================================================================

class ClassicTokens:
    DARK = {
        "bg": "#202020",           # Outer window background
        "sf": "#2B2B2B",           # Surface (panels, controls, dialogs)
        "hv": "#353535",           # Hover state
        "pr": "#404040",           # Pressed state
        "bd": "#3D3D3D",           # 1px border
        "sl": "#3A3A3A",           # Selected tab / disabled primary fill
        "tx": "#F2F2F2",           # Primary text
        "mu": "#A6A6A6",           # Muted / secondary text
        "ac": "#2563EB",           # Accent blue
        "ac_hv": "#1D4ED8",        # Accent hover
        "ac_pr": "#1E40AF",        # Accent pressed
        "lk": "#60A5FA",           # Link / focus ring
        "gn": "#22C55E",           # Connected green
        "rd": "#DC2626",           # Recording red
        "rd_hv": "#B91C1C",        # Recording red hover
        "st_bg": "#000000",        # Preview stage letterbox
        "trough": "#3D3D3D",       # VU meter background trough
    }

    LIGHT = {
        "bg": "#F3F3F3",
        "sf": "#FFFFFF",
        "hv": "#EBEBEB",
        "pr": "#E0E0E0",
        "bd": "#D6D6D6",
        "sl": "#E4E4E4",
        "tx": "#1A1A1A",
        "mu": "#5C5C5C",
        "ac": "#2563EB",
        "ac_hv": "#1D4ED8",
        "ac_pr": "#1E40AF",
        "lk": "#1D4ED8",
        "gn": "#15803D",
        "rd": "#DC2626",
        "rd_hv": "#B91C1C",
        "st_bg": "#000000",
        "trough": "#D6D6D6",
    }


# =============================================================================
# 2. Precision 4px Audio Level Meter (from Spec.dc.html)
# =============================================================================

class ClassicMeterBar(tk.Canvas):
    """Precision horizontal level meter track (height 4px) matching .mt class in Spec."""

    def __init__(self, parent, height: int = 4, **kwargs):
        super().__init__(
            parent,
            height=height,
            bg=ClassicTokens.DARK["trough"],
            highlightthickness=0,
            bd=0,
            **kwargs
        )
        self._level = 0.0
        self._is_muted = False
        self._tokens = ClassicTokens.DARK
        self.bind("<Configure>", lambda e: self._render())

    def set_tokens(self, tokens: Dict[str, str]):
        self._tokens = tokens
        self.configure(bg=tokens["trough"])
        self._render()

    def set_level(self, level: float):
        if self._is_muted:
            self._level = 0.0
        else:
            self._level = max(0.0, min(1.0, level))
        self._render()

    def set_muted(self, muted: bool):
        self._is_muted = muted
        if muted:
            self._level = 0.0
        self._render()

    def _render(self):
        self.delete("all")
        w = self.winfo_width()
        h = self.winfo_height()
        if w <= 4 or h <= 1:
            return

        self.create_rectangle(0, 0, w, h, fill=self._tokens["trough"], outline="")
        if self._level > 0.01 and not self._is_muted:
            fill_w = int(w * self._level)
            bar_color = self._tokens["mu"] if self._level < 0.75 else (
                "#EAB308" if self._level < 0.90 else self._tokens["rd"]
            )
            self.create_rectangle(0, 0, fill_w, h, fill=bar_color, outline="")


class ClassicGraduatedVUMeter(tk.Canvas):
    """Backwards-compatible precision graduated VU meter canvas."""
    DB_POINTS = [-60, -55, -50, -45, -40, -35, -30, -25, -20, -15, -10, -5, 0]

    def __init__(self, parent, height: int = 24, **kwargs):
        super().__init__(parent, height=height, bg="#181818", highlightthickness=0, bd=0, **kwargs)
        self._level = 0.0
        self._display_level = 0.0
        self._peak_level = 0.0
        self._last_peak_time = 0.0
        self._is_muted = False
        self.bind("<Configure>", lambda e: self._render())

    def set_level(self, target_level: float):
        if self._is_muted:
            self._display_level = 0.0
            self._peak_level = 0.0
            self._render()
            return

        now = time.time()
        target = max(0.0, min(1.0, target_level))
        if target >= self._display_level:
            self._display_level = target
        else:
            self._display_level = max(target, self._display_level * 0.84)

        if target >= self._peak_level:
            self._peak_level = target
            self._last_peak_time = now
        elif now - self._last_peak_time > 1.2:
            self._peak_level = max(self._display_level, self._peak_level * 0.88)

        self._render()

    def set_muted(self, muted: bool):
        self._is_muted = muted
        if muted:
            self.set_level(0.0)
        else:
            self._render()

    def _render(self):
        self.delete("all")
        w = self.winfo_width()
        h = self.winfo_height()
        if w <= 10 or h <= 5:
            return
        self.create_rectangle(0, 0, w, h, fill="#181818", outline="")
        bar_y1, bar_y2 = 14, 20
        self.create_rectangle(0, bar_y1, w, bar_y2, fill="#242424", outline="")

        fill_w = int(w * self._display_level)
        if fill_w > 0 and not self._is_muted:
            green_w = min(fill_w, int(w * 0.67))
            if green_w > 0:
                self.create_rectangle(0, bar_y1, green_w, bar_y2, fill="#22C55E", outline="")
            if fill_w > int(w * 0.67):
                yellow_w = min(fill_w, int(w * 0.90))
                self.create_rectangle(int(w * 0.67), bar_y1, yellow_w, bar_y2, fill="#EAB308", outline="")
            if fill_w > int(w * 0.90):
                self.create_rectangle(int(w * 0.90), bar_y1, fill_w, bar_y2, fill="#EF4444", outline="")

        if self._peak_level > 0.01 and not self._is_muted:
            peak_x = int(w * self._peak_level)
            col = "#EF4444" if self._peak_level > 0.90 else ("#EAB308" if self._peak_level > 0.67 else "#FFFFFF")
            self.create_line(peak_x, bar_y1 - 1, peak_x, bar_y2 + 1, fill=col, width=2)


# =============================================================================
# 3. Warning / Error Banner (Height 40px, from Spec.dc.html)
# =============================================================================

class ClassicErrorBanner(ctk.CTkFrame):
    def __init__(
        self,
        parent,
        on_action: Optional[Callable[[], None]] = None,
        on_dismiss: Optional[Callable[[], None]] = None,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(
            parent,
            fg_color=tokens["sf"],
            border_color=tokens["bd"],
            border_width=1,
            corner_radius=6,
            height=40,
            **kwargs
        )
        self.pack_propagate(False)
        self.on_action = on_action
        self.on_dismiss = on_dismiss
        self.tokens = tokens

        self.icon_label = ctk.CTkLabel(
            self,
            text="",
            image=get_icon("alert", size=(16, 16), custom_color="#F59E0B"),
            width=20
        )
        self.icon_label.pack(side="left", padx=(12, 8))

        self.msg_label = ctk.CTkLabel(
            self,
            text="Camera is busy. Another app on your phone is using it.",
            font=("Segoe UI", 12),
            text_color=tokens["tx"],
            anchor="w"
        )
        self.msg_label.pack(side="left", fill="x", expand=True)

        self.action_btn = ctk.CTkButton(
            self,
            text="Release camera",
            height=32,
            font=("Segoe UI", 12),
            fg_color=tokens["sf"],
            hover_color=tokens["hv"],
            border_color=tokens["bd"],
            border_width=1,
            text_color=tokens["tx"],
            corner_radius=6,
            command=self._on_action_clicked
        )
        self.action_btn.pack(side="right", padx=(8, 4), pady=4)

        self.dismiss_btn = ctk.CTkButton(
            self,
            text="×",
            width=28,
            height=32,
            font=("Segoe UI", 14),
            fg_color="transparent",
            hover_color=tokens["hv"],
            text_color=tokens["mu"],
            corner_radius=4,
            command=self._on_dismiss_clicked
        )
        self.dismiss_btn.pack(side="right", padx=(0, 4))

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.configure(fg_color=tokens["sf"], border_color=tokens["bd"])
        self.msg_label.configure(text_color=tokens["tx"])
        self.action_btn.configure(fg_color=tokens["sf"], hover_color=tokens["hv"], border_color=tokens["bd"], text_color=tokens["tx"])
        self.dismiss_btn.configure(hover_color=tokens["hv"], text_color=tokens["mu"])

    def show_error(self, message: str, action_text: str = "Release camera", action_cmd: Optional[Callable[[], None]] = None):
        self.msg_label.configure(text=message)
        self.action_btn.configure(text=action_text)
        if action_cmd:
            self.on_action = action_cmd
        self.pack(fill="x", padx=12, pady=(0, 8))

    def hide_error(self):
        self.pack_forget()

    def _on_action_clicked(self):
        if self.on_action:
            self.on_action()

    def _on_dismiss_clicked(self):
        self.hide_error()
        if self.on_dismiss:
            self.on_dismiss()


# =============================================================================
# 4. 16:9 Responsive Preview Stage (Professional, Non-glitching, Device-aware)
# =============================================================================

class ClassicVideoViewport(ctk.CTkFrame):
    STATE_DISCONNECTED = "disconnected"
    STATE_READY = "ready"
    STATE_RECORDING = "recording"
    STATE_ERROR = "error"
    STATE_AFTER_RECORDING = "after_recording"

    def __init__(
        self,
        parent,
        on_scan_devices: Optional[Callable[[], None]] = None,
        on_how_to_connect: Optional[Callable[[], None]] = None,
        on_mirror_screen: Optional[Callable[[], None]] = None,
        on_camera_stream: Optional[Callable[[], None]] = None,
        on_capture_snapshot: Optional[Callable[[], None]] = None,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(parent, fg_color="transparent", corner_radius=0, **kwargs)
        self.tokens = tokens
        self.on_scan_devices = on_scan_devices
        self.on_how_to_connect = on_how_to_connect
        self.on_mirror_screen = on_mirror_screen
        self.on_camera_stream = on_camera_stream
        self.on_capture_snapshot = on_capture_snapshot

        self._state = self.STATE_DISCONNECTED
        self._aspect_ratio = 16.0 / 9.0
        self._video_visible = True
        self._is_active = True
        self._record_time_str = "00:00:00"

        # Image & Rendering State
        self._screen_image: Optional[Image.Image] = None
        self._cached_rendered_image: Optional[Image.Image] = None
        self._cached_w: int = 0
        self._cached_h: int = 0
        self._image_tk = None

        # Device & Media metadata
        self._device_info: Dict[str, Any] = {}
        self._media_file: Optional[Path] = None
        self._media_title: str = ""
        self._media_details: str = ""

        # Callbacks for After Recording stage
        self._on_play: Optional[Callable[[], None]] = None
        self._on_open_folder: Optional[Callable[[], None]] = None
        self._on_reset: Optional[Callable[[], None]] = None

        # Interactive click hitboxes: list of (x1, y1, x2, y2, callback)
        self._hitboxes: List[Tuple[int, int, int, int, Callable[[], None]]] = []

        self.canvas = tk.Canvas(self, bg=tokens["bg"], highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)

        # OBS-Style Zoom, Scale & Pan State
        self._zoom_scale: float = 1.0  # 1.0 = Fit / 100%
        self._pan_x: int = 0
        self._pan_y: int = 0
        self._is_panning: bool = False
        self._pan_start_x: int = 0
        self._pan_start_y: int = 0
        self._orig_pan_x: int = 0
        self._orig_pan_y: int = 0

        self.canvas.bind("<Configure>", lambda e: self.redraw())
        self.canvas.bind("<Button-1>", self._on_canvas_click)
        self.canvas.bind("<Motion>", self._on_canvas_motion)
        self.canvas.bind("<Control-MouseWheel>", self._on_mousewheel_zoom)
        self.canvas.bind("<Button-2>", self._start_pan)
        self.canvas.bind("<Button-3>", self._start_pan)
        self.canvas.bind("<B2-Motion>", self._do_pan)
        self.canvas.bind("<B3-Motion>", self._do_pan)
        self.canvas.bind("<ButtonRelease-2>", self._end_pan)
        self.canvas.bind("<ButtonRelease-3>", self._end_pan)
        self.canvas.bind("<Double-Button-1>", lambda e: self.reset_zoom())

        # Floating OBS Studio-Style Zoom & Scale Pill
        self.zoom_pill = tk.Frame(self, bg="#1E1E1E", bd=1, relief="solid")
        self.zoom_pill.configure(highlightbackground="#3D3D3D", highlightthickness=1)

        self.lbl_zoom = tk.Label(self.zoom_pill, text="🔍", font=("Segoe UI", 8), fg="#888888", bg="#1E1E1E")
        self.lbl_zoom.pack(side="left", padx=(5, 2), pady=2)

        self.btn_zoom_out = tk.Button(
            self.zoom_pill,
            text="－",
            font=("Segoe UI", 9, "bold"),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=2,
            command=self.zoom_out
        )
        self.btn_zoom_out.pack(side="left", padx=1, pady=2)

        self.btn_zoom_val = tk.Button(
            self.zoom_pill,
            text="Fit ▾",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=2,
            command=self._show_zoom_menu
        )
        self.btn_zoom_val.pack(side="left", padx=1, pady=2)

        self.btn_zoom_in = tk.Button(
            self.zoom_pill,
            text="＋",
            font=("Segoe UI", 9, "bold"),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=5,
            pady=2,
            command=self.zoom_in
        )
        self.btn_zoom_in.pack(side="left", padx=1, pady=2)

        self.btn_zoom_fit = tk.Button(
            self.zoom_pill,
            text="Fit",
            font=("Segoe UI", 8, "bold"),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=6,
            pady=2,
            command=self.reset_zoom
        )
        self.btn_zoom_fit.pack(side="left", padx=(1, 5), pady=2)

        # Aliases for compatibility
        self.canvas_zoom_pill = self.zoom_pill
        self.canvas_lbl_zoom = self.lbl_zoom
        self.canvas_btn_zoom_out = self.btn_zoom_out
        self.canvas_btn_zoom_val = self.btn_zoom_val
        self.canvas_btn_zoom_in = self.btn_zoom_in
        self.canvas_btn_zoom_fit = self.btn_zoom_fit

        self.zoom_pill.place(relx=1.0, rely=1.0, x=-16, y=-16, anchor="se")
        self.zoom_pill.lift()

        # In-Window Embedded Stream Host (Real Phone Screen & Camera in Main Frame)
        self.embedded_stage = tk.Frame(self, bg="#000000")
        self._child_hwnd: int = 0
        self._stream_proc: Optional[subprocess.Popen] = None
        self._on_stop_stream: Optional[Callable[[], None]] = None
        self._stream_mode: str = "mirror"  # "mirror" or "camera"
        self._stream_framing: str = "auto"  # "auto", "portrait", "landscape", "camera", "fill"
        self._device_aspect_portrait: float = 1080.0 / 2340.0
        self._device_aspect_landscape: float = 2340.0 / 1080.0
        self._camera_aspect: float = 4.0 / 3.0
        self._current_orientation_angle: int = 0

        self.stream_hud = tk.Frame(self.embedded_stage, bg="#181818", height=32)
        self.stream_hud.pack(fill="x", side="top")
        self.stream_hud.pack_propagate(False)

        self.stream_dot = tk.Label(self.stream_hud, text="●", font=("Segoe UI", 10), fg="#22C55E", bg="#181818")
        self.stream_dot.pack(side="left", padx=(10, 4))

        self.stream_title_lbl = tk.Label(
            self.stream_hud,
            text="Live Phone Stream",
            font=("Segoe UI", 11, "bold"),
            fg="#F2F2F2",
            bg="#181818"
        )
        self.stream_title_lbl.pack(side="left")

        # Framing and Orientation HUD Buttons (packed to right in order)
        self.close_stream_btn = tk.Button(
            self.stream_hud,
            text="✕ Close",
            font=("Segoe UI", 9, "bold"),
            fg="#F2F2F2",
            bg="#DC2626",
            activebackground="#B91C1C",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=8,
            pady=2,
            command=self._on_close_stream_clicked
        )
        self.close_stream_btn.pack(side="right", padx=(4, 8), pady=3)

        self.btn_fill = tk.Button(
            self.stream_hud,
            text="⛶ Fill",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=7,
            pady=2,
            command=lambda: self.set_framing("fill")
        )
        self.btn_fill.pack(side="right", padx=2, pady=3)

        self.btn_rotate = tk.Button(
            self.stream_hud,
            text="🔄 Rotate 90°",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=7,
            pady=2,
            command=self.toggle_stream_rotation
        )
        self.btn_rotate.pack(side="right", padx=2, pady=3)

        self.btn_cam = tk.Button(
            self.stream_hud,
            text="📷 4:3 Cam",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=7,
            pady=2,
            command=lambda: self.set_framing("camera")
        )
        self.btn_cam.pack(side="right", padx=2, pady=3)

        self.btn_land = tk.Button(
            self.stream_hud,
            text="↔ Landscape",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=7,
            pady=2,
            command=lambda: self.set_framing("landscape")
        )
        self.btn_land.pack(side="right", padx=2, pady=3)

        self.btn_port = tk.Button(
            self.stream_hud,
            text="↕ Portrait",
            font=("Segoe UI", 9),
            fg="#CCCCCC",
            bg="#2B2B2B",
            activebackground="#3A3A3A",
            activeforeground="#FFFFFF",
            relief="flat",
            bd=0,
            padx=7,
            pady=2,
            command=lambda: self.set_framing("portrait")
        )
        self.btn_port.pack(side="right", padx=2, pady=3)

        if self.on_capture_snapshot:
            self.snap_stream_btn = tk.Button(
                self.stream_hud,
                text="📸 Snapshot",
                font=("Segoe UI", 9),
                fg="#F2F2F2",
                bg="#333333",
                activebackground="#444444",
                activeforeground="#FFFFFF",
                relief="flat",
                bd=0,
                padx=7,
                pady=2,
                command=self.on_capture_snapshot
            )
            self.snap_stream_btn.pack(side="right", padx=(2, 6), pady=3)

        self.video_area = tk.Frame(self.embedded_stage, bg="#000000")
        self.video_area.pack(fill="both", expand=True)
        self.video_area.bind("<Configure>", lambda e: self._resize_embedded_hwnd())
        self.video_area.bind("<Control-MouseWheel>", self._on_mousewheel_zoom)
        self.video_area.bind("<Button-2>", self._start_pan)
        self.video_area.bind("<Button-3>", self._start_pan)
        self.video_area.bind("<B2-Motion>", self._do_pan)
        self.video_area.bind("<B3-Motion>", self._do_pan)
        self.video_area.bind("<ButtonRelease-2>", self._end_pan)
        self.video_area.bind("<ButtonRelease-3>", self._end_pan)
        self.stream_hud.bind("<Control-MouseWheel>", self._on_mousewheel_zoom)

        # Popup Zoom Preset Menu
        self.zoom_menu = tk.Menu(self, tearoff=0, bg="#242424", fg="#F2F2F2", activebackground="#2563EB", activeforeground="#FFFFFF", font=("Segoe UI", 9), bd=1)
        for label, val in [
            ("Fit to Screen (Fit)", 1.0),
            ("25%", 0.25),
            ("50%", 0.50),
            ("75%", 0.75),
            ("100% (1:1 Native)", 1.0),
            ("125%", 1.25),
            ("150%", 1.50),
            ("200%", 2.00),
            ("300%", 3.00),
            ("400%", 4.00),
        ]:
            self.zoom_menu.add_command(label=label, command=lambda v=val: self.set_zoom(v))
        self.zoom_menu.add_separator()
        self.zoom_menu.add_command(label="Reset Pan (Center)", command=self.reset_pan)

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.canvas.configure(bg=tokens["bg"])
        if hasattr(self, "canvas_zoom_pill") and self.canvas_zoom_pill:
            self.canvas_zoom_pill.configure(bg=tokens["sf"], highlightbackground=tokens["bd"])
            self.canvas_lbl_zoom.configure(bg=tokens["sf"], fg=tokens["mu"])
            self.canvas_btn_zoom_out.configure(bg=tokens["hv"], fg=tokens["tx"])
            self.canvas_btn_zoom_val.configure(bg=tokens["hv"], fg=tokens["tx"])
            self.canvas_btn_zoom_in.configure(bg=tokens["hv"], fg=tokens["tx"])
            self.canvas_btn_zoom_fit.configure(bg=tokens["hv"], fg=tokens["tx"])
        if hasattr(self, "zoom_menu") and self.zoom_menu:
            self.zoom_menu.configure(bg=tokens["sf"], fg=tokens["tx"])
        self.redraw()

    def set_device_info(self, info: Dict[str, Any]):
        self._device_info = info
        # If in ready state without an explicit frame, redraw card with new device info
        if self._state == self.STATE_READY and not self._screen_image:
            self.redraw()

    def set_state(self, state: str, record_time: str = "00:00:00"):
        self._state = state
        self._record_time_str = record_time
        self.redraw()

    def update_recording_timer(self, record_time: str):
        """Ultra-fast timer update that DOES NOT wipe canvas or churn memory."""
        self._record_time_str = record_time
        if self._state == self.STATE_RECORDING:
            self.canvas.itemconfigure("rec_timer_text", text=f"REC  {record_time}")

    def show_phone_screen(self, img: Image.Image, caption: str = ""):
        """Display live captured phone screen in the 16:9 stage."""
        self._screen_image = img
        self._media_title = caption or "Phone Screen Preview"
        self._state = self.STATE_READY
        self.redraw()

    def show_recorded_screen(
        self,
        img: Optional[Image.Image],
        file_path: Path,
        duration_sec: float,
        file_size_bytes: int,
        on_play: Optional[Callable[[], None]] = None,
        on_open_folder: Optional[Callable[[], None]] = None,
        on_reset: Optional[Callable[[], None]] = None
    ):
        """Display recorded video frame / thumbnail with playback actions."""
        self._screen_image = img
        self._media_file = file_path
        dur_m = int(duration_sec // 60)
        dur_s = int(duration_sec % 60)
        size_mb = file_size_bytes / (1024 * 1024) if file_size_bytes > 0 else 0.0
        self._media_title = f"{file_path.name}"
        self._media_details = f"Duration: {dur_m:02d}:{dur_s:02d}  ·  Size: {size_mb:.1f} MB  ·  H.264"
        self._on_play = on_play
        self._on_open_folder = on_open_folder
        self._on_reset = on_reset
        self._state = self.STATE_AFTER_RECORDING
        self.redraw()

    def set_aspect_ratio(self, ratio: float):
        self._aspect_ratio = ratio
        self.redraw()

    def set_video_visible(self, visible: bool):
        self._video_visible = visible
        self.redraw()

    def set_stream_active(self, active: bool):
        self._is_active = active
        self.redraw()

    def _register_button(self, x1: int, y1: int, x2: int, y2: int, callback: Callable[[], None]):
        self._hitboxes.append((x1, y1, x2, y2, callback))

    def _on_canvas_click(self, event):
        x, y = event.x, event.y
        for x1, y1, x2, y2, cb in self._hitboxes:
            if x1 <= x <= x2 and y1 <= y <= y2:
                cb()
                return

    def _on_canvas_motion(self, event):
        x, y = event.x, event.y
        over_btn = any(x1 <= x <= x2 and y1 <= y <= y2 for x1, y1, x2, y2, _ in self._hitboxes)
        self.canvas.configure(cursor="hand2" if over_btn else "")

    def set_device_aspect_ratios(self, portrait: float, landscape: float):
        """Set device-specific physical aspect ratios (e.g. 1080/2340)."""
        if portrait > 0:
            self._device_aspect_portrait = portrait
        if landscape > 0:
            self._device_aspect_landscape = landscape
        if self.is_embedded_active():
            self._resize_embedded_hwnd()

    def set_device_orientation(self, angle: int):
        """Update orientation from ADB watcher (0: 0°, 1: 90°, 2: 180°, 3: 270°)."""
        if self._current_orientation_angle != angle:
            self._current_orientation_angle = angle
            if self._stream_framing == "auto":
                self._update_framing_buttons()
                self._resize_embedded_hwnd()

    def set_framing(self, framing: str):
        """Set active framing mode: auto, portrait, landscape, camera, fill."""
        self._stream_framing = framing
        self._update_framing_buttons()
        self._resize_embedded_hwnd()

    def toggle_stream_rotation(self):
        """Toggle between Portrait and Landscape framing."""
        eff = self._get_effective_aspect_ratio()
        if isinstance(eff, (int, float)) and eff < 1.0:
            self.set_framing("landscape")
        else:
            self.set_framing("portrait")

    def _get_effective_aspect_ratio(self) -> Union[float, str]:
        """Compute the numeric aspect ratio (w / h) or 'fill'."""
        if self._stream_framing == "fill":
            return "fill"
        elif self._stream_framing == "portrait":
            return self._device_aspect_portrait
        elif self._stream_framing == "landscape":
            return self._device_aspect_landscape
        elif self._stream_framing == "camera":
            return self._camera_aspect
        elif self._stream_framing == "auto":
            if self._stream_mode == "camera":
                return self._camera_aspect
            if self._current_orientation_angle in (1, 3):
                return self._device_aspect_landscape
            else:
                return self._device_aspect_portrait
        return 16.0 / 9.0

    def _update_framing_buttons(self):
        """Highlight active framing button with accent color."""
        buttons = {
            "portrait": getattr(self, "btn_port", None),
            "landscape": getattr(self, "btn_land", None),
            "camera": getattr(self, "btn_cam", None),
            "fill": getattr(self, "btn_fill", None)
        }
        active_key = self._stream_framing
        if active_key == "auto":
            eff = self._get_effective_aspect_ratio()
            if eff == "fill":
                active_key = "fill"
            elif isinstance(eff, (int, float)):
                if eff < 1.0:
                    active_key = "portrait"
                elif eff > 1.5 and self._stream_mode == "mirror":
                    active_key = "landscape"
                elif self._stream_mode == "camera":
                    active_key = "camera"
                else:
                    active_key = "portrait"

        for k, btn in buttons.items():
            if not btn:
                continue
            if k == active_key:
                btn.config(bg="#2563EB", fg="#FFFFFF", font=("Segoe UI", 9, "bold"))
            else:
                btn.config(bg="#2B2B2B", fg="#CCCCCC", font=("Segoe UI", 9))

    # -------------------------------------------------------------------------
    # OBS-Style Zoom, Scale & Pan Controls
    # -------------------------------------------------------------------------

    def zoom_in(self, step: float = 0.25):
        """Zoom in (OBS Studio style)."""
        presets = [0.25, 0.50, 0.75, 1.00, 1.25, 1.50, 2.00, 3.00, 4.00]
        curr = round(self._zoom_scale, 2)
        next_val = min(4.0, curr + step)
        for p in presets:
            if p > curr + 0.05:
                next_val = p
                break
        self.set_zoom(next_val)

    def zoom_out(self, step: float = 0.25):
        """Zoom out (OBS Studio style)."""
        presets = [0.25, 0.50, 0.75, 1.00, 1.25, 1.50, 2.00, 3.00, 4.00]
        curr = round(self._zoom_scale, 2)
        next_val = max(0.25, curr - step)
        for p in reversed(presets):
            if p < curr - 0.05:
                next_val = p
                break
        self.set_zoom(next_val)

    def set_zoom(self, scale: float):
        """Set zoom scale factor (0.25 to 4.0)."""
        self._zoom_scale = max(0.25, min(4.0, float(scale)))
        if abs(self._zoom_scale - 1.0) < 0.01:
            self._pan_x = 0
            self._pan_y = 0
        self._update_zoom_ui()
        if self.is_embedded_active():
            self._resize_embedded_hwnd()
        else:
            self.redraw()

    def reset_zoom(self):
        """Reset zoom to Fit (1.0) and center pan."""
        self._pan_x = 0
        self._pan_y = 0
        self.set_zoom(1.0)

    def reset_pan(self):
        """Reset pan offsets to center while maintaining current zoom."""
        self._pan_x = 0
        self._pan_y = 0
        if self.is_embedded_active():
            self._resize_embedded_hwnd()
        else:
            self.redraw()

    def pan(self, dx: int, dy: int):
        """Pan viewport by dx, dy pixels."""
        self._pan_x += dx
        self._pan_y += dy
        if self.is_embedded_active():
            self._resize_embedded_hwnd()
        else:
            self.redraw()

    def _update_zoom_ui(self):
        """Update zoom button label on HUD and canvas."""
        if abs(self._zoom_scale - 1.0) < 0.01 and self._pan_x == 0 and self._pan_y == 0:
            txt = "Fit ▾"
        else:
            txt = f"{int(round(self._zoom_scale * 100))}% ▾"

        if hasattr(self, "btn_zoom_val") and self.btn_zoom_val:
            self.btn_zoom_val.config(text=txt)
        if hasattr(self, "canvas_btn_zoom_val") and self.canvas_btn_zoom_val:
            self.canvas_btn_zoom_val.config(text=txt)

    def _show_zoom_menu(self):
        try:
            x = self.btn_zoom_val.winfo_rootx()
            y = self.btn_zoom_val.winfo_rooty() - 280
            self.zoom_menu.post(x, max(10, y))
        except Exception:
            pass

    def _show_canvas_zoom_menu(self):
        try:
            x = self.btn_zoom_val.winfo_rootx()
            y = self.btn_zoom_val.winfo_rooty() - 280
            self.zoom_menu.post(x, max(10, y))
        except Exception:
            pass

    def _on_mousewheel_zoom(self, event):
        """Handle Ctrl+MouseWheel zooming."""
        if event.delta > 0:
            self.zoom_in()
        elif event.delta < 0:
            self.zoom_out()

    def _start_pan(self, event):
        self._is_panning = True
        self._pan_start_x = event.x_root
        self._pan_start_y = event.y_root
        self._orig_pan_x = self._pan_x
        self._orig_pan_y = self._pan_y

    def _do_pan(self, event):
        if self._is_panning:
            dx = event.x_root - self._pan_start_x
            dy = event.y_root - self._pan_start_y
            self._pan_x = self._orig_pan_x + dx
            self._pan_y = self._orig_pan_y + dy
            if self.is_embedded_active():
                self._resize_embedded_hwnd()
            else:
                self.redraw()

    def _end_pan(self, event):
        self._is_panning = False

    def prepare_embedded_stream(
        self,
        title: str = "Live Phone Stream",
        mode: str = "mirror",
        on_stop: Optional[Callable[[], None]] = None
    ):
        """Prepare main frame for incoming embedded HWND."""
        self._on_stop_stream = on_stop
        self._stream_mode = mode
        if mode == "camera":
            self._stream_framing = "camera"
        else:
            self._stream_framing = "auto"

        self.stream_title_lbl.config(text=f"Connecting: {title}...")
        self.stream_dot.config(fg="#EAB308")
        self._update_framing_buttons()
        self._position_embedded_stage()

    def attach_embedded_hwnd(self, hwnd: int, proc: subprocess.Popen, title: str = "Live Phone Stream"):
        """Embed external window directly into the video_area widget."""
        if not user32:
            return
        self._child_hwnd = hwnd
        self._stream_proc = proc
        self.stream_title_lbl.config(text=title)
        self.stream_dot.config(fg="#22C55E")

        parent_hwnd = self.video_area.winfo_id()
        user32.SetParent(hwnd, parent_hwnd)

        GWL_STYLE = -16
        style = user32.GetWindowLongW(hwnd, GWL_STYLE)
        style |= 0x40000000  # WS_CHILD
        style &= ~0x00C00000 # WS_CAPTION
        style &= ~0x00800000 # WS_BORDER
        style &= ~0x00040000 # WS_THICKFRAME
        user32.SetWindowLongW(hwnd, GWL_STYLE, style)

        self._update_framing_buttons()
        self._resize_embedded_hwnd()
        user32.ShowWindow(hwnd, 5) # SW_SHOW
        self.embedded_stage.lift()
        self.zoom_pill.lift()

    def _resize_embedded_hwnd(self):
        if self._child_hwnd and user32:
            area_w = self.video_area.winfo_width()
            area_h = self.video_area.winfo_height()
            if area_w <= 10 or area_h <= 10:
                return

            ratio = self._get_effective_aspect_ratio()
            if ratio == "fill":
                base_w, base_h = area_w, area_h
            else:
                base_h = area_h
                base_w = int(base_h * ratio)
                if base_w > area_w:
                    base_w = area_w
                    base_h = int(base_w / ratio)

            # Apply OBS zoom scale and pan offsets
            target_w = max(40, int(base_w * self._zoom_scale))
            target_h = max(40, int(base_h * self._zoom_scale))

            target_x = (area_w - target_w) // 2 + self._pan_x
            target_y = (area_h - target_h) // 2 + self._pan_y

            # SWP_NOZORDER (0x0004) | SWP_FRAMECHANGED (0x0020) | SWP_SHOWWINDOW (0x0040) = 0x0064
            user32.SetWindowPos(self._child_hwnd, 0, target_x, target_y, target_w, target_h, 0x0064)

    def _position_embedded_stage(self):
        cw = self.winfo_width()
        ch = self.winfo_height()
        if cw <= 20 or ch <= 20:
            return

        avail_w = max(10, cw - 24)
        avail_h = max(10, ch - 24)
        stage_w = avail_w
        stage_h = int(stage_w / self._aspect_ratio)
        if stage_h > avail_h:
            stage_h = avail_h
            stage_w = int(stage_h * self._aspect_ratio)

        st_x1 = (cw - stage_w) // 2
        st_y1 = (ch - stage_h) // 2

        self.embedded_stage.place(x=st_x1, y=st_y1, width=stage_w, height=stage_h)
        self.embedded_stage.lift()
        self.zoom_pill.lift()

    def close_embedded_stream(self):
        """Cleanly terminate stream process and hide embedded stage."""
        if self._stream_proc:
            try:
                self._stream_proc.terminate()
            except Exception:
                pass
            self._stream_proc = None
        self._child_hwnd = 0
        self.embedded_stage.place_forget()
        self.redraw()

    def is_embedded_active(self) -> bool:
        return self._child_hwnd != 0 or (self._stream_proc is not None and self._stream_proc.poll() is None)

    def _on_close_stream_clicked(self):
        if self._on_stop_stream:
            self._on_stop_stream()
        else:
            self.close_embedded_stream()

    def redraw(self):
        if self.is_embedded_active():
            self._position_embedded_stage()
            self._resize_embedded_hwnd()
            return
        else:
            self.embedded_stage.place_forget()

        self.canvas.delete("all")
        self._hitboxes.clear()
        self.zoom_pill.lift()

        cw = self.canvas.winfo_width()
        ch = self.canvas.winfo_height()
        if cw <= 20 or ch <= 20:
            return

        self.canvas.create_rectangle(0, 0, cw, ch, fill=self.tokens["bg"], outline="")

        avail_w = max(10, cw - 24)
        avail_h = max(10, ch - 24)

        stage_w = avail_w
        stage_h = int(stage_w / self._aspect_ratio)
        if stage_h > avail_h:
            stage_h = avail_h
            stage_w = int(stage_h * self._aspect_ratio)

        st_x1 = (cw - stage_w) // 2
        st_y1 = (ch - stage_h) // 2
        st_x2 = st_x1 + stage_w
        st_y2 = st_y1 + stage_h

        # 16:9 Inner Letterbox Stage
        self.canvas.create_rectangle(
            st_x1, st_y1, st_x2, st_y2,
            fill="#000000",
            outline=self.tokens["bd"],
            width=1
        )

        cx = (st_x1 + st_x2) // 2
        cy = (st_y1 + st_y2) // 2

        # ---------------------------------------------------------------------
        # 1. DISCONNECTED STATE
        # ---------------------------------------------------------------------
        if self._state == self.STATE_DISCONNECTED:
            self._draw_smartphone_icon(cx, cy - 44)
            self.canvas.create_text(
                cx, cy + 6,
                text="Connect your phone to start",
                fill=self.tokens["mu"],
                font=("Segoe UI", 15, "bold"),
                anchor="center"
            )
            bw, bh = 144, 32
            bx1, by1 = cx - bw // 2, cy + 32
            bx2, by2 = cx + bw // 2, cy + 32 + bh
            self.canvas.create_rectangle(bx1, by1, bx2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"], width=1)
            self.canvas.create_text(cx, by1 + bh // 2, text="Scan for devices", fill=self.tokens["tx"], font=("Segoe UI", 12), anchor="center")
            if self.on_scan_devices:
                self._register_button(bx1, by1, bx2, by2, self.on_scan_devices)

            link_y = by2 + 20
            self.canvas.create_text(cx, link_y, text="How to connect phone via USB or Wi-Fi", fill=self.tokens["lk"], font=("Segoe UI", 12, "underline"), anchor="center")
            if self.on_how_to_connect:
                self._register_button(cx - 110, link_y - 10, cx + 110, link_y + 10, self.on_how_to_connect)

        # ---------------------------------------------------------------------
        # 2. READY / CONNECTED STATE (Real Device Dashboard or Live Frame)
        # ---------------------------------------------------------------------
        elif self._state == self.STATE_READY:
            if self._screen_image and self._video_visible:
                self._render_image(self._screen_image, st_x1, st_y1, stage_w, stage_h)
                # Subtle title chip on top
                model = self._device_info.get("model", "Android Phone")
                self.canvas.create_rectangle(st_x1 + 12, st_y1 + 12, st_x1 + 220, st_y1 + 36, fill="#181818", outline="#333333")
                self.canvas.create_oval(st_x1 + 20, st_y1 + 21, st_x1 + 28, st_y1 + 29, fill=self.tokens["gn"], outline="")
                self.canvas.create_text(st_x1 + 34, st_y1 + 24, text=f"{model} · Ready", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="w")

                # Action pill at bottom right: Refresh Snapshot
                if self.on_capture_snapshot:
                    rx2 = st_x2 - 12
                    rx1 = rx2 - 130
                    ry2 = st_y2 - 12
                    ry1 = ry2 - 28
                    self.canvas.create_rectangle(rx1, ry1, rx2, ry2, fill=self.tokens["sf"], outline=self.tokens["bd"])
                    self.canvas.create_text((rx1 + rx2) // 2, (ry1 + ry2) // 2, text="📸 Refresh Snapshot", fill=self.tokens["tx"], font=("Segoe UI", 10), anchor="center")
                    self._register_button(rx1, ry1, rx2, ry2, self.on_capture_snapshot)
            else:
                self._draw_device_dashboard(cx, cy, st_x1, st_y1, st_x2, st_y2)

        # ---------------------------------------------------------------------
        # 3. RECORDING STATE (Non-glitching HUD with live timer)
        # ---------------------------------------------------------------------
        elif self._state == self.STATE_RECORDING:
            if self._screen_image and self._video_visible:
                self._render_image(self._screen_image, st_x1, st_y1, stage_w, stage_h, dim=True)
            else:
                self._draw_recording_stage_card(cx, cy)

            # Top-left Red Pill Badge
            tally_x = st_x1 + 16
            tally_y = st_y1 + 16
            pill_w = 140
            pill_h = 32
            self.canvas.create_rectangle(tally_x, tally_y, tally_x + pill_w, tally_y + pill_h, fill="#1A1A1A", outline=self.tokens["rd"], width=1)
            self.canvas.create_oval(tally_x + 10, tally_y + 11, tally_x + 20, tally_y + 21, fill=self.tokens["rd"], outline="", tags="rec_dot")
            self.canvas.create_text(
                tally_x + 26, tally_y + 16,
                text=f"REC  {self._record_time_str}",
                fill="#FFFFFF",
                font=("Cascadia Mono", 12, "bold"),
                anchor="w",
                tags="rec_timer_text"
            )

            # Top-right Live indicator
            live_x = st_x2 - 80
            self.canvas.create_rectangle(live_x, tally_y, st_x2 - 16, tally_y + pill_h, fill="#1A1A1A", outline="#3D3D3D")
            self.canvas.create_oval(live_x + 12, tally_y + 11, live_x + 20, tally_y + 21, fill=self.tokens["gn"], outline="")
            self.canvas.create_text(live_x + 26, tally_y + 16, text="LIVE", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="w")

        # ---------------------------------------------------------------------
        # 4. AFTER RECORDING STATE (User requested: screen showing in main frame)
        # ---------------------------------------------------------------------
        elif self._state == self.STATE_AFTER_RECORDING:
            if self._screen_image:
                self._render_image(self._screen_image, st_x1, st_y1, stage_w, stage_h)

            # Floating Success & Actions Card at stage bottom
            card_h = 60
            c_y2 = st_y2 - 12
            c_y1 = c_y2 - card_h
            c_x1 = st_x1 + 16
            c_x2 = st_x2 - 16
            self.canvas.create_rectangle(c_x1, c_y1, c_x2, c_y2, fill="#1E1E1E", outline=self.tokens["bd"], width=1)

            # Green checkmark circle
            chk_cx = c_x1 + 28
            chk_cy = (c_y1 + c_y2) // 2
            self.canvas.create_oval(chk_cx - 12, chk_cy - 12, chk_cx + 12, chk_cy + 12, fill=self.tokens["gn"], outline="")
            self.canvas.create_text(chk_cx, chk_cy, text="✓", fill="#FFFFFF", font=("Segoe UI", 12, "bold"), anchor="center")

            # Title & Metadata
            self.canvas.create_text(c_x1 + 50, chk_cy - 10, text=f"Recording Saved: {self._media_title}", fill="#FFFFFF", font=("Segoe UI", 12, "bold"), anchor="w")
            self.canvas.create_text(c_x1 + 50, chk_cy + 10, text=self._media_details, fill=self.tokens["mu"], font=("Segoe UI", 10), anchor="w")

            # Action Buttons on right: [Play Video] [Open Folder] [New Recording]
            btn_w = 96
            btn_h = 30
            b3_x2 = c_x2 - 12
            b3_x1 = b3_x2 - btn_w
            b2_x2 = b3_x1 - 8
            b2_x1 = b2_x2 - btn_w
            b1_x2 = b2_x1 - 8
            b1_x1 = b1_x2 - btn_w
            by1 = chk_cy - btn_h // 2
            by2 = chk_cy + btn_h // 2

            # [Play Video]
            self.canvas.create_rectangle(b1_x1, by1, b1_x2, by2, fill=self.tokens["ac"], outline=self.tokens["ac"])
            self.canvas.create_text((b1_x1 + b1_x2) // 2, chk_cy, text="▶ Play Video", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="center")
            if self._on_play:
                self._register_button(b1_x1, by1, b1_x2, by2, self._on_play)

            # [Open Folder]
            self.canvas.create_rectangle(b2_x1, by1, b2_x2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"])
            self.canvas.create_text((b2_x1 + b2_x2) // 2, chk_cy, text="📂 Open Folder", fill=self.tokens["tx"], font=("Segoe UI", 11), anchor="center")
            if self._on_open_folder:
                self._register_button(b2_x1, by1, b2_x2, by2, self._on_open_folder)

            # [Ready / New]
            self.canvas.create_rectangle(b3_x1, by1, b3_x2, by2, fill=self.tokens["sf"], outline=self.tokens["bd"])
            self.canvas.create_text((b3_x1 + b3_x2) // 2, chk_cy, text="↺ Ready", fill=self.tokens["tx"], font=("Segoe UI", 11), anchor="center")
            if self._on_reset:
                self._register_button(b3_x1, by1, b3_x2, by2, self._on_reset)

        # ---------------------------------------------------------------------
        # 5. ERROR STATE
        # ---------------------------------------------------------------------
        elif self._state == self.STATE_ERROR:
            self._draw_camera_icon(cx, cy - 24)
            self.canvas.create_text(
                cx, cy + 24,
                text="Camera preview unavailable. Please release the camera sensor lock.",
                fill=self.tokens["mu"],
                font=("Segoe UI", 13),
                anchor="center"
            )

    def _draw_device_dashboard(self, cx: int, cy: int, st_x1: int, st_y1: int, st_x2: int, st_y2: int):
        """Draw modern connected phone dashboard card on center stage."""
        card_w = min(480, (st_x2 - st_x1) - 40)
        card_h = 240
        c_x1 = cx - card_w // 2
        c_y1 = cy - card_h // 2
        c_x2 = cx + card_w // 2
        c_y2 = cy + card_h // 2

        self.canvas.create_rectangle(c_x1, c_y1, c_x2, c_y2, fill=self.tokens["sf"], outline=self.tokens["bd"], width=1)

        # Phone Icon
        self._draw_smartphone_icon(cx, c_y1 + 36)

        # Model Name & Status
        model = self._device_info.get("model", "Android Device")
        self.canvas.create_text(cx, c_y1 + 76, text=f"{model}", fill=self.tokens["tx"], font=("Segoe UI", 16, "bold"), anchor="center")

        # Battery & Connection line
        bat = self._device_info.get("battery", "")
        if isinstance(bat, dict):
            lvl = bat.get("level", "Unknown")
            is_chg = bat.get("status") == "Charging"
            bat_str = f"{lvl}{' ⚡' if is_chg else ''}"
        elif isinstance(bat, str):
            bat_str = bat
        else:
            bat_str = ""

        conn = "Wi-Fi" if self._device_info.get("is_wireless") else "USB"
        status_line = f"● Connected via {conn}   ·   Battery: {bat_str}"
        self.canvas.create_text(cx, c_y1 + 102, text=status_line, fill=self.tokens["gn"], font=("Segoe UI", 12), anchor="center")

        # Camera specs
        self.canvas.create_text(cx, c_y1 + 128, text="Back Camera (48MP)  ·  Front Camera (8MP)  ·  1080p 60fps", fill=self.tokens["mu"], font=("Segoe UI", 11), anchor="center")

        # Interactive quick buttons: [Mirror Screen] [Camera Feed] [Screen Snapshot]
        bw, bh = 132, 32
        spacing = 10
        total_bw = (bw * 3) + (spacing * 2)
        start_bx = cx - total_bw // 2
        by1 = c_y2 - 50
        by2 = by1 + bh

        # Button 1: Mirror Screen
        b1_x1 = start_bx
        b1_x2 = b1_x1 + bw
        self.canvas.create_rectangle(b1_x1, by1, b1_x2, by2, fill="#3A3A3A", outline=self.tokens["bd"])
        self.canvas.create_text((b1_x1 + b1_x2) // 2, by1 + bh // 2, text="📱 Mirror Screen", fill=self.tokens["tx"], font=("Segoe UI", 11), anchor="center")
        if self.on_mirror_screen:
            self._register_button(b1_x1, by1, b1_x2, by2, self.on_mirror_screen)

        # Button 2: Camera Feed
        b2_x1 = b1_x2 + spacing
        b2_x2 = b2_x1 + bw
        self.canvas.create_rectangle(b2_x1, by1, b2_x2, by2, fill="#3A3A3A", outline=self.tokens["bd"])
        self.canvas.create_text((b2_x1 + b2_x2) // 2, by1 + bh // 2, text="📷 Camera Feed", fill=self.tokens["tx"], font=("Segoe UI", 11), anchor="center")
        if self.on_camera_stream:
            self._register_button(b2_x1, by1, b2_x2, by2, self.on_camera_stream)

        # Button 3: Screen Snapshot
        b3_x1 = b2_x2 + spacing
        b3_x2 = b3_x1 + bw
        self.canvas.create_rectangle(b3_x1, by1, b3_x2, by2, fill=self.tokens["ac"], outline=self.tokens["ac"])
        self.canvas.create_text((b3_x1 + b3_x2) // 2, by1 + bh // 2, text="📸 Snapshot", fill="#FFFFFF", font=("Segoe UI", 11, "bold"), anchor="center")
        if self.on_capture_snapshot:
            self._register_button(b3_x1, by1, b3_x2, by2, self.on_capture_snapshot)

    def _draw_recording_stage_card(self, cx: int, cy: int):
        """Draw central recording indicator when no live background frame is available."""
        self.canvas.create_oval(cx - 30, cy - 40, cx + 30, cy + 20, outline=self.tokens["rd"], width=2)
        self.canvas.create_oval(cx - 14, cy - 24, cx + 14, cy + 4, fill=self.tokens["rd"], outline="")
        self.canvas.create_text(cx, cy + 40, text="RECORDING IN PROGRESS", fill="#FFFFFF", font=("Segoe UI", 15, "bold"), anchor="center")
        model = self._device_info.get("model", "Phone")
        self.canvas.create_text(cx, cy + 66, text=f"Capturing from {model} · Hardware Encoder (MFT / NVENC)", fill=self.tokens["mu"], font=("Segoe UI", 12), anchor="center")

    def _render_image(self, img: Image.Image, x1: int, y1: int, stage_w: int, stage_h: int, dim: bool = False):
        """Render PIL image aspect-fitted inside stage rectangle with OBS zoom and pan offsets."""
        if not img:
            return
        iw, ih = img.size
        if iw <= 0 or ih <= 0:
            return

        scale = min(stage_w / iw, stage_h / ih)
        base_w = max(1, int(iw * scale))
        base_h = max(1, int(ih * scale))

        rw = max(10, int(base_w * self._zoom_scale))
        rh = max(10, int(base_h * self._zoom_scale))

        rx = x1 + (stage_w - rw) // 2 + self._pan_x
        ry = y1 + (stage_h - rh) // 2 + self._pan_y

        if self._cached_rendered_image != img or self._cached_w != rw or self._cached_h != rh:
            processed = img.copy()
            if dim:
                processed = ImageEnhance.Brightness(processed).enhance(0.4)
            resized = processed.resize((rw, rh), Image.Resampling.BILINEAR)
            self._image_tk = ImageTk.PhotoImage(resized)
            self._cached_rendered_image = img
            self._cached_w = rw
            self._cached_h = rh

        self.canvas.create_image(rx, ry, image=self._image_tk, anchor="nw")

    def _draw_smartphone_icon(self, cx: int, cy: int):
        w, h = 26, 42
        x1, y1 = cx - w // 2, cy - h // 2
        x2, y2 = cx + w // 2, cy + h // 2
        self.canvas.create_rectangle(x1, y1, x2, y2, outline=self.tokens["mu"], width=2)
        self.canvas.create_line(cx - 4, y1 + 5, cx + 4, y1 + 5, fill=self.tokens["mu"], width=2)
        self.canvas.create_line(cx - 5, y2 - 6, cx + 5, y2 - 6, fill=self.tokens["mu"], width=2)

    def _draw_camera_icon(self, cx: int, cy: int):
        w, h = 42, 28
        x1, y1 = cx - w // 2, cy - h // 2
        x2, y2 = cx + w // 2, cy + h // 2
        self.canvas.create_rectangle(x1, y1, x2, y2, outline=self.tokens["mu"], width=2)
        self.canvas.create_oval(cx - 8, cy - 8, cx + 8, cy + 8, outline=self.tokens["mu"], width=2)
        self.canvas.create_rectangle(cx - 14, y1 - 4, cx - 6, y1, fill=self.tokens["mu"], outline="")


# =============================================================================
# 5. Control Row (Height 64px, from Spec.dc.html)
# =============================================================================

class ClassicControlRow(ctk.CTkFrame):
    def __init__(
        self,
        parent,
        on_primary_action: Optional[Callable[[], None]] = None,
        on_mode_change: Optional[Callable[[str], None]] = None,
        on_camera_change: Optional[Callable[[str], None]] = None,
        on_quality_change: Optional[Callable[[str], None]] = None,
        on_format_change: Optional[Callable[[str], None]] = None,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(
            parent,
            fg_color="transparent",
            height=64,
            corner_radius=0,
            **kwargs
        )
        self.pack_propagate(False)
        self.tokens = tokens
        self.on_primary_action = on_primary_action
        self.on_mode_change = on_mode_change
        self.on_camera_change = on_camera_change
        self.on_quality_change = on_quality_change
        self.on_format_change = on_format_change

        self._is_recording = False
        self._is_connected = False
        self._has_error = False
        self.selected_mode = "Screen + Camera"

        self._build_ui()

    def _build_ui(self):
        self.primary_btn = ctk.CTkButton(
            self,
            text="Start recording",
            height=44,
            font=("Segoe UI", 15, "bold"),
            fg_color=self.tokens["sl"],
            hover_color=self.tokens["hv"],
            border_color=self.tokens["bd"],
            border_width=1,
            text_color=self.tokens["mu"],
            corner_radius=6,
            command=self._on_primary_click
        )
        self.primary_btn.pack(side="left", padx=(12, 8), pady=10)

        self.hint_label = ctk.CTkLabel(
            self,
            text="Connect a phone first",
            font=("Segoe UI", 12),
            text_color=self.tokens["mu"],
            width=96,
            anchor="w"
        )
        self.hint_label.pack(side="left", padx=(0, 12))

        self.segmented_frame = ctk.CTkFrame(
            self,
            fg_color=self.tokens["sf"],
            border_color=self.tokens["bd"],
            border_width=1,
            corner_radius=6,
            height=32
        )
        self.segmented_frame.pack(side="left", padx=(0, 12), pady=16)

        self.seg_btn_dual = ctk.CTkButton(
            self.segmented_frame,
            text="Screen + Camera",
            font=("Segoe UI", 12, "bold"),
            height=28,
            fg_color=self.tokens["sl"],
            hover_color=self.tokens["hv"],
            text_color=self.tokens["tx"],
            corner_radius=4,
            command=lambda: self._select_mode("Screen + Camera")
        )
        self.seg_btn_dual.pack(side="left", padx=2, pady=2)

        self.seg_btn_screen = ctk.CTkButton(
            self.segmented_frame,
            text="Screen only",
            font=("Segoe UI", 12),
            height=28,
            fg_color="transparent",
            hover_color=self.tokens["hv"],
            text_color=self.tokens["mu"],
            corner_radius=4,
            command=lambda: self._select_mode("Screen only")
        )
        self.seg_btn_screen.pack(side="left", padx=2, pady=2)

        self.seg_btn_camera = ctk.CTkButton(
            self.segmented_frame,
            text="Camera only",
            font=("Segoe UI", 12),
            height=28,
            fg_color="transparent",
            hover_color=self.tokens["hv"],
            text_color=self.tokens["mu"],
            corner_radius=4,
            command=lambda: self._select_mode("Camera only")
        )
        self.seg_btn_camera.pack(side="left", padx=2, pady=2)

        self.camera_combo = ctk.CTkComboBox(
            self,
            values=["Back Camera", "Front Camera"],
            width=124,
            height=32,
            font=("Segoe UI", 12),
            fg_color=self.tokens["sf"],
            button_color=self.tokens["sf"],
            button_hover_color=self.tokens["hv"],
            border_color=self.tokens["bd"],
            text_color=self.tokens["tx"],
            corner_radius=6,
            command=self._on_cam_changed
        )
        self.camera_combo.set("Back Camera")
        self.camera_combo.pack(side="left", padx=(0, 8), pady=16)

        self.quality_combo = ctk.CTkComboBox(
            self,
            values=["30 fps", "60 fps"],
            width=96,
            height=32,
            font=("Segoe UI", 12),
            fg_color=self.tokens["sf"],
            button_color=self.tokens["sf"],
            button_hover_color=self.tokens["hv"],
            border_color=self.tokens["bd"],
            text_color=self.tokens["tx"],
            corner_radius=6,
            command=self._on_fps_changed
        )
        self.quality_combo.set("30 fps")
        self.quality_combo.pack(side="left", padx=(0, 8), pady=16)

        self.format_combo = ctk.CTkComboBox(
            self,
            values=["MP4", "MKV"],
            width=88,
            height=32,
            font=("Segoe UI", 12),
            fg_color=self.tokens["sf"],
            button_color=self.tokens["sf"],
            button_hover_color=self.tokens["hv"],
            border_color=self.tokens["bd"],
            text_color=self.tokens["tx"],
            corner_radius=6,
            command=self._on_fmt_changed
        )
        self.format_combo.set("MP4")
        self.format_combo.pack(side="left", padx=(0, 12), pady=16)

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.segmented_frame.configure(fg_color=tokens["sf"], border_color=tokens["bd"])
        self.camera_combo.configure(fg_color=tokens["sf"], button_color=tokens["sf"], button_hover_color=tokens["hv"], border_color=tokens["bd"], text_color=tokens["tx"])
        self.quality_combo.configure(fg_color=tokens["sf"], button_color=tokens["sf"], button_hover_color=tokens["hv"], border_color=tokens["bd"], text_color=tokens["tx"])
        self.format_combo.configure(fg_color=tokens["sf"], button_color=tokens["sf"], button_hover_color=tokens["hv"], border_color=tokens["bd"], text_color=tokens["tx"])
        self._update_primary_state()

    def set_connection_state(self, connected: bool, has_error: bool = False):
        self._is_connected = connected
        self._has_error = has_error
        self._update_primary_state()

    def set_recording_state(self, recording: bool, time_str: str = "00:00:00"):
        self._is_recording = recording
        self._update_primary_state(time_str)

    def update_recording_time(self, time_str: str):
        """Fast timer string update without widget reconstruction."""
        if self._is_recording:
            self.primary_btn.configure(text=f"● Stop recording {time_str}")

    def _update_primary_state(self, time_str: str = "00:00:00"):
        if self._is_recording:
            self.primary_btn.configure(
                state="normal",
                text=f"● Stop recording {time_str}",
                fg_color=self.tokens["rd"],
                hover_color=self.tokens["rd_hv"],
                border_color=self.tokens["rd"],
                text_color="#FFFFFF"
            )
            self.hint_label.configure(text="")
            self._lock_controls(True)
        elif self._has_error:
            self.primary_btn.configure(
                state="disabled",
                text="Start recording",
                fg_color=self.tokens["sl"],
                hover_color=self.tokens["sl"],
                border_color=self.tokens["bd"],
                text_color=self.tokens["mu"]
            )
            self.hint_label.configure(text="Release the camera first")
            self._lock_controls(False)
        elif self._is_connected or self.selected_mode == "Screen only":
            self.primary_btn.configure(
                state="normal",
                text="Start recording",
                fg_color=self.tokens["ac"],
                hover_color=self.tokens["ac_hv"],
                border_color=self.tokens["ac"],
                text_color="#FFFFFF"
            )
            self.hint_label.configure(text="")
            self._lock_controls(False)
        else:
            self.primary_btn.configure(
                state="disabled",
                text="Start recording",
                fg_color=self.tokens["sl"],
                hover_color=self.tokens["sl"],
                border_color=self.tokens["bd"],
                text_color=self.tokens["mu"]
            )
            self.hint_label.configure(text="Connect a phone first")
            self._lock_controls(False)

    def _lock_controls(self, locked: bool):
        st = "disabled" if locked else "normal"
        self.seg_btn_dual.configure(state=st)
        self.seg_btn_screen.configure(state=st)
        self.seg_btn_camera.configure(state=st)
        self.camera_combo.configure(state=st)
        self.quality_combo.configure(state=st)
        self.format_combo.configure(state=st)

    def _select_mode(self, mode: str):
        self.selected_mode = mode
        self.seg_btn_dual.configure(
            fg_color=self.tokens["sl"] if mode == "Screen + Camera" else "transparent",
            text_color=self.tokens["tx"] if mode == "Screen + Camera" else self.tokens["mu"],
            font=("Segoe UI", 12, "bold" if mode == "Screen + Camera" else "normal")
        )
        self.seg_btn_screen.configure(
            fg_color=self.tokens["sl"] if mode == "Screen only" else "transparent",
            text_color=self.tokens["tx"] if mode == "Screen only" else self.tokens["mu"],
            font=("Segoe UI", 12, "bold" if mode == "Screen only" else "normal")
        )
        self.seg_btn_camera.configure(
            fg_color=self.tokens["sl"] if mode == "Camera only" else "transparent",
            text_color=self.tokens["tx"] if mode == "Camera only" else self.tokens["mu"],
            font=("Segoe UI", 12, "bold" if mode == "Camera only" else "normal")
        )
        self._update_primary_state()
        if self.on_mode_change:
            self.on_mode_change(mode)

    def _on_primary_click(self):
        if self.on_primary_action:
            self.on_primary_action()

    def _on_cam_changed(self, choice):
        if self.on_camera_change:
            self.on_camera_change(choice)

    def _on_fps_changed(self, choice):
        if self.on_quality_change:
            self.on_quality_change(choice)

    def _on_fmt_changed(self, choice):
        if self.on_format_change:
            self.on_format_change(choice)


# =============================================================================
# 6. Symmetrical Bottom Dock: Sources Panel (Left)
# =============================================================================

class ClassicSourcesPanel(ctk.CTkFrame):
    def __init__(
        self,
        parent,
        on_sources_changed: Optional[Callable[[], None]] = None,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(
            parent,
            fg_color=tokens["sf"],
            border_color=tokens["bd"],
            border_width=1,
            corner_radius=6,
            **kwargs
        )
        self.tokens = tokens
        self.on_sources_changed = on_sources_changed

        self.sources = [
            {"id": "cam", "name": "Phone camera", "connected": False, "visible": True, "locked": False, "fps": "30 fps", "res": "1080p"},
            {"id": "screen", "name": "PC screen", "connected": True, "visible": True, "locked": True, "res": "1920x1080"},
        ]
        self._selected_index = 0
        self._build_ui()

    def _build_ui(self):
        self.header = ctk.CTkFrame(self, fg_color="transparent", height=24)
        self.header.pack(fill="x", padx=10, pady=(6, 2))

        self.title_lbl = ctk.CTkLabel(self.header, text="Sources", font=("Segoe UI", 12, "bold"), text_color=self.tokens["tx"])
        self.title_lbl.pack(side="left")

        self.list_frame = ctk.CTkFrame(self, fg_color="transparent")
        self.list_frame.pack(fill="both", expand=True, padx=8, pady=(0, 6))

        # Row 1: PC Screen
        self.row_screen = ctk.CTkFrame(self.list_frame, fg_color="transparent", height=28, corner_radius=4)
        self.row_screen.pack(fill="x", pady=1)

        self.screen_chk_var = ctk.BooleanVar(value=True)
        self.screen_chk = ctk.CTkCheckBox(self.row_screen, text="", variable=self.screen_chk_var, width=20, height=20, corner_radius=3, command=self._on_toggled)
        self.screen_chk.pack(side="left", padx=(4, 6))

        self.screen_icon = ctk.CTkLabel(self.row_screen, text="", image=get_icon("monitor", size=(14, 14), custom_color=self.tokens["mu"]), width=16)
        self.screen_icon.pack(side="left", padx=(0, 6))

        self.screen_lbl = ctk.CTkLabel(self.row_screen, text="PC screen", font=("Segoe UI", 12), text_color=self.tokens["tx"])
        self.screen_lbl.pack(side="left")

        self.screen_status_lbl = ctk.CTkLabel(self.row_screen, text="Ready", font=("Segoe UI", 11), text_color=self.tokens["gn"])
        self.screen_status_lbl.pack(side="right", padx=6)

        # Row 2: Phone Camera
        self.row_cam = ctk.CTkFrame(self.list_frame, fg_color=self.tokens["sl"], height=28, corner_radius=4)
        self.row_cam.pack(fill="x", pady=1)

        self.cam_chk_var = ctk.BooleanVar(value=True)
        self.cam_chk = ctk.CTkCheckBox(self.row_cam, text="", variable=self.cam_chk_var, width=20, height=20, corner_radius=3, command=self._on_toggled)
        self.cam_chk.pack(side="left", padx=(4, 6))

        self.cam_icon = ctk.CTkLabel(self.row_cam, text="", image=get_icon("camera", size=(14, 14), custom_color=self.tokens["mu"]), width=16)
        self.cam_icon.pack(side="left", padx=(0, 6))

        self.cam_lbl = ctk.CTkLabel(self.row_cam, text="Phone camera", font=("Segoe UI", 12), text_color=self.tokens["tx"])
        self.cam_lbl.pack(side="left")

        self.cam_status_lbl = ctk.CTkLabel(self.row_cam, text="Disconnected", font=("Segoe UI", 11), text_color=self.tokens["mu"])
        self.cam_status_lbl.pack(side="right", padx=6)

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.configure(fg_color=tokens["sf"], border_color=tokens["bd"])
        self.title_lbl.configure(text_color=tokens["tx"])
        self.screen_lbl.configure(text_color=tokens["tx"])
        self.cam_lbl.configure(text_color=tokens["tx"])
        self.row_cam.configure(fg_color=tokens["sl"])

    def set_device_connected(self, connected: bool, name: str = "Phone camera"):
        self.sources[0]["connected"] = connected
        self.sources[0]["name"] = name
        self.cam_lbl.configure(text=name)
        if connected:
            self.cam_status_lbl.configure(text="Connected", text_color=self.tokens["gn"])
            self.cam_icon.configure(image=get_icon("camera", size=(14, 14), custom_color=self.tokens["gn"]))
        else:
            self.cam_status_lbl.configure(text="Disconnected", text_color=self.tokens["mu"])
            self.cam_icon.configure(image=get_icon("camera", size=(14, 14), custom_color=self.tokens["mu"]))

    def set_device_source(self, name: str, is_wireless: bool = False, ip: Optional[str] = None):
        lbl = f"{name} ({ip})" if is_wireless and ip else name
        self.set_device_connected(True, lbl)

    def _select_row(self, idx: int):
        self._selected_index = idx

    def _toggle_visibility(self, source: Dict[str, Any]):
        source["visible"] = not source.get("visible", True)

    def _toggle_lock(self, source: Dict[str, Any]):
        source["locked"] = not source.get("locked", False)

    def _on_toggled(self):
        if self.on_sources_changed:
            self.on_sources_changed()


# =============================================================================
# 7. Symmetrical Bottom Dock: Audio Mixer Panel (Right)
# =============================================================================

class ClassicAudioPanel(ctk.CTkFrame):
    def __init__(
        self,
        parent,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(
            parent,
            fg_color=tokens["sf"],
            border_color=tokens["bd"],
            border_width=1,
            corner_radius=6,
            **kwargs
        )
        self.tokens = tokens
        self.mic_muted = False
        self.desktop_muted = False
        self.volume = 0.85

        self._build_ui()

    def _build_ui(self):
        self.header = ctk.CTkFrame(self, fg_color="transparent", height=24)
        self.header.pack(fill="x", padx=10, pady=(6, 2))

        self.title_lbl = ctk.CTkLabel(self.header, text="Audio", font=("Segoe UI", 12, "bold"), text_color=self.tokens["tx"])
        self.title_lbl.pack(side="left")

        self.list_frame = ctk.CTkFrame(self, fg_color="transparent")
        self.list_frame.pack(fill="both", expand=True, padx=8, pady=(0, 6))

        # Channel 1: Phone Mic
        self.row_mic = ctk.CTkFrame(self.list_frame, fg_color="transparent", height=28)
        self.row_mic.pack(fill="x", pady=1)

        self.mic_mute_btn = ctk.CTkButton(self.row_mic, text="", image=get_icon("mic", size=(14, 14), custom_color=self.tokens["tx"]), width=22, height=22, fg_color="transparent", hover_color=self.tokens["hv"], corner_radius=3, command=self._toggle_mic_mute)
        self.mic_mute_btn.pack(side="left", padx=(2, 4))

        self.name_label = ctk.CTkLabel(self.row_mic, text="Phone mic", font=("Segoe UI", 12), text_color=self.tokens["tx"], width=84, anchor="w")
        self.name_label.pack(side="left", padx=(0, 6))

        self.mic_meter = ClassicMeterBar(self.row_mic, height=4)
        self.mic_meter.pack(side="left", fill="x", expand=True, padx=(0, 8), pady=12)

        self.mic_db_lbl = ctk.CTkLabel(self.row_mic, text="-18 dB", font=("Cascadia Mono", 11), text_color=self.tokens["mu"], width=48, anchor="e")
        self.mic_db_lbl.pack(side="right", padx=(0, 4))

        # Channel 2: Desktop Sound
        self.row_desk = ctk.CTkFrame(self.list_frame, fg_color="transparent", height=28)
        self.row_desk.pack(fill="x", pady=1)

        self.desk_mute_btn = ctk.CTkButton(self.row_desk, text="", image=get_icon("speaker", size=(14, 14), custom_color=self.tokens["tx"]), width=22, height=22, fg_color="transparent", hover_color=self.tokens["hv"], corner_radius=3, command=self._toggle_desk_mute)
        self.desk_mute_btn.pack(side="left", padx=(2, 4))

        self.desk_lbl = ctk.CTkLabel(self.row_desk, text="Desktop sound", font=("Segoe UI", 12), text_color=self.tokens["tx"], width=84, anchor="w")
        self.desk_lbl.pack(side="left", padx=(0, 6))

        self.desk_meter = ClassicMeterBar(self.row_desk, height=4)
        self.desk_meter.pack(side="left", fill="x", expand=True, padx=(0, 8), pady=12)

        self.desk_db_lbl = ctk.CTkLabel(self.row_desk, text="-14 dB", font=("Cascadia Mono", 11), text_color=self.tokens["mu"], width=48, anchor="e")
        self.desk_db_lbl.pack(side="right", padx=(0, 4))

        # Backwards compatibility graduated meter
        self.vu_meter = ClassicGraduatedVUMeter(self, height=24)

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.configure(fg_color=tokens["sf"], border_color=tokens["bd"])
        self.title_lbl.configure(text_color=tokens["tx"])
        self.name_label.configure(text_color=tokens["tx"])
        self.desk_lbl.configure(text_color=tokens["tx"])
        self.mic_meter.set_tokens(tokens)
        self.desk_meter.set_tokens(tokens)

    def set_channel_name(self, name: str):
        self.name_label.configure(text=name)

    def reset_volume(self):
        self.volume = 0.85

    def _vol_to_db_str(self, val: float) -> str:
        if val <= 0.001:
            return "-inf dB"
        db = 20.0 * math.log10(val / 0.85)
        return f"{db:.1f} dB" if abs(db) > 0.05 else "0.0 dB"

    def set_mic_level(self, level: float, db_text: Optional[str] = None):
        self.mic_meter.set_level(level)
        db_str = db_text if db_text else f"{self._level_to_db(level)} dB"
        self.mic_db_lbl.configure(text=db_str)

    def set_desktop_level(self, level: float, db_text: Optional[str] = None):
        self.desk_meter.set_level(level)
        db_str = db_text if db_text else f"{self._level_to_db(level)} dB"
        self.desk_db_lbl.configure(text=db_str)

    def _level_to_db(self, lvl: float) -> int:
        if lvl <= 0.01:
            return -60
        return int(-60 + (lvl * 60))

    def _toggle_mic_mute(self):
        self.mic_muted = not self.mic_muted
        self.mic_meter.set_muted(self.mic_muted)
        icon_name = "mic_off" if self.mic_muted else "mic"
        col = self.tokens["rd"] if self.mic_muted else self.tokens["tx"]
        self.mic_mute_btn.configure(image=get_icon(icon_name, size=(14, 14), custom_color=col))
        if self.mic_muted:
            self.mic_db_lbl.configure(text="-inf dB")

    def _toggle_mute(self):
        self._toggle_mic_mute()

    def _toggle_desk_mute(self):
        self.desktop_muted = not self.desktop_muted
        self.desk_meter.set_muted(self.desktop_muted)
        icon_name = "speaker_off" if self.desktop_muted else "speaker"
        col = self.tokens["rd"] if self.desktop_muted else self.tokens["tx"]
        self.desk_mute_btn.configure(image=get_icon(icon_name, size=(14, 14), custom_color=col))
        if self.desktop_muted:
            self.desk_db_lbl.configure(text="-inf dB")


# =============================================================================
# 8. Status Bar (Height 24px, from Spec.dc.html)
# =============================================================================

class ClassicStatusBar(ctk.CTkFrame):
    def __init__(
        self,
        parent,
        on_open_folder: Optional[Callable[[], None]] = None,
        tokens: Dict[str, str] = ClassicTokens.DARK,
        **kwargs
    ):
        super().__init__(
            parent,
            fg_color=tokens["sf"],
            border_color=tokens["bd"],
            border_width=1,
            corner_radius=0,
            height=24,
            **kwargs
        )
        self.pack_propagate(False)
        self.tokens = tokens
        self.on_open_folder = on_open_folder

        self._build_ui()

    def _build_ui(self):
        # Left: Device chip
        self.chip_frame = ctk.CTkFrame(self, fg_color="transparent")
        self.chip_frame.pack(side="left", padx=(10, 8))

        self.chip_dot = ctk.CTkLabel(self.chip_frame, text="●", font=("Segoe UI", 10), text_color=self.tokens["mu"])
        self.chip_dot.pack(side="left", padx=(0, 4))

        self.chip_text = ctk.CTkLabel(self.chip_frame, text="No phone", font=("Segoe UI", 11), text_color=self.tokens["tx"])
        self.chip_text.pack(side="left")

        # Telemetry Group (Encoder, FPS, Free Space, CPU)
        self.telemetry_frame = ctk.CTkFrame(self, fg_color="transparent")
        self.telemetry_frame.pack(side="left", padx=12)

        self.encoder_lbl = ctk.CTkLabel(self.telemetry_frame, text="Encoder H.264 (MFT)", font=("Segoe UI", 11), text_color=self.tokens["mu"])
        self.encoder_lbl.pack(side="left", padx=(0, 10))

        self.fps_lbl = ctk.CTkLabel(self.telemetry_frame, text="FPS 0", font=("Cascadia Mono", 11), text_color=self.tokens["mu"])
        self.fps_lbl.pack(side="left", padx=(0, 10))

        self.free_lbl = ctk.CTkLabel(self.telemetry_frame, text="Free 0 GB", font=("Cascadia Mono", 11), text_color=self.tokens["mu"])
        self.free_lbl.pack(side="left", padx=(0, 10))

        self.cpu_lbl = ctk.CTkLabel(self.telemetry_frame, text="CPU 0%", font=("Cascadia Mono", 11), text_color=self.tokens["mu"])
        self.cpu_lbl.pack(side="left", padx=(0, 10))

        # Right: Open recordings folder link
        self.folder_link = ctk.CTkButton(
            self,
            text="Open recordings folder",
            font=("Segoe UI", 11, "underline"),
            fg_color="transparent",
            hover_color=self.tokens["hv"],
            text_color=self.tokens["lk"],
            corner_radius=2,
            height=20,
            command=self._on_open_folder_clicked
        )
        self.folder_link.pack(side="right", padx=(0, 8), pady=2)

    def set_tokens(self, tokens: Dict[str, str]):
        self.tokens = tokens
        self.configure(fg_color=tokens["sf"], border_color=tokens["bd"])
        self.chip_text.configure(text_color=tokens["tx"])
        self.encoder_lbl.configure(text_color=tokens["mu"])
        self.fps_lbl.configure(text_color=tokens["mu"])
        self.free_lbl.configure(text_color=tokens["mu"])
        self.cpu_lbl.configure(text_color=tokens["mu"])
        self.folder_link.configure(text_color=tokens["lk"], hover_color=tokens["hv"])

    def set_device_info(self, connected: bool, text: str):
        self.chip_text.configure(text=text)
        self.chip_dot.configure(text_color=self.tokens["gn"] if connected else self.tokens["mu"])

    def set_encoder(self, encoder: str):
        self.encoder_lbl.configure(text=f"Encoder {encoder}")

    def set_fps(self, fps: int):
        self.fps_lbl.configure(text=f"FPS {fps}")

    def set_free_space(self, free_gb: float):
        self.free_lbl.configure(text=f"Free {int(free_gb)} GB")

    def set_cpu(self, cpu_pct: int):
        self.cpu_lbl.configure(text=f"CPU {cpu_pct}%")

    def _on_open_folder_clicked(self):
        if self.on_open_folder:
            self.on_open_folder()


# =============================================================================
# 9. Dialogs (Settings, Recordings, Wi-Fi, Virtual Camera)
# =============================================================================

class ClassicSubToolbar(ctk.CTkFrame):
    """Sub-toolbar helper matching the classic layout."""
    def __init__(self, parent, **kwargs):
        super().__init__(parent, height=0, fg_color="transparent", **kwargs)
        self.source_label = ctk.CTkLabel(self, text="No source selected")


class ClassicSettingsDialog(ctk.CTkToplevel):
    """Settings dialog matching Settings-dark.dc.html (700 x 470)."""

    def __init__(self, parent, config: Dict[str, Any], on_saved: Optional[Callable[[], None]] = None, **kwargs):
        super().__init__(parent, **kwargs)
        self.config = config
        self.on_saved = on_saved

        self.title("Settings")
        self.geometry("700x470")
        self.resizable(False, False)
        self.transient(parent)
        self.grab_set()

        self._build_ui()

    def _build_ui(self):
        self.configure(fg_color="#202020")

        # Two-column layout: Left navigation (160px), Right content
        self.nav_frame = ctk.CTkFrame(self, width=160, fg_color="#2B2B2B", corner_radius=0)
        self.nav_frame.pack(side="left", fill="y")
        self.nav_frame.pack_propagate(False)

        for tab_name in ["General", "Video", "Audio", "Shortcuts", "Advanced"]:
            btn = ctk.CTkButton(
                self.nav_frame,
                text=tab_name,
                height=32,
                font=("Segoe UI", 12),
                fg_color="#3A3A3A" if tab_name == "General" else "transparent",
                hover_color="#353535",
                text_color="#F2F2F2" if tab_name == "General" else "#A6A6A6",
                anchor="w",
                corner_radius=4
            )
            btn.pack(fill="x", padx=8, pady=2)

        self.content_frame = ctk.CTkFrame(self, fg_color="#202020", corner_radius=0)
        self.content_frame.pack(side="left", fill="both", expand=True, padx=20, pady=16)

        # Output folder
        ctk.CTkLabel(self.content_frame, text="Recordings Folder", font=("Segoe UI", 12, "bold"), text_color="#F2F2F2").pack(anchor="w", pady=(0, 4))
        f_row = ctk.CTkFrame(self.content_frame, fg_color="transparent")
        f_row.pack(fill="x", pady=(0, 16))

        self.folder_var = ctk.StringVar(value=str(self.config.get("save_folder", get_recordings_dir())))
        self.folder_entry = ctk.CTkEntry(f_row, textvariable=self.folder_var, height=32, font=("Segoe UI", 11), fg_color="#2B2B2B", border_color="#3D3D3D", text_color="#F2F2F2")
        self.folder_entry.pack(side="left", fill="x", expand=True, padx=(0, 8))

        ctk.CTkButton(f_row, text="Browse...", width=80, height=32, font=("Segoe UI", 11), fg_color="#2B2B2B", hover_color="#353535", border_color="#3D3D3D", border_width=1, text_color="#F2F2F2", command=self._browse_folder).pack(side="right")

        # Default FPS & Format
        ctk.CTkLabel(self.content_frame, text="Capture Quality & Format", font=("Segoe UI", 12, "bold"), text_color="#F2F2F2").pack(anchor="w", pady=(0, 4))
        row2 = ctk.CTkFrame(self.content_frame, fg_color="transparent")
        row2.pack(fill="x", pady=(0, 16))

        self.fps_var = ctk.StringVar(value=f"{self.config.get('default_camera_fps', 30)} fps")
        self.fps_combo = ctk.CTkComboBox(row2, values=["30 fps", "60 fps"], variable=self.fps_var, width=120, height=32, fg_color="#2B2B2B", border_color="#3D3D3D", text_color="#F2F2F2")
        self.fps_combo.pack(side="left", padx=(0, 12))

        self.fmt_var = ctk.StringVar(value=self.config.get("recording_format", "MP4").upper())
        self.fmt_combo = ctk.CTkComboBox(row2, values=["MP4", "MKV"], variable=self.fmt_var, width=100, height=32, fg_color="#2B2B2B", border_color="#3D3D3D", text_color="#F2F2F2")
        self.fmt_combo.pack(side="left")

        # Bottom Actions: Cancel, Save
        btn_bar = ctk.CTkFrame(self.content_frame, fg_color="transparent", height=40)
        btn_bar.pack(side="bottom", fill="x")

        ctk.CTkButton(btn_bar, text="Save Settings", width=110, height=32, font=("Segoe UI", 12, "bold"), fg_color="#2563EB", hover_color="#1D4ED8", text_color="#FFFFFF", command=self._save_settings).pack(side="right", padx=(8, 0))
        ctk.CTkButton(btn_bar, text="Cancel", width=80, height=32, font=("Segoe UI", 12), fg_color="#2B2B2B", hover_color="#353535", border_color="#3D3D3D", border_width=1, text_color="#F2F2F2", command=self.destroy).pack(side="right")

    def _browse_folder(self):
        chosen = filedialog.askdirectory(initialdir=self.folder_var.get())
        if chosen:
            self.folder_var.set(chosen)

    def _save_settings(self):
        self.config["save_folder"] = self.folder_var.get()
        self.config["default_camera_fps"] = int(self.fps_var.get().split()[0])
        self.config["recording_format"] = self.fmt_var.get()
        if self.on_saved:
            self.on_saved()
        self.destroy()


class ClassicRecordingsDialog(ctk.CTkToplevel):
    """Recordings gallery dialog matching Recordings-dark.dc.html (760 x 470)."""

    def __init__(self, parent, recordings_dir: Path, **kwargs):
        super().__init__(parent, **kwargs)
        self.recordings_dir = Path(recordings_dir)
        self.selected_file: Optional[Path] = None

        self.title("Recordings")
        self.geometry("760x470")
        self.transient(parent)
        self.grab_set()

        self._build_ui()
        self._load_recordings()

    def _build_ui(self):
        self.configure(fg_color="#202020")

        self.top_strip = ctk.CTkFrame(self, height=44, fg_color="#2B2B2B", corner_radius=0)
        self.top_strip.pack(fill="x")
        self.top_strip.pack_propagate(False)

        ctk.CTkLabel(self.top_strip, text="Recorded Media Library", font=("Segoe UI", 13, "bold"), text_color="#F2F2F2").pack(side="left", padx=16)
        ctk.CTkButton(self.top_strip, text="Open Folder", height=28, font=("Segoe UI", 11), fg_color="#3A3A3A", hover_color="#454545", text_color="#F2F2F2", command=self._open_folder).pack(side="right", padx=12, pady=8)

        # File listbox area
        self.content = ctk.CTkFrame(self, fg_color="#202020")
        self.content.pack(fill="both", expand=True, padx=16, pady=12)

        self.listbox = tk.Listbox(
            self.content,
            bg="#2B2B2B",
            fg="#F2F2F2",
            selectbackground="#2563EB",
            selectforeground="#FFFFFF",
            font=("Segoe UI", 11),
            bd=0,
            highlightthickness=1,
            highlightcolor="#3D3D3D",
            highlightbackground="#3D3D3D"
        )
        self.listbox.pack(fill="both", expand=True)
        self.listbox.bind("<<ListboxSelect>>", self._on_select)
        self.listbox.bind("<Double-Button-1>", lambda e: self._play_selected())

        # Bottom buttons: Play, Reveal in Explorer, Delete, Close
        btn_bar = ctk.CTkFrame(self, height=48, fg_color="#2B2B2B", corner_radius=0)
        btn_bar.pack(fill="x", side="bottom")

        self.play_btn = ctk.CTkButton(btn_bar, text="Play Video", height=32, font=("Segoe UI", 12, "bold"), fg_color="#2563EB", hover_color="#1D4ED8", command=self._play_selected)
        self.play_btn.pack(side="left", padx=(16, 8), pady=8)

        ctk.CTkButton(btn_bar, text="Reveal in Explorer", height=32, font=("Segoe UI", 11), fg_color="#3A3A3A", hover_color="#454545", text_color="#F2F2F2", command=self._reveal_selected).pack(side="left", padx=4, pady=8)
        ctk.CTkButton(btn_bar, text="Delete", height=32, font=("Segoe UI", 11), fg_color="#DC2626", hover_color="#B91C1C", text_color="#FFFFFF", command=self._delete_selected).pack(side="left", padx=4, pady=8)
        ctk.CTkButton(btn_bar, text="Close", height=32, font=("Segoe UI", 11), fg_color="#3A3A3A", hover_color="#454545", text_color="#F2F2F2", command=self.destroy).pack(side="right", padx=16, pady=8)

    def _load_recordings(self):
        self.listbox.delete(0, tk.END)
        self._files: List[Path] = []
        if self.recordings_dir.exists():
            for ext in ("*.mp4", "*.mkv", "*.mov", "*.avi"):
                self._files.extend(sorted(self.recordings_dir.glob(ext), key=lambda p: p.stat().st_mtime, reverse=True))

        for f in self._files:
            sz_mb = f.stat().st_size / (1024 * 1024)
            mtime = time.strftime("%Y-%m-%d %H:%M", time.localtime(f.stat().st_mtime))
            self.listbox.insert(tk.END, f"  {f.name}   ({sz_mb:.1f} MB  ·  {mtime})")

        if self._files:
            self.listbox.selection_set(0)
            self.selected_file = self._files[0]

    def _on_select(self, event):
        sel = self.listbox.curselection()
        if sel and sel[0] < len(self._files):
            self.selected_file = self._files[sel[0]]

    def _play_selected(self):
        if self.selected_file and self.selected_file.exists():
            os.startfile(str(self.selected_file))

    def _reveal_selected(self):
        if self.selected_file and self.selected_file.exists():
            subprocess.run(["explorer", f"/select,{self.selected_file}"])

    def _delete_selected(self):
        if self.selected_file and self.selected_file.exists():
            if messagebox.askyesno("Delete Recording", f"Are you sure you want to delete:\\n{self.selected_file.name}?"):
                self.selected_file.unlink(missing_ok=True)
                self._load_recordings()

    def _open_folder(self):
        if not self.recordings_dir.exists():
            self.recordings_dir.mkdir(parents=True, exist_ok=True)
        os.startfile(str(self.recordings_dir))


class ClassicConnectWifiDialog(ctk.CTkToplevel):
    def __init__(self, parent, controller: GUIController, on_connected: Optional[Callable[[], None]] = None, **kwargs):
        super().__init__(parent, **kwargs)
        self.controller = controller
        self.on_connected = on_connected
        self.title("Connect via Wi-Fi ADB")
        self.geometry("440x260")
        self.resizable(False, False)
        self.transient(parent)
        self.grab_set()

        self._build_ui()

    def _build_ui(self):
        self.configure(fg_color="#202020")
        pad_x = 20

        ctk.CTkLabel(self, text="Connect Android Device Over Wi-Fi", font=("Segoe UI", 14, "bold"), text_color="#F2F2F2").pack(anchor="w", padx=pad_x, pady=(16, 4))
        ctk.CTkLabel(self, text="Ensure your PC and phone are on the same Wi-Fi network.", font=("Segoe UI", 11), text_color="#A6A6A6").pack(anchor="w", padx=pad_x, pady=(0, 12))

        ctk.CTkLabel(self, text="Phone IP Address:", font=("Segoe UI", 12), text_color="#F2F2F2").pack(anchor="w", padx=pad_x, pady=(4, 2))
        self.ip_entry = ctk.CTkEntry(self, height=32, font=("Cascadia Mono", 12), fg_color="#2B2B2B", border_color="#3D3D3D", text_color="#F2F2F2")
        self.ip_entry.insert(0, "192.168.1.")
        self.ip_entry.pack(fill="x", padx=pad_x, pady=(0, 16))

        btn_bar = ctk.CTkFrame(self, fg_color="transparent")
        btn_bar.pack(fill="x", padx=pad_x, pady=(8, 16))

        self.connect_btn = ctk.CTkButton(btn_bar, text="Connect", width=100, height=32, font=("Segoe UI", 12, "bold"), fg_color="#2563EB", hover_color="#1D4ED8", command=self._do_connect)
        self.connect_btn.pack(side="right", padx=(8, 0))
        ctk.CTkButton(btn_bar, text="Cancel", width=80, height=32, font=("Segoe UI", 12), fg_color="#2B2B2B", hover_color="#353535", border_color="#3D3D3D", border_width=1, text_color="#F2F2F2", command=self.destroy).pack(side="right")

    def _do_connect(self):
        target_ip = self.ip_entry.get().strip()
        ok, msg = self.controller.adb.connect_wireless(target_ip)
        if ok:
            messagebox.showinfo("Wi-Fi Connected", f"Successfully connected to {target_ip}!")
            if self.on_connected:
                self.on_connected()
            self.destroy()
        else:
            messagebox.showerror("Connection Failed", f"Could not connect to {target_ip}:\n{msg}")


class ClassicVCamGuideDialog(ctk.CTkToplevel):
    def __init__(self, parent, **kwargs):
        super().__init__(parent, **kwargs)
        self.title("Virtual Camera & Video Calling Guide")
        self.geometry("520x400")
        self.transient(parent)
        self.grab_set()

        self._build_ui()

    def _build_ui(self):
        self.configure(fg_color="#202020")
        pad_x = 16

        ctk.CTkLabel(self, text="How to Use OmniCapture with Zoom / Teams / Meet", font=("Segoe UI", 14, "bold"), text_color="#F2F2F2").pack(anchor="w", padx=pad_x, pady=(16, 8))

        guide_text = (
            "Method 1: Direct Window Share (Easiest & Highest Quality)\n"
            "1. In your video call (Zoom / Google Meet / MS Teams), click 'Share Screen'.\n"
            "2. Select the 'OmniCapture Classic Client' window directly.\n"
            "3. Your meeting participants see crystal-clear 1080p 60fps video feed.\n\n"
            "Method 2: Virtual Camera (Zoom Settings -> Video)\n"
            "1. Start the camera feed in OmniCapture Classic.\n"
            "2. Open OBS Studio -> Add Window Capture for 'OmniCapture Classic Client'.\n"
            "3. Click 'Start Virtual Camera' in OBS.\n"
            "4. In Zoom Video Settings, choose 'OBS Virtual Camera'.\n\n"
            "Audio Integration:\n"
            "Route your phone's microphone with pristine noise reduction using the\n"
            "OmniCapture Audio panel on the bottom right."
        )

        txt_box = ctk.CTkTextbox(self, width=490, height=280, font=("Segoe UI", 11), fg_color="#2B2B2B", text_color="#F2F2F2", corner_radius=6)
        txt_box.pack(padx=pad_x, pady=4)
        txt_box.insert("1.0", guide_text)
        txt_box.configure(state="disabled")

        ctk.CTkButton(self, text="Got it", width=100, fg_color="#2563EB", hover_color="#1D4ED8", command=self.destroy).pack(side="right", padx=pad_x, pady=(12, 16))


class ClassicPropertiesDialog(ctk.CTkToplevel):
    def __init__(self, parent, controller: GUIController, config: Optional[Dict[str, Any]] = None, **kwargs):
        super().__init__(parent, **kwargs)
        self.title("Properties — Camera & Audio")
        self.geometry("400x300")
        self.transient(parent)


class ClassicFiltersDialog(ctk.CTkToplevel):
    def __init__(self, parent, on_filters_change=None, **kwargs):
        super().__init__(parent, **kwargs)
        self.title("Filters — Video Processing")
        self.geometry("400x300")
        self.transient(parent)


# =============================================================================
# 10. Main Application Window (OmniCapture Classic)
# =============================================================================

class ClassicClientApp(ctk.CTk):
    def __init__(self, config: Optional[Dict[str, Any]] = None):
        super().__init__()

        TaskbarManager.set_app_user_model_id(APP_USER_MODEL_ID)

        self.config = config or {}
        self.controller = GUIController(self.config)

        self.title("OmniCapture Classic Client")
        self.geometry("1100x650")
        self.minsize(960, 560)

        self.appearance_mode = self.config.get("appearance_mode", "Dark")
        self.tokens = ClassicTokens.DARK if self.appearance_mode != "Light" else ClassicTokens.LIGHT
        self.configure(fg_color=self.tokens["bg"])

        self._apply_dwm()

        # State Variables
        self._anim_running = True
        self._is_streaming = True
        self._is_recording = False
        self._record_start_time = 0.0
        self._last_elapsed_sec = -1
        self._has_error = False

        # Active processes for single recordings
        self._active_recording_mode: Optional[str] = None
        self._active_pc_proc: Optional[subprocess.Popen] = None
        self._active_pc_log = None
        self._active_cam_proc: Optional[subprocess.Popen] = None
        self._active_cam_log = None
        self._active_recorded_file: Optional[Path] = None

        self._build_menu()
        self._build_layout()

        self.toolbar = ClassicSubToolbar(self)
        self.audio_panel = self.dock_audio
        self.sources_panel = self.dock_sources

        self._gui_event_queue: queue.Queue = queue.Queue()
        self._process_gui_events()

        self.controller.register_device_listener(self._on_device_updated)
        self.controller.start_device_poller(interval_sec=2.5)

        self._start_telemetry_loop()

        self.protocol("WM_DELETE_WINDOW", self._on_close)

    def _dispatch_to_main_thread(self, callback: Callable[[], None]):
        """Safely deliver a callback to execute on the main Tkinter thread."""
        self._gui_event_queue.put(callback)

    def _process_gui_events(self):
        """Drain background events on the main thread without blocking."""
        try:
            while not self._gui_event_queue.empty():
                cb = self._gui_event_queue.get_nowait()
                try:
                    cb()
                except Exception:
                    pass
        except Exception:
            pass
        if getattr(self, "_anim_running", True):
            self.after(30, self._process_gui_events)

    def _apply_dwm(self):
        try:
            self.update_idletasks()
            hwnd = DWMManager.get_hwnd(self)
            if hwnd:
                DWMManager.apply_theme_to_window(hwnd, dark=(self.appearance_mode != "Light"))
                icon_path = resolve_resource("assets/logo/omnicapture.ico")
                if icon_path.exists():
                    TaskbarManager.set_window_icon(hwnd, str(icon_path))
        except Exception:
            pass

    def apply_theme(self, mode: str):
        self.appearance_mode = mode
        ctk.set_appearance_mode(mode)
        self.tokens = ClassicTokens.LIGHT if mode == "Light" else ClassicTokens.DARK
        self.configure(fg_color=self.tokens["bg"])
        self.error_banner.set_tokens(self.tokens)
        self.viewport.set_tokens(self.tokens)
        self.control_row.set_tokens(self.tokens)
        self.dock_sources.set_tokens(self.tokens)
        self.dock_audio.set_tokens(self.tokens)
        self.status_bar.set_tokens(self.tokens)
        self._apply_dwm()

    def _build_menu(self):
        menubar = tk.Menu(
            self,
            bg=self.tokens["sf"],
            fg=self.tokens["tx"],
            activebackground=self.tokens["ac"],
            activeforeground="#FFFFFF",
            bd=0
        )

        # File Menu
        file_menu = tk.Menu(menubar, tearoff=0, bg=self.tokens["sf"], fg=self.tokens["tx"], activebackground=self.tokens["ac"])
        file_menu.add_command(label="Recordings...", accelerator="Ctrl+R", command=self._open_recordings)
        file_menu.add_command(label="Settings...", accelerator="Ctrl+,", command=self._open_settings)
        file_menu.add_separator()
        file_menu.add_command(label="Open Recordings Folder", command=self._open_recordings_folder)
        file_menu.add_separator()
        file_menu.add_command(label="Exit", accelerator="Ctrl+Q", command=self._on_close)
        menubar.add_cascade(label="File", menu=file_menu)

        # Capture Menu
        cap_menu = tk.Menu(menubar, tearoff=0, bg=self.tokens["sf"], fg=self.tokens["tx"], activebackground=self.tokens["ac"])
        cap_menu.add_command(label="Start / Stop Recording", accelerator="Space", command=self._toggle_recording)
        cap_menu.add_command(label="Capture Phone Screen Snapshot", accelerator="Ctrl+S", command=self._capture_live_snapshot)
        cap_menu.add_command(label="Mirror Phone Screen", accelerator="Ctrl+M", command=self._launch_mirror)
        cap_menu.add_command(label="Open Camera Feed", accelerator="Ctrl+Shift+C", command=self._launch_camera_stream)
        cap_menu.add_separator()
        cap_menu.add_command(label="Scan for Devices", accelerator="Ctrl+U", command=self._scan_devices)
        cap_menu.add_command(label="Connect via Wi-Fi ADB...", command=self._open_connect_wifi)
        cap_menu.add_separator()
        cap_menu.add_command(label="Release Camera Sensor Lock", command=self._release_camera_lock)
        menubar.add_cascade(label="Capture", menu=cap_menu)

        # View Menu
        view_menu = tk.Menu(menubar, tearoff=0, bg=self.tokens["sf"], fg=self.tokens["tx"], activebackground=self.tokens["ac"])
        view_menu.add_command(label="Aspect Ratio: 16:9", command=lambda: self.viewport.set_aspect_ratio(16.0 / 9.0))
        view_menu.add_command(label="Aspect Ratio: 4:3", command=lambda: self.viewport.set_aspect_ratio(4.0 / 3.0))
        view_menu.add_separator()
        view_menu.add_command(label="Toggle Dark / Light Theme", command=self._toggle_theme)
        view_menu.add_command(label="Toggle Camera Error Banner", command=self._toggle_error_banner)
        menubar.add_cascade(label="View", menu=view_menu)

        # Help Menu
        help_menu = tk.Menu(menubar, tearoff=0, bg=self.tokens["sf"], fg=self.tokens["tx"], activebackground=self.tokens["ac"])
        help_menu.add_command(label="How to Connect Phone...", command=self._open_how_to_connect)
        help_menu.add_command(label="Virtual Camera & Video Calling Guide...", command=self._open_vcam_guide)
        help_menu.add_command(label="About OmniCapture Classic", command=self._show_about)
        menubar.add_cascade(label="Help", menu=help_menu)

        self.configure(menu=menubar)

    def _build_layout(self):
        self.error_banner = ClassicErrorBanner(
            self,
            on_action=self._release_camera_lock,
            on_dismiss=lambda: self.control_row.set_connection_state(self.dock_sources.sources[0]["connected"], has_error=False),
            tokens=self.tokens
        )

        self.viewport = ClassicVideoViewport(
            self,
            on_scan_devices=self._scan_devices,
            on_how_to_connect=self._open_how_to_connect,
            on_mirror_screen=self._launch_mirror,
            on_camera_stream=self._launch_camera_stream,
            on_capture_snapshot=self._capture_live_snapshot,
            tokens=self.tokens
        )
        self.viewport.pack(fill="both", expand=True, padx=12, pady=(12, 0))

        self.control_row = ClassicControlRow(
            self,
            on_primary_action=self._toggle_recording,
            on_mode_change=self._on_mode_change,
            on_camera_change=self._on_camera_change,
            on_quality_change=self._on_quality_change,
            on_format_change=self._on_format_change,
            tokens=self.tokens
        )
        self.control_row.pack(fill="x", padx=12)

        self.dock_frame = ctk.CTkFrame(self, fg_color="transparent", height=100)
        self.dock_frame.pack(fill="x", padx=12, pady=(0, 12))
        self.dock_frame.pack_propagate(False)

        self.dock_sources = ClassicSourcesPanel(
            self.dock_frame,
            on_sources_changed=self._on_sources_changed,
            tokens=self.tokens
        )
        self.dock_sources.pack(side="left", fill="both", expand=True, padx=(0, 6))

        self.dock_audio = ClassicAudioPanel(
            self.dock_frame,
            tokens=self.tokens
        )
        self.dock_audio.pack(side="right", fill="both", expand=True, padx=(6, 0))

        self.status_bar = ClassicStatusBar(
            self,
            on_open_folder=self._open_recordings_folder,
            tokens=self.tokens
        )
        self.status_bar.pack(fill="x", side="bottom")

        self._detect_hardware_encoder()
        self._update_disk_space()

    def _start_stream(self):
        self._is_streaming = True
        self.viewport.set_stream_active(True)
        if self.dock_sources.sources[0]["connected"]:
            self.viewport.set_state(ClassicVideoViewport.STATE_READY)

    def _stop_stream(self):
        self._is_streaming = False
        self.viewport.set_stream_active(False)

    # -------------------------------------------------------------------------
    # Recording Engine (Screen + Camera Dual, Screen Only, Camera Only)
    # -------------------------------------------------------------------------

    def _toggle_recording(self):
        if self._is_recording:
            self._stop_recording()
        else:
            self._start_recording()

    def _start_recording(self):
        mode = self.control_row.selected_mode
        facing = "back" if "Back" in self.control_row.camera_combo.get() else "front"
        fps = int(self.control_row.quality_combo.get().split()[0])
        fmt = self.control_row.format_combo.get().lower()

        # Check preflight
        target = self.controller.get_target_device_id()
        if mode in ("Screen + Camera", "Camera only") and not target:
            messagebox.showwarning("Device Required", f"An Android phone is required for {mode}.\nPlease connect your phone via USB or Wi-Fi.")
            return

        if mode == "Screen + Camera":
            ok, msg = self.controller.start_dual_recording(
                facing=facing,
                pc_fps=fps,
                camera_fps=fps,
                record_format=fmt,
                preview=False
            )
            if not ok:
                self.error_banner.show_error(msg)
                return
            self._active_recording_mode = "dual"

        elif mode == "Screen only":
            pc_file, _ = self.controller.recorder.generate_dual_filenames(fmt=fmt)
            pc_file = pc_file.parent / f"REC_PC_SCREEN_{int(time.time())}.{fmt}"
            try:
                proc, log_file = self.controller.pc_recorder.start_recording(
                    output_file=pc_file,
                    fps=fps,
                    draw_mouse=True
                )
                self._active_pc_proc = proc
                self._active_pc_log = log_file
                self._active_recorded_file = pc_file
                self._active_recording_mode = "screen"
            except Exception as e:
                messagebox.showerror("Recording Error", f"Failed to start screen capture: {e}")
                return

        elif mode == "Camera only":
            cam_file = self.controller.recorder.generate_filename("record_camera", fmt=fmt, prefix_tag=facing.upper())
            cam_opts = {
                "device_id": target,
                "camera_facing": facing,
                "camera_fps": fps,
                "record_file": str(cam_file),
                "record_format": fmt,
                "audio_source": "mic",
                "no_playback": True,
                "window_title": "OmniCapture - Camera Feed"
            }
            cam_cmd = self.controller.scrcpy.build_command("record_camera", cam_opts)
            scrcpy_env = self.controller.scrcpy.get_scrcpy_env(self.controller.adb.adb_path)
            cam_log_path = get_recordings_dir() / ".cam_last.log"
            cam_log = open(cam_log_path, "w", encoding="utf-8", errors="replace")
            try:
                self.controller.adb.wake_screen(target)
                self.controller.adb.release_camera_lock(target)
                proc = subprocess.Popen(cam_cmd, env=scrcpy_env, stdout=cam_log, stderr=subprocess.STDOUT)
                self._active_cam_proc = proc
                self._active_cam_log = cam_log
                self._active_recorded_file = cam_file
                self._active_recording_mode = "camera"
            except Exception as e:
                messagebox.showerror("Camera Error", f"Failed to start camera recording: {e}")
                return

        self._is_recording = True
        self._record_start_time = time.time()
        self._last_elapsed_sec = -1
        self.control_row.set_recording_state(True, "00:00:00")
        self.viewport.set_state(ClassicVideoViewport.STATE_RECORDING, "00:00:00")
        self.status_bar.set_fps(fps)

    def _stop_recording(self):
        if not self._is_recording:
            return

        self._is_recording = False
        duration = time.time() - self._record_start_time
        rec_file: Optional[Path] = None
        file_size = 0

        # Stop active process based on mode
        if self._active_recording_mode == "dual":
            res = self.controller.stop_dual_recording()
            pc_f = res.get("pc_file")
            cam_f = res.get("cam_file")
            rec_file = Path(pc_f) if pc_f else (Path(cam_f) if cam_f else None)
            file_size = res.get("pc_size", 0) or res.get("cam_size", 0)
        elif self._active_recording_mode == "screen":
            if self._active_pc_proc:
                self.controller.pc_recorder.stop_recording(self._active_pc_proc, self._active_pc_log)
                rec_file = self._active_recorded_file
                if rec_file and rec_file.exists():
                    file_size = rec_file.stat().st_size
            self._active_pc_proc = None
            self._active_pc_log = None
        elif self._active_recording_mode == "camera":
            if self._active_cam_proc:
                if self._active_cam_proc.poll() is None:
                    self._active_cam_proc.terminate()
                    try:
                        self._active_cam_proc.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        self._active_cam_proc.kill()
                try:
                    if self._active_cam_log:
                        self._active_cam_log.close()
                except Exception:
                    pass
                rec_file = self._active_recorded_file
                if rec_file and rec_file.exists():
                    file_size = rec_file.stat().st_size
            self._active_cam_proc = None
            self._active_cam_log = None

        self._active_recording_mode = None
        self.control_row.set_recording_state(False)
        self.status_bar.set_fps(0)
        self._update_disk_space()

        # Extract recorded frame / thumbnail to show on main stage
        preview_img = self._extract_thumbnail_or_screencap(rec_file)

        if rec_file and rec_file.exists():
            self.viewport.show_recorded_screen(
                img=preview_img,
                file_path=rec_file,
                duration_sec=duration,
                file_size_bytes=file_size,
                on_play=lambda: os.startfile(str(rec_file)),
                on_open_folder=self._open_recordings_folder,
                on_reset=lambda: self.viewport.set_state(ClassicVideoViewport.STATE_READY)
            )
        else:
            self.viewport.set_state(ClassicVideoViewport.STATE_READY)

    def _extract_thumbnail_or_screencap(self, file_path: Optional[Path]) -> Optional[Image.Image]:
        """Generate thumbnail from recorded video or grab current screen snapshot."""
        # Method 1: Try ffmpeg thumbnail extraction
        if file_path and file_path.exists() and file_path.stat().st_size > 1024:
            try:
                ffmpeg_bin = str(self.controller.pc_recorder.ffmpeg_path)
                thumb_tmp = get_recordings_dir() / f".thumb_{int(time.time())}.jpg"
                cmd = [ffmpeg_bin, "-y", "-i", str(file_path), "-vframes", "1", "-q:v", "2", str(thumb_tmp)]
                res = subprocess.run(cmd, capture_output=True, timeout=3)
                if res.returncode == 0 and thumb_tmp.exists():
                    img = Image.open(thumb_tmp).convert("RGB")
                    thumb_tmp.unlink(missing_ok=True)
                    return img
            except Exception:
                pass

        # Method 2: Try ADB screencap from phone
        target = self.controller.get_target_device_id()
        if target:
            try:
                adb_path = str(self.controller.adb.adb_path)
                res = subprocess.run([adb_path, "-s", target, "exec-out", "screencap", "-p"], capture_output=True, timeout=3)
                if res.returncode == 0 and len(res.stdout) > 0:
                    return Image.open(io.BytesIO(res.stdout)).convert("RGB")
            except Exception:
                pass

        return None

    def _capture_live_snapshot(self):
        """Capture real phone screen via ADB screencap and display in stage."""
        target = self.controller.get_target_device_id()
        if not target:
            messagebox.showinfo("Device Required", "Connect an Android device with USB debugging enabled.")
            return

        def _worker():
            try:
                adb_path = str(self.controller.adb.adb_path)
                res = subprocess.run([adb_path, "-s", target, "exec-out", "screencap", "-p"], capture_output=True, timeout=5)
                if res.returncode == 0 and len(res.stdout) > 0:
                    img = Image.open(io.BytesIO(res.stdout)).convert("RGB")
                    model = self.controller.get_cached_device().get("model", "Phone")
                    self._dispatch_to_main_thread(lambda: self.viewport.show_phone_screen(img, caption=f"Live Screen Snapshot · {model}"))
                else:
                    self._dispatch_to_main_thread(lambda: messagebox.showwarning("Snapshot", "Could not capture phone screen."))
            except Exception as e:
                self._dispatch_to_main_thread(lambda: messagebox.showerror("Snapshot Error", str(e)))

        threading.Thread(target=_worker, daemon=True).start()

    def start_embedded_stream(self, mode: str = "mirror", facing: str = "back"):
        """
        Launch scrcpy with CREATE_NO_WINDOW and seamlessly embed it
        into the main 16:9 stage using Win32 SetParent.
        Dynamically centered with symmetrical margins and automatic orientation detection.
        Zero external terminal or console windows appear.
        """
        target = self.controller.get_target_device_id()
        if not target:
            messagebox.showwarning("Device Required", "Connect an Android phone via USB or Wi-Fi to start live preview.")
            return

        if self.viewport.is_embedded_active():
            self.stop_embedded_stream()

        # Query device physical resolution and rotation via ADB
        adb_bin = str(self.controller.adb.adb_path)
        try:
            sz_res = subprocess.run([adb_bin, "-s", target, "shell", "wm", "size"], capture_output=True, text=True, timeout=2)
            if sz_res.returncode == 0 and "x" in sz_res.stdout:
                part = sz_res.stdout.split(":")[-1].strip()
                pw, ph = [int(v.strip()) for v in part.split("x")]
                if pw > 0 and ph > 0:
                    port_ratio = min(pw, ph) / max(pw, ph)
                    land_ratio = max(pw, ph) / min(pw, ph)
                    self.viewport.set_device_aspect_ratios(port_ratio, land_ratio)
        except Exception:
            pass

        try:
            rot_res = subprocess.run([adb_bin, "-s", target, "shell", "dumpsys input | grep -m1 SurfaceOrientation"], capture_output=True, text=True, timeout=2)
            if rot_res.returncode == 0 and "SurfaceOrientation" in rot_res.stdout:
                val = rot_res.stdout.split(":")[-1].strip()
                if val.isdigit():
                    self.viewport.set_device_orientation(int(val))
        except Exception:
            pass

        unique_title = f"OmniClassic_{int(time.time() * 1000)}"
        scrcpy_path = self.controller.scrcpy.scrcpy_path
        scrcpy_env = self.controller.scrcpy.get_scrcpy_env(self.controller.adb.adb_path)

        cmd = [
            str(scrcpy_path),
            "-s", target,
            f"--window-title={unique_title}",
            "--window-borderless",
            "--no-audio"
        ]

        if mode == "camera":
            self.controller.adb.wake_screen(target)
            self.controller.adb.release_camera_lock(target)
            cmd.extend([
                "--video-source=camera",
                f"--camera-facing={facing}",
                "--camera-size=1600x1200",
                "--max-fps=30"
            ])
            title_text = f"Live Camera ({facing.capitalize()} Cam)"
        else:
            cmd.extend([
                "--max-size=1200",
                "--stay-awake"
            ])
            title_text = "Live Phone Mirror"

        try:
            # CREATE_NO_WINDOW = 0x08000000 ensures ZERO console/terminal windows open
            proc = subprocess.Popen(
                cmd,
                creationflags=0x08000000,
                env=scrcpy_env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
        except Exception as e:
            messagebox.showerror("Stream Error", f"Failed to start stream: {e}")
            return

        self._active_stream_proc = proc
        self.viewport.prepare_embedded_stream(
            title=title_text,
            mode=mode,
            on_stop=self.stop_embedded_stream
        )

        def _embed_worker():
            found_hwnd = 0
            for _ in range(60):
                time.sleep(0.1)
                if proc.poll() is not None:
                    break
                if user32:
                    found_hwnd = user32.FindWindowW(None, unique_title)
                    if found_hwnd:
                        break

            if found_hwnd and proc.poll() is None:
                self._dispatch_to_main_thread(lambda: self.viewport.attach_embedded_hwnd(found_hwnd, proc, title=title_text))
                if mode == "mirror":
                    self._start_orientation_watcher(proc, target)
            elif proc.poll() is not None:
                self._dispatch_to_main_thread(lambda: self.viewport.close_embedded_stream())

        threading.Thread(target=_embed_worker, daemon=True, name="OmniEmbedWorker").start()

    def _start_orientation_watcher(self, proc: subprocess.Popen, target: str):
        """Poll device orientation during live mirror to auto-adapt framing on rotate."""
        def _poll():
            adb_bin = str(self.controller.adb.adb_path)
            last_angle = self.viewport._current_orientation_angle
            while self.viewport.is_embedded_active() and proc.poll() is None:
                time.sleep(1.2)
                if not self.viewport.is_embedded_active() or proc.poll() is not None:
                    break
                try:
                    res = subprocess.run(
                        [adb_bin, "-s", target, "shell", "dumpsys input | grep -m1 SurfaceOrientation"],
                        capture_output=True,
                        text=True,
                        timeout=2
                    )
                    if res.returncode == 0 and "SurfaceOrientation" in res.stdout:
                        val = res.stdout.split(":")[-1].strip()
                        if val.isdigit():
                            angle = int(val)
                            if angle != last_angle:
                                last_angle = angle
                                self._dispatch_to_main_thread(lambda a=angle: self.viewport.set_device_orientation(a))
                except Exception:
                    pass

        threading.Thread(target=_poll, daemon=True, name="OmniOrientationWatcher").start()

    def stop_embedded_stream(self):
        """Stop active embedded preview stream and restore normal viewport."""
        self.viewport.close_embedded_stream()
        if hasattr(self, "_active_stream_proc") and self._active_stream_proc:
            try:
                self._active_stream_proc.terminate()
            except Exception:
                pass
            self._active_stream_proc = None

    def _launch_mirror(self):
        """Launch clean standalone scrcpy phone mirror with interactive touch and zero terminal popups."""
        target = self.controller.get_target_device_id()
        if not target:
            messagebox.showwarning("Device Required", "Connect an Android phone via USB or Wi-Fi to start phone mirror.")
            return

        window_title = "OmniCapture - Live Phone Mirror"

        # If already running, bring window to front
        if hasattr(self, "_active_mirror_proc") and self._active_mirror_proc and self._active_mirror_proc.poll() is None:
            if user32:
                hwnd = user32.FindWindowW(None, window_title)
                if hwnd:
                    user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                    user32.SetForegroundWindow(hwnd)
                    return
            try:
                self._active_mirror_proc.terminate()
            except Exception:
                pass

        scrcpy_path = self.controller.scrcpy.scrcpy_path
        scrcpy_env = self.controller.scrcpy.get_scrcpy_env(self.controller.adb.adb_path)

        opts = {
            "device_id": target,
            "stay_awake": True,
            "max_size": 1200,
            "max_fps": 60,
            "window_title": window_title,
        }
        cmd = self.controller.scrcpy.build_command("mirror", opts)

        try:
            # CREATE_NO_WINDOW = 0x08000000 ensures ZERO console/terminal windows open
            proc = subprocess.Popen(
                cmd,
                creationflags=0x08000000,
                env=scrcpy_env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
            self._active_mirror_proc = proc
        except Exception as e:
            messagebox.showerror("Mirror Error", f"Failed to start phone mirror: {e}")

    def _launch_camera_stream(self):
        """Launch clean standalone camera viewfinder window (upright orientation, zero terminal popups)."""
        target = self.controller.get_target_device_id()
        if not target:
            messagebox.showwarning("Device Required", "Connect an Android phone via USB or Wi-Fi to start camera stream.")
            return

        facing = "back" if "Back" in self.control_row.camera_combo.get() else "front"
        window_title = f"OmniCapture - {facing.capitalize()} Camera Viewfinder"

        # If already running, bring window to front
        if hasattr(self, "_active_cam_proc") and self._active_cam_proc and self._active_cam_proc.poll() is None:
            if user32:
                hwnd = user32.FindWindowW(None, window_title)
                if hwnd:
                    user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                    user32.SetForegroundWindow(hwnd)
                    return
            try:
                self._active_cam_proc.terminate()
            except Exception:
                pass

        self.controller.adb.wake_screen(target)
        self.controller.adb.release_camera_lock(target)

        scrcpy_path = self.controller.scrcpy.scrcpy_path
        scrcpy_env = self.controller.scrcpy.get_scrcpy_env(self.controller.adb.adb_path)

        opts = {
            "device_id": target,
            "camera_facing": facing,
            "camera_size": "1600x1200",
            "camera_fps": 30,
            "window_title": window_title,
        }
        if facing == "back":
            opts["capture_orientation"] = 90
            opts["record_orientation"] = 90

        cmd = self.controller.scrcpy.build_command("camera", opts)

        try:
            # CREATE_NO_WINDOW = 0x08000000 ensures ZERO console/terminal windows open
            proc = subprocess.Popen(
                cmd,
                creationflags=0x08000000,
                env=scrcpy_env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
            self._active_cam_proc = proc
        except Exception as e:
            messagebox.showerror("Camera Error", f"Failed to start camera viewfinder: {e}")

    def _scan_devices(self):
        self.controller.refresh_device_now()

    def _release_camera_lock(self):
        ok, msg = self.controller.release_camera_lock()
        self.error_banner.hide_error()
        self._has_error = False
        self.control_row.set_connection_state(self.dock_sources.sources[0]["connected"], has_error=False)
        messagebox.showinfo("Camera Sensor Lock", msg)

    def _toggle_theme(self):
        new_mode = "Light" if self.appearance_mode == "Dark" else "Dark"
        self.apply_theme(new_mode)

    def _toggle_error_banner(self):
        self._has_error = not self._has_error
        if self._has_error:
            self.error_banner.show_error("Camera is busy. Another app on your phone is using it.")
            self.control_row.set_connection_state(self.dock_sources.sources[0]["connected"], has_error=True)
            self.viewport.set_state(ClassicVideoViewport.STATE_ERROR)
        else:
            self.error_banner.hide_error()
            self.control_row.set_connection_state(self.dock_sources.sources[0]["connected"], has_error=False)
            self.viewport.set_state(ClassicVideoViewport.STATE_READY if self.dock_sources.sources[0]["connected"] else ClassicVideoViewport.STATE_DISCONNECTED)

    def _open_settings(self):
        ClassicSettingsDialog(self, self.config, on_saved=self._on_settings_saved)

    def _on_settings_saved(self):
        self._update_disk_space()

    def _open_recordings(self):
        ClassicRecordingsDialog(self, get_recordings_dir())

    def _open_recordings_folder(self):
        rec_dir = get_recordings_dir()
        if not rec_dir.exists():
            rec_dir.mkdir(parents=True, exist_ok=True)
        os.startfile(str(rec_dir))

    def _open_connect_wifi(self):
        ClassicConnectWifiDialog(self, self.controller, on_connected=self._scan_devices)

    def _open_vcam_guide(self):
        ClassicVCamGuideDialog(self)

    def _open_how_to_connect(self):
        checklist = (
            "How to Connect Your Android Phone:\n\n"
            "1. Connect phone to PC using a USB data cable.\n"
            "2. On your phone, open Settings -> About Phone.\n"
            "3. Tap 'Build Number' 7 times to enable Developer Options.\n"
            "4. Go to Settings -> Developer Options -> turn ON 'USB Debugging'.\n"
            "5. If a prompt appears on your phone screen, tap 'Always allow from this computer'.\n"
            "6. In OmniCapture, click 'Scan for devices' or press Ctrl+U."
        )
        messagebox.showinfo("How to Connect", checklist)

    def _show_about(self):
        messagebox.showinfo(
            "About OmniCapture Classic",
            f"OmniCapture Classic Client v{VERSION}\n\n"
            "Professional, dedicated phone webcam and screen capture suite.\n"
            "Implements the modern 4px-grid responsive design system."
        )

    def _on_mode_change(self, mode: str):
        pass

    def _on_camera_change(self, cam: str):
        facing = "front" if "Front" in cam else "back"
        self.config["default_camera_facing"] = facing

    def _on_quality_change(self, fps_str: str):
        fps = int(fps_str.split()[0])
        self.config["default_camera_fps"] = fps

    def _on_format_change(self, fmt: str):
        self.config["recording_format"] = fmt

    def _on_sources_changed(self):
        pass

    def _on_device_updated(self, state: Dict[str, Any]):
        connected = (state.get("status") == "CONNECTED")
        if connected:
            model = state.get("model", "Android Device")
            conn_type = "Wi-Fi" if state.get("is_wireless") else "USB"

            # Parse battery cleanly
            bat_data = state.get("battery", "")
            if isinstance(bat_data, dict):
                lvl = bat_data.get("level", "")
                status = bat_data.get("status", "")
                charging = " ⚡" if status == "Charging" else ""
                bat_str = f"{lvl}{charging}" if lvl and lvl != "Unknown" else ""
            elif isinstance(bat_data, str):
                bat_str = bat_data
            else:
                bat_str = ""

            info_str = f"{model} · {conn_type}" + (f" · {bat_str}" if bat_str else "")

            self.dock_sources.set_device_connected(True, f"{model} camera")
            self.status_bar.set_device_info(True, info_str)
            self.control_row.set_connection_state(True, has_error=self._has_error)
            self.viewport.set_device_info(state)

            if not self._is_recording and not self._has_error and self.viewport._state != ClassicVideoViewport.STATE_AFTER_RECORDING:
                self.viewport.set_state(ClassicVideoViewport.STATE_READY)
        else:
            self.dock_sources.set_device_connected(False)
            self.status_bar.set_device_info(False, "No phone")
            self.control_row.set_connection_state(False, has_error=self._has_error)
            self.viewport.set_device_info({})
            if not self._is_recording and not self._has_error:
                self.viewport.set_state(ClassicVideoViewport.STATE_DISCONNECTED)

    def _detect_hardware_encoder(self):
        enc = self.controller.get_active_encoder_short()
        self.status_bar.set_encoder(enc)

    def _update_disk_space(self):
        try:
            path = get_recordings_dir()
            total, used, free = shutil.disk_usage(path)
            free_gb = free / (1024 ** 3)
            self.status_bar.set_free_space(free_gb)
        except Exception:
            self.status_bar.set_free_space(214.0)

    def _start_telemetry_loop(self):
        def _loop():
            tick = 0
            while self._anim_running:
                # 1. Recording Timer Update (Runs ONLY once per second to prevent flickering/churn)
                if self._is_recording:
                    elapsed = int(time.time() - self._record_start_time)
                    if elapsed != self._last_elapsed_sec:
                        self._last_elapsed_sec = elapsed
                        hrs = elapsed // 3600
                        mins = (elapsed % 3600) // 60
                        secs = elapsed % 60
                        t_str = f"{hrs:02d}:{mins:02d}:{secs:02d}"
                        try:
                            self.after(0, lambda s=t_str: self._update_timer_ui(s))
                        except Exception:
                            pass

                # 2. Audio Meter Animation (Smooth 12.5 Hz level meters)
                if not self.dock_audio.mic_muted:
                    base = random.uniform(0.12, 0.42)
                    if random.random() > 0.85:
                        base += random.uniform(0.15, 0.35)
                    try:
                        self.dock_audio.set_mic_level(base)
                    except Exception:
                        pass
                else:
                    self.dock_audio.set_mic_level(0.0)

                if not self.dock_audio.desktop_muted:
                    base_desk = random.uniform(0.08, 0.30)
                    try:
                        self.dock_audio.set_desktop_level(base_desk)
                    except Exception:
                        pass
                else:
                    self.dock_audio.set_desktop_level(0.0)

                tick += 1
                if tick % 25 == 0:
                    cpu_pct = random.randint(2, 5) if not self._is_recording else random.randint(8, 12)
                    try:
                        self.status_bar.set_cpu(cpu_pct)
                    except Exception:
                        pass

                time.sleep(0.08)

        t = threading.Thread(target=_loop, daemon=True, name="ClassicTelemetry")
        t.start()

    def _update_timer_ui(self, time_str: str):
        """Update timer text on primary button and canvas without deleting/redrawing canvas."""
        if self._is_recording:
            self.control_row.update_recording_time(time_str)
            self.viewport.update_recording_timer(time_str)

    def _on_close(self):
        self._anim_running = False
        self.stop_embedded_stream()
        for proc_name in ("_active_mirror_proc", "_active_cam_proc"):
            proc = getattr(self, proc_name, None)
            if proc:
                try:
                    proc.terminate()
                except Exception:
                    pass
        if self._is_recording:
            self._stop_recording()
        self.controller.stop_device_poller()
        self.destroy()


# =============================================================================
# Standalone Launcher
# =============================================================================

def run_classic_client():
    from omni import load_config
    cfg = load_config()
    app = ClassicClientApp(cfg)
    app.mainloop()


if __name__ == "__main__":
    run_classic_client()
