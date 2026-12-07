# Feature Specification: Remote Device Score Control via 8-Character QR Code

**Feature Branch:** `002-remote-device-sync`  
**Created:** 2026-12-01  
**Status:** Implemented (Toggleable QR modal, Bidirectional control, Full remote control, Max 1 remote device, Firebase Realtime Database)  
**Input:** Enhance the Badminton Scorer so a host device displays an 8-character alphanumeric QR code that allows remote devices to connect and update scores in real time, while the host device remains fully usable when no remote device is connected.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Host Generates & Displays 8-Character Alphanumeric QR Code (Priority: P1)

As a match host (e.g., tablet/laptop placed courtside as the main scoreboard), I want an 8-character alphanumeric session code and scannable QR code so referees or players can pair their phones as remote controllers without creating accounts or typing long URLs.

**Why this priority:** Entry point for remote pairing; without the 8-character code and QR code, no remote device can connect.

**Independent Test:** Open the app on the host device, open the Remote/QR panel, verify an 8-character uppercase alphanumeric code and scannable QR code encoding the join URL are displayed, and verify scores on the host can still be changed locally when no remote is connected.

**Acceptance Scenarios:**

1. **Given** the host opens the Badminton Scorer, **When** no remote device is connected, **Then** the host scoreboard works normally (swipe up/down, keyboard shortcuts, Swap, Reset, Edit Team Names, `localStorage` persistence).
2. **Given** the host taps the **Remote / QR** control, **When** the pairing view opens, **Then** it displays:
   - A scannable **QR code** encoding the direct join link (`?join=<8-CHAR-CODE>`),
   - The **8-character alphanumeric code** (e.g., `K7M3P9X2`) in large, readable characters,
   - A **Copy Link / Copy Code** action, and
   - A **Regenerate Code** action to start a fresh session and invalidate the previous code.
3. **Given** the host already has an active session code and reloads the page, **When** the app reloads, **Then** the host resumes the same 8-character session code and current scores so already-connected remotes stay paired.
4. **Given** the host is viewed on a 90°-rotated portrait smartphone, **When** the QR pairing view is opened, **Then** the QR code and 8-character code render cleanly in the rotated orientation without clipping.

---

### User Story 2 — Remote Device Connects via QR Scan or Code Entry (Priority: P1)

As a referee using my smartphone, I want to scan the host's QR code (or manually enter the 8-character code) to connect as a remote controller and immediately see the host's live match state.

**Why this priority:** Completes the pairing loop so the remote device can control the scoreboard.

**Independent Test:** Scan the host's QR code URL (or enter the 8-character code via "Join Remote"), verify the remote connects within 2 seconds, displays a "Connected to `<CODE>`" indicator, and mirrors the host's current team names, scores, and serve-side indicators.

**Acceptance Scenarios:**

1. **Given** a remote user scans the host's QR code, **When** the browser opens the encoded URL (`?join=<8-CHAR-CODE>`), **Then** the app automatically joins that host session in Remote mode without requiring login or manual typing.
2. **Given** a remote user opens the app directly without a QR scan, **When** they open the Remote menu and enter a valid 8-character code (case-insensitive input normalized to uppercase), **Then** the device connects to the host session.
3. **Given** a remote user enters an invalid, malformed, or non-existent 8-character code, **When** they attempt to join, **Then** the app displays a clear error message (e.g., *"Session not found. Check the 8-character code on the host."*) and allows retrying or returning to local Host mode.
4. **Given** a remote device is connected, **When** the user taps **Disconnect**, **Then** the remote leaves the session, clears the `?join=` URL parameter, and returns to its own independent local scoreboard.

---

### User Story 3 — Real-Time Score Updates from Remote to Host (Priority: P1)

As a referee holding a connected remote device, I want every score swipe (`+1` / `-1`) on my remote device to update the host scoreboard in real time with the 3D page-flip animation and `+1`/`-1` visual feedback.

**Why this priority:** Core functional value of remote control.

**Independent Test:** Connect a remote device to a host at `0–0`, swipe up on Home (`+1`) on the remote, and verify the host updates to `1–0` in real time, triggers the upward page-flip animation, shows `+1`, and switches Home's serve indicator to `◀ LEFT SERVE`.

**Acceptance Scenarios:**

