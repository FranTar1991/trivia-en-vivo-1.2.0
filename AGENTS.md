# AGENTS.md --- TikTok Trivia LIVE

## Project purpose

This is a Node.js trivia game intended to run alongside a TikTok LIVE.
Viewers answer multiple-choice questions in the LIVE chat. The game
displays the current question, a countdown, four answer choices,
response statistics, and a leaderboard.

## Project vision

This project is a TikTok LIVE trivia game that will eventually support
multiple independent content creators.

The long-term goal is for creators to use the application simultaneously,
each with their own game session and state, questions and rounds, player
rankings and scores, timers and controls, TikTok LIVE connection, and
public game overlay.

## Development strategy

Development proceeds in three stages:

1. **Architecture:** Refactor the existing application into clearly
   separated, maintainable modules. Prepare foundations for independent
   game sessions without implementing multi-creator functionality.
2. **Game refinement:** Improve gameplay, scoring, presentation,
   reliability, and user experience while keeping the existing
   single-creator game fully functional.
3. **Multi-creator implementation:** After the game is stable and
   approved, implement independent creator sessions and prepare for
   cloud deployment.

Do not implement future features prematurely or add unnecessary
complexity. Preserve existing game behavior and Socket.IO contracts
unless explicitly requested. Keep future multi-creator requirements in
mind in architectural decisions. Work incrementally and complete and
validate each phase before moving to the next.

Treat this file as persistent project context. Read it before changing
code, and update it when an important architectural decision or behavior
changes.

## Working rules

1.  **Inspect before editing.** Read the actual files in the opened
    project. Do not assume an uploaded snapshot or an earlier chat
    snippet is the latest version.
2.  **Make focused changes.** Preserve existing behavior and visual
    design unless the user explicitly asks for a redesign or behavior
    change.
3.  **Explain cross-file effects.** Before changing answer formats,
    timing, question parsing, scoring, or event payloads, trace the
    relevant frontend/server flow.
4.  **Do not silently rewrite the question bank.** Preserve the
    established `preguntas.txt` structure unless explicitly asked to
    change it.
5.  **Do not invent completed work.** Run available checks and report
    exactly what was tested and what remains unverified.
6.  **Keep the user informed in plain language.** Give exact file names
    and search strings/locations, and explain whether a server restart
    or browser refresh is needed.
7.  **Keep TikTok integration changes within the requested scope.** Do
    not alter connection behavior, authentication, or TikTok event
    handling as an incidental part of a visual/gameplay change. Only
    work on those areas when explicitly requested.

## Main files and responsibilities

-   `server.js`
    -   Node.js server using Express, HTTP, and Socket.IO.
    -   Serves static frontend files from the `public` directory.
    -   Composes `GameEngine` and `SocketManager`; owns TikTok integration.
-   `src/realtime/SocketManager.js`
    -   Registers Socket.IO connections and browser controls, forwards
        game state, and preserves the existing simulator commands. TikTok
        connection operations are injected from `server.js`.
-   `src/game/GameEngine.js`
    -   Owns one game's question progression, state, timers, responses,
        pause/resume, reveal, and round transitions. `stop()` clears its
        active timer for process shutdown. It emits through an injected
        callback and does not depend on Socket.IO.
-   `server.js` operational behavior
    -   Exposes `GET /health` while preserving the existing `GET /estado`
        response. Starts the game once after listening, reports startup
        and listen errors, and handles `SIGINT`/`SIGTERM` by stopping the
        game timer and closing TikTok, Socket.IO, and HTTP resources.
-   `src/config/index.js`
    -   Owns environment-variable reads and application defaults, plus
        the root `preguntas.txt` path. Keep existing variable names and
        defaults compatible with local startup.
-   `src/questions/QuestionRepository.js`
    -   Reads and parses the numeric question-bank format and groups
        valid questions by round. Preserve parser behavior and warnings.
-   `src/scoring/ScoringService.js`
    -   Calculates the existing correct-answer score from remaining
        time. Incorrect answers receive zero points.
