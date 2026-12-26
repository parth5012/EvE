# EvE custom frontend: releases and updates

EvE is a custom T3 Code web frontend: it is a build of `apps/web` loaded by the
T3 Code desktop app through **View → Use Custom Frontend…**. The desktop shell,
server, bridge, threads, chat and composer stay T3's own code.

This document covers how a new build reaches the laptop automatically, how to
spot a failed release, and how to ship a manual change.

## Pieces

| Piece | Where | What it does |
| --- | --- | --- |
| Release script | `/home/parth/projects/t3code-prompt-library/scripts/update-custom-frontend.sh` | Rebuilds the frontend on a new T3 tag and publishes it |
| Release worktree | `/home/parth/projects/t3code-prompt-release` | Dedicated checkout rebased onto the tag; the working checkout is never touched |
| Release server | `http://100.87.250.35:8100` (port `8100`) | Serves `version.json` and `dist.zip` |
| Published state | `/home/parth/projects/t3code-frontend-release/` | `version.json`, `dist.zip`, `last-run.json`, optional `REBASE-CONFLICT.md` |
| Schedule | T3 automation **T3 custom frontend release check**, every 6 hours | Runs the release script |
| Laptop updater | `D:\t3-frontend-update\update.ps1` on DESKTOP-IJO3ROS | Downloads the new build when the SHA differs |
| Laptop task | `T3FrontendUpdateInterval`, every 4 hours | Runs the updater |
| Laptop install | `D:\t3-custom-frontend\dist` | What T3 loads; `version.json` beside it records the deployed SHA |

The fork is https://github.com/parth5012/EvE, branch `feat/custom-frontend`.

## Automatic flow

1. Every 6 hours the release script fetches T3 nightly tags
   (`git fetch origin 'refs/tags/*:refs/tags/*'`; the default refspec pulls every
   branch and is much slower).
2. If the newest tag is already published it exits (status `up-to-date`).
3. Otherwise it resets the release worktree to `feat/prompt-library`, rebases
   onto the tag, runs `pnpm install --frozen-lockfile`, builds `apps/web`,
   strips source maps, zips it and rewrites `version.json`.
4. The laptop's 4-hourly task compares the SHA and replaces `dist` only when it
   changed. T3 loads the new build on its next start.

The laptop keeps working on the last build when the Linux box is down; it just
stops updating until the box is back.

## Knowing whether a release failed

Check any of:

- `/home/parth/projects/t3code-frontend-release/last-run.json` -
  `{"status":"published" | "up-to-date" | "conflict", "tag": ..., "at": ...}`
- `/home/parth/projects/t3code-frontend-release/REBASE-CONFLICT.md` - exists only
  after a conflict, with the exact fix steps.
- `version.json` - its `tag` stays on the old release after a failed run.
- Ask the agent: "did the last frontend release work?"

A conflict means the rebase onto the new T3 tag could not be applied
automatically. The previous build is kept, so nothing breaks.

## Resolving a conflict

1. Rebase the source branch onto the tag in the main checkout and resolve:
   ```bash
   cd /home/parth/projects/t3code-prompt-library
   git fetch origin 'refs/tags/*:refs/tags/*'
   git rebase <tag>
   ```
   Conflict-prone files are the ones EvE changes: `MessagesTimeline.tsx`,
   `ProposedPlanCard.tsx`, `ModelPickerContent.tsx`, `ModelListRow.tsx`,
   `ComposerModelEffort.tsx`, `ChatView.tsx`, `Sidebar.tsx`,
   `SidebarThreadRow.tsx`, `promptLibrary*`, `vite.config.ts`.
2. Verify and push:
   ```bash
   vp run typecheck   # in apps/web, or pnpm exec tsc
   git push fork HEAD:refs/heads/feat/custom-frontend
   ```
3. Rebuild and publish:
   ```bash
   scripts/update-custom-frontend.sh --force
   ```
4. The laptop pulls it within 4 hours, or run `update.ps1` there now, then
   restart T3.

## Shipping a manual change

1. Edit in `/home/parth/projects/t3code-prompt-library` (usually `apps/web`).
2. Verify: `apps/web` typecheck, targeted `vp test run ...`, `vp build`.
3. Commit and push to the fork:
   ```bash
   git push fork HEAD:refs/heads/feat/custom-frontend
   ```
4. `scripts/update-custom-frontend.sh --force` (same T3 tag is rebuilt).
5. Update the laptop: run `D:\t3-frontend-update\update.ps1` in a delegated
   task, or wait for `T3FrontendUpdateInterval`.
6. Restart T3 on the laptop.

## Laptop-side details

- Updater no-ops when the release server is unreachable.
- It keeps the two newest `dist.old-*` backups beside `dist`.
- The at-logon task needs an elevated shell:
  ```
  schtasks /Create /TN "T3FrontendUpdate" /SC ONLOGON /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\t3-frontend-update\update.ps1" /F
  ```
- Recovery if a build misbehaves: **View → Restore Bundled Frontend** in T3.

## Known limitations

- The build tracks the newest nightly tag while the installed desktop may be a
  version or two behind or ahead. Protocol changes between nightlies can break
  the UI; restore the bundled frontend until the next rebuild.
- The release server is a plain `python3 -m http.server` on port 8100. It dies
  when the T3 daemon restarts; the release script restarts it on its next run,
  or start it manually:
  ```bash
  python3 -m http.server 8100 --bind 0.0.0.0 --directory /home/parth/projects/t3code-frontend-release
  ```
- Pairing a new client against the local T3 server still needs `t3 pair`.
- On Windows and Linux desktop builds, the custom traffic lights are shown
  only when the desktop bridge is present and reports a non-macOS platform.
  The red dot closes the window and the green dot enters full screen.
  The yellow dot minimizes only when the bridge exposes `minimizeWindow`;
  otherwise it stays visible as disabled and shows an explanatory tooltip.
  Without desktop shell changes, the native Windows and Linux titlebar
  controls also stay visible at the top right. Custom traffic lights and
  their 90px left inset hide in native window fullscreen.
