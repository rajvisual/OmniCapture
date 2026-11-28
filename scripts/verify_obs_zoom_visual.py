"""
Visual Verification of OBS-Style Zoom, Scale & Pan
==================================================
Tests:
- 1.0x (Fit to Window)
- 1.5x (150% Scale)
- 2.0x (200% Scale with Pan offset)
- 0.75x (75% Scale)
"""

import os
import sys
import time
from pathlib import Path
from PIL import Image, ImageDraw

BASE_DIR = Path(r"E:\github projects\OmniCapture")
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import customtkinter as ctk
from gui.classic_client import ClassicClientApp, ClassicVideoViewport
from gui.dwm import DWMManager

OUTPUT_DIR = BASE_DIR / "docs" / "qa_shots" / "classic_ui_project"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
ARTIFACT_DIR = Path(r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18")

import ctypes
from ctypes import wintypes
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
    parent_hwnd = user32.GetAncestor(hwnd, 2) or hwnd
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
    im = Image.frombuffer("RGBA", (w, h), buf, "raw", "BGRA", 0, 1).convert("RGB")
    gdi32.SelectObject(hdc_mem, old_bmp)
    gdi32.DeleteObject(hbmp)
    gdi32.DeleteDC(hdc_mem)
    user32.ReleaseDC(parent_hwnd, hdc_win)
    return im

def pump(app, seconds: float):
    end = time.time() + seconds
    while time.time() < end:
        app._process_gui_events()
        app.update()
        time.sleep(0.04)

def save_snapshot(app, name: str):
    pump(app, 0.3)
    hwnd = DWMManager.get_hwnd(app)
    img = capture_window_gdi(hwnd)
    out_path = OUTPUT_DIR / name
    img.save(str(out_path), "PNG")
    print(f"[SAVED] {out_path} ({img.width}x{img.height})")
    if ARTIFACT_DIR.exists():
        art_path = ARTIFACT_DIR / name
        img.save(str(art_path), "PNG")
        print(f"[ARTIFACT] {art_path}")

def run():
    ctk.set_appearance_mode("Dark")
    app = ClassicClientApp({"scrcpy_dir": "bin"})
    app.deiconify()
    app.geometry("1100x650+100+50")
    pump(app, 0.4)

    # Create a sharp mock phone screen image (1080x2340 aspect)
    test_img = Image.new("RGB", (540, 1170), color="#111827")
    draw = ImageDraw.Draw(test_img)
    # Background wallpaper gradient lines
    for i in range(0, 1170, 40):
        draw.line([(0, i), (540, i + 200)], fill="#1E293B", width=2)
    # Clock
    draw.text((270, 150), "07:45", fill="#F8FAFC", anchor="mm")
    draw.text((270, 200), "Saturday, 28 November", fill="#94A3B8", anchor="mm")
    # Apps icons grid
    for r in range(4):
        for c in range(4):
            x = 80 + c * 105
            y = 500 + r * 110
            draw.rounded_rectangle([x-28, y-28, x+28, y+28], radius=14, fill="#3B82F6")
            draw.text((x, y+38), f"App {r*4+c+1}", fill="#CBD5E1", anchor="mm")

    app.viewport.show_phone_screen(test_img, caption="Phone Preview · M2010J19CI")
    app.control_row.set_connection_state(True)
    app.status_bar.set_device_info(True, "M2010J19CI · USB · 45% ⚡")
    pump(app, 0.5)

    # 1. 100% Fit to Screen
    print("Snapshot 1: 100% Fit...")
    app.viewport.reset_zoom()
    save_snapshot(app, "classic_13_obs_zoom_fit.png")

    # 2. 150% Zoom In
    print("Snapshot 2: 150% Zoom In...")
    app.viewport.set_zoom(1.50)
    save_snapshot(app, "classic_14_obs_zoom_150.png")

    # 3. 200% Zoom In with Pan (50, -40)
    print("Snapshot 3: 200% Zoom with Pan...")
    app.viewport.set_zoom(2.00)
    app.viewport.pan(60, -50)
    save_snapshot(app, "classic_15_obs_zoom_200_pan.png")

    # 4. 75% Zoom Out
    print("Snapshot 4: 75% Zoom Out...")
    app.viewport.reset_pan()
    app.viewport.set_zoom(0.75)
    save_snapshot(app, "classic_16_obs_zoom_75.png")

    print("Cleaning up...")
    app.destroy()
    print("Done!")
    os._exit(0)

if __name__ == "__main__":
    run()
