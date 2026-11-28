"""
OmniCapture Classic — Preview Geometry Module
Pure mathematical functions for viewport layout, aspect-ratio fitting,
zoom, pan, rotation, flip, and bounding box computation.
Zero external dependencies (pure Python).
"""

from typing import Tuple, Dict, Any, Union
import math


def clamp(val: float, min_val: float, max_val: float) -> float:
    return max(min_val, min(max_val, val))


def get_rotated_dimensions(source_size: Tuple[int, int], rotation: int) -> Tuple[int, int]:
    """
    Returns effective (width, height) after applying rotation in degrees.
    Rotation is normalized to 0, 90, 180, 270 clockwise.
    """
    w, h = source_size
    rot = rotation % 360
    if rot in (90, 270):
        return h, w
    return w, h


def fit_rect(
    stage_size: Tuple[int, int],
    source_size: Tuple[int, int],
    rotation: int = 0,
    flip_h: bool = False,
    flip_v: bool = False,
    mode: str = "fit",
    zoom: float = 1.0,
    pan: Tuple[int, int] = (0, 0),
    min_visible_margin: int = 40
) -> Dict[str, Any]:
    """
    Compute exact content rectangle, effective scale, and zoom percentages.

    Args:
        stage_size: (stage_width, stage_height) in pixels.
        source_size: (source_width, source_height) native unrotated pixels.
        rotation: 0, 90, 180, 270 degrees clockwise.
        flip_h: Horizontal mirror flag.
        flip_v: Vertical mirror flag.
        mode: "fit" (default), "fill", "100", or "zoom".
        zoom: Scale factor when mode=="zoom". 1.0 = 100% native source pixels.
              Allowed range: 0.10 to 8.00 (10% to 800%).
        pan: (dx, dy) pan offset in stage pixels from center.
        min_visible_margin: Minimum pixel overlap to prevent content leaving stage.

    Returns:
        dict containing:
            content_rect: (x, y, w, h) in stage coordinates.
            base_rect: (x, y, w, h) before pan / custom zoom.
            scale: float ratio (rendered_pixels / effective_source_pixels).
            real_zoom_pct: float percentage relative to 1:1 source pixels (e.g. 100.0, 43.2).
            fit_scale: scale factor if mode were "fit".
            bars: (left, top, right, bottom) black letterbox bars in stage pixels.
            clamped_pan: (dx, dy) after boundary collision clamping.
            effective_src_size: (w, h) after rotation.
            rotation: normalized rotation (0, 90, 180, 270).
            flip_h: bool.
            flip_v: bool.
            mode: str.
    """
    stage_w, stage_h = max(10, stage_size[0]), max(10, stage_size[1])
    src_w, src_h = max(1, source_size[0]), max(1, source_size[1])

    norm_rot = rotation % 360
    if norm_rot not in (0, 90, 180, 270):
        # Round to nearest 90 degrees
        norm_rot = int(round(norm_rot / 90.0) * 90) % 360

    eff_w, eff_h = get_rotated_dimensions((src_w, src_h), norm_rot)

    # Base scale calculations
    scale_fit = min(stage_w / eff_w, stage_h / eff_h)
    scale_fill = max(stage_w / eff_w, stage_h / eff_h)

    norm_mode = mode.lower()
    if norm_mode == "fit":
        scale = scale_fit
        active_pan = (0, 0)
    elif norm_mode == "fill":
        scale = scale_fill
        active_pan = (0, 0)
    elif norm_mode == "100":
        scale = 1.0
        active_pan = pan
    elif norm_mode == "zoom":
        scale = clamp(zoom, 0.10, 8.00)
        active_pan = pan
    else:
        # Default to fit
        norm_mode = "fit"
        scale = scale_fit
        active_pan = (0, 0)

    # Content dimensions
    cw = max(4, int(round(eff_w * scale)))
    ch = max(4, int(round(eff_h * scale)))

    # Unpanned centered base coordinates
    center_x = (stage_w - cw) // 2
    center_y = (stage_h - ch) // 2

    # Pan clamping: ensure content never leaves stage entirely
    # At least min_visible_margin of the content must be visible inside the stage
    margin_w = min(cw, min_visible_margin)
    margin_h = min(ch, min_visible_margin)

    min_x = -cw + margin_w
    max_x = stage_w - margin_w
    min_y = -ch + margin_h
    max_y = stage_h - margin_h

    # Desired coordinates with pan
    desired_x = center_x + active_pan[0]
    desired_y = center_y + active_pan[1]

    actual_x = int(clamp(desired_x, min_x, max_x))
    actual_y = int(clamp(desired_y, min_y, max_y))

    clamped_pan_x = actual_x - center_x
    clamped_pan_y = actual_y - center_y

    # Black bars calculation (clamped to 0 if content overflows)
    bar_left = max(0, actual_x)
    bar_top = max(0, actual_y)
    bar_right = max(0, stage_w - (actual_x + cw))
    bar_bottom = max(0, stage_h - (actual_y + ch))

    # Real zoom percentage: 100% = 1 source pixel maps to 1 stage pixel
    real_zoom_pct = round(scale * 100.0, 1)

    return {
        "content_rect": (actual_x, actual_y, cw, ch),
        "base_rect": (center_x, center_y, cw, ch),
        "scale": scale,
        "real_zoom_pct": real_zoom_pct,
        "fit_scale": scale_fit,
        "fill_scale": scale_fill,
        "bars": (bar_left, bar_top, bar_right, bottom := bar_bottom),
        "clamped_pan": (clamped_pan_x, clamped_pan_y),
        "effective_src_size": (eff_w, eff_h),
        "rotation": norm_rot,
        "flip_h": bool(flip_h),
        "flip_v": bool(flip_v),
        "mode": norm_mode,
        "stage_size": (stage_w, stage_h),
        "source_size": (src_w, src_h),
    }


