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

out_file = r"E:\github projects\OmniCapture\recordings\bench_test_1080p60.mp4"
os.makedirs(os.path.dirname(out_file), exist_ok=True)

# 1080p60 screen capture with ffmpeg (gdigrab)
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

print("Starting 1080p60 ffmpeg recording benchmark...")
proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1) # let it ramp up
rec_cpu = get_cpu_sample(3)
proc.wait()

print(f"1080p60 Recording CPU alone: {rec_cpu:.1f}%")

if os.path.exists(out_file):
    os.remove(out_file)
