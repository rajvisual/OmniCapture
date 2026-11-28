"""
OmniCapture Classic — Synthetic Test Pattern Generator
Generates precise test patterns across multiple resolutions and aspect ratios
for proving the preview engine, transforms, rotations, flips, and zoom without hardware.
"""

from typing import Tuple, Dict, Any, Optional
import time
from PIL import Image, ImageDraw, ImageFont
import numpy as np

# Standard Test Sources per specification
TEST_SOURCES = {
    "1080p": {"size": (1920, 1080), "label": "1920x1080 (16:9 FHD)"},
    "portrait": {"size": (1080, 1920), "label": "1080x1920 (9:16 Portrait)"},
    "camera_4_3": {"size": (1600, 1200), "label": "1600x1200 (4:3 Camera)"},
    "square": {"size": (1080, 1080), "label": "1080x1080 (1:1 Square)"},
    "ultrawide": {"size": (2560, 1080), "label": "2560x1080 (21:9 Ultrawide)"},
    "low_res": {"size": (320, 240), "label": "320x240 (4:3 Low-Res)"},
}

# Border colors
COLOR_TOP_RED = (220, 38, 38)      # #DC2626
COLOR_RIGHT_GREEN = (34, 197, 94)  # #22C55E
COLOR_BOTTOM_BLUE = (37, 99, 235)  # #2563EB
COLOR_LEFT_YELLOW = (234, 179, 8)  # #EAB308
COLOR_BG_DARK = (24, 26, 32)
COLOR_TEXT = (242, 242, 242)


def generate_test_pattern(
    size: Tuple[int, int],
    frame_idx: int = 0,
    label: str = "",
    bg_color: Tuple[int, int, int] = COLOR_BG_DARK
) -> Image.Image:
    """
    Generates a synthetic frame with:
      1. Colored borders: Top=Red, Right=Green, Bottom=Blue, Left=Yellow.
      2. Giant asymmetrical 'F' in center to prove rotation and horizontal/vertical flips.
      3. Corner labels: TL, TR, BR, BL.
      4. Dynamic frame counter and timestamp.
    """
    w, h = size
    img = Image.new("RGB", (w, h), bg_color)
    draw = ImageDraw.Draw(img)

    # 1. Colored Borders (thickness scale based on resolution)
    border_thick = max(3, min(24, int(min(w, h) * 0.025)))

    # Top Border (Red)
    draw.rectangle([0, 0, w, border_thick], fill=COLOR_TOP_RED)
    # Right Border (Green)
    draw.rectangle([w - border_thick, 0, w, h], fill=COLOR_RIGHT_GREEN)
    # Bottom Border (Blue)
    draw.rectangle([0, h - border_thick, w, h], fill=COLOR_BOTTOM_BLUE)
    # Left Border (Yellow)
    draw.rectangle([0, 0, border_thick, h], fill=COLOR_LEFT_YELLOW)

    # Subtle background grid lines
    grid_spacing = max(20, min(100, int(min(w, h) * 0.1)))
    for gx in range(grid_spacing, w, grid_spacing):
        draw.line([(gx, border_thick), (gx, h - border_thick)], fill=(36, 38, 48), width=1)
    for gy in range(grid_spacing, h, grid_spacing):
        draw.line([(border_thick, gy), (w - border_thick, gy)], fill=(36, 38, 48), width=1)

    # Center coordinates
    cx, cy = w // 2, h // 2

    # 2. Giant Asymmetrical "F" Glyph
    # Stem: height ~ 45% of min(w, h), width ~ 10%
    f_height = int(min(w, h) * 0.45)
    f_width = int(f_height * 0.6)
    stem_thick = max(6, int(f_height * 0.18))
    arm_thick = max(5, int(f_height * 0.16))

    # Center the F bounding box around (cx, cy)
    f_x1 = cx - f_width // 2
    f_y1 = cy - f_height // 2

    # Vertical stem
    draw.rectangle([f_x1, f_y1, f_x1 + stem_thick, f_y1 + f_height], fill=(255, 255, 255))
    # Top horizontal arm
    draw.rectangle([f_x1, f_y1, f_x1 + f_width, f_y1 + arm_thick], fill=(255, 255, 255))
    # Middle horizontal arm (shorter: 65% width)
    mid_arm_w = int(f_width * 0.65)
    mid_y1 = f_y1 + int(f_height * 0.42)
    draw.rectangle([f_x1, mid_y1, f_x1 + mid_arm_w, mid_y1 + arm_thick], fill=(255, 255, 255))

    # 3. Corner Labels
    pad = border_thick + max(4, int(min(w, h) * 0.015))
    font_size_corner = max(10, min(28, int(min(w, h) * 0.04)))
    try:
        font = ImageFont.truetype("arial.ttf", font_size_corner)
    except Exception:
        font = ImageFont.load_default()

    draw.text((pad, pad), "TL [Top-Left]", fill=COLOR_TOP_RED, font=font)
    draw.text((w - pad - int(font_size_corner * 5), pad), "TR [Top-Right]", fill=COLOR_RIGHT_GREEN, font=font)
    draw.text((w - pad - int(font_size_corner * 6), h - pad - font_size_corner), "BR [Btm-Right]", fill=COLOR_BOTTOM_BLUE, font=font)
    draw.text((pad, h - pad - font_size_corner), "BL [Btm-Left]", fill=COLOR_LEFT_YELLOW, font=font)

    # 4. Telemetry and Frame Counter Readout
    res_str = label or f"{w}x{h}"
    telemetry = f"FRAME #{frame_idx:06d}  ·  {res_str}  ·  TEST PATTERN"
    font_size_telemetry = max(11, min(24, int(min(w, h) * 0.03)))
    try:
        telemetry_font = ImageFont.truetype("arial.ttf", font_size_telemetry)
    except Exception:
        telemetry_font = ImageFont.load_default()

    # Draw telemetry banner near bottom center above border
    banner_y = h - border_thick - int(font_size_telemetry * 2.2)
    draw.text((cx, banner_y), telemetry, fill=COLOR_TEXT, font=telemetry_font, anchor="mm")

    return img


class SyntheticSourceFeed:
    """Provides a continuous stream of synthetic test frames with simulated fps."""

    def __init__(self, key: str = "1080p", fps: int = 30):
        self.key = key if key in TEST_SOURCES else "1080p"
        info = TEST_SOURCES[self.key]
        self.size = info["size"]
        self.label = info["label"]
        self.fps = fps
        self.frame_idx = 0
        self._last_time = 0.0

    def set_source(self, key: str):
        if key in TEST_SOURCES:
            self.key = key
            info = TEST_SOURCES[self.key]
            self.size = info["size"]
            self.label = info["label"]
            self.frame_idx = 0

    def get_next_frame(self) -> Image.Image:
        self.frame_idx += 1
        return generate_test_pattern(self.size, self.frame_idx, self.label)
