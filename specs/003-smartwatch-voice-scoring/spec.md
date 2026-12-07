# Feature Specification: Smartwatch Access & Voice Command Scoring

**Feature Branch:** `003-smartwatch-voice-scoring`  
**Created:** 2026-12-07  
**Status:** Implemented (Option B: Web Voice Mode + Watch Compact UI + TTS Confirmation + Pulsating Serve Circle)  
**Input:** Allow users to access the scorer on smartwatches (such as Huawei Watch GT 2 Pro or Apple Watch) and update scores via voice commands (e.g., `"Red Scored"`, `"Blue Scored"`) without swiping on a phone or tablet.

---

## Hardware Reality & Platform Constraints *(read before approving scope)*

Different smartwatches have strict OS-level browser and microphone limitations:

| Device | Browser Support | Voice-to-Web Capability | Recommended Approach |
|---|---|---|---|
| **Huawei Watch GT 2 Pro** *(LiteOS)* | **No web browser** (LiteOS cannot open URLs or run web apps) | No third-party voice-to-web API | Cannot run the web page directly on the watch. Use **Hands-Free Voice Mode** on the paired smartphone/tablet (or Bluetooth earbud mic) placed courtside. |
| **Apple Watch** *(watchOS)* | Limited WebKit view (opened via link in Messages/Mail; no standalone Safari app) | WebKit on watchOS **does not support Web Speech API** (`SpeechRecognition`) | **1) Siri Shortcuts + HTTP Webhook** (*"Hey Siri, Red Scored"* on Apple Watch updates the live host scoreboard in real time), **2) Watch-sized tap UI** if opened via link. |
| **Wear OS** *(Galaxy Watch, Pixel Watch)* | Full browser (Samsung Internet / Chrome) | Supports compact web UI + voice input where browser permits | **Watch-Optimized Compact Web UI** with large tap buttons + Voice button + 8-char code pairing. |
| **Smartphone / Tablet / Laptop** *(Host or Remote)* | Full browser (Chrome, Safari, Edge) | **Web Speech API** works natively (hands-free listening + spoken confirmation) | **Built-in Hands-Free Voice Mode (`🎙`)** listening for `"Red scored"`, `"Blue scored"`, etc. |

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Hands-Free Voice Command Scoring in Browser (Priority: P1)

As a player or referee, I want to turn on **Voice Mode** on my phone, tablet, laptop, or supported smartwatch browser so I can speak `"Red scored"` or `"Blue scored"` from the court without touching or swiping the screen.

**Why this priority:** Works immediately on existing phones/tablets/laptops (including alongside a Huawei GT 2 Pro, which has no browser) and requires zero external apps or paid backend services.

**Independent Test:** Enable Voice Mode (`🎙`), speak `"Red scored"`, verify Red increments by `+1` with the 3D flip animation, `+1` badge, and live sync to any paired Host/Remote device; speak `"Blue scored"` and verify Blue increments by `+1`.

**Acceptance Scenarios:**

