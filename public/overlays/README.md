# Trivia overlays

The player page is an isolated HTML document loaded inside the root page's
iframes. The root page and `overlay-manager.js` own the single Socket.IO
connection. Overlay documents never connect to the game server and never
control the game timer or score.

## Common interface

Every registered overlay exposes `window.TriviaOverlay` with these methods:

- `init(state)`: render the latest complete display state after the manager's
  ready handshake, then acknowledge initialization.
- `update(state)`: apply a state snapshot and its optional `state.event` update.
- `setTitle(title, subtitle)`: render the configured title and optional
  subtitle. General has no subtitle line, so it renders only the title.
- `setQuestion(question, counter)`: render question text and its counter.
- `setAnswers(answers, correctOption)`: render numeric answer choices and an
  optional revealed correct choice.
- `setTimer(seconds, maxSeconds)`: update the displayed clock only.
- `setLeaderboard(players)`: render the current ordered leaderboard.
- `updatePlayer(rank, playerData)`: update one displayed leaderboard row.
- `destroy()`: stop local timers, animation loops, and listeners before unload.

Each presentation declares its localized category in `data-category` on the
root `<html>` element. The shared runtime appends that category to the live
game title so viewers can identify the active theme. The combined title may
wrap to two lines; the runtime reduces its font size as needed instead of
truncating the text.

The overlay posts `trivia-overlay:ready` to its parent with the session token
from the `overlaySession` query parameter. It accepts only same-origin
`trivia-overlay:init` and `trivia-overlay:update` messages from its parent with
that token. After a successful `init`, it sends `trivia-overlay:initialized`;
initialization errors are reported with `trivia-overlay:error`. Operator
actions that must reach the server use a narrowly scoped
`trivia-overlay:control` message; the manager validates and forwards supported
actions.

The state snapshot includes the game phase, pause state and remaining paused
time, current question and server timestamps, reveal data, podium, set result,
title/duration configuration, leaderboard, and response count. A new overlay
must render that state without restarting the game.

## Theme document requirements

Use `templates/overlay-template.html` as the structural and message-protocol
starting point. A supplied design may replace its CSS and rearrange elements,
but the finished theme must retain the game display and phase hooks used by the
shared runtime: `hook-title`, `num`, `qbox`, `q`, `timer`, `ring`, `t`, `ans`,
`cnt`, `fact`, `toast`, `rank`, `rank-player-template`, `pause-banner`,
`podium`, `champion-screen`, and `champion-player-template`. Keep the display
readable at a 9:16 phone viewport. Do not add a Socket.IO client or duplicate
server timing, scoring, or progression. Prefer loading `./general.js`; if a
theme has its own client code, it must implement the complete interface and
handshake above. Preserve bottom padding in the question panel for the
overlapping countdown; the shared runtime starts at the standard question font
size and reduces it only when measured text height exceeds the panel's usable
height. Keep the explanation fact as a floating, high-contrast banner beside
the answers and above the lower live-chat comment area; include the same hook
and positioning in new theme templates. The pause screen is a full-screen
invitation to join, using concise challenge copy and the theme-accented design
in the shared template.

## Registering another overlay

1. Add its own HTML file under `public/overlays/`, based on
   `templates/overlay-template.html` or a supplied design.
2. Implement the common `TriviaOverlay` interface and its ready handshake.
3. Add its path and category spellings to `DEFAULT_OVERLAYS` in
   `public/overlay-manager.js`.
4. Add browser/simulator coverage for the overlay and category transition.
5. Verify that the HTML includes the required display/phase hooks, uses the
   shared runtime contract, and contains no copied sample question or player
   data from the reference.

Category matching ignores case, accents, and repeated whitespace. Unregistered
categories load General. The manager keeps an overlay loaded for consecutive
questions in the same registered category.

When a registered category changes, the manager loads and initializes the next
presentation in a hidden standby iframe. It shows that iframe only after the
ready/init handshake completes, keeping the current presentation visible during
document loading.
