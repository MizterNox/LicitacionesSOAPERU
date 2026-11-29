param([ValidateSet('scheduled','portable')][string]$Mode='scheduled')
$ErrorActionPreference='Stop'
$result=@{schedule=@{state='unavailable';next_run=$null};pulse_task='unavailable'}
try {
 $service=New-Object -ComObject 'Schedule.Service';$service.Connect();$folder=$service.GetFolder('\')
 $pulseName=if($Mode -eq 'portable'){'SOAPERU-OECE-Pulso-Presentacion'}else{'SOAPERU-OECE-Pulso'}
 try { $pulse=$folder.GetTask($pulseName);if($pulse.Definition.RegistrationInfo.Source -eq 'LicitacionesSOAPERU'){$result.pulse_task=if($pulse.Enabled){'enabled'}else{'disabled'}} } catch {}
 if($Mode -eq 'portable'){$result.schedule.state='manual'}else{
  try {
   $task=$folder.GetTask('SOAPERU-OECE-Recolector')
   if($task.Definition.RegistrationInfo.Source -eq 'LicitacionesSOAPERU'){
    $result.schedule.state=if($task.Enabled){'enabled'}else{'disabled'}
    if($task.Enabled -and $task.NextRunTime.Year -gt 2000){$result.schedule.next_run=([DateTimeOffset]$task.NextRunTime).ToUniversalTime().ToString('o')}
   }
  }catch{}
 }
}catch{if($Mode -eq 'portable'){$result.schedule.state='manual'}}
$result|ConvertTo-Json -Compress