1. **Given** the user is on a browser supporting speech recognition (Host or connected Remote), **When** they tap the **Voice (`🎙`)** toggle in the control bar, **Then** the browser requests microphone permission (if not yet granted), starts continuous listening, and displays an active `🎙 Listening...` indicator.
2. **Given** Voice Mode is active, **When** the user says `"Red scored"` (or `"Home scored"`, `"Point red"`, `"Red point"`), **Then** the Red team's score increments by `+1` (with 3D flip animation, `+1` badge, `localStorage` save, and RTDB sync).
3. **Given** Voice Mode is active, **When** the user says `"Blue scored"` (or `"Guest scored"`, `"Point blue"`, `"Blue point"`), **Then** the Blue team's score increments by `+1`.
4. **Given** custom team names are set (e.g., `"Alpha"` and `"Bravo"`), **When** the user says `"Alpha scored"`, **Then** that team's score increments by `+1`.
5. **Given** Voice Mode is active, **When** the user says `"Undo red"` / `"Red minus"` (or `"Undo blue"` / `"Blue minus"`), **Then** that team's score decrements by `-1` (clamped at `0`).
6. **Given** Voice Mode triggers a score change, **When** audio feedback is enabled *(see Clarification #3)*, **Then** the device speaks a short confirmation (e.g., `"Red 12, Blue 10"`).
7. **Given** a browser does not support Web Speech API (e.g., Firefox or watchOS WebKit), **When** the user opens the app, **Then** the Voice toggle clearly indicates unavailability or stays gracefully hidden without crashing.
8. **Given** noisy court background speech (e.g., `"nice shot"`), **When** no recognized scoring phrase is spoken, **Then** scores remain unchanged and a brief debounce prevents duplicate triggers from a single phrase.

---

### User Story 2 — Smartwatch-Optimized Compact Remote UI (Priority: P1)

As a smartwatch user (Wear OS browser or Apple Watch link view), I want the app to automatically adapt to tiny square/round watch screens (`≤ 340px`) without forcing a 90° phone rotation, giving me big tap-to-score buttons and easy pairing with the host's 8-character code.

**Why this priority:** Currently, screens `≤ 767px` in portrait force a `90deg` rotation designed for rectangular smartphones, which makes tiny square/round watch screens awkward to tap.

**Independent Test:** Open `?join=<8-CHAR-CODE>` at a `220×220` or `198×242` watch viewport; verify the 90° rotation does NOT activate, both Red and Blue show large easy-to-tap `+1` cards with current score & serve indicator, and tapping Red updates the host in real time.

**Acceptance Scenarios:**

1. **Given** the app is opened on a smartwatch-sized viewport (`max-width: 340px` and `max-height: 360px`, or `?mode=watch`), **When** it renders, **Then** it displays the dedicated **Watch Remote Layout** (no 90° CSS rotation, oversized tap-friendly Red/Blue score buttons, compact undo/reset controls, and connection status).
2. **Given** the watch opens `?join=<8-CHAR-CODE>` directly, **When** connected to the host session, **Then** tapping the Red half adds `+1` to Red and tapping the Blue half adds `+1` to Blue (in addition to swipe support), syncing live to the host.
3. **Given** the watch is connected as the remote, **When** the user wants to correct a mistake, **Then** a quick `-1` / Undo action is reachable without tiny targets.

---

### User Story 3 — Apple Watch Siri Voice Shortcut Integration (Priority: P2 — Optional)

As an Apple Watch user, I want to say *"Hey Siri, Red Scored"* or *"Hey Siri, Blue Scored"* directly into my Apple Watch and have my host scoreboard update automatically, even though watchOS WebKit blocks browser voice recognition.

**Why this priority:** The only reliable hands-free voice path directly from an Apple Watch wrist microphone.

**Independent Test:** Configure a 1-step Apple Shortcut pointing to the host's webhook URL + 8-character code + team (`red` or `blue`); trigger via Siri on Apple Watch and verify the host scoreboard increments by `+1` in real time.

**Acceptance Scenarios:**

1. **Given** the host opens the **QR / Remote** modal, **When** they view the **Apple Watch / Siri Setup** section, **Then** they can copy ready-made webhook URLs (for `"Red Scored"` and `"Blue Scored"`) scoped to their 8-character session code + a session PIN/token.
2. **Given** a valid webhook request (`code`, `token`, `team: 'red' | 'blue'`, `delta: 1 | -1`) is received by the backend endpoint, **When** processed, **Then** it atomically updates the host's Firebase Realtime Database session, triggering the host's 3D page-flip animation and `+1`/`-1` badge.
3. **Given** an invalid code or token is sent to the webhook, **When** processed, **Then** the request is rejected (`401` / `404`) and no score is modified.

---

### Edge Cases

- **Duplicate recognition events:** Web Speech API often emits interim and final results for the same utterance; the parser MUST only act on finalized transcripts (or apply a ~1.2s cooldown per identical command) so `"Red scored"` never double-counts `+2`.
- **Microphone stopped by OS / sleep:** Mobile browsers may pause `SpeechRecognition` after silence; when Voice Mode is toggled ON, the app SHOULD auto-restart recognition cleanly on `onend` unless the user manually turns it off or denies permission.
- **Voice Mode while editing team name / QR modal:** Voice commands MUST pause while `TeamNameModal` or `RemoteModal` is open so speaking/dictating a team name doesn't accidentally score points.
- **Huawei Watch GT 2 Pro expectation:** Because LiteOS has no browser or web voice API, the UI/docs MUST clearly note that Huawei GT 2 Pro users should run Voice Mode on their paired phone/tablet (or Bluetooth earbud) rather than promising a native GT 2 Pro watch browser.
- **Single-remote limit vs Siri Webhook:** If Siri Webhook (US-3) is enabled, webhook requests authenticate with the host's session token so they can update the host even if no browser remote is connected.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001:** System MUST provide a toggleable **Hands-Free Voice Mode (`🎙`)** in the control bar on browsers that support the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`).
- **FR-002:** Voice command parser MUST recognize `"red scored"` / `"home scored"` / `"point red"` (`red +1`), `"blue scored"` / `"guest scored"` / `"point blue"` (`blue +1`), custom team name + `"scored"` (`+1`), and `"undo red"` / `"red minus"` / `"undo blue"` / `"blue minus"` (`-1`).
- **FR-003:** Voice Mode MUST debounce / deduplicate transcripts so a single spoken phrase triggers at most one score change, and MUST pause while any modal is open.
- **FR-004:** System MUST auto-detect smartwatch-sized viewports (`≤ 340px × ≤ 360px` or `?mode=watch`) and render a dedicated **Watch Compact UI** without 90° phone rotation, with large tap-to-score buttons and quick `-1` correction.
- **FR-005:** Voice and Watch score updates MUST work in both Host mode (local + RTDB sync) and Remote mode (live RTDB sync to Host).
- **FR-006 *(if US-3 approved)*:** System MUST provide an authenticated HTTP webhook endpoint (e.g., Firebase Cloud Function or Cloudflare Worker) allowing Apple Watch **Siri Shortcuts** to increment/decrement a host's RTDB session by 8-character code + session token.

---

## Clarifications Needed Before Implementation

Please confirm your preferences on these 3 items:

1. **`[NEEDS CLARIFICATION: Scope — Include Apple Watch Siri Shortcuts Webhook?]`**
   - **Option A (Recommended — Full Coverage):** Build **1) Hands-Free Web Voice Mode (`🎙`)**, **2) Watch-Optimized Compact UI** (for Wear OS / watch links), **AND 3) Apple Watch Siri Shortcuts Webhook** (requires deploying a small serverless HTTP endpoint — note: Firebase Cloud Functions requires the Blaze plan, or we can host it on Cloudflare Workers free tier).
   - **Option B (Frontend-Only / Zero Paid Plan):** Build **1) Hands-Free Web Voice Mode (`🎙`)** + **2) Watch-Optimized Compact UI** only (100% free Firebase Spark tier, no serverless function needed; Apple Watch users tap in the watch web link or use phone Voice Mode).
