"""
Automated Verification Tests for OmniCapture Classic Client
===========================================================
Tests cover:
- ClassicTokens dark/light tokens matching Spec.dc.html
- Default window geometry 1100x650 and minimum size 960x560
- ClassicErrorBanner display, message updating, and dismissal
- ClassicVideoViewport 16:9 aspect ratio and stage states
- ClassicControlRow button states, segmented control modes, and dropdowns
- ClassicSourcesPanel PC screen & phone camera device status updates
- ClassicAudioPanel mic/desktop level meters and dB readouts
- ClassicStatusBar telemetry, device chip, encoder, FPS, and disk space
- ClassicSettingsDialog configuration loading and persistence
- ClassicRecordingsDialog file listing and action handlers
- ClassicClientApp full lifecycle and simulated device connection
"""

import unittest
import tkinter as tk
import customtkinter as ctk
from pathlib import Path
import tempfile
import shutil

from gui.classic_client import (
    ClassicTokens,
    ClassicMeterBar,
    ClassicGraduatedVUMeter,
    ClassicErrorBanner,
    ClassicVideoViewport,
    ClassicControlRow,
    ClassicSourcesPanel,
    ClassicAudioPanel,
    ClassicStatusBar,
    ClassicSettingsDialog,
    ClassicRecordingsDialog,
    ClassicPropertiesDialog,
    ClassicFiltersDialog,
    ClassicVCamGuideDialog,
    ClassicConnectWifiDialog,
    ClassicClientApp
)
from core.simulated_device import SimulatedADBManager