-   `src/ranking/RankingService.js`
    -   Owns one instance's player map, score updates, sorted top list,
        and clear operation. Keep ranking instances independent.
-   `public/index.html` (or the actual HTML entry file in the project)
    -   Browser game display and client-side behavior.
    -   Shows the title, instructions, question, countdown, four answer
        cards, response counts, facts, and leaderboard.
    -   Receives game state/events from the server through Socket.IO.
-   `preguntas.txt`
    -   Question bank read by `QuestionRepository`.
    -   Keep the parser-compatible format described below.
-   Other project files
    -   Inspect `package.json`, startup scripts, CSS/assets, and any
        control/simulator HTML before making assumptions about
        dependencies or startup commands.

## Question-bank format

The established format is plain text, with blank lines separating
question blocks. A typical block is:

``` text
ronda: 1
pregunta: ¿Cuál es la pregunta?
1: Primera respuesta
2: Segunda respuesta
3: Tercera respuesta
4: Cuarta respuesta
correcta: 2
dato: Explicación breve que se muestra después de revelar la respuesta.
```

Important details: - `ronda` groups questions into rounds. - `pregunta`
is the question text. - Options are keyed as `1`, `2`, `3`, and `4`.
- `correcta` stores the correct option number. - `dato` is
the explanatory fact shown after the answer is revealed. - Each question
must have all four options and a valid correct answer. - Preserve
Spanish wording and accents where present. - Do not add new fields such
as `categoria:` unless the parser is deliberately updated and the user
approves the format change. - Avoid repeating questions from earlier
sessions. Before creating a new bank, compare against the existing bank
and any available project question-history file. If no complete history
exists, say that duplicate-free status cannot be guaranteed.

## Answer input and internal keys

The intended viewer experience discussed in the project is to show
numbered choices (`1)`, `2)`, `3)`, `4)`) and let viewers submit `1`,
`2`, `3`, or `4` in chat.

Numbers are the only answer identifiers throughout the project. The
HTML labels choices `1)` through `4)`, the chat parser accepts those
numbers, the simulator generates those numbers, and the server uses
them directly for scoring, counts, and reveal events. `preguntas.txt`
uses `1:` through `4:` and a numeric `correcta:` value. Do not reintroduce
letter keys or translation layers.

## Timing and game flow

-   The server controls the question duration and publishes the duration
    with each question.
-   The supplied server snapshots show `SEGUNDOS` configured from the
    environment with a default of either 15 or 20 seconds. The snapshots
    conflict; inspect the current `server.js` to establish the active
    value.
-   The question timer is started and managed server-side. The frontend
    countdown reflects server timing data; changing only the HTML
    countdown display is not sufficient to change the actual question
    duration.
-   Restart the Node server after changing server-side configuration or
    logic.
-   Refresh/reload the browser or OBS browser source after changing
    frontend HTML/CSS/JS.

## Architecture and behavior to preserve

-   Server emits question/game state to the browser over Socket.IO.
-   Server validates one answer per participant per question (verify
    current implementation before modifying).
-   Correct answers earn points; the supplied code calculates points
    using remaining time, so preserve that behavior unless asked to
    change scoring.
-   The server maintains a leaderboard and publishes reveal results.
-   The game supports pause/resume and round transitions.
-   The HTML uses a vertical 9:16-oriented layout, dark purple
    background, gold accents, and high-contrast answer cards. Preserve
    responsive sizing and legibility when editing the layout.
-   The HTML uses numeric answer keys `1`--`4` for both labels and
    answer data. Keep the four distinct high contrast colors mapped to
    those numeric keys.

## Safe change workflow

1.  List and inspect the actual project files, including `server.js`,
    the HTML entry point, `preguntas.txt`, `package.json`, and any
    simulator/control files.
2.  Identify the active version and search for all references to the
    behavior being changed.
3.  Make the smallest coherent change across all affected files.
4.  Check syntax where practical (for example,
    `node --check server.js`).
