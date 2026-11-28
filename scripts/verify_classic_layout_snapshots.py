"""
Capture Real Interactive On-Screen Screenshots for OmniCapture Classic Client
=============================================================================
Uses win32 API and PIL.ImageGrab with all_screens=True to capture real on-screen pixels:
1. classic_01_disconnected_1100x650.png: Main window disconnected (1100x650)
2. classic_02_responsive_min_960x560.png: Responsive minimum size (960x560)
3. classic_03_connected_ready.png: Connected & ready state (Pixel 7)
4. classic_04_recording_active.png: Recording state (● REC 00:12:34 tally, red button)
5. classic_05_error_banner_busy.png: Camera sensor busy error banner
6. classic_06_settings_dialog.png: Settings dialog (700x470)
7. classic_07_recordings_dialog.png: Recordings library dialog (760x470)
"""

import os
import sys
import time
from pathlib import Path
from typing import Optional, Tuple
import ctypes
from ctypes import wintypes

BASE_DIR = Path(r"E:\github projects\OmniCapture")
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from PIL import Image, ImageGrab
import customtkinter as ctk

from gui.classic_client import (
    ClassicClientApp,
    ClassicVideoViewport,
    ClassicSettingsDialog,
    ClassicRecordingsDialog
)
from core.simulated_device import SimulatedADBManager
from gui.dwm import DWMManager

# Initialize DPI awareness
try:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        ctypes.windll.user32.SetProcessDPIAware()
except Exception:
    pass

OUTPUT_DIR = BASE_DIR / "docs" / "qa_shots" / "classic_ui_project"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

ARTIFACT_DIR = Path(r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18")


def bring_window_to_front(hwnd: int) -> bool:
    if sys.platform != "win32" or not hwnd:
        return False
    try:
        user32 = ctypes.windll.user32
        SW_RESTORE = 9
        user32.ShowWindow(hwnd, SW_RESTORE)
        user32.SetForegroundWindow(hwnd)
        user32.BringWindowToTop(hwnd)
        time.sleep(0.18)
        return True
    except Exception:
        return False


def get_window_screen_rect(hwnd: int, widget: Optional[ctk.CTk] = None) -> Optional[Tuple[int, int, int, int]]:
    if sys.platform == "win32" and hwnd:
        try:
            class RECT(ctypes.Structure):
                _fields_ = [
                    ("left", wintypes.LONG),
                    ("top", wintypes.LONG),
                    ("right", wintypes.LONG),
                    ("bottom", wintypes.LONG)
                ]
            rect = RECT()
            if ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect)):
                return (rect.left, rect.top, rect.right, rect.bottom)
        except Exception:
            pass

    if widget:
        try:
            widget.update_idletasks()
            x = widget.winfo_rootx()
            y = widget.winfo_rooty()
            w = widget.winfo_width()
            h = widget.winfo_height()
            return (x, y, x + w, y + h)
        except Exception:
            pass
    return None


user32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32

class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [
        ("biSize", wintypes.DWORD),
        ("biWidth", wintypes.LONG),
        ("biHeight", wintypes.LONG),
        ("biPlanes", wintypes.WORD),
        ("biBitCount", wintypes.WORD),
        ("biCompression", wintypes.DWORD),
        ("biSizeImage", wintypes.DWORD),
        ("biXPelsPerMeter", wintypes.LONG),
        ("biYPelsPerMeter", wintypes.LONG),
        ("biClrUsed", wintypes.DWORD),
        ("biClrImportant", wintypes.DWORD),
    ]

class BITMAPINFO(ctypes.Structure):
    _fields_ = [
        ("bmiHeader", BITMAPINFOHEADER),
        ("bmiColors", wintypes.DWORD * 3),
    ]

def capture_window_gdi(hwnd: int) -> Image.Image:
    parent_hwnd = user32.GetAncestor(hwnd, 2) or hwnd  # GA_ROOT = 2
    rect = wintypes.RECT()
    user32.GetWindowRect(parent_hwnd, ctypes.byref(rect))
    w = max(rect.right - rect.left, 100)
    h = max(rect.bottom - rect.top, 100)

    hdc_win = user32.GetWindowDC(parent_hwnd)
    hdc_mem = gdi32.CreateCompatibleDC(hdc_win)
    hbmp = gdi32.CreateCompatibleBitmap(hdc_win, w, h)
    old_bmp = gdi32.SelectObject(hdc_mem, hbmp)

    user32.PrintWindow(parent_hwnd, hdc_mem, 2)

    bmi = BITMAPINFO()
    bmi.bmiHeader.biSize = ctypes.sizeof(BITMAPINFOHEADER)
    bmi.bmiHeader.biWidth = w
    bmi.bmiHeader.biHeight = -h
    bmi.bmiHeader.biPlanes = 1
    bmi.bmiHeader.biBitCount = 32
    bmi.bmiHeader.biCompression = 0

    buf = ctypes.create_string_buffer(w * h * 4)
    gdi32.GetDIBits(hdc_mem, hbmp, 0, h, buf, ctypes.byref(bmi), 0)

    im = Image.frombuffer("RGBA", (w, h), buf, "raw", "BGRA", 0, 1)
    im_rgb = im.convert("RGB")

    gdi32.SelectObject(hdc_mem, old_bmp)
    gdi32.DeleteObject(hbmp)
    gdi32.DeleteDC(hdc_mem)
    user32.ReleaseDC(parent_hwnd, hdc_win)
    return im_rgb


