"""
Capture Interactive On-Screen Screenshots for OmniCapture Classic Client (DroidCam-Style GUI)
=============================================================================================
Uses win32 API and PIL.ImageGrab to capture true on-screen windows (no PrintWindow artifacts):
- 01_classic_client_main.png: Full main window showing DroidCam-style layout
- 02_classic_client_properties.png: Camera properties dialog
- 03_classic_client_filters.png: Video filters dialog
- 04_classic_client_vcam_guide.png: Video calling and Zoom setup guide
"""

import os
import sys
import time
import shutil
from pathlib import Path
from typing import Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import ctypes
from ctypes import wintypes
from PIL import ImageGrab
import customtkinter as ctk

from gui.classic_client import ClassicClientApp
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

QA_SHOTS_DIR = REPO_ROOT / "docs" / "qa_shots"
QA_SHOTS_DIR.mkdir(parents=True, exist_ok=True)

ARTIFACTS_DIR = Path(r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18")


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


def capture_window(app, name: str) -> Path:
    app.update()
    time.sleep(0.15)
    hwnd = DWMManager.get_hwnd(app)
    bring_window_to_front(hwnd)
    bbox = get_window_screen_rect(hwnd, app)
    if not bbox:
        raise RuntimeError("Failed to compute bounding box for window")

    time.sleep(0.12)
    img = ImageGrab.grab(bbox=bbox, all_screens=True)

    out_qa = QA_SHOTS_DIR / name
    img.save(str(out_qa), "PNG")
    print(f"[SAVED] {out_qa} ({img.width}x{img.height})")

    # Also save to conversation artifacts directory
    if ARTIFACTS_DIR.exists():
        out_art = ARTIFACTS_DIR / name
        img.save(str(out_art), "PNG")
        print(f"[ARTIFACT] {out_art}")

    return out_qa


def run_capture_tour():
    print("=" * 65)
    print("Capturing OmniCapture Classic Client Interactive QA Screenshots")
    print("=" * 65)

    cfg = {"scrcpy_dir": "bin", "recordings_dir": "recordings"}
    app = ClassicClientApp(cfg)

    # Use simulated device showing Pixel 6a [WIFI] (192.168.0.69)
    sim = SimulatedADBManager(initial_state="connected_wifi")
    app.controller.set_simulated_device_manager(sim)
    app.controller.refresh_device_now()

    # Center window
    app.geometry("820x700+180+80")
    app.update()
    time.sleep(0.3)

    # 1. Main Classic Client window
    print("1. Capturing Classic Client Main Window...")
    capture_window(app, "classic_client_main.png")

    # 2. Properties Dialog
    print("2. Capturing Classic Properties Dialog...")
    app._open_properties()
    time.sleep(0.25)
    capture_window(app, "classic_client_properties.png")
    # Close top dialog
    for child in app.winfo_children():
        if isinstance(child, ctk.CTkToplevel):
            child.destroy()
    app.update()

    # 3. Filters Dialog
    print("3. Capturing Classic Filters Dialog...")
    app._open_filters()
    time.sleep(0.25)
    capture_window(app, "classic_client_filters.png")
    for child in app.winfo_children():
        if isinstance(child, ctk.CTkToplevel):
            child.destroy()
    app.update()

    # 4. Virtual Camera / Zoom Guide Dialog
    print("4. Capturing Virtual Camera / Zoom Guide Dialog...")
    app._open_vcam_guide()
    time.sleep(0.25)
    capture_window(app, "classic_client_vcam_guide.png")
    for child in app.winfo_children():
        if isinstance(child, ctk.CTkToplevel):
            child.destroy()
    app.update()

    print("\nAll Classic Client QA Screenshots successfully captured!")
    app._on_close()


if __name__ == "__main__":
    run_capture_tour()
