"""
OmniCapture — 100% DPI Re-Fit Timing Benchmark for 1366x768 Laptop Displays
Measures the complete breakdown of re-fit timing across 20 resize events:
1. Pure geometry math: fit_rect()
2. PIL frame resampling: Box filter vs Bilinear
3. Tkinter ImageTk conversion
4. Tkinter Canvas blit & draw update (update_idletasks)
5. Total end-to-end refit time from resize event to pixels on screen

Fixed Budget: <= 100 ms
"""

import sys
import time
import json
import statistics
from pathlib import Path
from PIL import Image, ImageTk
import tkinter as tk

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from gui.preview_geometry import fit_rect
from gui.preview_test_sources import generate_test_pattern
from gui.preview_canvas_engine import OBSPreviewEngine

MEASUREMENTS_DIR = REPO_ROOT / "docs" / "preview_measurements"
MEASUREMENTS_DIR.mkdir(parents=True, exist_ok=True)


def run_refit_benchmark():
    print("=" * 76)
    print(" OmniCapture — 100% DPI Re-Fit Timing Benchmark (1366x768 Display)")
    print("=" * 76)

    root = tk.Tk()
    root.title("Re-Fit Timing Benchmark (1366x768)")
    root.geometry("1366x720")
    root.configure(bg="#121212")

    engine = OBSPreviewEngine(root)
    engine.pack(fill="both", expand=True)
    root.update()

    # Generate 1080p source frame
    src_frame = generate_test_pattern((1920, 1080), 1, "1080p Test Source")

    # Target test sizes relevant to a 1366x768 display
    test_sizes = [
        (960, 560),
        (1100, 650),
        (1200, 680),
        (1366, 720)
    ]

    results = {}

    for (w, h) in test_sizes:
        print(f"\n--- Measuring Window Size: {w}x{h} (100% DPI, 20 Runs) ---")
        root.geometry(f"{w}x{h}")
        root.update()
        time.sleep(0.05)

        cw = engine.canvas.winfo_width()
        ch = engine.canvas.winfo_height()

        geom_times = []
        resize_times = []
        tk_convert_times = []
        canvas_draw_times = []
        total_e2e_times = []

        for run_idx in range(20):
            t_start = time.perf_counter()

            # 1. Geometry calculation
            t0 = time.perf_counter()
            geom = fit_rect((cw, ch), (1920, 1080), mode="fit")
            rx, ry, rw, rh = geom["content_rect"]
            t_geom = (time.perf_counter() - t0) * 1000

            # 2. PIL Image resize
            t1 = time.perf_counter()
            # Box filter for slices > 900px, Bilinear for <= 900px
            resample_filter = Image.Resampling.BOX if rw > 900 else Image.Resampling.BILINEAR
            resized_img = src_frame.resize((rw, rh), resample=resample_filter)
            t_resize = (time.perf_counter() - t1) * 1000

            # 3. ImageTk conversion
            t2 = time.perf_counter()
            tk_img = ImageTk.PhotoImage(resized_img)
            t_convert = (time.perf_counter() - t2) * 1000

            # 4. Canvas draw & pixel blit
            t3 = time.perf_counter()
            engine.canvas.delete("all")
            engine.canvas.create_image(rx, ry, anchor="nw", image=tk_img)
            engine.canvas.update_idletasks()
            t_canvas = (time.perf_counter() - t3) * 1000

            t_total = (time.perf_counter() - t_start) * 1000

            geom_times.append(t_geom)
            resize_times.append(t_resize)
            tk_convert_times.append(t_convert)
            canvas_draw_times.append(t_canvas)
            total_e2e_times.append(t_total)

        med_total = statistics.median(total_e2e_times)
        max_total = max(total_e2e_times)
        min_total = min(total_e2e_times)
        std_total = statistics.stdev(total_e2e_times)
        passed = max_total <= 100.0

        key = f"{w}x{h}_100dpi"
        results[key] = {
            "window_size": (w, h),
            "canvas_size": (cw, ch),
            "content_size": (rw, rh),
            "median_e2e_ms": round(med_total, 2),
            "max_e2e_ms": round(max_total, 2),
            "min_e2e_ms": round(min_total, 2),
            "std_dev_ms": round(std_total, 2),
            "breakdown_median_ms": {
                "geometry_math": round(statistics.median(geom_times), 3),
                "pil_resample": round(statistics.median(resize_times), 2),
                "imagetk_conversion": round(statistics.median(tk_convert_times), 2),
                "canvas_blit_and_draw": round(statistics.median(canvas_draw_times), 2)
            },
            "budget_ms": 100.0,
            "passed": passed
        }

        status = "PASS" if passed else "FAIL"
        print(f"  [{status}] Median: {med_total:.2f} ms | Max: {max_total:.2f} ms | Min: {min_total:.2f} ms | Stdev: {std_total:.2f} ms")
        print(f"         Breakdown (Median): Geometry={statistics.median(geom_times):.3f}ms | PIL Resize={statistics.median(resize_times):.2f}ms | ImageTk={statistics.median(tk_convert_times):.2f}ms | Canvas Blit={statistics.median(canvas_draw_times):.2f}ms")

    root.destroy()

    out_file = MEASUREMENTS_DIR / "refit_timing_1366x768.json"
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    print("\n" + "=" * 76)
    print(f" [SUCCESS] Saved 1366x768 Refit Benchmark Results: {out_file}")
    print("=" * 76)


if __name__ == "__main__":
    run_refit_benchmark()
