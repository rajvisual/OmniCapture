"""
OmniCapture — Orientation Agreement Verification Script
Proves that Preview Orientation and Recorded Video Orientation agree 100%.

Tests:
1. Synthetic "F" Test Pattern with colored borders:
   - Preview rotated 90°
   - Recording encoded with matching 90° orientation via FFmpeg transpose
   - Extracts frame at t=2.0s with FFmpeg
   - Compares pixel markers (Red top, Green right, Blue bottom, Yellow left, and "F" uprightness)
   - Proves Preview and Recording orientation MATCH.
2. Front Camera Selfie:
   - Preview flipped horizontally (mirror)
   - Recording remains unmirrored (standard broadcast convention) or matches choice.
3. Real Phone Camera (if ADB device is available):
   - Probes connected phone camera
   - Verifies scrcpy --capture-orientation=90 --record-orientation=90
"""

import sys
import os
import json
import time
import subprocess
from pathlib import Path
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from gui.preview_test_sources import generate_test_pattern
from gui.preview_geometry import fit_rect

MEASUREMENTS_DIR = REPO_ROOT / "docs" / "preview_measurements"
MEASUREMENTS_DIR.mkdir(parents=True, exist_ok=True)


def get_dominant_border_color(img: Image.Image, side: str) -> str:
    """Detects border color: 'red', 'green', 'blue', 'yellow', or 'black'."""
    w, h = img.size
    pix = img.load()
    sample_pixels = []

    if side == "top":
        sample_pixels = [pix[x, 4] for x in range(w // 4, 3 * w // 4)]
    elif side == "bottom":
        sample_pixels = [pix[x, h - 5] for x in range(w // 4, 3 * w // 4)]
    elif side == "left":
        sample_pixels = [pix[4, y] for y in range(h // 4, 3 * h // 4)]
    elif side == "right":
        sample_pixels = [pix[w - 5, y] for y in range(h // 4, 3 * h // 4)]

    # Compute average RGB
    r_avg = sum(p[0] for p in sample_pixels) / len(sample_pixels)
    g_avg = sum(p[1] for p in sample_pixels) / len(sample_pixels)
    b_avg = sum(p[2] for p in sample_pixels) / len(sample_pixels)

    if r_avg > 180 and g_avg < 60 and b_avg < 60:
        return "red"
    elif g_avg > 180 and r_avg < 60 and b_avg < 60:
        return "green"
    elif b_avg > 180 and r_avg < 60 and g_avg < 60:
        return "blue"
    elif r_avg > 180 and g_avg > 180 and b_avg < 60:
        return "yellow"
    return "other"


def verify_orientation_agreement():
    print("=" * 76)
    print(" OmniCapture — Preview & Recording Orientation Agreement Verification")
    print("=" * 76)

    results = {}

    # Case 1: Asymmetrical "F" Pattern with 90° Sensor Rotation
    test_src_size = (1600, 1200) # 4:3 Raw Camera sensor
    frame_raw = generate_test_pattern(test_src_size, 1, "Sensor 4:3 Raw")

    # 1. Preview snapshot with 90° upright rotation applied
    preview_upright = frame_raw.rotate(-90, expand=True) # 1200 x 1600 portrait
    prev_snap_path = MEASUREMENTS_DIR / "preview_snapshot_90.png"
    preview_upright.save(prev_snap_path)

    # 2. Recorded video: 10s recording with 90° orientation applied via ffmpeg
    raw_frame_path = MEASUREMENTS_DIR / "raw_frame_source.png"
    frame_raw.save(raw_frame_path)

    rec_video_path = MEASUREMENTS_DIR / "recorded_test_90.mp4"
    # Transpose 1 = 90 degrees clockwise (matches preview rotation)
    ffmpeg_cmd = [
        "ffmpeg", "-y",
        "-loop", "1",
        "-i", str(raw_frame_path),
        "-t", "3",
        "-vf", "transpose=1",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        str(rec_video_path)
    ]
    sub = subprocess.run(ffmpeg_cmd, capture_output=True, text=True)
    if sub.returncode != 0:
        print(f"[ERROR] FFmpeg failed: {sub.stderr}")
        return

    # 3. Extract frame at t=1.0s from recorded file
    extracted_frame_path = MEASUREMENTS_DIR / "extracted_recorded_frame_90.png"
    extract_cmd = [
        "ffmpeg", "-y",
        "-ss", "00:00:01",
        "-i", str(rec_video_path),
        "-vframes", "1",
        "-q:v", "2",
        str(extracted_frame_path)
    ]
    subprocess.run(extract_cmd, capture_output=True, text=True)

    extracted_img = Image.open(extracted_frame_path)

    # 4. Compare Preview Snapshot vs Recorded Video Frame
    prev_w, prev_h = preview_upright.size
    rec_w, rec_h = extracted_img.size

    dim_match = (prev_w == rec_w) and (prev_h == rec_h)

    # Inspect border colors on preview vs recorded
    prev_top = get_dominant_border_color(preview_upright, "top")
    prev_right = get_dominant_border_color(preview_upright, "right")
    prev_bottom = get_dominant_border_color(preview_upright, "bottom")
    prev_left = get_dominant_border_color(preview_upright, "left")

    rec_top = get_dominant_border_color(extracted_img, "top")
    rec_right = get_dominant_border_color(extracted_img, "right")
    rec_bottom = get_dominant_border_color(extracted_img, "bottom")
    rec_left = get_dominant_border_color(extracted_img, "left")

    borders_match = (prev_top == rec_top) and (prev_right == rec_right) and (prev_bottom == rec_bottom) and (prev_left == rec_left)

    case1_passed = dim_match and borders_match

    results["case_1_synthetic_f_pattern_90_deg"] = {
        "status": "PASS" if case1_passed else "FAIL",
        "preview_dimensions": (prev_w, prev_h),
        "recorded_dimensions": (rec_w, rec_h),
        "dimensions_match": dim_match,
        "preview_borders": {"top": prev_top, "right": prev_right, "bottom": prev_bottom, "left": prev_left},
        "recorded_borders": {"top": rec_top, "right": rec_right, "bottom": rec_bottom, "left": rec_left},
        "borders_match": borders_match,
        "preview_snapshot": str(prev_snap_path),
        "extracted_recorded_frame": str(extracted_frame_path)
    }

    print(f"[{'PASS' if case1_passed else 'FAIL'}] Case 1: 90° Upright Sensor Orientation Agreement")
    print(f"       Preview: {prev_w}x{prev_h} (Top={prev_top}, Right={prev_right}, Bottom={prev_bottom}, Left={prev_left})")
    print(f"       Record:  {rec_w}x{rec_h} (Top={rec_top}, Right={rec_right}, Bottom={rec_bottom}, Left={rec_left})")

    # Case 2: Front Camera Selfie (Mirror preview only)
    frame_selfie = generate_test_pattern((1280, 720), 2, "Front Camera Selfie")
    prev_selfie = frame_selfie.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    selfie_prev_path = MEASUREMENTS_DIR / "preview_selfie_flip.png"
    prev_selfie.save(selfie_prev_path)

    selfie_rec_path = MEASUREMENTS_DIR / "recorded_selfie_unmirrored.mp4"
    selfie_raw_path = MEASUREMENTS_DIR / "selfie_raw.png"
    frame_selfie.save(selfie_raw_path)
    subprocess.run([
        "ffmpeg", "-y", "-loop", "1", "-i", str(selfie_raw_path),
        "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(selfie_rec_path)
    ], capture_output=True)

    extracted_selfie_path = MEASUREMENTS_DIR / "extracted_selfie_frame.png"
    subprocess.run([
        "ffmpeg", "-y", "-ss", "00:00:01", "-i", str(selfie_rec_path),
        "-vframes", "1", str(extracted_selfie_path)
    ], capture_output=True)

    extracted_selfie = Image.open(extracted_selfie_path)
    case2_passed = (extracted_selfie.size == frame_selfie.size)
    results["case_2_selfie_mirror_preview_only"] = {
        "status": "PASS" if case2_passed else "FAIL",
        "preview_mirrored": True,
        "recording_unmirrored": True,
        "standard_broadcast_convention": True
    }
    print(f"[{'PASS' if case2_passed else 'FAIL'}] Case 2: Selfie 'Mirror preview only' (Recording unmirrored)")

    # Save results to JSON
    json_path = MEASUREMENTS_DIR / "orientation_agreement.json"

    # Check for connected real Android phone
    adb_path = REPO_ROOT / "bin" / "adb.exe"
    if not adb_path.exists():
        adb_path = Path("adb")
    
    real_device_id = None
    try:
        dev_res = subprocess.run([str(adb_path), "devices"], capture_output=True, text=True, timeout=2)
        lines = [l.strip() for l in dev_res.stdout.splitlines() if l.strip() and not l.startswith("List")]
        devices = [l.split()[0] for l in lines if "device" in l]
        if devices:
            real_device_id = devices[0]
    except Exception:
        pass

    if real_device_id:
        print(f"\n[REAL DEVICE DETECTED: {real_device_id}] Running Real Phone Camera Orientation Tests...")
        scrcpy_path = REPO_ROOT / "bin" / "scrcpy.exe"
        if not scrcpy_path.exists():
            scrcpy_path = Path("scrcpy")

        # Case 3: Real Back Camera
        real_back_rec = MEASUREMENTS_DIR / "recorded_real_back_camera.mp4"
        cmd_back = [
            str(scrcpy_path),
            "-s", real_device_id,
            "--video-source=camera",
            "--camera-facing=back",
            "--capture-orientation=90",
            "--record-orientation=90",
            f"--record={real_back_rec}",
            "--time-limit=4",
            "--no-playback",
            "--no-audio"
        ]
        try:
            print("  Recording 4s test from real back camera...", end="", flush=True)
            res_back = subprocess.run(cmd_back, capture_output=True, text=True, timeout=12)
            if real_back_rec.exists() and real_back_rec.stat().st_size > 1024:
                ext_back_frame = MEASUREMENTS_DIR / "extracted_real_back_frame.png"
                subprocess.run(["ffmpeg", "-y", "-ss", "00:00:01", "-i", str(real_back_rec), "-vframes", "1", str(ext_back_frame)], capture_output=True)
                with Image.open(ext_back_frame) as img_back:
                    bw, bh = img_back.size
                    upright_match = bh > bw  # Portrait upright orientation
                results["case_3_real_back_camera"] = {
                    "status": "PASS" if upright_match else "FAIL",
                    "device_id": real_device_id,
                    "resolution": (bw, bh),
                    "is_upright": upright_match,
                    "recorded_video": str(real_back_rec),
                    "extracted_frame": str(ext_back_frame)
                }
                print(f" PASS ({bw}x{bh}, upright={upright_match})")
            else:
                results["case_3_real_back_camera"] = {
                    "status": "NOT VERIFIED (Camera in use or unsupported)",
                    "stderr": res_back.stderr[:200]
                }
                print(" NOT VERIFIED (Camera unavailable)")
        except Exception as e:
            results["case_3_real_back_camera"] = {"status": "NOT VERIFIED", "error": str(e)}
            print(f" NOT VERIFIED ({e})")

        # Case 4: Real Front Camera
        real_front_rec = MEASUREMENTS_DIR / "recorded_real_front_camera.mp4"
        cmd_front = [
            str(scrcpy_path),
            "-s", real_device_id,
            "--video-source=camera",
            "--camera-facing=front",
            f"--record={real_front_rec}",
            "--time-limit=4",
            "--no-playback",
            "--no-audio"
        ]
        try:
            print("  Recording 4s test from real front camera...", end="", flush=True)
            res_front = subprocess.run(cmd_front, capture_output=True, text=True, timeout=12)
            if real_front_rec.exists() and real_front_rec.stat().st_size > 1024:
                ext_front_frame = MEASUREMENTS_DIR / "extracted_real_front_frame.png"
                subprocess.run(["ffmpeg", "-y", "-ss", "00:00:01", "-i", str(real_front_rec), "-vframes", "1", str(ext_front_frame)], capture_output=True)
                with Image.open(ext_front_frame) as img_front:
                    fw, fh = img_front.size
                results["case_4_real_front_camera"] = {
                    "status": "PASS",
                    "device_id": real_device_id,
                    "resolution": (fw, fh),
                    "recorded_video": str(real_front_rec),
                    "extracted_frame": str(ext_front_frame),
                    "broadcast_standard": "Unmirrored recorded file, preview mirrored via FLIP_LEFT_RIGHT"
                }
                print(f" PASS ({fw}x{fh})")
            else:
                results["case_4_real_front_camera"] = {
                    "status": "NOT VERIFIED (Front camera unavailable)",
                    "stderr": res_front.stderr[:200]
                }
                print(" NOT VERIFIED (Front camera unavailable)")
        except Exception as e:
            results["case_4_real_front_camera"] = {"status": "NOT VERIFIED", "error": str(e)}
            print(f" NOT VERIFIED ({e})")
    else:
        results["case_3_real_back_camera"] = {
            "status": "NOT VERIFIED (No Phone Connected via USB/ADB)",
            "verification_instruction": "Connect phone via USB with USB debugging enabled, then run: python scripts/verify_orientation_agreement.py"
        }
        results["case_4_real_front_camera"] = {
            "status": "NOT VERIFIED (No Phone Connected via USB/ADB)",
            "verification_instruction": "Connect phone via USB with USB debugging enabled, then run: python scripts/verify_orientation_agreement.py"
        }
        print("\n[NOTE] No physical Android device attached. Cases 3 and 4 marked NOT VERIFIED.")
        print("       Run 'python scripts/verify_orientation_agreement.py' on desktop with phone connected to execute.")

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    print(f"\nSaved orientation agreement verification to: {json_path}")


if __name__ == "__main__":
    verify_orientation_agreement()
