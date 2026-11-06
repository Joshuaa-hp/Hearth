$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'launcher-common.ps1')
$hearthTestDate = [DateTime]::UtcNow
$hearthTestNode = 'C:\Program Files\nodejs\node.exe'
$hearthTestRecord = [PSCustomObject]@{pid=123;nodePath=$hearthTestNode;createdUtc=$hearthTestDate.ToString('o')}
$hearthTestSuffix = ('"{0}" preview --host 127.0.0.1 --port 4173 --strictPort' -f $hearthViteScript)
$hearthTestProcess = [PSCustomObject]@{ExecutablePath=$hearthTestNode;CommandLine=('"' + $hearthTestNode + '" ' + $hearthTestSuffix);CreationDate=$hearthTestDate.ToLocalTime()}
if (-not (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess)) { throw 'Valid process identity was rejected.' }
$hearthTestProcess.CommandLine += ' '
if (-not (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess)) { throw 'Windows PowerShell trailing whitespace was rejected.' }
$hearthTestRecord.createdUtc = $hearthTestDate
if (-not (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess)) { throw 'PowerShell JSON DateTime conversion was rejected.' }
$hearthTestRecord.createdUtc = '2000-01-01T00:00:00Z'
if (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess) { throw 'A stale process timestamp was accepted.' }
$hearthTestRecord.createdUtc = $hearthTestDate.ToString('o')
$hearthTestProcess.CommandLine = $hearthTestProcess.CommandLine.Replace('--port 4173', '--port 4174')
if (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess) { throw 'A different server port was accepted.' }
$hearthTestProcess.CommandLine = $hearthTestSuffix
$hearthTestProcess.ExecutablePath = 'C:\other\node.exe'
if (Test-HearthProcessIdentity $hearthTestRecord $hearthTestProcess) { throw 'A different executable was accepted.' }
Write-Output 'Launcher identity checks passed.'