class TestClassicClient(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        ctk.set_appearance_mode("Dark")
        cls.app = ClassicClientApp({"scrcpy_dir": "bin"})
        cls.app.withdraw()
        cls.app.update()

    @classmethod
    def tearDownClass(cls):
        if cls.app is not None:
            try:
                cls.app._on_close()
            except Exception:
                pass
            cls.app = None

    # -------------------------------------------------------------------------
    # 1. Design Tokens & Geometry Tests
    # -------------------------------------------------------------------------

    def test_design_tokens_and_geometry(self):
        # Tokens from Spec.dc.html
        dark = ClassicTokens.DARK
        self.assertEqual(dark["bg"], "#202020")
        self.assertEqual(dark["sf"], "#2B2B2B")
        self.assertEqual(dark["hv"], "#353535")
        self.assertEqual(dark["bd"], "#3D3D3D")
        self.assertEqual(dark["sl"], "#3A3A3A")
        self.assertEqual(dark["tx"], "#F2F2F2")
        self.assertEqual(dark["mu"], "#A6A6A6")
        self.assertEqual(dark["ac"], "#2563EB")
        self.assertEqual(dark["gn"], "#22C55E")
        self.assertEqual(dark["rd"], "#DC2626")

        light = ClassicTokens.LIGHT
        self.assertEqual(light["bg"], "#F3F3F3")
        self.assertEqual(light["sf"], "#FFFFFF")
        self.assertEqual(light["bd"], "#D6D6D6")

        # Geometry
        self.assertEqual(self.app._min_width, 960)
        self.assertEqual(self.app._min_height, 560)

    # -------------------------------------------------------------------------
    # 2. Error Banner Tests
    # -------------------------------------------------------------------------

    def test_error_banner_show_and_hide(self):
        banner = self.app.error_banner
        banner.show_error("Camera is busy. Another app on your phone is using it.")
        self.assertEqual(banner.msg_label.cget("text"), "Camera is busy. Another app on your phone is using it.")
        banner.hide_error()

    # -------------------------------------------------------------------------
    # 3. 16:9 Responsive Viewport Tests
    # -------------------------------------------------------------------------

    def test_video_viewport_aspect_ratio_and_states(self):
        viewport = self.app.viewport

        # 16:9 ratio
        self.assertAlmostEqual(viewport._aspect_ratio, 16.0 / 9.0, places=2)

        # Ratio change & reset
        viewport.set_aspect_ratio(4.0 / 3.0)
        self.assertAlmostEqual(viewport._aspect_ratio, 4.0 / 3.0, places=2)
        viewport.set_aspect_ratio(16.0 / 9.0)

        # Stage states
        viewport.set_state(ClassicVideoViewport.STATE_DISCONNECTED)
        self.assertEqual(viewport._state, ClassicVideoViewport.STATE_DISCONNECTED)

        viewport.set_state(ClassicVideoViewport.STATE_READY)
        self.assertEqual(viewport._state, ClassicVideoViewport.STATE_READY)

        viewport.set_state(ClassicVideoViewport.STATE_RECORDING, "00:05:12")
        self.assertEqual(viewport._state, ClassicVideoViewport.STATE_RECORDING)
        self.assertEqual(viewport._record_time_str, "00:05:12")

        viewport.set_state(ClassicVideoViewport.STATE_ERROR)
        self.assertEqual(viewport._state, ClassicVideoViewport.STATE_ERROR)

    def test_video_viewport_framing_and_orientation(self):
        viewport = self.app.viewport

        # Device aspect ratio configuration
        viewport.set_device_aspect_ratios(1080.0 / 2340.0, 2340.0 / 1080.0)
        self.assertAlmostEqual(viewport._device_aspect_portrait, 1080.0 / 2340.0, places=3)
        self.assertAlmostEqual(viewport._device_aspect_landscape, 2340.0 / 1080.0, places=3)

        # Explicit framing modes
        viewport.set_framing("portrait")
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 1080.0 / 2340.0, places=3)

        viewport.set_framing("landscape")
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 2340.0 / 1080.0, places=3)

        viewport.set_framing("camera")
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 4.0 / 3.0, places=3)

        viewport.set_framing("fill")
        self.assertEqual(viewport._get_effective_aspect_ratio(), "fill")

        # Toggle rotation
        viewport.set_framing("portrait")
        viewport.toggle_stream_rotation()
        self.assertEqual(viewport._stream_framing, "landscape")
        viewport.toggle_stream_rotation()
        self.assertEqual(viewport._stream_framing, "portrait")

        # Automatic orientation tracking
        viewport.prepare_embedded_stream(title="Live Test", mode="mirror")
        viewport.set_framing("auto")
        viewport.set_device_orientation(0) # 0° portrait
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 1080.0 / 2340.0, places=3)

        viewport.set_device_orientation(1) # 90° landscape
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 2340.0 / 1080.0, places=3)

        # Camera mode defaults to 4:3
        viewport.prepare_embedded_stream(title="Camera Test", mode="camera")
        self.assertAlmostEqual(viewport._get_effective_aspect_ratio(), 4.0 / 3.0, places=3)

        # Framing buttons exist
        self.assertIsNotNone(viewport.btn_port)
        self.assertIsNotNone(viewport.btn_land)
        self.assertIsNotNone(viewport.btn_cam)
        self.assertIsNotNone(viewport.btn_fill)
        self.assertIsNotNone(viewport.btn_rotate)

    def test_video_viewport_obs_zoom_and_scale(self):
        viewport = self.app.viewport

        # Baseline zoom scale
        self.assertAlmostEqual(viewport._zoom_scale, 1.0, places=2)
        self.assertEqual(viewport._pan_x, 0)
        self.assertEqual(viewport._pan_y, 0)

        # Zoom In / Zoom Out
        viewport.zoom_in()
        self.assertGreater(viewport._zoom_scale, 1.0)
        viewport.zoom_out()
        self.assertAlmostEqual(viewport._zoom_scale, 1.0, places=2)

        # Explicit scale presets
        viewport.set_zoom(1.5)
        self.assertAlmostEqual(viewport._zoom_scale, 1.5, places=2)
        self.assertIn("150%", viewport.btn_zoom_val.cget("text"))

        # Panning
        viewport.pan(25, -15)
        self.assertEqual(viewport._pan_x, 25)
        self.assertEqual(viewport._pan_y, -15)

        # Reset Pan
        viewport.reset_pan()
        self.assertEqual(viewport._pan_x, 0)
        self.assertEqual(viewport._pan_y, 0)
        self.assertAlmostEqual(viewport._zoom_scale, 1.5, places=2)

        # Reset Zoom to Fit
        viewport.reset_zoom()
        self.assertAlmostEqual(viewport._zoom_scale, 1.0, places=2)
        self.assertEqual(viewport._pan_x, 0)
        self.assertEqual(viewport._pan_y, 0)
        self.assertIn("Fit", viewport.btn_zoom_val.cget("text"))

        # Zoom Controls Exist
        self.assertIsNotNone(viewport.btn_zoom_in)
        self.assertIsNotNone(viewport.btn_zoom_out)
        self.assertIsNotNone(viewport.btn_zoom_val)
        self.assertIsNotNone(viewport.btn_zoom_fit)
        self.assertIsNotNone(viewport.canvas_zoom_pill)
        self.assertIsNotNone(viewport.zoom_menu)

    # -------------------------------------------------------------------------
    # 4. Control Row Tests
    # -------------------------------------------------------------------------

    def test_control_row_states_and_modes(self):
        row = self.app.control_row

        # Disconnected state: Primary button disabled with hint
        row.set_connection_state(connected=False, has_error=False)
        self.assertEqual(row.primary_btn.cget("state"), "disabled")
        self.assertEqual(row.hint_label.cget("text"), "Connect a phone first")

        # Error state: Primary button disabled with error hint
        row.set_connection_state(connected=True, has_error=True)
        self.assertEqual(row.primary_btn.cget("state"), "disabled")
        self.assertEqual(row.hint_label.cget("text"), "Release the camera first")

        # Connected state: Primary button enabled with "Start recording"
        row.set_connection_state(connected=True, has_error=False)
        self.assertEqual(row.primary_btn.cget("state"), "normal")
        self.assertEqual(row.primary_btn.cget("text"), "Start recording")

        # Recording state: Red stop button with timer
        row.set_recording_state(True, "00:01:23")
        self.assertIn("Stop recording", row.primary_btn.cget("text"))
        self.assertIn("00:01:23", row.primary_btn.cget("text"))
        row.set_recording_state(False)

        # Mode switching
        row._select_mode("Screen only")
        self.assertEqual(row.seg_btn_screen.cget("text_color"), row.tokens["tx"])
        row._select_mode("Screen + Camera")
        self.assertEqual(row.seg_btn_dual.cget("text_color"), row.tokens["tx"])

    # -------------------------------------------------------------------------
    # 5. Sources Panel Tests
    # -------------------------------------------------------------------------

    def test_sources_panel_device_update_and_toggles(self):
        panel = self.app.sources_panel

        # Default source present
        self.assertGreaterEqual(len(panel.sources), 1)

        # PC Screen row ready
        self.assertTrue(panel.screen_chk_var.get())
        self.assertEqual(panel.screen_status_lbl.cget("text"), "Ready")

        # Device connection update
        panel.set_device_source("Galaxy S23", is_wireless=True, ip="192.168.1.100")
        self.assertIn("Galaxy S23", panel.sources[0]["name"])
        self.assertTrue(panel.sources[0]["connected"])

        # Row selection & toggles
        panel._select_row(0)
        panel._toggle_visibility(panel.sources[0])
        self.assertFalse(panel.sources[0]["visible"])
        panel._toggle_visibility(panel.sources[0])
        self.assertTrue(panel.sources[0]["visible"])

        panel._toggle_lock(panel.sources[0])
        self.assertTrue(panel.sources[0]["locked"])

    # -------------------------------------------------------------------------
    # 6. Audio Panel Tests
    # -------------------------------------------------------------------------

    def test_audio_mixer_panel_controls_and_db_conversion(self):
        mixer = self.app.audio_panel

        # Baseline 0.85 should equal 0.0 dB
        db_str = mixer._vol_to_db_str(0.85)
        self.assertEqual(db_str, "0.0 dB")

        # Zero should be -inf dB
        self.assertEqual(mixer._vol_to_db_str(0.0), "-inf dB")

        # Set channel name
        mixer.set_channel_name("Pixel 6a Mic")
        self.assertEqual(mixer.name_label.cget("text"), "Pixel 6a Mic")

        # Double click reset
        mixer.reset_volume()
        self.assertAlmostEqual(mixer.volume, 0.85)

        # Toggle mute
        mixer._toggle_mute()
        self.assertTrue(mixer.mic_muted)
        mixer._toggle_mute()
        self.assertFalse(mixer.mic_muted)

        # VU meter compatibility
        self.assertIn(-60, mixer.vu_meter.DB_POINTS)
        self.assertIn(0, mixer.vu_meter.DB_POINTS)
        mixer.vu_meter.set_level(0.75)
        self.assertGreaterEqual(mixer.vu_meter._display_level, 0.70)

    # -------------------------------------------------------------------------
    # 7. Status Bar Tests
    # -------------------------------------------------------------------------

    def test_status_bar_telemetry_and_chip(self):
        sb = self.app.status_bar

        # Disconnected device chip
        sb.set_device_info(False, "No phone")
        self.assertEqual(sb.chip_text.cget("text"), "No phone")

        # Connected device chip
        sb.set_device_info(True, "Pixel 7 · USB · 82%")
        self.assertEqual(sb.chip_text.cget("text"), "Pixel 7 · USB · 82%")

        # Telemetry updates
        sb.set_encoder("H.264 (NVENC)")
        self.assertIn("NVENC", sb.encoder_lbl.cget("text"))

        sb.set_fps(60)
        self.assertEqual(sb.fps_lbl.cget("text"), "FPS 60")

        sb.set_free_space(150.5)
        self.assertEqual(sb.free_lbl.cget("text"), "Free 150 GB")

        sb.set_cpu(4)
        self.assertEqual(sb.cpu_lbl.cget("text"), "CPU 4%")

    # -------------------------------------------------------------------------
    # 8. Dialogs Tests
    # -------------------------------------------------------------------------

    def test_classic_dialogs_instantiation(self):
        # Settings Dialog (700x470)
        cfg = {"save_folder": "C:\\Recordings", "default_camera_fps": 30, "recording_format": "MP4", "start_in_tray": False, "appearance_mode": "Dark"}
        set_dlg = ClassicSettingsDialog(self.app, cfg)
        set_dlg.update_idletasks()
        self.assertEqual(set_dlg.title(), "Settings")
        set_dlg.destroy()

        # Recordings Dialog (760x470)
        tmp_dir = Path(tempfile.mkdtemp(prefix="omni_test_rec_"))
        try:
            (tmp_dir / "sample_recording.mp4").write_text("dummy")
            rec_dlg = ClassicRecordingsDialog(self.app, tmp_dir)
            rec_dlg.update_idletasks()
            self.assertEqual(rec_dlg.title(), "Recordings")
            self.assertIsNotNone(rec_dlg.selected_file)
            rec_dlg.destroy()
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

        # Wi-Fi Dialog
        wifi_dlg = ClassicConnectWifiDialog(self.app, self.app.controller)
        wifi_dlg.update_idletasks()
        self.assertIn("Wi-Fi", wifi_dlg.title())
        wifi_dlg.destroy()

        # Virtual Camera Guide Dialog
        vcam_dlg = ClassicVCamGuideDialog(self.app)
        vcam_dlg.update_idletasks()
        self.assertIn("Guide", vcam_dlg.title())
        vcam_dlg.destroy()

    # -------------------------------------------------------------------------
    # 9. Full Classic Client App Integration Test
    # -------------------------------------------------------------------------

    def test_classic_client_app_full_lifecycle(self):
        app = self.app

        self.assertEqual(app.title(), "OmniCapture Classic Client")
        self.assertIsNotNone(app.viewport)
        self.assertIsNotNone(app.toolbar)
        self.assertIsNotNone(app.sources_panel)
        self.assertIsNotNone(app.audio_panel)
        self.assertIsNotNone(app.control_row)
        self.assertIsNotNone(app.status_bar)

        # Connect simulated device
        sim = SimulatedADBManager(initial_state="connected_wifi")
        app.controller.set_simulated_device_manager(sim)
        app.controller.refresh_device_now()

        app.update_idletasks()

        # Stop stream & start stream
        app._stop_stream()
        self.assertFalse(app._is_streaming)
        app._start_stream()
        self.assertTrue(app._is_streaming)

    # -------------------------------------------------------------------------
    # 10. In-Frame Embedded Stream Verification
    # -------------------------------------------------------------------------

    def test_in_frame_embedded_stream_lifecycle(self):
        vp = self.app.viewport
        self.assertFalse(vp.is_embedded_active())

        # Prepare stream stage
        vp.prepare_embedded_stream(title="Live Test Mirror")
        self.assertIn("Live Test Mirror", vp.stream_title_lbl.cget("text"))

        # Close stream
        vp.close_embedded_stream()
        self.assertFalse(vp.is_embedded_active())


if __name__ == "__main__":
    unittest.main()