def compute_zoom_around_cursor(
    stage_point: Tuple[int, int],
    old_scale: float,
    new_scale: float,
    stage_size: Tuple[int, int],
    source_size: Tuple[int, int],
    rotation: int,
    old_pan: Tuple[int, int]
) -> Tuple[int, int]:
    """
    Computes new pan offset so that the source pixel under stage_point remains stationary.
    """
    mx, my = stage_point
    stage_w, stage_h = stage_size
    eff_w, eff_h = get_rotated_dimensions(source_size, rotation)

    old_cw = eff_w * old_scale
    old_ch = eff_h * old_scale
    old_cx = (stage_w - old_cw) / 2.0 + old_pan[0]
    old_cy = (stage_h - old_ch) / 2.0 + old_pan[1]

    if abs(old_scale) < 1e-6:
        return old_pan

    # Source pixel coordinate under cursor
    src_x = (mx - old_cx) / old_scale
    src_y = (my - old_cy) / old_scale

    new_cw = eff_w * new_scale
    new_ch = eff_h * new_scale

    # New pan so mx = new_cx + src_x * new_scale
    new_pan_x = int(round(mx - (stage_w - new_cw) / 2.0 - src_x * new_scale))
    new_pan_y = int(round(my - (stage_h - new_ch) / 2.0 - src_y * new_scale))

    return (new_pan_x, new_pan_y)


def get_visible_source_crop(
    content_rect: Tuple[int, int, int, int],
    stage_size: Tuple[int, int],
    effective_src_size: Tuple[int, int]
) -> Tuple[int, int, int, int]:
    """
    Calculates the visible sub-rectangle of the source that intersects the stage.
    Used for performance optimization: crop source before resize when zoomed in.

    Returns:
        (crop_x, crop_y, crop_w, crop_h) in effective source coordinates.
    """
    cx, cy, cw, ch = content_rect
    sw, sh = stage_size
    src_w, src_h = effective_src_size

    if cw <= 0 or ch <= 0:
        return 0, 0, src_w, src_h

    # Stage viewport intersection in content coords
    vis_x1 = max(0, -cx)
    vis_y1 = max(0, -cy)
    vis_x2 = min(cw, sw - cx)
    vis_y2 = min(ch, sh - cy)

    if vis_x2 <= vis_x1 or vis_y2 <= vis_y1:
        # Off-stage completely
        return 0, 0, 0, 0

    scale_x = src_w / float(cw)
    scale_y = src_h / float(ch)

    crop_x1 = max(0, min(src_w, int(math.floor(vis_x1 * scale_x))))
    crop_y1 = max(0, min(src_h, int(math.floor(vis_y1 * scale_y))))
    crop_x2 = max(0, min(src_w, int(math.ceil(vis_x2 * scale_x))))
    crop_y2 = max(0, min(src_h, int(math.ceil(vis_y2 * scale_y))))

    return (crop_x1, crop_y1, max(1, crop_x2 - crop_x1), max(1, crop_y2 - crop_y1))
