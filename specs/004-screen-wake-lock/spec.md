# Feature Specification: Keep Screen Awake (Screen Wake Lock)

**Feature Branch:** `004-screen-wake-lock`  
**Created:** 2026-12-07  
**Status:** Implemented (Option B: ON by default + ☀ Awake toggle)  
**Input:** Prevent the device screen from turning off or dimming while the scoreboard is open so scores remain continuously visible throughout a badminton game.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Automatic Screen Wake Lock During a Match (Priority: P1)

As a referee or player using a smartphone, tablet, or laptop as a courtside scoreboard, I want the screen to stay awake automatically while the app is open and visible, so the scores remain legible throughout the match without me having to tap the screen to stop it from sleeping.

**Why this priority:** Essential courtside usability — phones and tablets normally auto-lock after 30–60 seconds of inactivity, hiding the score mid-rally.

**Independent Test:** Open the scoreboard on HTTPS, verify a screen wake lock is requested automatically (and retried on first tap/swipe if the browser requires a user gesture), switch tabs away and back, and verify the wake lock is automatically re-acquired when returning to the tab.

**Acceptance Scenarios:**

1. **Given** the user opens the scoreboard in a browser supporting the Screen Wake Lock API (Chrome, Safari 16.4+, Edge, Firefox 126+), **When** the page loads (or on first pointer/keyboard interaction if initial request requires a gesture), **Then** the system acquires a `'screen'` wake lock so the display does not dim or sleep.
2. **Given** the wake lock is active and the user switches to another app or browser tab, **When** the user returns to the scoreboard (`visibilitychange` → `'visible'`), **Then** the system automatically re-acquires the screen wake lock.
3. **Given** the wake lock is released unexpectedly by the OS (e.g., transient system event), **When** the page is still visible and awake mode is enabled, **Then** the system cleanly re-acquires the lock on the next interaction or visibility restore.
4. **Given** the app is opened in Watch Compact Mode (`?mode=watch` / watch viewport) or Remote Mode, **When** visible, **Then** screen wake lock applies there as well so neither the host scoreboard nor an active remote controller sleeps mid-match.
5. **Given** the browser does not support `navigator.wakeLock` or the OS blocks it (e.g., Low Power / Battery Saver mode), **When** the request fails, **Then** the app fails silently without crashing, blocking swipes, or showing intrusive error popups.

---

### Edge Cases

- **Low Power / Battery Saver Mode:** Some devices (e.g., iOS Low Power Mode) may reject `navigator.wakeLock.request('screen')`. The app MUST catch and ignore `NotAllowedError` gracefully.
- **Component unmount / page close:** Any active `WakeLockSentinel` MUST be cleanly released on unmount to avoid leaking locks.
- **No duplicate locks:** Rapid visibility changes or repeated taps MUST NOT create overlapping/untracked `WakeLockSentinel` instances.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001:** System MUST request a `'screen'` wake lock via the standard **Screen Wake Lock API** (`navigator.wakeLock.request('screen')`) automatically while the scoreboard is open and visible.
- **FR-002:** System MUST automatically re-acquire the wake lock when the document returns to `'visible'` via the `visibilitychange` event.
- **FR-003:** If the browser rejects an automatic load-time wake lock request before user interaction, the system MUST retry acquiring the lock on the first `pointerdown` or `keydown` event.
- **FR-004:** System MUST release the wake lock cleanly on unmount (or if toggled off by the user *(see Clarification #1)*).
- **FR-005:** System MUST fail gracefully with zero user-facing errors when `navigator.wakeLock` is unsupported or denied by OS power-saving settings.
- **FR-006:** Wake lock MUST work across Host mode, Remote mode, and Watch Compact UI.

---

## Clarifications Needed Before Implementation

1. **`[NEEDS CLARIFICATION: Always-On vs Toggle Button]`** — Should Keep-Screen-Awake be:
   - **Option A (Recommended):** **Always ON automatically** whenever the scoreboard is open (zero extra clutter in the control bar — matches a dedicated scoreboard app).
   - **Option B:** ON by default, plus a small **`☀` Awake toggle button** in the bottom control bar so users can manually turn it off to save battery.

---

## Success Criteria *(mandatory)*

- **SC-001:** `navigator.wakeLock.request('screen')` is acquired on load (or first interaction) and automatically re-acquired after `visibilitychange` back to `'visible'`.
- **SC-002:** Unsupported browsers or rejected wake lock promises cause zero uncaught errors and zero disruption to scoring.
- **SC-003:** All automated unit/component tests and production build pass cleanly.
