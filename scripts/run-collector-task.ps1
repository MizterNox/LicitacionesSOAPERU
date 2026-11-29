param([Parameter(Mandatory=$true)][string]$StateDirectory)
$ErrorActionPreference = 'Stop'
$nodeExe = (Get-Command node -ErrorAction Stop).Source
& $nodeExe (Join-Path $PSScriptRoot 'run-collector.mjs') '--state-dir' $StateDirectory
exit $LASTEXITCODE
