@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" omni.py classic %*
) else (
    python omni.py classic %*
)
