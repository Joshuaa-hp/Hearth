# Windows launcher diagnosis

Date: November 5, 2026.

Root requested one bounded installation check after the five designs were complete. No prototype source or skill instructions changed during this check.

## Cause

The earlier invocation set `IMPECCABLE_LAUNCHER_PROBE=1`. This is the launcher's internal recursion guard. It deliberately skips first-run engine installation. It is not part of the documented `context` invocation.

The skill version is 4.8.0. Its separate engine version is 0.1.18, as recorded in `scripts/VERSION`. No sibling engine, PATH engine, or pinned cache engine was present before this diagnosis.

The earlier command was:

```powershell
$env:IMPECCABLE_LAUNCHER_PROBE='1'
& 'C:\Users\Joshua\.codex\skills\impeccable\scripts\impeccable.cmd' context --target 'prototypes/review-lab/impeccable/index.html'
```

The original tool result reported exit 1 with no output. A bounded repeat that printed `$LASTEXITCODE` confirmed the intended guard result:

```text
LauncherExit=127
```

The launcher has this exact rule in its download branch:

```bat
if defined IMPECCABLE_LAUNCHER_PROBE exit /b 127
```

The file has CRLF line endings and no byte-order mark. No encoding repair was needed.

## Correct invocation

Ran the documented command without the internal flag. Used normal Windows process permissions for first-run installation. The launcher downloaded its pinned engine and verified it against the shipped checksum manifest.

```powershell
& 'C:\Users\Joshua\.codex\skills\impeccable\scripts\impeccable.cmd' context --target 'prototypes/review-lab/impeccable/index.html' 2>&1
"LauncherExit=$LASTEXITCODE"
```

The command succeeded. Actual output included:

```text
NO_PRODUCT_MD: This project has no PRODUCT.md yet, but it does have an incumbent visual implementation.
BUILD_INIT_REQUIRED: Before shape or any new-surface/redesign flow, init must capture PRODUCT.md with the human or structured simulated user.
SCOPED_EXISTING_ALLOWED: Narrow refinement commands may use the incumbent implementation as authority without blocking on context setup; they must preserve it and offer init afterward.
EXISTING_VISUAL_SYSTEM: For refinement or extension, code and assets are incumbent design authority and missing DESIGN.md is a documentation gap.
MANUAL_DETECTOR_REQUIRED: No automatic Impeccable design hook is active this session.
LauncherExit=0
```

The directive lines above are excerpts from longer guidance. The complete resolved context object was:

```json
{
  "targetPath": "prototypes/review-lab/impeccable/index.html",
  "targetExists": true,
  "projectRoot": "C:\\Users\\Joshua\\Documents\\Finances",
  "repoRoot": "C:\\Users\\Joshua\\Documents\\Finances",
  "productPath": null,
  "designPath": null,
  "surfaceBriefPath": null,
  "surfaceBriefReason": "not-found",
  "surfaceBriefCandidates": [],
  "hasVisualImplementation": true,
  "platform": null
}
```

The completed design records remain in the assigned docs folder. The shared brief overrides the default note locations. This diagnosis did not create new root context files or reopen design discovery.

## Installed engine verification

After installation, the default sandboxed command also succeeded:

```powershell
& 'C:\Users\Joshua\.codex\skills\impeccable\scripts\impeccable.cmd' engine-probe
```

Actual output:

```text
impeccable-engine 0.1.18
LauncherExit=0
```

Engine path:

```text
C:\Users\Joshua\.impeccable\bin\0.1.18\impeccable.exe
```

Its size is 20,435,344 bytes. An independent `Get-FileHash -Algorithm SHA256` check returned:

```text
8F61E96B0C97001546A824D79B44F46B423B560F3EB1A0CC44A8695A1B395D9F
```

This matches `scripts/engine-checksums.txt` and the generated verified stamp. The installed engine works under the default process boundary. There is no evidence of an ongoing Windows process failure. First-run installation needed access to the user cache and the release download.

## Detector result

Ran one local detector pass over the finished source. This command used no elevated process permission:

```powershell
& 'C:\Users\Joshua\.codex\skills\impeccable\scripts\impeccable.cmd' detect --json 'prototypes/review-lab/impeccable/index.html' 'prototypes/review-lab/impeccable/app.js' 'prototypes/review-lab/impeccable/styles.css'
```

Actual result:

```json
[
  {
    "antipattern": "cream-palette",
    "name": "Cream / beige palette",
    "description": "A warm cream or beige page background has become the default \"tasteful\" AI surface, reached for by reflex. Choose a background that comes from a deliberate palette, not the safe warm off-white.",
    "severity": "warning",
    "category": "slop",
    "file": "C:\\Users\\Joshua\\Documents\\Finances\\prototypes\\review-lab\\impeccable\\index.html",
    "line": 0,
    "snippet": "cream/beige page background rgb(247, 245, 239)"
  }
]
```

The engine exit code was 2 because it reported this warning. The launcher itself worked. The fixed brief explicitly requires cream `#F7F5EF`. The design keeps that required brand color. No source change was made to remove the warning. No warning-free detector pass is claimed.

## Data boundary

The only external operation was the pinned engine download from the release URL already defined by the installed launcher. The command did not upload project files or budget data. Context inspection and detection ran locally. The completed designs remain unchanged.
