param([Parameter(Mandatory=$true)][string]$StateDirectory)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if ($identity -match 'CodexSandbox') { throw 'Ejecuta el instalador desde tu sesión normal de Windows, no desde la cuenta aislada de Codex.' }
$repoPath = Split-Path -Parent $PSScriptRoot
$nodeExe = (Get-Command node -ErrorAction Stop).Source
& $nodeExe (Join-Path $PSScriptRoot 'activate-collector.mjs') $StateDirectory
if ($LASTEXITCODE -ne 0) { throw 'No se pudo activar la credencial. No se registró ninguna tarea.' }
$service = New-Object -ComObject 'Schedule.Service'
$service.Connect()
$folder = $service.GetFolder('\')
$name = 'SOAPERU-OECE-Recolector'
$previous = $null
try { $previous = $folder.GetTask($name) } catch {}
if ($previous -and $previous.Definition.RegistrationInfo.Source -ne 'LicitacionesSOAPERU') { throw 'Ya existe una tarea ajena con ese nombre. No se modificó.' }
$definition = $service.NewTask(0)
$definition.RegistrationInfo.Description = 'Extrae páginas oficiales OECE con configuración central y actualiza LicitLens a las 09:00 y 15:00 de Perú.'
$definition.RegistrationInfo.Source = 'LicitacionesSOAPERU'
$definition.Principal.UserId = $identity
$definition.Principal.LogonType = 3
$definition.Principal.RunLevel = 0
$definition.Settings.Enabled = $true
$definition.Settings.StartWhenAvailable = $true
$definition.Settings.RunOnlyIfNetworkAvailable = $true
$definition.Settings.DisallowStartIfOnBatteries = $false
$definition.Settings.StopIfGoingOnBatteries = $false
$definition.Settings.WakeToRun = $false
$definition.Settings.MultipleInstances = 2
$definition.Settings.ExecutionTimeLimit = 'PT5M'
$peruNow = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(-5))
foreach ($hour in @(9,15)) {
 $date = $peruNow.Date
 if ($peruNow.Hour -ge $hour) { $date = $date.AddDays(1) }
 $trigger = $definition.Triggers.Create(2)
 $trigger.DaysInterval = 1
 $trigger.StartBoundary = $date.ToString('yyyy-MM-dd') + ('T{0:00}:00:00-05:00' -f $hour)
 $trigger.Enabled = $true
}
$action = $definition.Actions.Create(0)
$action.Path = Join-Path $PSHOME 'powershell.exe'
$runner = Join-Path $PSScriptRoot 'run-collector-task.ps1'
$action.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $runner + '" -StateDirectory "' + $StateDirectory + '"'
$action.WorkingDirectory = $repoPath
$task = $folder.RegisterTaskDefinition($name,$definition,6,$identity,$null,3,$null)
$started = Get-Date
$task.Run($null) | Out-Null
Write-Host 'Tarea creada. Comprobando la primera carga (puede tardar al despertar Render)...'
for ($attempt=0; $attempt -lt 90; $attempt++) {
 Start-Sleep -Seconds 2
 $task = $folder.GetTask($name)
 if ($task.LastRunTime -ge $started.AddSeconds(-2) -and $task.State -ne 4 -and $task.State -ne 2) { break }
}
if ($task.LastRunTime -lt $started.AddSeconds(-2) -or $task.State -eq 4 -or $task.State -eq 2 -or $task.LastTaskResult -ne 0) {
 $task.Enabled = $false
 throw 'La primera ejecución no terminó correctamente. La tarea quedó desactivada; revisar runs.jsonl antes de volver a activarla.'
}
$status = [ordered]@{installed=$true;task=$name;windows_user=$identity;times_peru=@('09:00','15:00');last_result=$task.LastTaskResult;next_run=$task.NextRunTime.ToString('o');verified_at=[DateTimeOffset]::UtcNow.ToString('o')}
$status | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $StateDirectory 'installation.json') -Encoding UTF8
Write-Host 'Listo: actualizaciones a las 09:00 y 15:00. La web sigue en Cloudflare.'
Write-Host 'El equipo debe estar encendido, con Internet y con tu sesión de Windows iniciada.'
& $nodeExe (Join-Path $PSScriptRoot 'install-heartbeat.mjs') '--state-dir' $StateDirectory '--mode' 'scheduled'
if($LASTEXITCODE -ne 0){Write-Warning 'La extracción quedó instalada, pero no se pudo habilitar el pulso periódico. Revisa su instalación por separado.'}
