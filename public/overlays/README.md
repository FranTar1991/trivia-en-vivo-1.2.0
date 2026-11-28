# Trivia overlays

The player page is an isolated HTML document loaded inside the root page's
iframe. The root page and `overlay-manager.js` own the single Socket.IO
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

## Registering another overlay

1. Add its own HTML file under `public/overlays/`, based on
   `templates/overlay-template.html` or a supplied design.
2. Implement the common `TriviaOverlay` interface and its ready handshake.
3. Add its path and category spellings to `DEFAULT_OVERLAYS` in
   `public/overlay-manager.js`.
4. Add browser/simulator coverage for the overlay and category transition.

Category matching ignores case, accents, and repeated whitespace. Unregistered
categories load General. The manager keeps an overlay loaded for consecutive
questions in the same registered category.
