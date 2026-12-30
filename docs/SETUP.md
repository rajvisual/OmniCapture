# OmniCapture Studio — Quick Setup Guide

**[Install OmniCapture Studio free from the Microsoft Store](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us)** (recommended for Windows). Then follow these three quick steps. If you are building from source, see the [developer instructions](../README.md#for-developers).

---

## 1. Install FFmpeg *(Required for Recording & Virtual Webcam)*

FFmpeg is a free, open-source media tool installed separately from OmniCapture Studio.

1. Open **Windows Terminal** or **Command Prompt**.
2. Run:
   ```powershell
   winget install Gyan.FFmpeg
   ```
3. Restart **OmniCapture Studio** (or restart your PC once if FFmpeg is not detected right away).
4. Open **Settings → Diagnostics** in OmniCapture Studio to confirm the encoder is detected.

> **Tip:** If `winget` is unavailable, download the Windows `essentials` build from [ffmpeg.org](https://ffmpeg.org/download.html) and add its `bin` folder to your Windows `PATH`.

---

## 2. Enable Android USB Debugging *(Required for Phone Capture)*

Works on **Android 11 or later**:

1. On your phone, open **Settings → About phone** and tap **Build number** 7 times until *Developer options* unlocks.
2. Open **Settings → System → Developer options** (or **Additional settings → Developer options**).
3. Turn on **USB debugging**.
   - *Xiaomi / POCO / Redmi users:* also turn on **USB debugging (Security settings)** if you want Remote Control (`Back` / `Home` / `Screen Off`) to work.
4. Connect your phone with a **data-capable USB cable** and tap **Allow** on the **`Allow USB debugging`** prompt on your phone screen.
5. Click **Scan phone** in OmniCapture Studio.

---

## 3. Use Your Phone as a Virtual Webcam *(Chrome, Edge, Zoom, Meet, OBS)*

1. Toggle **Live phone camera** to **On** in the Capture sidebar.
2. Open **Settings → Devices** and click **Enable in Zoom** once (grants Windows permissions for **OmniCapture Camera**).
3. Restart Chrome, Edge, Brave, or Zoom, then select **OmniCapture Camera** (or **OBS Virtual Camera**) in your video settings.
4. **OBS Studio tip:** In OBS → **Video Capture Device** properties, set **Buffering** to **Disable** for the lowest delay.

