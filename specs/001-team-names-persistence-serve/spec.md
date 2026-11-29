# Feature Specification: Team Names, Score Persistence & Serve-Side Indicator

**Feature Branch:** `001-team-names-persistence-serve`  
**Created:** 2026-11-28  
**Status:** Implemented (All recommended clarifications approved)  
**Input:** User request to add editable team names (`Home` / `Guest`) persisted in local storage, score persistence across page reloads (cleared only on Reset), and an odd/even serve-side indicator (odd = left player serves, even = right player serves).

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Editable & Persistent Team Names (Priority: P1)

As a referee or player, I want to tap/click the **Home** or **Guest** team label to enter a custom team or player name and have it persist across page reloads, so I don't have to re-enter player names if the browser refreshes or sleeps during a match.

**Why this priority:** Core match identification requested by the user; directly replaces static labels with real match participants.

**Independent Test:** Click the Home label, enter `"Team Alpha"`, confirm, reload the page, and verify `"Team Alpha"` is still displayed on the Home side without affecting scores.

**Acceptance Scenarios:**

1. **Given** a fresh session with no saved team names, **When** the scoreboard loads, **Then** the Red side displays `HOME` and the Blue side displays `GUEST` *(see Clarification #1)*.
2. **Given** the scoreboard is displayed, **When** the user taps/clicks the `HOME` (or `GUEST`) label, **Then** an input modal (or inline input box) opens focused on the current team name, and swipe-scoring on the background panel is disabled while editing.
3. **Given** the team name editor is open, **When** the user enters `"Reyes / Santos"` and confirms (Save / Enter), **Then** the label updates immediately, the editor closes, and the new name is saved to browser local storage.
4. **Given** custom team names have been saved, **When** the user reloads the page, **Then** the saved team names are restored automatically.
5. **Given** the team name editor is open, **When** the user submits an empty or whitespace-only name, **Then** the name reverts to the default (`HOME` or `GUEST`) rather than showing a blank unclickable label.
6. **Given** the team name editor is open, **When** the user cancels (Cancel button / Escape / backdrop tap), **Then** the previous team name remains unchanged.
7. **Given** the app is viewed on a portrait smartphone (auto-rotated 90° clockwise), **When** the user taps the team name label, **Then** the modal/input renders cleanly in the rotated landscape orientation and remains usable with the on-screen keyboard.

---

### User Story 2 — Persistent Match Scores Across Reloads (Priority: P1)

As a referee, I want both teams' scores to be automatically saved in local storage on every point change and restored after a page reload, so an accidental browser refresh or phone lock never loses the match score.

**Why this priority:** Prevents accidental data loss mid-match; equally critical to court-side reliability.

**Independent Test:** Swipe Red to `14` and Blue to `11`, reload the page, verify the scores remain `14` and `11`, then tap Reset → Confirm and verify scores return to `0` and `0` (and remain `0` and `0` after another reload).

**Acceptance Scenarios:**

1. **Given** the scoreboard is at `0–0`, **When** the user swipes up on Red to `7` and Blue to `5`, **Then** both scores are persisted to local storage immediately.
2. **Given** saved scores of `7–5` exist in local storage, **When** the user reloads the page, **Then** the scoreboard loads directly at `7–5` (without triggering flip animations or `+1` badges on load).
3. **Given** saved scores of `7–5` and custom team names exist, **When** the user taps **Reset** and confirms, **Then** both scores reset to `0–0` and the stored score entry is removed/cleared from local storage, while saved team names remain intact *(see Clarification #3)*.
4. **Given** the user taps **Reset** and then taps **Cancel**, **Then** neither the displayed scores nor the stored scores are modified.

---

### User Story 3 — Odd / Even Serve-Side Indicator (Priority: P2)

As a referee or player, I want the scoreboard to indicate whether the **left side player** or **right side player** should serve based on whether the score is odd or even, so players immediately know the correct service court without mental math.

**Why this priority:** Enforces standard badminton service-court positioning (even = right service court, odd = left service court) directly on the scoreboard.

**Independent Test:** Verify at score `0` (even) the indicator shows **Right** serve; swipe up to `1` (odd) and verify it switches to **Left** serve; swipe up to `2` (even) and verify it switches back to **Right** serve.

**Acceptance Scenarios:**

1. **Given** a score is `0` or any even number (`0, 2, 4, ...`), **When** the scoreboard renders, **Then** the serve indicator shows that the **Right** side player serves.
2. **Given** a score is any odd number (`1, 3, 5, ...`), **When** the scoreboard renders, **Then** the serve indicator shows that the **Left** side player serves.
3. **Given** a score changes via swipe up (`+1`), swipe down (`-1`), keyboard shortcut, or Reset (`0`), **When** the new score is applied, **Then** the serve-side indicator updates immediately to match the new score's parity.
4. **Given** the indicator is displayed on smartphones (rotated 90°) and tablets/laptops, **When** viewed from a distance, **Then** the serve-side indicator is clearly legible without overlapping the 80–90% flip score card.

---

### Edge Cases

- **Corrupted or unavailable `localStorage`:** If stored JSON is malformed, out of range (`< 0` or `> 999`), or `localStorage` is blocked (e.g., strict private browsing), the app MUST gracefully fall back to in-memory defaults (`0–0`, `HOME` / `GUEST`) without crashing.
- **Very long team names:** Names exceeding the maximum character limit (e.g., 20 characters) MUST be constrained in the input and truncated cleanly with ellipsis if needed so the header layout never breaks or overlaps the score card.
- **Accidental swipe while tapping team label:** Tapping/clicking the team label MUST NOT trigger a score swipe; releasing a pointer on the label opens the editor cleanly.
- **Swapped sides (`⇄ Swap`):** When Red and Blue swap sides, each team's custom name, score, and serve indicator MUST travel together with that team.
- **Score boundaries (`0` and `999`):** `0` is even (Right serve); `999` is odd (Left serve). Clamped swipes at `0` or `999` do not alter stored scores or serve side.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001:** System MUST display clickable/tappable team name labels on both the Red and Blue panels, defaulting to `HOME` (Red) and `GUEST` (Blue) *(pending Clarification #1)*.
- **FR-002:** System MUST open a team-name input modal (or inline editor) when a team label is clicked/tapped, pre-filled with the current team name, allowing the user to save or cancel.
- **FR-003:** System MUST trim whitespace from submitted team names, enforce a sensible maximum length (20 characters), and revert to the default label (`HOME` / `GUEST`) if submitted empty.
- **FR-004:** System MUST persist custom team names to browser `localStorage` immediately upon saving and restore them on page load.
- **FR-005:** System MUST persist both teams' scores (`0–999`) to browser `localStorage` on every score change and restore them automatically on page load.
- **FR-006:** System MUST clear/remove persisted scores from `localStorage` (resetting to `0–0`) **only** when the user confirms the Reset action.
- **FR-007:** System MUST preserve custom team names in `localStorage` when scores are reset *(pending Clarification #3)*.
- **FR-008:** System MUST display a visual serve-side indicator showing **Left** player serves when the score is odd (`score % 2 === 1`) and **Right** player serves when the score is even (`score % 2 === 0`) *(pending Clarification #2 on per-team vs active-server display)*.
- **FR-009:** System MUST suppress swipe-to-score pointer events and keyboard scoring shortcuts while the team-name input modal is open so typing `W`, `S`, or arrow keys does not alter scores.
- **FR-010:** System MUST keep team names, scores, and serve indicators properly oriented and non-overlapping in both native landscape (laptop/tablet/landscape phone) and 90°-rotated portrait smartphone mode.

### Key Entities

- **TeamState:** Represents one side (`red` | `blue`) with `name: string`, `score: number (0–999)`, and derived `serveSide: 'left' | 'right'` (`score % 2 === 1 ? 'left' : 'right'`).
- **PersistedStorage:** Browser `localStorage` entries storing `teamNames` and `scores` independently so Reset can remove only `scores` without touching `teamNames`.

---

## Clarifications Needed Before Implementation

Please confirm your preferences on these 3 items:

1. **`[NEEDS CLARIFICATION: Default Team Labels]`** — Should the default team labels change from `RED` / `BLUE` to `HOME` (on the Red side) and `GUEST` (on the Blue side)? *(Recommended: Yes — matches your "Home or Guest text" requirement.)*
2. **`[NEEDS CLARIFICATION: Serve-Side Indicator Scope]`** — Should the Left/Right serve indicator appear:
   - **Option A (Recommended):** On **each team's panel** based on that team's own score (e.g., `◀ Left Serve` when odd, `Right Serve ▶` when even), so whichever team has service immediately sees their court side; **OR**
   - **Option B:** Only on the **last-scoring (serving) team** (tracking who currently holds the serve, starting with none or Home at `0–0`)?
3. **`[NEEDS CLARIFICATION: Reset & Swap Persistence]`** — Confirming:
   - Clicking **Reset** clears **only the scores** (team names stay saved).
   - Should the **Swapped sides** state (`⇄ Swap`) also persist across page reloads, or reset to default left/right? *(Recommended: Persist swapped state until swapped back.)*

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001:** Editing a team name and reloading the page retains the exact custom name 100% of the time across desktop and mobile browsers.
- **SC-002:** Reloading the page mid-match restores exact Red and Blue scores (`0–999`) with zero data loss; confirming Reset clears stored scores back to `0–0` and persists `0–0` across subsequent reloads.
- **SC-003:** Serve-side indicator updates instantaneously on every score change and accurately reflects odd = Left, even = Right across all values `0–999`.
- **SC-004:** Typing inside the team-name input (including `w`, `s`, `ArrowUp`, `ArrowDown`) never triggers accidental score changes.
- **SC-005:** All automated unit/component tests pass covering team name editing, `localStorage` persistence & reset, serve-side parity logic, and 90°-rotated mobile layout.
