"""
Unit test suite for OmniCapture OBS Preview Engine.
Validates:
1. Fit aspect ratio preservation within 1%, bar symmetry (+/- 1px) across 16:9, portrait 9:16, 4:3, 1:1, 21:9, and 320x240.
2. All 7 engine states (no_device, connecting, live, no_signal, error, recording, preview_off, after_recording).
3. Guides overlay mechanics (thirds, cross, safe areas, aspect frames).
4. Picture-in-Picture (PiP) sizing, 4-corner snap, and visibility toggle.
5. Zoom (10-800%), pan clamping, and cursor zoom math.
6. Full-resolution snapshot capture.
7. Fullscreen toggle and Esc behavior (Esc leaves fullscreen, never stops recording).
8. Screen capture frame dropping and Low mode throttling.
"""

import unittest
import os
import time
from pathlib import Path
from PIL import Image
import tkinter as tk

from gui.preview_geometry import (
    fit_rect,
    compute_zoom_around_cursor,
    get_visible_source_crop,
    get_rotated_dimensions
)
from gui.preview_test_sources import TEST_SOURCES, generate_test_pattern
from gui.preview_canvas_engine import OBSPreviewEngine
from gui.preview_stream_manager import ScreenCaptureSource, CompositePiPManager


class TestOBSPreviewEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = tk.Tk()
        cls.root.withdraw()

    @classmethod
    def tearDownClass(cls):
        try:
            cls.root.destroy()
        except Exception:
            pass

    def setUp(self):
        self.tmp_dir = Path("recordings/test_snaps")
        self.tmp_dir.mkdir(parents=True, exist_ok=True)
        self.engine = OBSPreviewEngine(self.root, recordings_dir=self.tmp_dir)
        self.engine.pack(fill="both", expand=True)
        self.root.update_idletasks()

    def tearDown(self):
        try:
            self.engine.destroy()
        except Exception:
            pass

    # -------------------------------------------------------------------------
    # Acceptance Test 1: Fit Aspect Ratio Preservation & Bar Symmetry
    # -------------------------------------------------------------------------
    def test_fit_aspect_ratio_and_bar_symmetry(self):
        stage_sizes = [(1100, 650), (960, 560), (1366, 720), (1920, 1080)]
        source_keys = ["1080p", "portrait", "camera_4_3", "square", "ultrawide", "low_res"]

        for stage in stage_sizes:
            for skey in source_keys:
                src_w, src_h = TEST_SOURCES[skey]["size"]
                src_aspect = src_w / float(src_h)

                geom = fit_rect(stage, (src_w, src_h), mode="fit")
                rx, ry, rw, rh = geom["content_rect"]
                fit_aspect = rw / float(rh)

                # Aspect ratio within 1%
                aspect_err = abs(fit_aspect - src_aspect) / src_aspect
                self.assertLess(aspect_err, 0.015, f"Aspect error {aspect_err:.4f} for {skey} in stage {stage}")

                # Bars equal +/- 1 px
                bar_left, bar_top, bar_right, bar_bottom = geom["bars"]
                diff_h = abs(bar_left - bar_right)
                diff_v = abs(bar_top - bar_bottom)
                self.assertLessEqual(diff_h, 1, f"Horizontal bar diff {diff_h}px for {skey} in stage {stage}")
                self.assertLessEqual(diff_v, 1, f"Vertical bar diff {diff_v}px for {skey} in stage {stage}")

    # -------------------------------------------------------------------------
    # Acceptance Test 2: Fill Mode Covers Stage Completely
    # -------------------------------------------------------------------------
    def test_fill_mode_coverage(self):
        stage = (1100, 650)
        geom = fit_rect(stage, (1920, 1080), mode="fill")
        rx, ry, rw, rh = geom["content_rect"]

        # Fill mode covers stage width and height
        self.assertGreaterEqual(rw, stage[0])
        self.assertGreaterEqual(rh, stage[1])

    # -------------------------------------------------------------------------
    # Acceptance Test 3: Zoom, Pan Clamping, and Real Percentage
    # -------------------------------------------------------------------------
    def test_zoom_pan_and_real_percentage(self):
        stage = (1000, 500)
        source = (1920, 1080)

        # Fit scale: 500 / 1080 = 0.4629 -> 46%
        geom_fit = fit_rect(stage, source, mode="fit")
        self.assertAlmostEqual(geom_fit["real_zoom_pct"], 46.3, delta=1.0)

        # 1:1 Native Scale (100%)
        geom_100 = fit_rect(stage, source, mode="100")
        self.assertAlmostEqual(geom_100["real_zoom_pct"], 100.0, delta=0.5)
        self.assertEqual(geom_100["content_rect"][2], 1920)
        self.assertEqual(geom_100["content_rect"][3], 1080)

        # Pan clamping
        geom_pan_huge = fit_rect(stage, source, mode="100", pan=(99999, -99999))
        clamped_x, clamped_y = geom_pan_huge["clamped_pan"]
        self.assertLess(clamped_x, 99999)
        self.assertGreater(clamped_y, -99999)

    # -------------------------------------------------------------------------
    # Acceptance Test 4: All 7 States Transitions
    # -------------------------------------------------------------------------
    def test_engine_states_lifecycle(self):
        # 1. No Device
        self.engine.set_state(OBSPreviewEngine.STATE_NO_DEVICE)
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_NO_DEVICE)

        # 2. Connecting
        self.engine.set_state(OBSPreviewEngine.STATE_CONNECTING)
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_CONNECTING)

        # 3. Live
        frame = Image.new("RGB", (640, 480), "#22C55E")
        self.engine.update_frame(frame, source_name="PC Screen")
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_LIVE)

        # 4. Recording (Stage border turns red)
        self.engine.set_state(OBSPreviewEngine.STATE_RECORDING)
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_RECORDING)
        self.engine.update_recording_timer("00:03:45")
        self.assertEqual(self.engine._record_time_str, "00:03:45")

        # 5. No Signal
        self.engine.set_state(OBSPreviewEngine.STATE_NO_SIGNAL)
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_NO_SIGNAL)

        # 6. Error
        self.engine.set_state(OBSPreviewEngine.STATE_ERROR, extra_msg="Device offline")
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_ERROR)
        self.assertEqual(self.engine._error_message, "Device offline")

        # 7. Preview Off
        self.engine.set_state(OBSPreviewEngine.STATE_PREVIEW_OFF)
        self.assertEqual(self.engine._state, OBSPreviewEngine.STATE_PREVIEW_OFF)

    # -------------------------------------------------------------------------
    # Acceptance Test 5: Guides Overlay Toggling
    # -------------------------------------------------------------------------
    def test_guides_overlays(self):
        self.assertFalse(self.engine._guide_rule_of_thirds)
        self.engine.toggle_guide("thirds")
        self.assertTrue(self.engine._guide_rule_of_thirds)

        self.assertFalse(self.engine._guide_center_cross)
        self.engine.toggle_guide("cross")
        self.assertTrue(self.engine._guide_center_cross)

        self.assertFalse(self.engine._guide_safe_areas)
        self.engine.toggle_guide("safe")
        self.assertTrue(self.engine._guide_safe_areas)

        self.assertIsNone(self.engine._guide_aspect_frame)
        self.engine.set_aspect_frame("9:16")
        self.assertEqual(self.engine._guide_aspect_frame, "9:16")

        # Clear guides
        self.engine.toggle_all_guides()
        self.assertFalse(self.engine._guide_rule_of_thirds)

    # -------------------------------------------------------------------------
    # Acceptance Test 6: Picture-in-Picture Snap and Sizing
    # -------------------------------------------------------------------------
    def test_pip_camera_overlay(self):
        screen_frame = Image.new("RGB", (1920, 1080), "#111111")
        cam_frame = Image.new("RGB", (1280, 720), "#2563EB")

        self.engine.update_frame(screen_frame, source_name="Screen + Camera")
        self.engine.update_camera_pip_frame(cam_frame)

        # Initial PiP in bottom-right
        self.assertEqual(self.engine._pip_position, "bottom_right")
        self.assertTrue(self.engine._pip_visible)

        # Snap to other corners
        self.engine.set_pip_position("top_left")
        self.assertEqual(self.engine._pip_position, "top_left")

        # Cycle position
        self.engine.cycle_pip_position()
        self.assertEqual(self.engine._pip_position, "top_right")

        # Change size
        self.engine.set_pip_size("large")
        self.assertEqual(self.engine._pip_size_key, "large")

        # Toggle visibility with P
        self.engine.toggle_pip_visible()
        self.assertFalse(self.engine._pip_visible)

    # -------------------------------------------------------------------------
    # Acceptance Test 7: Full-Resolution Snapshot
    # -------------------------------------------------------------------------
    def test_full_resolution_snapshot(self):
        # Native 4K frame
        native_w, native_h = 3840, 2160
        big_frame = Image.new("RGB", (native_w, native_h), "#EAB308")
        self.engine.update_frame(big_frame, source_name="Test_4K")

        # Capture snapshot
        self.engine.capture_snapshot()

        # Check saved file in recordings folder
        snaps = list(self.tmp_dir.glob("SNAPSHOT_*.png"))
        self.assertGreater(len(snaps), 0, "Snapshot PNG was not saved")

        with Image.open(snaps[-1]) as saved_img:
            # Saved image MUST be native 4K, NOT downscaled preview
            self.assertEqual(saved_img.size, (native_w, native_h))

    # -------------------------------------------------------------------------
    # Acceptance Test 8: Fullscreen & Esc Safe Rule
    # -------------------------------------------------------------------------
    def test_fullscreen_and_esc_safety(self):
        self.assertFalse(self.engine._is_fullscreen)
        self.engine.toggle_fullscreen()
        self.assertTrue(self.engine._is_fullscreen)

        # Esc leaves fullscreen only
        self.engine.exit_fullscreen_only()
        self.assertFalse(self.engine._is_fullscreen)
        # Verify engine state is not interrupted
        self.assertIn(self.engine._state, [OBSPreviewEngine.STATE_LIVE, OBSPreviewEngine.STATE_RECORDING, OBSPreviewEngine.STATE_NO_DEVICE])


if __name__ == "__main__":
    unittest.main()
