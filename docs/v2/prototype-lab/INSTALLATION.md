# Design skills installed for Codex

Date: November 5, 2026. Joshua requested these two sources. The system Skill Installer downloaded the pinned GitHub skill folders into his existing Codex skill location. It did not overwrite an existing skill.

| Skill | Source | Pinned commit | Local skill |
| --- | --- | --- | --- |
| Impeccable 4.8.0 | https://impeccable.style/ and https://github.com/pbakaus/impeccable | `c8891a9ae865d6ee311836ae5199bfce0fe115b1` | `C:/Users/Joshua/.codex/skills/impeccable/SKILL.md` |
| Hallmark 2.0.0 | https://github.com/Nutlope/hallmark | `de4999e0cd7a7a41df0b4e6903fa02fe9f1492a8` | `C:/Users/Joshua/.codex/skills/hallmark/SKILL.md` |

Installed source paths: Impeccable `.agents/skills/impeccable`; Hallmark `skills/hallmark`. The installer reported success for both. Skill folders are outside the Hearth repository. They will be available to a new Codex turn. The current task's agents read their installed SKILL.md files directly.

No global app settings or hooks were enabled. No API account or key is required for the selected local prototype work. Design/checking scripts are separate development tools; the Hearth prototype runtime has no AI or external service calls. The supplied purchase screenshots from an earlier UX Engine task are not needed for these installations and are not copied into the repository.

The normal Impeccable launcher also installed engine 0.1.18. Its SHA-256 matches the shipped checksum manifest. The context command works. The local detector completed with one warning for Hearth's required cream color. An earlier invocation incorrectly set an internal probe flag and blocked the first-run bootstrap. That invocation error is resolved. See [impeccable/LAUNCHER-DIAGNOSIS.md](impeccable/LAUNCHER-DIAGNOSIS.md).

The comparison inputs are BRIEF.md and SHARED-CONTRACT.md plus their named project documents. Both builders receive the same documents and the same fictional fixture. The architecture agent uses GPT-6 Astra with extra-high reasoning. Each design builder uses GPT-6.1 Sol with extra-high reasoning, as requested.

Hallmark's local render checker needs Puppeteer. Puppeteer Core 25.16.0 was installed under the ignored `tmp/review-lab-tools/` directory with install scripts disabled. It uses the installed Chrome browser. It is a development check dependency only. The production package files did not change. The render checker can use `HALLMARK_PUPPETEER=C:/Users/Joshua/Documents/Finances/tmp/review-lab-tools` and `CHROME_PATH=C:/Program Files/Google/Chrome/Application/chrome.exe`.
