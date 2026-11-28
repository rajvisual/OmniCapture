import time
import subprocess
import os

def get_cpu_sample(duration_sec=3):
    # Use PowerShell Get-Counter to sample % Processor Time
    ps_cmd = f"(Get-Counter '\\Processor(_Total)\\% Processor Time' -SampleInterval 1 -MaxSamples {duration_sec}).CounterSamples.CookedValue"
    res = subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], capture_output=True, text=True)
    vals = [float(v.strip()) for v in res.stdout.strip().splitlines() if v.strip()]
    if vals:
        return sum(vals) / len(vals)
    return 0.0

print("Measuring baseline idle CPU...")
idle_cpu = get_cpu_sample(3)
print(f"Idle CPU: {idle_cpu:.1f}%")

# Option B Simulation: Python drawing 1080p frames resized to stage on Tkinter Canvas at 15fps and 30fps
from PIL import Image, ImageTk
import tkinter as tk

root = tk.Tk()
root.geometry("1100x650")
canvas = tk.Canvas(root, bg="black", width=1100, height=650)
canvas.pack(fill="both", expand=True)

test_frame = Image.new("RGB", (1920, 1080), color=(120, 60, 200))
stage_w, stage_h = 647, 364
frame_count = 0
start_time = time.time()

def pump_frames(target_fps=15):
    global frame_count
    resized = test_frame.resize((stage_w, stage_h), Image.Resampling.BILINEAR)
    img_tk = ImageTk.PhotoImage(resized)
    canvas.create_image(226, 143, image=img_tk, anchor="nw")
    canvas.image = img_tk
    frame_count += 1
    root.after(int(1000 / target_fps), lambda: pump_frames(target_fps))

print("Measuring Option B (Python PIL + Tkinter Canvas @ 15 fps)...")
pump_frames(15)

def measure_opt_b():
    cpu = get_cpu_sample(4)
    print(f"Option B (Canvas 15 fps) CPU: {cpu:.1f}%")
    root.destroy()

root.after(1000, measure_opt_b)
root.mainloop()

# Now Option B @ 30 fps
root2 = tk.Tk()
root2.geometry("1100x650")
canvas2 = tk.Canvas(root2, bg="black", width=1100, height=650)
canvas2.pack(fill="both", expand=True)
def pump_frames_30():
    resized = test_frame.resize((stage_w, stage_h), Image.Resampling.BILINEAR)
    img_tk = ImageTk.PhotoImage(resized)
    canvas2.create_image(226, 143, image=img_tk, anchor="nw")
    canvas2.image = img_tk
    root2.after(33, pump_frames_30)

pump_frames_30()
def measure_opt_b_30():
    cpu = get_cpu_sample(4)
    print(f"Option B (Canvas 30 fps) CPU: {cpu:.1f}%")
    root2.destroy()

print("Measuring Option B (Python PIL + Tkinter Canvas @ 30 fps)...")
root2.after(1000, measure_opt_b_30)
root2.mainloop()