2. **`[NEEDS CLARIFICATION: Voice Command Phrases]`** — Beyond `"Red scored"` / `"Blue scored"` (and `"Home scored"` / `"Guest scored"` + custom team names), should we also support `"Undo red"` / `"Undo blue"` and `"Swap"` / `"Reset"` by voice? *(Recommended: Support `"Undo red"` / `"Undo blue"`, but keep `"Reset"` manual-only so accidental speech can't wipe a match.)*
3. **`[NEEDS CLARIFICATION: Spoken Audio Confirmation]`** — When a voice command updates the score, should the app speak back the updated score (e.g., `"Red 14, Blue 11"`) via browser Text-to-Speech? *(Recommended: Yes, with a mute toggle.)*

---

## Success Criteria *(mandatory)*

- **SC-001:** Voice command parser accurately maps `"Red scored"`, `"Blue scored"`, `"Home scored"`, `"Guest scored"`, custom team names, and `"Undo red/blue"` with zero false triggers on unrelated speech.
- **SC-002:** Smartwatch viewports (`≤ 340×360` or `?mode=watch`) render cleanly without 90° rotation and allow 1-tap scoring synced to the host.
- **SC-003:** Voice Mode works seamlessly in both standalone Host mode and paired Remote mode, and pauses cleanly when modals are open.
- **SC-004:** All automated unit/component tests and production build pass with zero errors.