5.  Run the app in simulator/test mode if available and verify:
    -   question loads;
    -   all four options display correctly;
    -   answer input is accepted and mapped correctly;
    -   correct answer/reveal and scoring work;
    -   timer and pause/resume work;
    -   leaderboard updates.
6.  Run the focused question parser tests with
    `node --test tests/question_repository.test.js` when question loading
    or parsing changes.
7.  Run scoring/ranking tests with
    `node --test tests/scoring_ranking.test.js` when those services
    change.
8.  Run the simulator regression check with
    `node --test tests/simulator.test.js` when changes touch game flow or
    voting.
9.  Report the exact files changed, tests run, and any limitations.

The current simulator regression baseline and remaining manual checks
are documented in `BASELINE.md`.

## Current known follow-up checks

-   Numeric-only answer handling has been migrated across the active
    HTML, server, simulator, and question bank. The numeric bank format
    above is now required.
-   Verify the active default question duration (15 vs. 20 seconds); the
    supplied snapshots disagree.
-   Confirm the exact startup command and static-file directory from the
    current `package.json` and project structure.
-   Establish a durable question-history file if the user wants reliable
    duplicate prevention across future question batches.

## Project documentation maintenance

When a feature is added or changed, update this file with: - what
changed and why; - files affected; - any new configuration or
commands; - tests performed; - known limitations or unresolved issues.

Do not store credentials, access tokens, private keys, or other secrets
in this file.

## Change log

- 2026-11-27: Migrated answer identifiers from letters to numbers across
  `preguntas.txt`, `server.js`, and `public/index.html`. The question
  parser, chat votes, simulator, answer counts, and reveal payloads now
  use `1`--`4` directly. No new dependencies or commands were added.
  Checks performed: `node --check server.js`; validated all 250 question
  blocks have four numeric options and a numeric correct answer; searched
  active project files for remaining letter-key formats. Full live UI
  and TikTok chat behavior were not exercised.
- 2026-11-27: Added a built-in `node:test` Socket.IO simulator regression
  covering startup, numeric options, test mode, question pause/resume,
  simulated vote counts, reveal correctness, and ranking score bounds.
  `BASELINE.md` records observed behavior and manual scenarios still
  needed. No application behavior or runtime dependency changed.
- 2026-11-27: Extracted the existing environment settings, defaults, and
  question-file path into `src/config/index.js`; `server.js` now consumes
  those values. The default question duration remains 20 seconds and
  `SEGUNDOS` continues to override it for all questions. The simulator
  regression and syntax checks passed; no runtime dependency changed.
- 2026-11-27: Extracted question loading into
  `src/questions/QuestionRepository.js`. It preserves the active numeric
  `1`--`4` format, grouping/order, parser warnings, missing-file errors,
  and reload-on-advance behavior. Added focused parser tests and a full
  question-bank comparison against the previous parser; repository and
  simulator tests passed. No game logic or question data changed.
- 2026-11-27: Extracted score calculation and per-instance leaderboard
  state into `ScoringService` and `RankingService`. Preserved the
  100-point base, remaining-time bonus and rounding, top-20 order,
  player updates, and round-reset behavior. Added focused service tests;
  no dependencies or game rules changed.
- 2026-11-27: Extracted game state and progression into an independently
  instantiable `GameEngine`. The server now forwards its events through
  an injected callback while retaining TikTok integration and simulator
  controls. No frontend, question data, dependencies, or game rules were
  intentionally changed. Manual regression is pending user review.
- 2026-11-27: Moved Socket.IO connection registration, browser control
  routing, initial state delivery, and simulator controls into
  `src/realtime/SocketManager.js`. TikTok operations remain in
  `server.js` and are passed as callbacks. Existing event names and
  payloads are retained; manual simulator regression is pending.
- 2026-11-27: Added `/health` and guarded `SIGINT`/`SIGTERM` shutdown.
  Shutdown stops the GameEngine timer and closes TikTok, Socket.IO, and
  HTTP resources; startup/listen failures are reported with a nonzero
  exit status. `/estado` and normal gameplay contracts are preserved.
  No dependency or deployment setup was added.
