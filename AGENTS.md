# BiddyBooSims Workspace Rules

## Local Preview & Visual QA Server
- Proactively start the local Vite dev server on `http://127.0.0.1:5200/` without asking for permission in chat whenever running visual QA, testing UI/3D changes, or finishing a feature/version milestone for user review.
- On Windows, run the dev server outside the sandbox (`BypassSandbox: true`, `IsDaemon: true`) when the user will open it in their browser, and shut down temporary QA-only servers when no longer needed unless the user is actively previewing.
- Always invoke Node/Vite using a single literal, prefix-matchable command without shell variable expansion (`$env:PATH`) or command chaining (`;`), so Antigravity's "Always Allow" approval persists across runs:
  - `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5200`
- For tests and builds inside the sandbox, similarly prefer direct literal Node invocations (`C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run`, `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`, `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build`).

## Git & Version Control
- Never run `git commit`, `git tag`, or `git push` unless the user explicitly asks you to — the user manages commits, tags, and pushes manually via GitHub Desktop.
- When the user asks to "tag" a version (e.g. "Tag V2.0"), update the app version labels (`src/config/version.ts`, `package.json`, `index.html`, `lab.html`) rather than creating a git tag.
