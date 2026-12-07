# Handoff Log (append-only, newest at bottom)
Format: `YYYY-MM-DD | agent | ID | what was done | next: agent → ID`
Scrum Master moves entries older than the current sprint to `archive/`.

---

## 2026-11-27 — US-001 Full-page Badminton Scorer
- Scaffolded React 19 + TypeScript (strict) + Vite + Tailwind CSS v4 + Vitest app.
- Implemented split-screen Red vs Blue scoreboard, 3D split-flap page-flip animation (`FlipScoreCard`), floating `+1`/`-1` feedback (`FloatingDelta`), swipe gesture detection with 90° portrait-phone axis remapping (`useSwipeScore`, `usePortraitRotation`), and Swap/Reset controls (`ControlBar`).
- Verified 5/5 unit tests (`npm test`) and clean production build (`npm run build`).

## 2026-11-28 — 001 Team Names, LocalStorage Persistence & Serve-Side Indicator
- Created Spec-Kit specification in `specs/001-team-names-persistence-serve/spec.md` and implemented all approved recommendations.
- Added `src/utils/storage.ts` (separate `localStorage` keys for team names, scores, and swapped state; safe JSON/boundary fallbacks; Reset clears only scores).
- Added `src/components/TeamNameModal.tsx` (rendered inside `<main>` so it rotates cleanly on portrait phones; trims/caps at 20 chars; reverts to `HOME`/`GUEST` if empty; suppresses swipe & keyboard scoring while open).
- Updated `ScorePanel.tsx`, `useSwipeScore.ts`, and `App.tsx` with clickable `HOME`/`GUEST` labels and odd/even serve-side badge (`◀ LEFT SERVE` / `RIGHT SERVE ▶`).
- Verified 8/8 unit tests (`npm test`) and clean production build (`npm run build`).

## 2026-12-01 — 002 Remote Device Score Control (Firebase Realtime Database)
- Implemented Spec-Kit feature `002-remote-device-sync` using Firebase Realtime Database (`sc0re-c0unter-default-rtdb`) + Anonymous Auth + `qrcode`.
- Added `database.rules.json` (default deny, no session listing, immutable `hostUid`, atomic single-remote slot enforcement, strict `0–999` score & `1–20` team name validation) and wired into `firebase.json`.
- Added `src/lib/firebase.ts`, `src/utils/sessionCode.ts`, `src/services/remoteSync.ts`, and `src/components/RemoteModal.tsx`; updated `ControlBar.tsx` and `App.tsx` for toggleable QR modal, bidirectional control, full remote control, and single-remote atomic lock with `onDisconnect()` cleanup.
- Verified 12/12 unit tests (`npm test`) and clean production build (`npm run build`).

## 2026-12-07 — 003 Smartwatch Compact UI, Hands-Free Voice Scoring & Pulsating Serve Circle
- Implemented Option B from `specs/003-smartwatch-voice-scoring/spec.md` plus pulsating white serve circle on the scoring team.
- Added `src/utils/voiceCommands.ts` (voice parser for Red/Blue/Home/Guest/custom names + Undo/Minus, manual-only Reset, TTS score confirmation), `src/hooks/useVoiceScoring.ts` (Web Speech API with deduplication/cooldown and modal pause), `src/hooks/useWatchMode.ts`, and `src/components/WatchScoreboard.tsx`.
- Added `servingTeam` persistence (`src/utils/storage.ts`), RTDB sync (`src/services/remoteSync.ts` + `database.rules.json`), and pulsating big white circle (`serve-circle-core` + `serve-circle-ripple`) centered on the serving team in `ScorePanel.tsx` and `WatchScoreboard.tsx`.
- Verified 17/17 unit tests (`npm test`) and clean production build (`npm run build`).

## 2026-12-07 — 004 Screen Wake Lock (Keep Screen Awake)
- Implemented Option B from `specs/004-screen-wake-lock/spec.md`: `src/hooks/useWakeLock.ts` acquires `navigator.wakeLock.request('screen')` automatically by default, re-acquires on `visibilitychange` and first user gesture, and releases cleanly on unmount or toggle.
- Added `☀` Keep-Screen-Awake toggle button in `ControlBar.tsx` and `WatchScoreboard.tsx`.
- Verified 18/18 unit tests (`npm test`) and clean production build (`npm run build`).
