# RepairOS

Local-first desktop app for electronics repair tracking, parts inventory, photos and repair notes.

**Stack:** Tauri 2, Rust, React, TypeScript, SQLite.

## Run

Requires Node.js 22.12+, Rust 1.94+ and [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run tauri dev
```

```sh
npm run tauri build
npm test
```

Data is stored locally in SQLite. No account or backend.
