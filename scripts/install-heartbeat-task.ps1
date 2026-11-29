param([Parameter(Mandatory=$true)][string]$StateDirectory,[ValidateSet('scheduled','portable')][string]$Mode='scheduled',[switch]$Remove)
$ErrorActionPreference='Stop'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
if($identity -match 'CodexSandbox'){throw 'Ejecuta la instalación con el usuario Windows del recolector.'}
$service=New-Object -ComObject 'Schedule.Service';$service.Connect();$folder=$service.GetFolder('\')
$name=if($Mode -eq 'portable'){'SOAPERU-OECE-Pulso-Presentacion'}else{'SOAPERU-OECE-Pulso'}
$previous=$null;try{$previous=$folder.GetTask($name)}catch{}
if($previous -and $previous.Definition.RegistrationInfo.Source -ne 'LicitacionesSOAPERU'){throw 'La tarea existente es ajena a LicitLens; no se modificó.'}
if($Remove){if($previous){$folder.DeleteTask($name,0)};Write-Output 'Pulso retirado; extracción y credencial conservadas.';exit 0}
if(-not(Test-Path -LiteralPath (Join-Path $StateDirectory 'credential.dpapi'))){throw 'No se encontró la activación existente.'}
$hostExe=Join-Path $env:SystemRoot 'System32\wscript.exe'
$runner=Join-Path $PSScriptRoot 'run-heartbeat-hidden.vbs'
$heartbeat=Join-Path $PSScriptRoot 'heartbeat.mjs'
$nodeExe=(Get-Command node -ErrorAction Stop).Source
foreach($required in @($hostExe,$runner,$heartbeat)){if(-not(Test-Path -LiteralPath $required)){throw 'Falta un archivo del lanzador oculto del pulso.'}}
$definition=$service.NewTask(0)
$definition.RegistrationInfo.Source='LicitacionesSOAPERU'
$definition.RegistrationInfo.Description='Informa comunicación de LicitLens cada cinco minutos, sin consultar OECE ni extraer procesos.'
$definition.Principal.UserId=$identity;$definition.Principal.LogonType=3;$definition.Principal.RunLevel=0
$definition.Settings.Enabled=$true;$definition.Settings.StartWhenAvailable=$true;$definition.Settings.RunOnlyIfNetworkAvailable=$true
$definition.Settings.DisallowStartIfOnBatteries=$false;$definition.Settings.StopIfGoingOnBatteries=$false
$definition.Settings.WakeToRun=$false;$definition.Settings.MultipleInstances=2;$definition.Settings.ExecutionTimeLimit='PT2M'
$trigger=$definition.Triggers.Create(2);$trigger.DaysInterval=1
$trigger.StartBoundary=[DateTimeOffset]::Now.AddMinutes(5).ToString('yyyy-MM-ddTHH:mm:sszzz')
$trigger.Repetition.Interval='PT5M';$trigger.Repetition.Duration='P1D';$trigger.Enabled=$true
$action=$definition.Actions.Create(0)
$action.Path=$hostExe
# The GUI script host creates Node hidden from the start; PowerShell -WindowStyle
# Hidden can briefly flash its console before applying the window style.
$action.Arguments='//B //NoLogo "'+$runner+'" "'+$nodeExe+'" "'+$heartbeat+'" "'+$StateDirectory+'" '+$Mode
$action.WorkingDirectory=Split-Path -Parent $PSScriptRoot
$task=$folder.RegisterTaskDefinition($name,$definition,6,$identity,$null,3,$null)
if(-not $task.Enabled){throw 'La tarea no quedó habilitada.'}
$started=Get-Date
$task.Run($null)|Out-Null
for($attempt=0;$attempt -lt 30;$attempt++){
 Start-Sleep -Milliseconds 500
 $task=$folder.GetTask($name)
 if($task.LastRunTime -ge $started.AddSeconds(-2) -and $task.State -ne 4 -and $task.State -ne 2){break}
}
if($task.LastRunTime -lt $started.AddSeconds(-2) -or $task.State -eq 4 -or $task.State -eq 2 -or $task.LastTaskResult -ne 0){throw 'La tarea fue registrada pero su primera comunicación no se confirmó; revisa el Programador de tareas.'}
Write-Output ('Pulso habilitado: '+$name+'. Cada cinco minutos, con tu sesión iniciada. No cambia los horarios de extracción.')
