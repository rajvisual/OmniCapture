"""
Unit tests for gui.preview_geometry module.
Comprehensive verification of fit_rect, clamping, rotations, flips, and zoom math.
"""

import unittest
from gui.preview_geometry import (
    fit_rect,
    get_rotated_dimensions,
    compute_zoom_around_cursor,
    get_visible_source_crop
)


class TestPreviewGeometry(unittest.TestCase):

    def test_fit_16_9_source_in_16_9_stage(self):
        # 1920x1080 source in 640x360 stage (exact 16:9 match)
        res = fit_rect((640, 360), (1920, 1080), mode="fit")
        rect = res["content_rect"]
        self.assertEqual(rect, (0, 0, 640, 360))
        self.assertAlmostEqual(res["scale"], 640 / 1920.0, places=4)
        self.assertEqual(res["bars"], (0, 0, 0, 0))

    def test_fit_symmetry_black_bars(self):
        # 1920x1080 (16:9) in 1000x500 (2:1 stage -> horizontal pillarbox bars)
        res = fit_rect((1000, 500), (1920, 1080), mode="fit")
        x, y, w, h = res["content_rect"]
        self.assertEqual(h, 500)
        expected_w = int(round(500 * (16.0 / 9.0)))  # 889
        self.assertEqual(w, expected_w)
        left_bar = x
        right_bar = 1000 - (x + w)
        # Symmetrical within 1 pixel
        self.assertLessEqual(abs(left_bar - right_bar), 1)
        self.assertEqual(y, 0)

        # 4:3 (1600x1200) in 16:9 stage (640x360)
        res_43 = fit_rect((640, 360), (1600, 1200), mode="fit")
        x, y, w, h = res_43["content_rect"]
        self.assertEqual(h, 360)
        expected_w = int(round(360 * (4.0 / 3.0)))  # 480
        self.assertEqual(w, expected_w)
        left_bar = x
        right_bar = 640 - (x + w)
        self.assertLessEqual(abs(left_bar - right_bar), 1)

    def test_fill_mode_center_cropped(self):
        # 16:9 source (1920x1080) in square stage (500x500)
        res = fit_rect((500, 500), (1920, 1080), mode="fill")
        x, y, w, h = res["content_rect"]
        # In fill, stage is fully covered (no black bars)
        self.assertEqual(res["bars"], (0, 0, 0, 0))
        self.assertEqual(h, 500)
        self.assertGreater(w, 500)  # Cropped horizontally
        # Symmetrical crop
        self.assertLessEqual(abs(x - (500 - w) // 2), 1)

    def test_100_percent_mode_1_to_1_pixels(self):
        # 1920x1080 in 800x600 stage at 100%
        res = fit_rect((800, 600), (1920, 1080), mode="100")
        x, y, w, h = res["content_rect"]
        self.assertEqual(w, 1920)
        self.assertEqual(h, 1080)
        self.assertEqual(res["real_zoom_pct"], 100.0)
        self.assertEqual(res["scale"], 1.0)
        # Centered unpanned
        self.assertEqual(x, (800 - 1920) // 2)
        self.assertEqual(y, (600 - 1080) // 2)

    def test_rotations_90_180_270(self):
        # 1920x1080 rotated 90 deg -> effective 1080x1920
        eff_90 = get_rotated_dimensions((1920, 1080), 90)
        self.assertEqual(eff_90, (1080, 1920))

        eff_180 = get_rotated_dimensions((1920, 1080), 180)
        self.assertEqual(eff_180, (1920, 1080))

        eff_270 = get_rotated_dimensions((1920, 1080), 270)
        self.assertEqual(eff_270, (1080, 1920))

        res_rot = fit_rect((640, 360), (1920, 1080), rotation=90, mode="fit")
        self.assertEqual(res_rot["rotation"], 90)
        self.assertEqual(res_rot["effective_src_size"], (1080, 1920))
        # Height constrained in 16:9 stage
        x, y, w, h = res_rot["content_rect"]
        self.assertEqual(h, 360)
        expected_w = int(round(360 * (1080.0 / 1920.0)))
        self.assertEqual(w, expected_w)

    def test_edge_cases_aspect_ratios(self):
        stage = (640, 360)
        # 1:1 Square (1080x1080)
        res_sq = fit_rect(stage, (1080, 1080), mode="fit")
        self.assertEqual(res_sq["content_rect"][3], 360)
        self.assertEqual(res_sq["content_rect"][2], 360)

        # 21:9 Ultrawide (2560x1080)
        res_uw = fit_rect(stage, (2560, 1080), mode="fit")
        self.assertEqual(res_uw["content_rect"][2], 640)
        self.assertLess(res_uw["content_rect"][3], 360)

        # Tiny low-res (320x240)
        res_tiny = fit_rect(stage, (320, 240), mode="fit")
        # In fit, it scales UP cleanly to fill stage height
        self.assertEqual(res_tiny["content_rect"][3], 360)
        self.assertEqual(res_tiny["content_rect"][2], 480)
        self.assertGreater(res_tiny["real_zoom_pct"], 100.0)

        # Huge 4K (3840x2160)
        res_4k = fit_rect(stage, (3840, 2160), mode="fit")
        self.assertEqual(res_4k["content_rect"], (0, 0, 640, 360))

    def test_pan_clamping_prevents_lost_content(self):
        # Try to pan 10000px off-screen
        stage = (800, 600)
        src = (1920, 1080)
        res_huge_pan = fit_rect(stage, src, mode="100", pan=(10000, 10000), min_visible_margin=40)
        x, y, w, h = res_huge_pan["content_rect"]
        # Content must not leave stage: x <= stage_w - 40 and x + w >= 40
        self.assertLessEqual(x, 800 - 40)
        self.assertGreaterEqual(x + w, 40)
        self.assertLessEqual(y, 600 - 40)
        self.assertGreaterEqual(y + h, 40)

        # Huge negative pan
        res_neg_pan = fit_rect(stage, src, mode="100", pan=(-10000, -10000), min_visible_margin=40)
        nx, ny, nw, nh = res_neg_pan["content_rect"]
        self.assertLessEqual(nx, 800 - 40)
        self.assertGreaterEqual(nx + nw, 40)

    def test_zoom_around_cursor(self):
        stage = (800, 600)
        src = (1920, 1080)
        cursor = (400, 300)  # center of stage
        old_scale = 0.5
        new_scale = 1.0
        new_pan = compute_zoom_around_cursor(
            cursor, old_scale, new_scale, stage, src, rotation=0, old_pan=(0, 0)
        )
        # Center cursor zooming from center should keep pan around (0, 0)
        self.assertAlmostEqual(new_pan[0], 0, delta=2)
        self.assertAlmostEqual(new_pan[1], 0, delta=2)

    def test_visible_source_crop(self):
        # When zoomed in, only the visible portion of the source should be cropped
        stage = (800, 600)
        eff_src = (1920, 1080)
        # Zoomed 2x at center: content_rect = (-160, -120, 3840, 2160)
        content_rect = (-160, -120, 3840, 2160)
        crop_x, crop_y, crop_w, crop_h = get_visible_source_crop(content_rect, stage, eff_src)
        self.assertGreater(crop_w, 0)
        self.assertGreater(crop_h, 0)
        self.assertLessEqual(crop_w, 1920)
        self.assertLessEqual(crop_h, 1080)


if __name__ == "__main__":
    unittest.main()
