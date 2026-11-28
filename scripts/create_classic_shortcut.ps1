$ws = New-Object -ComObject WScript.Shell
$desktop = Join-Path $env:USERPROFILE "OneDrive\Desktop"
if (-not (Test-Path $desktop)) {
    $desktop = Join-Path $env:USERPROFILE "Desktop"
}
$lnkPath = Join-Path $desktop "OmniCapture Classic.lnk"
$lnk = $ws.CreateShortcut($lnkPath)
$lnk.TargetPath = "E:\github projects\OmniCapture\OmniCapture Classic.vbs"
$lnk.WorkingDirectory = "E:\github projects\OmniCapture"
$lnk.IconLocation = "E:\github projects\OmniCapture\assets\logo\omnicapture.ico,0"
$lnk.Description = "OmniCapture Classic — DroidCam-Style Dedicated Webcam & Device Client"
$lnk.Save()
Write-Host "Created shortcut at: $lnkPath"
