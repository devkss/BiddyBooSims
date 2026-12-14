# BiddyBooSims Workspace Rules

## Local Preview & Visual QA Server
- Proactively start the local Vite dev server on `http://127.0.0.1:5200/` without asking for permission in chat whenever running visual QA, testing UI/3D changes, or finishing a feature/version milestone for user review.
- On Windows, run the dev server outside the sandbox (`BypassSandbox: true`, `IsDaemon: true`) when the user will open it in their browser, and shut down temporary QA-only servers when no longer needed unless the user is actively previewing.
- Always invoke Node/Vite using a single literal, prefix-matchable command without shell variable expansion (`$env:PATH`) or command chaining (`;`), so Antigravity's "Always Allow" approval persists across runs:
  - `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5200`
- For tests and builds inside the sandbox, similarly prefer direct literal Node invocations (`C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run`, `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`, `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build`).

## Git & Version Control
- You have full permission to run `git commit`, `git tag`, and `git push` cleanly at task and version milestones (use clean, descriptive commit messages and commit only verified green changes).
- When tagging a version (e.g. `V2.48`), update the app version labels (`src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`) and create the matching Git tag (e.g. `v2.48`).
