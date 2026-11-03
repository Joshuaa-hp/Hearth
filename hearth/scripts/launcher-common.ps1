$ErrorActionPreference = 'Stop'
$hearthWorkspace = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$hearthProject = Join-Path $hearthWorkspace 'hearth'
$hearthRuntimeFolder = Join-Path $hearthWorkspace 'data'
$hearthPidFile = Join-Path $hearthRuntimeFolder 'hearth-v2-server.pid.json'
$hearthViteScript = Join-Path $hearthProject 'node_modules\vite\bin\vite.js'
$hearthUrl = 'http://127.0.0.1:4173/'

function Get-HearthNode {
    $hearthNodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $hearthCandidates = @()
    if ($hearthNodeCommand) { $hearthCandidates += $hearthNodeCommand.Source }
    if ($env:ProgramFiles) { $hearthCandidates += (Join-Path $env:ProgramFiles 'nodejs\node.exe') }
    foreach ($hearthCandidate in $hearthCandidates) {
        if (Test-Path -LiteralPath $hearthCandidate) {
            $hearthVersionText = & $hearthCandidate --version
            if ($LASTEXITCODE -eq 0 -and [version]($hearthVersionText.TrimStart('v')) -ge [version]'22.12.0') { return $hearthCandidate }
        }
    }
    throw 'Install Node.js 22.12 or later. See docs/v2/PLATFORM.md.'
}

function Get-HearthNpmCli([string] $NodePath) {
    $hearthCandidates = @((Join-Path (Split-Path -Parent $NodePath) 'node_modules\npm\bin\npm-cli.js'))
    if ($env:ProgramFiles) { $hearthCandidates += (Join-Path $env:ProgramFiles 'nodejs\node_modules\npm\bin\npm-cli.js') }
    foreach ($hearthCandidate in $hearthCandidates) {
        if (Test-Path -LiteralPath $hearthCandidate) { return $hearthCandidate }
    }
    throw 'A local npm command is missing. Repair the Node.js installation. See docs/v2/PLATFORM.md.'
}

function Get-HearthProcessRecord {
    if (-not (Test-Path -LiteralPath $hearthPidFile)) { return $null }
    try {
        $hearthRecord = Get-Content -LiteralPath $hearthPidFile -Raw | ConvertFrom-Json
        if ($hearthRecord.pid -isnot [int] -and $hearthRecord.pid -isnot [long]) { throw 'Invalid process number.' }
        if ($hearthRecord.pid -lt 1 -or $hearthRecord.pid -gt [int]::MaxValue) { throw 'Invalid process number.' }
        if ($hearthRecord.root -ne $hearthProject -or $hearthRecord.vitePath -ne $hearthViteScript) { throw 'Different project.' }
        return $hearthRecord
    } catch { throw 'The Hearth process record is invalid. Do not stop a process with this record. See docs/v2/PLATFORM.md.' }
}

function Test-HearthProcessIdentity($Record, $Process) {
    if (-not $Process -or -not $Process.CommandLine -or -not $Process.ExecutablePath) { return $false }
    if ($Process.ExecutablePath -ine $Record.nodePath) { return $false }
    $hearthExpectedArguments = ('"{0}" preview --host 127.0.0.1 --port 4173 --strictPort' -f $hearthViteScript)
    if (-not $Process.CommandLine.TrimEnd().EndsWith($hearthExpectedArguments, [StringComparison]::OrdinalIgnoreCase)) { return $false }
    try {
        $hearthCreated = $Process.CreationDate.ToUniversalTime()
        if ($Record.createdUtc -is [DateTime]) { $hearthRecorded = $Record.createdUtc.ToUniversalTime() }
        else { $hearthRecorded = [DateTimeOffset]::Parse([string]$Record.createdUtc).UtcDateTime }
        if ([Math]::Abs(($hearthCreated - $hearthRecorded).TotalSeconds) -gt 1) { return $false }
    } catch { return $false }
    return $true
}

function Get-HearthRecordedProcess($Record) {
    if (-not $Record) { return $null }
    if (-not (Get-Process -Id $Record.pid -ErrorAction SilentlyContinue)) { return $null }
    try { return Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $Record.pid) -ErrorAction Stop }
    catch { throw 'Windows did not allow Hearth to verify the saved process. Run this launcher in your normal Windows session. Hearth did not stop or replace the process.' }
}

function Test-HearthPortInUse {
    $hearthSocket = New-Object System.Net.Sockets.TcpClient
    try {
        $hearthConnect = $hearthSocket.ConnectAsync('127.0.0.1', 4173)
        if (-not $hearthConnect.Wait(1000)) { return $false }
        return $hearthSocket.Connected
    } catch { return $false }
    finally { $hearthSocket.Dispose() }
}

function Test-HearthServer {
    try {
        $hearthStatus = Invoke-RestMethod -Uri ($hearthUrl + 'hearth-app.json') -TimeoutSec 2
        return $hearthStatus.app -eq 'hearth-v2'
    } catch { return $false }
}

function Stop-HearthOwnedProcess($Record) {
    $hearthOwnedProcess = Get-HearthRecordedProcess $Record
    if (-not $hearthOwnedProcess) { return }
    if (-not (Test-HearthProcessIdentity $Record $hearthOwnedProcess)) { throw 'The saved process identity changed. Hearth did not stop it.' }
    try { Stop-Process -Id $Record.pid -ErrorAction Stop; return }
    catch {
        # Some Windows process hosts reject the PowerShell process wrapper.
        # Check identity again before the Windows-native fallback.
        $hearthOwnedProcess = Get-HearthRecordedProcess $Record
        if (-not $hearthOwnedProcess) { return }
        if (-not (Test-HearthProcessIdentity $Record $hearthOwnedProcess)) { throw 'The saved process identity changed. Hearth did not stop it.' }
        & (Join-Path $env:SystemRoot 'System32\taskkill.exe') /PID ([string]$Record.pid) /F | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Windows could not stop the verified Hearth server. The process record was kept.' }
    }
}
