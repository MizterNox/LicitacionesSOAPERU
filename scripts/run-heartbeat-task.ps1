param([Parameter(Mandatory=$true)][string]$StateDirectory,[ValidateSet('scheduled','portable')][string]$Mode='scheduled')
$ErrorActionPreference='Stop'
$nodeExe=(Get-Command node -ErrorAction Stop).Source
& $nodeExe (Join-Path $PSScriptRoot 'heartbeat.mjs') '--state-dir' $StateDirectory '--mode' $Mode
exit $LASTEXITCODE
