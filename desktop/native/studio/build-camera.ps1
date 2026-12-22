$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:JAVA_HOME="$env:USERPROFILE\.jdks\jbr-21.0.11"
$sdk="$env:USERPROFILE\AppData\Local\Android\Sdk"
$api="$sdk\platforms\android-37.0\android.jar"
$out=(New-Item -ItemType Directory -Force "$env:TEMP\OmniCameraBuild").FullName
& "$env:JAVA_HOME\bin\javac.exe" --release 8 -classpath $api -d $out OmniCamera.java
if($LASTEXITCODE){throw "javac"}
$classes=(Get-ChildItem "$out\OmniCamera*.class").FullName
& "$sdk\build-tools\36.0.0\d8.bat" --lib $api --min-api 31 --output "$out\omni-camera.jar" $classes
if($LASTEXITCODE){throw "d8"}
Copy-Item "$out\omni-camera.jar" "$PSScriptRoot\omni-camera.jar"


