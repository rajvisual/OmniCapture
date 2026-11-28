import time
import subprocess
import os
import shutil

ffmpeg_bin = shutil.which("ffmpeg") or r"E:\github projects\OmniCapture\bin\ffmpeg.exe"

def get_cpu_sample(duration_sec=3):
    ps_cmd = f"(Get-Counter '\\Processor(_Total)\\% Processor Time' -SampleInterval 1 -MaxSamples {duration_sec}).CounterSamples.CookedValue"
    res = subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], capture_output=True, text=True)
    vals = [float(v.strip()) for v in res.stdout.strip().splitlines() if v.strip()]
    if vals:
        return sum(vals) / len(vals)
    return 0.0

out_file = r"E:\github projects\OmniCapture\recordings\bench_test_concurrent.mp4"
os.makedirs(os.path.dirname(out_file), exist_ok=True)

from PIL import Image, ImageTk
import tkinter as tk

root = tk.Tk()
root.geometry("1100x650")
canvas = tk.Canvas(root, bg="black", width=1100, height=650)
canvas.pack(fill="both", expand=True)

test_frame = Image.new("RGB", (1920, 1080), color=(120, 60, 200))
stage_w, stage_h = 647, 364
running = True

def pump():
    if not running: return
    resized = test_frame.resize((stage_w, stage_h), Image.Resampling.BILINEAR)
    img_tk = ImageTk.PhotoImage(resized)
    canvas.create_image(226, 143, image=img_tk, anchor="nw")
    canvas.image = img_tk
    root.after(33, pump)

pump()

# Start ffmpeg
cmd = [
    ffmpeg_bin,
    "-y",
    "-f", "gdigrab",
    "-framerate", "60",
    "-video_size", "1920x1080",
    "-i", "desktop",
    "-c:v", "libx264",
    "-preset", "ultrafast",
    "-pix_fmt", "yuv420p",
    "-t", "6",
    out_file
]
proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

def measure():
    global running
    cpu = get_cpu_sample(3)
    print(f"Option B + 1080p60 Recording Concurrent CPU: {cpu:.1f}%")
    running = False
    proc.wait()
    root.destroy()
    if os.path.exists(out_file):
        os.remove(out_file)

root.after(1000, measure)
root.mainloop()
