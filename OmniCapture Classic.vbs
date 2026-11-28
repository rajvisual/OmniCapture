' OmniCapture Classic — Zero-Console Windows Launcher
' Launches the DroidCam-style Classic Client with zero CMD prompt flash.
Set oShell = CreateObject("WScript.Shell")
Set oFSO = CreateObject("Scripting.FileSystemObject")
strDir = oFSO.GetParentFolderName(WScript.ScriptFullName)

strVenvPythonw = strDir & "\.venv\Scripts\pythonw.exe"
strPyw = strDir & "\classic.pyw"

If oFSO.FileExists(strVenvPythonw) Then
    oShell.Run """" & strVenvPythonw & """ """ & strPyw & """", 0, False
Else
    oShell.Run "pythonw """ & strPyw & """", 0, False
End If
