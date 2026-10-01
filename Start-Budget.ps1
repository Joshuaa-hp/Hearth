$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$budgetUrl = 'http://127.0.0.1:8765/'
try {
    $budgetStatus = Invoke-RestMethod -Uri ($budgetUrl + 'api/health') -TimeoutSec 2
    if ($budgetStatus.app -eq 'hearth-budget') {
        Start-Process $budgetUrl
        exit 0
    }
} catch { }
$budgetPythonCandidates = @(
    (Join-Path $PSScriptRoot '.venv/Scripts/python.exe'),
    (Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe')
)
$budgetPython = $budgetPythonCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $budgetPython) {
    $budgetCommand = Get-Command python -ErrorAction SilentlyContinue
    if ($budgetCommand) { $budgetPython = $budgetCommand.Source }
}
if (-not $budgetPython) { throw 'Python is required. See docs/README.md for setup.' }
& $budgetPython -c 'import pypdf, reportlab' 2>$null
if ($LASTEXITCODE -ne 0) { throw 'A local PDF library is missing. See docs/README.md for setup.' }
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'data') | Out-Null
$budgetScript = Join-Path $PSScriptRoot 'app/server.py'
$budgetProcess = Start-Process -FilePath $budgetPython -ArgumentList @('-u', ('"' + $budgetScript + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $PSScriptRoot 'data/server.log') -RedirectStandardError (Join-Path $PSScriptRoot 'data/server-error.log')
$budgetProcess.Id | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'data/server.pid')
for ($budgetAttempt = 0; $budgetAttempt -lt 30; $budgetAttempt++) {
    Start-Sleep -Milliseconds 200
    try {
        $budgetStatus = Invoke-RestMethod -Uri ($budgetUrl + 'api/health') -TimeoutSec 1
        if ($budgetStatus.app -eq 'hearth-budget') { Start-Process $budgetUrl; exit 0 }
    } catch { }
    if ($budgetProcess.HasExited) { break }
}
throw 'The budget server did not start. See data/server-error.log; another application may be using port 8765.'