1. **Given** a remote device is connected to a host, **When** the remote swipes up (`+1`) or down (`-1`) on either team, **Then** the host device updates to the new score in real time, plays the corresponding upward/downward 3D page-flip animation, displays the `+1`/`-1` badge, and updates the serve-side indicator.
2. **Given** the host score is updated by a remote device, **When** the host later reloads the page, **Then** the updated score is persisted in the host's `localStorage` as well as the live session.
3. **Given** a remote device is connected, **When** the host also alters the score locally *(pending Clarification #2)*, **Then** the remote device reflects the updated score in real time.
4. **Given** the remote attempts to swipe down at `0` or up at `999`, **When** clamped at the boundary, **Then** no invalid score is sent and the boundary shake feedback plays.

---

### User Story 4 — Connection Status & Graceful Offline Fallback (Priority: P2)

As a host or remote user, I want clear visual feedback on connection status and uninterrupted local scoring on the host if network connectivity drops.

**Why this priority:** Courtside gyms often have spotty Wi-Fi/cellular reception; the scoreboard must never freeze or lose scores.

**Independent Test:** Disconnect network on the host, swipe to update scores locally, verify scoring still works smoothly and saves to `localStorage`; reconnect network and verify the live session syncs.

**Acceptance Scenarios:**

1. **Given** one or more remote devices are connected, **When** viewing the host scoreboard, **Then** a subtle, non-intrusive status indicator (e.g., green dot / `Remote Connected`) is visible in the control bar without obstructing the score cards.
2. **Given** the network drops on a remote device, **When** offline, **Then** the remote shows a clear `"Reconnecting..."` indicator until connectivity returns.
3. **Given** the host is offline or has no remote connected, **When** the user swipes on the host, **Then** score updates work instantaneously with zero blocking or error popups.

---

### Edge Cases

- **No room enumeration / brute-force protection:** Devices MUST NOT be able to list or browse active sessions; a remote can only access a session by supplying the exact 8-character code.
- **Ambiguous characters in codes:** Generated 8-character codes SHOULD exclude visually confusing characters (`0`, `O`, `1`, `I`, `L`) from the alphabet (`ABCDEFGHJKMNPQRSTUVWXYZ23456789` — 31 chars, ~850 billion combinations) so manual entry is error-free.
- **Rapid consecutive swipes:** Multiple fast swipes from a remote (e.g., `+1`, `+1`, `+1` in under 1 second) MUST apply reliably without losing increments or causing out-of-order overwrites.
- **Stale sessions:** Regenerating a code on the host immediately creates a fresh 8-character session and detaches previous remotes from updating the host.
- **Remote opens while host is mid-match:** Connecting a remote mid-match (e.g., at `14–11` with custom team names `"Reyes"` vs `"Santos"`) MUST immediately sync the host's existing state to the remote rather than overwriting the host with `0–0`.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001:** System MUST generate a unique **8-character uppercase alphanumeric** session code on the host device and persist it across host reloads until regenerated.
- **FR-002:** System MUST render a scannable **QR code** on the host device encoding a direct join URL containing the 8-character session code.
- **FR-003:** System MUST allow the host device to alter scores locally when no remote device is connected (including completely offline).
- **FR-004:** System MUST allow remote devices to connect either by scanning the host's QR code URL or by manually entering the 8-character alphanumeric code.
- **FR-005:** System MUST sync score updates (`0–999`) from connected remote device(s) to the host device in real time, triggering the host's 3D page-flip animation, `+1`/`-1` floating indicator, and serve-side update.
- **FR-006:** System MUST sync the host's existing scores, team names, and swapped state to a newly connected remote device without resetting the host's match.
- **FR-007:** System MUST show a clear connection status badge on both host and remote devices, and provide a **Disconnect** control on the remote device.
- **FR-008:** System MUST allow the host to **Regenerate** a new 8-character code to disconnect previously paired remotes.
- **FR-009:** System MUST suppress swipe-to-score and keyboard shortcuts while the QR / Join Remote modal is open.
- **FR-010:** System MUST validate session code format (8 alphanumeric characters), score bounds (`0–999`), and team name lengths (`<= 20` chars) at the backend security rules boundary, and deny listing all active sessions.
- **FR-011:** System MUST NOT require users to create accounts or sign in to pair or control a scoreboard (seamless anonymous authentication under the hood).

### Key Entities

- **ScoreSession:** Live synced match document keyed by the 8-character alphanumeric `code`, containing `scores: { red, blue }`, `teamNames: { red, blue }`, `swapped: boolean`, `hostUid: string`, `lastUpdate: { team, delta, seq }`, `updatedAt: timestamp`.
- **DeviceRole:** `'host'` (owns local persistence + displays QR code) or `'remote'` (joined via `?join=CODE` or manual entry, sends updates to the paired session).

---

## Clarifications Needed Before Implementation

Please confirm your preferences on these 4 items:

1. **`[NEEDS CLARIFICATION: QR Code Placement on Host]`** — How should the QR code be displayed on the host device?
   - **Option A (Recommended):** Inside a **toggleable modal** opened from a `QR / Remote` button in the bottom control bar (keeps the 80–90% score cards completely unobstructed during play, with a small green indicator when a remote is connected).
   - **Option B:** Always visible as a small floating QR badge/corner widget on the host screen.
2. **`[NEEDS CLARIFICATION: Host Controls While Remote Is Connected]`** — When a remote device IS connected, should the host device:
   - **Option A (Recommended):** Still allow local score edits too (bidirectional sync between host and remote)?
   - **Option B:** Lock the host screen to display-only until the remote disconnects?
3. **`[NEEDS CLARIFICATION: Remote Permissions]`** — What should a connected remote device be allowed to change?
   - **Option A (Recommended):** Scores (`+1` / `-1`), **Swap sides**, **Reset scores**, and **Edit team names** (full remote control of the scoreboard).
   - **Option B:** Scores (`+1` / `-1`) **only** (Host retains exclusive control over Reset, Swap, and Team Names).
4. **`[NEEDS CLARIFICATION: Multiple Remotes]`** — Should multiple remote devices be allowed to connect to the same 8-character code simultaneously (e.g., main umpire + backup judge), or restricted to 1 remote at a time? *(Recommended: Allow multiple remotes simultaneously.)*

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001:** Scanning the host's QR code on a smartphone opens the app directly in Remote mode and connects to the host session in under 3 seconds with zero manual login.
- **SC-002:** Swiping `+1` or `-1` on a connected remote updates the host scoreboard (with 3D page-flip animation and `+1`/`-1` badge) in under 500ms on a normal network connection.
- **SC-003:** With no remote connected (and even offline), the host device alters scores and persists them to `localStorage` with 100% parity to the existing standalone experience.
- **SC-004:** Invalid 8-character codes are rejected cleanly with a user-friendly error message; backend security rules reject out-of-range scores, invalid payloads, and session listing.
- **SC-005:** All automated tests (unit + component + security rules validation) and production build pass with zero errors.
