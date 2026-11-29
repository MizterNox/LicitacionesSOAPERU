Option Explicit
Dim args, shell, command, index, value, result
Set args = WScript.Arguments
If args.Count <> 4 Then WScript.Quit 2
If args(3) <> "scheduled" And args(3) <> "portable" Then WScript.Quit 2
command = ""
For index = 0 To 2
  value = args(index)
  If InStr(value, Chr(34)) > 0 Or InStr(value, vbCr) > 0 Or InStr(value, vbLf) > 0 Then WScript.Quit 2
Next
command = Chr(34) & args(0) & Chr(34) & " " & Chr(34) & args(1) & Chr(34) & " --state-dir " & Chr(34) & args(2) & Chr(34) & " --mode " & args(3)
Set shell = CreateObject("WScript.Shell")
On Error Resume Next
result = shell.Run(command, 0, True)
If Err.Number <> 0 Then WScript.Quit 1
On Error GoTo 0
WScript.Quit result
