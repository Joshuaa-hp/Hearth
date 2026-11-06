param([switch] $NoBrowser)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'hearth\scripts\launcher-common.ps1')

$hearthRecord = Get-HearthProcessRecord
$hearthExisting = Get-HearthRecordedProcess $hearthRecord
if ($hearthExisting) {
    if (-not (Test-HearthProcessIdentity $hearthRecord $hearthExisting)) { throw 'The saved process number belongs to another process. Hearth did not change it.' }
    if (-not (Test-HearthServer)) { throw 'The Hearth process is not ready. Check data/hearth-v2-server-error.log.' }
    Write-Host ('Hearth is running at ' + $hearthUrl)
    if (-not $NoBrowser) { Start-Process $hearthUrl }
    exit 0
}
if ($hearthRecord) { Remove-Item -LiteralPath $hearthPidFile }
$hearthNode = Get-HearthNode
$hearthNpmCli = Get-HearthNpmCli $hearthNode
if (-not (Test-Path -LiteralPath $hearthViteScript)) {
    throw 'Project packages are missing. Run npm ci in the hearth folder. See docs/v2/PLATFORM.md for the npm fallback command.'
}
if (Test-HearthPortInUse) { throw 'Port 4173 is in use. Stop the other application before starting Hearth.' }
Push-Location -LiteralPath $hearthProject
try {
    & $hearthNode $hearthNpmCli run build
    if ($LASTEXITCODE -ne 0) { throw 'The Hearth build failed. Read the build message above.' }
} finally { Pop-Location }
New-Item -ItemType Directory -Force -Path $hearthRuntimeFolder | Out-Null
$hearthArguments = @(('"' + $hearthViteScript + '"'), 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort')
$hearthStarted = Start-Process -FilePath $hearthNode -ArgumentList $hearthArguments -WorkingDirectory $hearthProject -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $hearthRuntimeFolder 'hearth-v2-server.log') -RedirectStandardError (Join-Path $hearthRuntimeFolder 'hearth-v2-server-error.log')
$hearthRecord = [PSCustomObject]@{pid=$hearthStarted.Id;root=$hearthProject;vitePath=$hearthViteScript;nodePath=$hearthNode;createdUtc=$hearthStarted.StartTime.ToUniversalTime().ToString('o')}
$hearthRecord | ConvertTo-Json | Set-Content -LiteralPath $hearthPidFile -Encoding UTF8
for ($hearthAttempt = 0; $hearthAttempt -lt 30; $hearthAttempt++) {
    if ($hearthStarted.HasExited) { break }
    $hearthReadyProcess = Get-HearthRecordedProcess $hearthRecord
    if ((Test-HearthProcessIdentity $hearthRecord $hearthReadyProcess) -and (Test-HearthServer)) {
        Write-Host ('Hearth is ready at ' + $hearthUrl)
        if (-not $NoBrowser) { Start-Process $hearthUrl }
        exit 0
    }
    Start-Sleep -Milliseconds 200
}
$hearthFailedProcess = Get-HearthRecordedProcess $hearthRecord
if (Test-HearthProcessIdentity $hearthRecord $hearthFailedProcess) { Stop-HearthOwnedProcess $hearthRecord }
if (-not (Get-HearthRecordedProcess $hearthRecord)) { Remove-Item -LiteralPath $hearthPidFile -ErrorAction SilentlyContinue }
throw 'Hearth did not start. Check data/hearth-v2-server-error.log.'
