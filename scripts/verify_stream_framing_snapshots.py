"""
Verify and Capture Real Live Stream Framing Snapshots
=====================================================
Captures real-world on-screen snapshots of:
- classic_08_live_mirror_portrait_centered.png: Portrait phone mirror centered with symmetrical margins
- classic_09_live_mirror_landscape_centered.png: Landscape phone mirror centered horizontally and vertically
- classic_10_live_camera_4_3_centered.png: Camera viewfinder centered in 4:3 aspect ratio
"""

import os
import sys
import time
from pathlib import Path
import ctypes
from ctypes import wintypes
from PIL import Image

BASE_DIR = Path(r"E:\github projects\OmniCapture")
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import customtkinter as ctk
from gui.classic_client import ClassicClientApp, ClassicVideoViewport
from gui.dwm import DWMManager

OUTPUT_DIR = BASE_DIR / "docs" / "qa_shots" / "classic_ui_project"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
ARTIFACT_DIR = Path(r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18")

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

    im = Image.frombuffer("RGBA", (w, h), buf, "raw", "BGRA", 0, 1)
    im_rgb = im.convert("RGB")

    gdi32.SelectObject(hdc_mem, old_bmp)
    gdi32.DeleteObject(hbmp)
    gdi32.DeleteDC(hdc_mem)
    user32.ReleaseDC(parent_hwnd, hdc_win)
    return im_rgb

def pump(app, seconds: float):
    end = time.time() + seconds
    while time.time() < end:
        app._process_gui_events()
        app.update()
        time.sleep(0.04)

def save_snapshot(app, name: str):
    pump(app, 0.4)
    hwnd = DWMManager.get_hwnd(app)
    img = capture_window_gdi(hwnd)
    out_path = OUTPUT_DIR / name
    img.save(str(out_path), "PNG")
    print(f"[SAVED] {out_path} ({img.width}x{img.height})")
    if ARTIFACT_DIR.exists():
        art_path = ARTIFACT_DIR / name
        img.save(str(art_path), "PNG")
        print(f"[ARTIFACT] {art_path}")

def run_framing_verification():
    ctk.set_appearance_mode("Dark")
    app = ClassicClientApp({"scrcpy_dir": "bin"})
    app.deiconify()
    app.geometry("1100x650+100+50")
    pump(app, 0.5)

    print("Step 1: Starting live phone mirror...")
    app.start_embedded_stream(mode="mirror")

    # Wait for scrcpy child window to embed
    for _ in range(60):
        pump(app, 0.1)
        if app.viewport._child_hwnd:
            break

    pump(app, 1.5)
    print("Capturing Live Mirror Portrait Centered...")
    save_snapshot(app, "classic_08_live_mirror_portrait_centered.png")

    print("Step 1b: Testing OBS Zoom 150%...")
    app.viewport.set_zoom(1.50)
    pump(app, 0.8)
    print("Capturing Live Mirror at 150% Zoom...")
    save_snapshot(app, "classic_11_live_mirror_zoom_150.png")
    app.viewport.reset_zoom()
    pump(app, 0.5)

    print("Step 2: Switching framing to Landscape...")
    app.viewport.set_framing("landscape")
    pump(app, 1.0)
    print("Capturing Live Mirror Landscape Centered...")
    save_snapshot(app, "classic_09_live_mirror_landscape_centered.png")

    print("Step 3: Stopping mirror and starting live camera feed...")
    app.stop_embedded_stream()
    pump(app, 1.0)

    app.start_embedded_stream(mode="camera", facing="back")
    for _ in range(60):
        pump(app, 0.1)
        if app.viewport._child_hwnd:
            break

    pump(app, 1.5)
    print("Capturing Live Camera 4:3 Centered...")
    save_snapshot(app, "classic_10_live_camera_4_3_centered.png")

    print("Step 4: Stopping stream to capture Canvas OBS Zoom Pill...")
    app.stop_embedded_stream()
    pump(app, 0.6)
    save_snapshot(app, "classic_12_canvas_obs_zoom_pill.png")

    print("Cleaning up...")
    app.destroy()
    print("All live framing and zoom snapshots captured successfully!")

if __name__ == "__main__":
    run_framing_verification()
