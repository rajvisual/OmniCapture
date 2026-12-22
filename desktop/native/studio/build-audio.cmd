@echo off
call "%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat" || exit /b 1
cd /d "%~dp0"
cl /nologo /O2 /MT /EHsc Loopback.cpp /Fo"%TEMP%\OmniLoopback.obj" /Fe"omni-loopback.exe" ole32.lib
