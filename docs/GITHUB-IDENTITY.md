# Hearth GitHub identity

Joshua set this requirement on November 3, 2026. It applies to every agent and every development session for this project.

## Required account

Use only `Joshuaa-hp` for Hearth commits and GitHub changes. Do not use `GBS-Huezo` or another account for this project.

- Repository: `https://github.com/Joshuaa-hp/Hearth.git`.
- Required GitHub login: `Joshuaa-hp`.
- Verified GitHub user ID: `51542351`.
- Git author and committer name: `Joshuaa-hp`.
- Git author and committer email: `51542351+Joshuaa-hp@users.noreply.github.com`.

This applies to pushes, pull requests, reviews, comments, workflow actions, merges, repository settings, and other remote changes. Keep the repository private.

## Check both identities

A commit's author and committer are separate from the authenticated GitHub account. Correct Git metadata does not prove that a connector, browser, CLI, or credential helper uses the correct account.

Before committing, check `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT`. Before a remote change, verify the authenticated account for that exact tool or credential route. Do not infer it from the repository owner, the browser's account, or another tool's login.

The connected GitHub tool reported `GBS-Huezo` during the November 3 check. Do not use that connector for writes unless a new identity check reports `Joshuaa-hp`. Windows Git credentials were separately verified through GitHub's authenticated `/user` endpoint as `Joshuaa-hp`, ID `51542351`. Keep credentials in memory. Never print them or store them in project files.

If the available route has the wrong account, stop remote changes through that route. Use a separately verified correct route. If none exists, ask Joshua to sign in to the correct account. Do not perform the change under the wrong account and fix the name later.

## Configure each local clone

Run these commands in the Hearth repository. They affect only that clone.

```powershell
git config --local user.name Joshuaa-hp
git config --local user.email 51542351+Joshuaa-hp@users.noreply.github.com
git config --local user.useConfigOnly true
git config --local credential.https://github.com.username Joshuaa-hp
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

These settings are present in the current clone. Git does not copy local configuration to another clone. Credential selection also does not replace an authenticated account check. Do not change global accounts or unrelated repositories to enforce this project rule.

## November 3 correction

All 14 commits found in the local branch history at `f0d923d` used the required author and committer. Their history did not need rewriting.

The GitHub connector had created draft pull request 1 as `GBS-Huezo`. Using verified `Joshuaa-hp` credentials, the agent closed that request and created [draft pull request 2](https://github.com/Joshuaa-hp/Hearth/pull/2) with the same title, description, source branch, and base branch. The replacement author is `Joshuaa-hp`. No code was merged or rewritten. Main stayed at `7ceee09fa7160c2a7e1a41f56395a71a6319f908` during the correction.

The old pull request remains a closed historical record. Its author was not changed. Earlier remote activity is not erased by this correction. The required account applies to all work from this point forward.