def capture_window(app, name: str) -> Path:
    app.update()
    time.sleep(0.15)
    hwnd = DWMManager.get_hwnd(app)
    img = capture_window_gdi(hwnd)

    out_qa = OUTPUT_DIR / name
    img.save(str(out_qa), "PNG")
    print(f"[SAVED] {out_qa} ({img.width}x{img.height})")

    if ARTIFACT_DIR.exists():
        out_art = ARTIFACT_DIR / name
        img.save(str(out_art), "PNG")
        print(f"[ARTIFACT] {out_art}")

    return out_qa


def run_snapshots():
    ctk.set_appearance_mode("Dark")
    app = ClassicClientApp({"scrcpy_dir": "bin"})
    app.deiconify()
    app.geometry("1100x650+100+50")
    app.update()
    time.sleep(0.3)

    # 1. Disconnected State (1100x650)
    app.viewport.set_state(ClassicVideoViewport.STATE_DISCONNECTED)
    app.control_row.set_connection_state(False)
    app.status_bar.set_device_info(False, "No phone")
    capture_window(app, "classic_01_disconnected_1100x650.png")

    # 2. Responsive Minimum Sizing (960x560)
    app.geometry("960x560+100+50")
    app.update()
    time.sleep(0.3)
    capture_window(app, "classic_02_responsive_min_960x560.png")

    # 3. Connected & Ready State (Pixel 7, 1100x650)
    app.geometry("1100x650+100+50")
    app.dock_sources.set_device_connected(True, "Pixel 7 camera")
    app.status_bar.set_device_info(True, "Pixel 7 · USB · 82%")
    app.control_row.set_connection_state(True)
    app.viewport.set_state(ClassicVideoViewport.STATE_READY)
    app.update()
    time.sleep(0.3)
    capture_window(app, "classic_03_connected_ready.png")

    # 4. Recording Active State
    app.control_row.set_recording_state(True, "00:12:34")
    app.viewport.set_state(ClassicVideoViewport.STATE_RECORDING, "00:12:34")
    app.status_bar.set_fps(60)
    app.status_bar.set_cpu(11)
    app.dock_audio.set_mic_level(0.62, "-18 dB")
    app.dock_audio.set_desktop_level(0.45, "-24 dB")
    app.update()
    time.sleep(0.3)
    capture_window(app, "classic_04_recording_active.png")

    # 5. Error Banner State
    app.control_row.set_recording_state(False)
    app.status_bar.set_fps(0)
    app.error_banner.show_error("Camera is busy. Another app on your phone is using it.")
    app.control_row.set_connection_state(True, has_error=True)
    app.viewport.set_state(ClassicVideoViewport.STATE_ERROR)
    app.update()
    time.sleep(0.3)
    capture_window(app, "classic_05_error_banner_busy.png")

    # 6. Settings Dialog
    app.error_banner.hide_error()
    cfg = {"save_folder": r"C:\Users\alone\Videos\OmniCapture", "default_camera_fps": 30, "recording_format": "MP4", "start_in_tray": False, "appearance_mode": "Dark"}
    set_dlg = ClassicSettingsDialog(app, cfg)
    set_dlg.geometry("700x470+200+120")
    set_dlg.update()
    time.sleep(0.3)
    capture_window(set_dlg, "classic_06_settings_dialog.png")
    set_dlg.destroy()

    # 7. Recordings Dialog
    rec_dlg = ClassicRecordingsDialog(app, BASE_DIR / "recordings")
    rec_dlg.geometry("760x470+180+110")
    rec_dlg.update()
    time.sleep(0.3)
    capture_window(rec_dlg, "classic_07_recordings_dialog.png")
    rec_dlg.destroy()

    app.destroy()
    print("All verification snapshots completed successfully!")


if __name__ == "__main__":
    run_snapshots()
