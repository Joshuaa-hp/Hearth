$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'hearth\scripts\launcher-common.ps1')

$hearthRecord = Get-HearthProcessRecord
if (-not $hearthRecord) { Write-Host 'Hearth has no saved server process.'; exit 0 }
$hearthProcess = Get-HearthRecordedProcess $hearthRecord
if (-not $hearthProcess) { Remove-Item -LiteralPath $hearthPidFile; Write-Host 'The Hearth server is already stopped.'; exit 0 }
if (-not (Test-HearthProcessIdentity $hearthRecord $hearthProcess)) {
    throw 'The saved process number belongs to another process. Hearth did not stop it.'
}
Stop-HearthOwnedProcess $hearthRecord
Remove-Item -LiteralPath $hearthPidFile
Write-Host 'The Hearth server is stopped. Your browser records remain on this device.'
