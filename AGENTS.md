# AGENTS.md --- TikTok Trivia LIVE

## Project purpose

This is a Node.js trivia game intended to run alongside a TikTok LIVE.
Viewers answer multiple-choice questions in the LIVE chat. The game
displays the current question, a countdown, four answer choices,
response statistics, and a leaderboard.

The complete game experience is designed primarily for phones in
portrait orientation (9:16). Keep controls, podiums, champion screens,
names, and question content readable and within narrow vertical screens;
check phone-sized portrait layouts when changing the player display.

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
        game state, and preserves the existing simulator commands,
        including manual numeric votes for two stable test players and
        automatic/manual next-set controls, champion-screen completion,
        and the confirmed full-game reset action. TikTok connection
        operations are injected from `server.js`.
-   `src/game/GameEngine.js`
    -   Owns one game's question progression, state, timers, responses,
        pause/resume, reveal, round transitions, set championships, and
        next-set progression. It owns the live game title and question
        duration settings, broadcasts changes to clients, and resets the
        active question timer when its duration changes. It waits for the
        client champion ceremony before proceeding and can reset all game
        state to Set 1. `stop()` clears its active timer for process
        shutdown. It emits through an injected callback and does not depend
        on Socket.IO.
-   `server.js` operational behavior
    -   Exposes `GET /health` while preserving the existing `GET /estado`
        response. Starts the game once after listening, reports startup
        and listen errors, and handles `SIGINT`/`SIGTERM` by stopping the
        game timer and closing TikTok, Socket.IO, and HTTP resources.
-   `src/config/index.js`
    -   Owns environment-variable reads and application defaults, plus
        the default game title, allowed runtime question durations, fixed
        3-second answer grace, and root `preguntas.txt` path. Keep existing
        variable names and defaults compatible with local startup.
-   `src/questions/QuestionRepository.js`
    -   Reads and parses numbered question banks (`preguntas.txt`,
        `preguntas2.txt`, etc.) and groups valid questions by round.
        Preserve parser behavior, question data, and warnings.
-   `src/scoring/ScoringService.js`
    -   Calculates the existing correct-answer score from remaining
        time. Incorrect answers receive zero points.
-   `src/ranking/RankingService.js`
    -   Owns one instance's player map, score updates, sorted top list,
        optional avatar URLs, and clear operation. Keep ranking
        instances independent.
-   `public/index.html`
    -   Fullscreen player-display host. It owns the single Socket.IO
        connection and contains the iframe used to display the active overlay.
-   `public/overlay-manager.js`
    -   Owns the category-to-overlay registry, iframe loading and switching,
        same-origin/session-checked `postMessage` communication, initial state
        snapshots, and the supported champion-ceremony control message. Unknown
        or failed category overlays fall back to General.
-   `public/overlays/general.html` and `public/overlays/general.js`
    -   The General player presentation and its `window.TriviaOverlay` API.
        Preserve the existing 9:16 design, SVG artwork, animations, sounds,
        title, countdown display, answers, ranking, podium, and champion screen.
        The overlay receives snapshots and updates from the host; it does not
        connect to Socket.IO or control game timing/scoring.
-   `public/overlays/history.html`
    -   The History (`Historia`) player presentation based on the supplied
        `trivia-history.html` reference (warm sepia/bronze stage, Parthenon &
        Roman arches backdrop with historical dates, Cinzel Decorative dynamic
        title flanked by classical column and scroll, Roman numeral `I`–`IV`
        answer watermarks, and inline `Ω` trophy). Reuses `./general.js` for the
        `window.TriviaOverlay` API and `postMessage` handshake without sample
        question or player data.
-   `public/overlays/mathematics.html`
    -   The Mathematics (`Matemáticas` / `Math` / `Physics` / `Física` /
        `Matemáticas y física`) player presentation based on the supplied
        `math_physics.html` reference (slate chalkboard stage, wooden outer
        frame, Caveat chalk formulas, dynamic title flanked by protractor and
        pendulum, π answer watermarks, and
        `public/assets/mathematics-trophy-pedestal.svg`). Reuses `./general.js`
        for the `window.TriviaOverlay` API and `postMessage` handshake without
        sample question or player data.
-   `public/overlays/football.html`
    -   The Football (`Fútbol` / `Futbol` / `Soccer`) player presentation
        adapted from the latest supplied `trivia-futbol.html` design (green
        stadium stage, pitch lines, club crests, football ornaments, and
        crowd/stadium artwork). Reuses `./general.js` for the shared
        `window.TriviaOverlay` API and `postMessage` handshake; live question
        and player data are supplied by game state.
-   `public/overlays/science-technology.html`
    -   The Science and technology (`Ciencia y tecnología`) player presentation
        based on the supplied `ciencia_tech.html` reference (deep-space blue
        grid stage, cyan floodlights, PCB traces, rocket, DNA helix, neural
        network, satellite, microscope, ringed planet, atom/chip title
        ornaments, molecular hexagon answer watermarks, and
        `public/assets/science-trophy-pedestal.svg`). Reuses `./general.js`
        for the `window.TriviaOverlay` API and `postMessage` handshake without
        sample question or player data.
-   `public/overlays/english.html`
    -   The English (`Inglés`) player presentation based on the supplied
        `trivia-english.html` reference (navy/crimson/gold Union Jack backdrop,
        Big Ben, teacup, Playfair Display title flanked by book and `Hi!`
        speech bubble, `Aa` answer watermarks, and inline `Aa` trophy). Reuses
        `./general.js` for the `window.TriviaOverlay` API and `postMessage`
        handshake without sample question or player data.
-   `public/overlays/wildlife.html`
    -   The Wildlife (`Vida salvaje` / `Vida silvestre` / `Fauna`) presentation
        adapted from `trivia-wildlife.html` (green forest/savanna stage, paw
        and leaf ornaments, animal-track answer watermarks, and gold wildlife
        trophy). Reuses `./general.js` for the shared API and validated
        `postMessage` handshake; reference sample questions and players are
        not used.
-   `public/overlays/countries-capitals.html`
    -   The Countries and capitals (`Países y capitales`) player presentation
        based on the supplied `trivia-countries-capitals.html` reference (deep
        ocean-blue stage with world globe and flagged capital pins, Cinzel
        dynamic title flanked by flag and pin ornaments, star answer watermarks,
        and inline star trophy). Reuses `./general.js` for the `window.TriviaOverlay`
        API and `postMessage` handshake without sample question or player data.
-   `public/overlays/human-body.html`
    -   The Human body (`Cuerpo humano` / `Cuerpo`) presentation adapted from
        `trivia-human-body.html`, reusing `./general.js` and the common
        session-validated overlay protocol.
-   `public/overlays/README.md` and `public/overlays/templates/overlay-template.html`
    -   Document the overlay API/state message contract and provide a scaffold
        for future supplied designs. `General`, `History` (`Historia`),
        `Mathematics` (`Matemáticas` / `Physics`), `Football` (`Fútbol` /
        `Soccer`), `Science and technology` (`Ciencia y tecnología`),
        `English` (`Inglés`), `Wildlife` (`Vida salvaje` / `Vida silvestre` /
        `Fauna`), and Human body (`Cuerpo humano` / `Cuerpo`) are registered.
-   The General presentation (`public/overlays/general.html`)
    -   Shows the title, instructions, question, countdown, four answer
        cards, response counts, facts, a live leaderboard with equal-size
        circular avatars, top-three colored avatar rings, stacked names
        and points, and right-aligned rank movement indicators. It also
        shows round podiums with gold/silver/
        bronze player avatars, and the Spanish set champion celebration
        with portrait fallback and co-champions displayed side by side.
        Long podium and champion names are truncated with an ellipsis.
    -   The overlay uses local SVG artwork extracted from the supplied
        Gemini broadcast reference for the trophy pedestal, laurel
        branches, crown, question frame, and ranking ornaments, plus CSS
        treatments based on that reference for the stage and panels.
        Keep decorative art text-free, retain the continuously rising
        gold particles behind the interface, and preserve the independent
        configurable game title followed by the overlay's localized category
        name. Keep each theme's title base font size aligned with General. Let
        the full title wrap to at most two lines and shrink its font only as
        needed; do not truncate it. Preserve the 9:16 layout.
    -   Follow the supplied Gemini broadcast reference: live/counter
        pills, crown-topped metallic title with its category name, magenta instruction strip,
        question and answer column with a trophy pedestal, and a separate
        live ranking panel. Keep the title as plain configurable text.
    -   The manager registers General, History (`public/overlays/history.html`),
        Mathematics (`public/overlays/mathematics.html`), Football
        (`public/overlays/football.html`), Science and technology
        (`public/overlays/science-technology.html`), English
        (`public/overlays/english.html`), Wildlife
        (`public/overlays/wildlife.html`), Human body
        (`public/overlays/human-body.html`), and Countries and capitals
        (`public/overlays/countries-capitals.html`); unregistered question categories
        still display through General. Keep category metadata in question data
        and register additional HTML templates only after their design is
        supplied and reviewed. `historia.html`, `trivia-history.html`,
        `math_physics.html`, `futbol.html`, `trivia-futbol.html`,
        `ciencia_tech.html`, `trivia-english.html`, and
        `trivia-wildlife.html` were adapted without copying sample question
        or player data.
    -   The countdown circle overlaps the question panel slightly; keep
        enough bottom padding in every overlay and the template to keep
        question text clear. Start at the normal font size and shrink only
        when the measured text does not fit. Show the explanation fact in a
        floating, high-contrast banner beside the answers, above the lower
        live-chat area. Style the pause screen as a full-screen invitation to
        join, using the approved short challenge text. Keep its existing
        elapsed-time ring behavior. Answer cards use layered
        shading, panel corners stay rounded, and a small trophy extends
        above the live-ranking frame.
-   `public/control.html`
    -   Operator panel for simulator/game controls and TikTok connection.
        Includes the live game-title input (35 characters maximum) and
        question-duration selector (15, 20, 25, or 30 seconds).
-   `preguntas.txt`
    -   Question bank read by `QuestionRepository`.
    -   Keep the parser-compatible format described below.
-   `public/test-avatar.svg`
    -   Local sample portrait used by test player 1 in the simulator.
        Test player 2 intentionally has no avatar and a long name for
        fallback and layout checks.
-   `public/assets/`
    -   Locally stored SVG artwork from the supplied Gemini reference is
        used by the overlay. Keep decorative art text-free and do not
        reintroduce generated substitute PNG artwork for these elements.
-   Other project files
    -   Inspect `package.json`, startup scripts, CSS/assets, and any
        control/simulator HTML before making assumptions about
        dependencies or startup commands.

## Question-bank format

Question banks are plain text. Each file begins with one bank-level
`tema:` field, followed by a blank line and question blocks separated by
blank lines. Individual question blocks may also include a `tema:` line
to override the bank-level theme for that specific question. Allowed theme
values are `General`, `History` (`Historia`), `Geography` (`Geografía` /
`Geografia`), `Science and technology` (`Ciencia y tecnología`),
`World records` (`Récords mundiales`), `Famous people` (`Personajes famosos`),
`Countries and capitals` (`Países y capitales`), `Weird facts`
(`Datos curiosos`), `Mathematics` (`Matemáticas`), `Football`
(`Fútbol` / `Futbol` / `Soccer`), `English` (`Inglés` / `Ingles`), and
`Wildlife` (`Vida salvaje` / `Vida silvestre` / `Fauna`), and `Human body`
(`Cuerpo humano` / `Cuerpo`). Theme parsing is
always case-insensitive, accent-insensitive, and whitespace-normalized,
accepting both English and Spanish variations for every theme; if `tema:`
is omitted or unrecognized, the parser falls back to `General` (arbitrary
theme names are not automatically accepted). To add any future theme, add
its normalized English and Spanish keys mapped to its canonical value in
`TEMAS` in `src/questions/QuestionRepository.js` and add parser coverage
in `tests/question_repository.test.js`. The canonical theme is sent with
each question. Registered presentations are listed in
`public/overlay-manager.js`; future category designs should be separate HTML
files registered there, not added to the host page. A file using the
default theme begins like this:

``` text
tema: General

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
- A bank-level `tema` applies to every question in its file unless overridden by a `tema:` line inside an individual question block. - `correcta` stores the correct option number. - `dato` is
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
-   `SEGUNDOS` defaults to 20 seconds and remains an environment
    override. The control panel supports runtime durations of 15, 20, 25,
    or 30 seconds and updates the active question timer without a restart.
-   The question timer is started and managed server-side. The frontend
    countdown reflects server timing data; changing only the HTML
    countdown display is not sufficient to change the actual question
    duration.
-   Answers received up to 3 seconds after the published deadline are
    accepted while the displayed countdown remains at zero. The deadline is
    not extended; correct answers in this grace period receive the base score
    without a remaining-time bonus. The final response count and ranking
    include these answers before reveal.
-   Skipping an active question reveals its correct answer briefly, then
    advances to the next question without waiting for the question timer.
    A skipped final question still follows the normal round/set transition.
-   Next-set progression defaults to manual. After the set champion screen
    finishes, the operator must press “Iniciar siguiente set” unless
    automatic mode is selected. Files are resolved sequentially:
    `preguntas.txt`, `preguntas2.txt`, `preguntas3.txt`, and so on.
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
-   The HTML uses a phone-first vertical 9:16 layout, dark purple
    background, gold accents, and high-contrast answer cards. Preserve
    responsive sizing and legibility on portrait phone screens when
    editing any player-facing layout.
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
-   The current default question duration is 20 seconds; `SEGUNDOS` can
    override it at startup. The control panel can change runtime duration
    to 15, 20, 25, or 30 seconds without restarting the server.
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

## Future visual-theme structure

- Keep one independent HTML file per supplied visual theme. General is the
  default and fallback at `public/overlays/general.html`.
- Bind shared live values through named placeholders or stable element
  hooks for title, question, numeric answers, timer, avatars, and ranking.
- Every new theme HTML must comply with
  `public/overlays/templates/overlay-template.html` and the contract in
  `public/overlays/README.md`. It may change the visual arrangement, but must
  retain hooks for question/counter, timer/ring, answers, response counts,
  fact, notifications, leaderboard/avatars, pause, round podium, and set
  champion screens so all phases continue to work.
- Load `./general.js` for the shared runtime unless the theme provides a fully
  compatible `window.TriviaOverlay` implementation. Support `init`, `update`,
  the documented setter methods, `destroy`, and the session-validated
  ready/init/update message handshake. Theme documents must not connect to
  Socket.IO or own game timing, scoring, or progression.
- Keep the presentation legible in a 9:16 phone viewport and do not copy
  reference sample questions or player names into live templates.
- Keep Socket.IO in the host and game-state rendering in each presentation's
  `window.TriviaOverlay` implementation. The centralized manager sends the
  latest snapshot and event updates without copying game logic.
- Register the presentation in `public/overlay-manager.js` using the active
  question's canonical `tema`; preserve the parser and question format unless
  explicitly asked to extend them.
- Add a theme only after its HTML reference is supplied and reviewed. Do
  not invent replacement artwork or copy sample questions/player data.
- Register canonical and localized aliases in both the question repository
  and overlay manager; add parser and overlay category/contract tests.

## Change log

- 2026-11-27: Split the player display into a thin `public/index.html` host,
  a centralized `public/overlay-manager.js`, and the independent General
  presentation in `public/overlays/general.html` plus `general.js`. The host
  keeps the single Socket.IO connection; overlays use the documented
  `window.TriviaOverlay` API and a validated same-origin, session-token
  handshake. The manager sends current snapshots, switches only on registered
  category changes, and falls back to General. Added a reusable overlay
  scaffold and manager/state tests. Added paused remaining time to the initial
  state payload for accurate display-only countdown restoration. Game timing,
  scoring, TikTok integration, and existing visual artwork are unchanged.
  Checks: full test suite 40/40, changed JavaScript syntax checks,
  `git diff --check`, and local browser/simulator checks for active question,
  vote/reveal, and championship-state restoration. Only General is registered,
  so no separate category HTML page was available for visual testing.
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
- 2026-11-27: Added numbered question-bank path selection and per-set
  round-victory tracking. Round points still reset between rounds;
  championship victories persist through a set. The final round keeps
  its existing podium, then enters a completed-set state with tied
  champions supported instead of wrapping to round one. Added focused
  repository and GameEngine coverage. The next-set controls and
  celebration screen were added in later approved phases.
- 2026-11-27: Replaced the root question bank at the user's request with
  three small test sets, `preguntas.txt`, `preguntas2.txt`, and
  `preguntas3.txt`. Each has two rounds with one question per round and
  numeric options. These are test banks rather than the previous full
  question collection.
- 2026-11-27: Added operator-panel dropdowns for two stable test players
  and numeric answer options 1–4. Votes use the existing `ctl` event and
  normal game answer handling, allowing test players' round results to
  carry across the set. Added focused SocketManager coverage.
- 2026-11-27: Added runtime automatic/manual next-set selection to the
  control panel. Automatic mode starts only the next numbered bank;
  manual mode waits for `Start Next Set`. Missing or invalid next banks
  display an operator message without retry loops, and old set results
  remain until a valid next bank starts. Progression waits for the set
  celebration to finish.
- 2026-11-27: Added the set champion celebration overlay after the final
  round podium, with Spanish copy, co-champions shown together, a tilted
  crown, optional profile portraits, fallback avatar, and gold confetti.
  Long podium and champion names are truncated with an ellipsis. TikTok
  connection behavior is unchanged; its existing user payload's picture
  URL is carried as optional player data. The full game is phone-first in
  portrait orientation. Simulator, source syntax, and narrow-viewport
  visual checks passed.

- 2026-11-27: Added a confirmed control-panel action to clear the current
  run and restart the first question of Set 1. It resets points, responses,
  round/set champion records, and next-set mode to manual; TikTok connection
  remains available. Added focused engine and control-routing tests.
- 2026-11-27: Added live game-title and question-duration controls. The
  title defaults to “¿Qué tanto sabes de ” and is limited to 35
  characters. Runtime durations are 15, 20, 25, and 30 seconds; changing
  an active question resets its countdown. Settings synchronize through
  the engine to the player overlay and simulator without restarting.
  Focused setting tests and the simulator integration check passed.
- 2026-11-27: Added TikTok profile avatars to each round podium, using the
  champion screen's shared image loading and fallback behavior. First,
  second, and third place use slightly different avatar sizes and gold,
  silver, and bronze rings. The podium structure and animations remain.
- 2026-11-27: Updated the live leaderboard to show every listed player's
  equal-size circular avatar with fallback, gold/silver/bronze avatar
  rings for the top three, and no visible rank numbers. Names and points
  are stacked between the avatar and a right-aligned movement arrow.
  Arrows remain keyed to stable player IDs; existing rows are reused when
  rankings update so unchanged positions do not reset their indicator or
  reload the same avatar.
- 2026-11-27: Replaced previously generated decorative PNGs with artwork
  taken from the supplied Gemini HTML reference. Local SVGs provide the
  crown, laurels, trophy pedestal, and question/ranking ornaments; stage
  and rounded metallic panel treatments use reference-derived CSS. The
  gold particle canvas, dynamic title/data, and portrait-first layout
  remain. The timer ring's visual circumference matches its new SVG;
  countdown timing is unchanged.
- 2026-11-27: Enlarged the countdown display and moved it partly over the
  question frame without changing timer logic. Added dimensional shading
  to answer cards, rounded the question/ranking panel edges, and placed a
  small trophy above the live-ranking heading. Simulator regression passed.
- 2026-11-27: Refined the live overlay to follow the supplied Gemini
  broadcast reference while keeping current Socket.IO state/rendering.
  The title banner now displays arbitrary configured title text without
  adding question punctuation; the trophy sits below the left-column
  answers, and the question card, enlarged timer, answer bars, cosmic
  background, and ranking column follow the reference composition. The
  existing 20-second default/configurable duration, live avatars, and gold
  rising-particle animation remain in use.
- 2026-11-27: Fixed the copied ranking SVG ornaments so each file is
  standalone and has valid XML plus its own metallic gradient definitions.
  Repositioned the title laurels toward the banner edges and reduced the
  ranking laurels to fit beside the heading; raised the ranking trophy
  above the frame. No game logic changed.
- 2026-11-27: Added a History visual theme based on the supplied
  `historia.html`: warm sepia architecture, a Cinzel-style dynamic title,
  classical column/hourglass ornaments, bronze panels, question-mark
  watermarks, and a chalice podium. Theme assets are local SVGs; sample questions
  and player data from the reference were not copied. Gameplay, question
  data, and other themes remain unchanged. The question repository tests
  passed (13/13), simulator regression passed (1/1), inline JavaScript and
  History SVG syntax checks passed, and `git diff --check` passed. The
  simulator test required local loopback access; no live History question
  was loaded for a manual visual check.
- 2026-11-27: Corrected a later legacy question-panel selector that was
  overriding the History bronze treatment with the former burgundy palette.
  The active History question panel now keeps its sepia/bronze styling.
  Inline JavaScript parsing and `git diff --check` passed. The current
  `preguntas2.txt` still labels a non-history sample question as `Historia`;
  question data was left untouched.
- 2026-11-27: Brought the History overlay closer to the supplied HTML by
  matching its narrower centered title banner and flanking ornaments,
  removing the invented question-card illustration in favor of the
  reference's question-mark watermarks, and clearing Geography question
  artwork when History is active. The History question bank tag and visual
  theme remain separate from question text; no question data changed.
  Inline JavaScript parsing, History SVG checks, and `git diff --check`
  passed. The current live browser screen is the champion screen, so it
  does not provide a manual check of an active History question.
- 2026-11-27: At the user's request, rolled back the dedicated History
  CSS and SVG implementation while retaining History as a supported
  question category and keeping the supplied `historia.html` as its
  design reference. The agreed direction is one HTML presentation per
  supplied theme, with shared placeholders and a shared client runtime;
  the current overlay remains the General fallback. No question data or
  game behavior was changed as part of this rollback.
- 2026-11-27: Added bank-level `tema:` metadata for the eight supported
  trivia categories. `QuestionRepository` attaches the canonical theme
  to each parsed question; GameEngine includes it in the existing
  question payload. The main question panel shows a Spanish theme badge
  and category-specific tint while other screens and game rules remain
  unchanged. Current available banks are marked `General`. All 11
  question repository tests and the simulator regression passed; syntax
  checks for both changed server modules passed.
- 2026-11-27: Documented how to add future question themes: extend the
  repository's canonical theme map, the overlay badge/palette mapping, and
  focused parser coverage. Unknown values continue to fall back to
  `General` until explicitly supported.
- 2026-11-27: Added `Mathematics` as a supported question-bank theme, with
  its Spanish `MATEMÁTICAS` badge and a distinct question-panel tint.
  Added it to the parser theme coverage and this supported-theme list.
  All 11 question repository tests, syntax checks, and `git diff --check`
  passed.
- 2026-11-27: Updated question skip behavior to reveal the answer for
  1.5 seconds before advancing, instead of using the normal full reveal
  pause. The numbered bank loader resolves `preguntas2.txt`; the active
  workflow remains manual by default and requires the operator to start
  the next set after the champion screen unless automatic mode is enabled.
  Question repository (13 tests), set progression (6 tests), and simulator
  regression passed. Syntax checks and `git diff --check` passed.
- 2026-11-27: Added the History visual theme from the supplied
  `historia.html` reference using local SVG ornaments and backdrop. The
  live title, question, options, timer, avatars, and leaderboard remain
  dynamic; game mechanics and question-bank contents are unchanged.
- 2026-11-27: Adapted the `Geography` visual theme from `geography.html`
  on branch `geography-theme`. Added standalone SVG assets in
  `public/assets/` (`geography-mountains-backdrop.svg`,
  `geography-question-art.svg`, `geography-trophy-pedestal.svg`), wired
  `public/index.html` to apply the brown mountain stage backdrop, warm
  volumetric rays/floor glow, question-card mountain/compass art, and
  golden mountain massif pedestal whenever `tema` is `Geography` (and
  revert for other themes), and updated `QuestionRepository.js` so
  `tema:` also works inside individual question blocks to override the
  bank-level theme per question.
- 2026-11-27: Removed Geography, History, Football, and other category
  presentation styling from `public/index.html`. The active player overlay
  now always shows the General design, while category metadata and all SVG
  assets remain available for future separate overlays. No game behavior or
  question parsing changed. `git diff --check` passed.
- 2026-11-27: Updated `QuestionRepository.js` (`normalizarTema` and
  `TEMAS`) and `AGENTS.md` so all themes—current and future—support
  case-insensitive, accent-insensitive, whitespace-normalized matching for
  both English and Spanish equivalents (e.g., `Geografía`/`Geografia`/
  `GEOGRAPHY`, `Historia`, `Matemáticas`), and documented per-question
  `tema:` overrides across all themes. `tests/question_repository.test.js`
  (13/13) and `git diff --check` passed.
- 2026-11-27: Created contract-compliant `public/overlays/history.html` and
  `public/assets/history-trophy-pedestal.svg` from the supplied
  `historia.html` design reference, reusing `public/overlays/general.js` for
  the `window.TriviaOverlay` API, `postMessage` handshake, server-driven timer,
  and all game phases without sample question or player data. Registered
  `History` / `Historia` in `DEFAULT_OVERLAYS` in `public/overlay-manager.js`
  and added tests in `tests/overlay_manager.test.js`.
- 2026-11-27: Created contract-compliant `public/overlays/mathematics.html` and
  `public/assets/mathematics-trophy-pedestal.svg` from the supplied
  `math_physics.html` design reference, reusing `public/overlays/general.js`
  for the `window.TriviaOverlay` API, `postMessage` handshake, server-driven
  timer, and all game phases without sample question or player data.
  Registered `Mathematics` / `Matemáticas` / `Physics` / `Física` /
  `Matemáticas y física` in `QuestionRepository.js` and `DEFAULT_OVERLAYS`
  in `public/overlay-manager.js`, and added coverage in
  `tests/overlay_manager.test.js` and `tests/question_repository.test.js`.
- 2026-11-27: Added English, Science and technology, and Wildlife
  presentations as independent HTML documents using the shared General
  runtime. Registered their question categories and localized aliases, with
  parser and overlay contract coverage. Wildlife is adapted from
  `trivia-wildlife.html`; its sample questions and player names are not used.
  Checks: full test suite 43/43, JavaScript syntax checks, `git diff --check`,
  and a narrow portrait browser rendering check. Live state injection remains
  covered by the overlay-manager tests.
- 2026-11-27: Added Human body (`Cuerpo humano`) presentation from the supplied
  `trivia-human-body.html` reference (deep-purple/pink stage, heartbeat ECG
  line, DNA helix and heart ornaments, `♥` answer watermarks, heart trophy
  pedestal with ECG, floating biometric dust particles, and `72 BPM` / `O₂ 98%`
  background labels). Registered `Human body`, `Cuerpo humano`, and `Cuerpo` in
  `QuestionRepository.js` and `DEFAULT_OVERLAYS` in `public/overlay-manager.js`,
  and added coverage in `tests/overlay_manager.test.js`.
- 2026-11-27: Added Countries and capitals (`Países y capitales`) presentation
  from the supplied `trivia-countries-capitals.html` reference and registered
  it in `DEFAULT_OVERLAYS` in `public/overlay-manager.js` with contract and
  category-resolution coverage in `tests/overlay_manager.test.js`.
- 2026-11-27: Fixed question-exit sound/animation when switching between
  category overlays by sending `pregunta_salida` to the active overlay and
  waiting `650 ms` before loading the next category overlay.
- 2026-11-27: Updated `public/overlays/history.html` from the supplied
  `trivia-history.html` reference (Parthenon & Roman arches backdrop, Cinzel
  Decorative title with column/scroll ornaments, Roman numeral `I`–`IV` answer
  watermarks, and inline `Ω` trophy) while keeping the existing `History` /
  `Historia` registration and `./general.js` runtime.
- 2026-11-27: Replaced the root bank with one round containing one question
  for each of the 13 supported categories and removed the old Set 2 bank.
  The new bank was compared against the available existing question banks;
  exact repeated question text was not found. The available project files do
  not provide a complete history for older sessions, so uniqueness beyond
  those banks cannot be guaranteed. Parser coverage now checks the bank and
  that the next set is absent.
- 2026-11-27: Replaced `public/overlays/football.html` with the supplied
  `trivia-futbol.html` presentation while retaining the shared `general.js`
  runtime, phase hooks, and host/iframe message protocol. Focused overlay and
  simulator tests, inline-script syntax, and diff checks passed.
- 2026-11-28: Added a standby iframe for category transitions. The outgoing
  overlay remains visible while the incoming page loads and initializes, then
  the host swaps visibility after the validated overlay handshake. Socket.IO
  remains owned by the host and timing/state contracts are unchanged. Updated
  `public/index.html`, `public/overlay-manager.js`,
  `public/overlays/README.md`, and `tests/overlay_manager.test.js`. Focused
  overlay-manager tests, JavaScript syntax, and `git diff --check` passed.
- 2026-11-28: Polished category swaps with a 380 ms crossfade and subtle scale
  transition, while keeping the previous overlay visible through the fade-out.
  Added reduced-motion handling in `public/index.html`; game and overlay
  messaging behavior is unchanged.
- 2026-11-28: Fixed transition selectors for both iframe positions so swaps
  animate on every category change, with a more visible fade/scale and delayed
  outgoing visibility. Renamed the ranking panel heading to `Ranking` in all
  registered overlays. Updated `tests/overlay_manager.test.js`; focused tests,
  syntax check, and diff check passed.
- 2026-11-28: Added each presentation's localized category name after the live
  configurable game title (for example, `¿Qué tanto sabes de Historia?`). The
  shared overlay runtime reads `data-category` from each
  presentation document and sizes the combined title to fit. Updated all nine
  overlay documents, `public/overlays/general.js`, overlay documentation, and
  contract coverage. Overlay-manager tests, runtime syntax, and diff checks
  passed.
- 2026-11-28: Reduced question text sizing and increased the question panel's
  bottom padding in all nine overlays to keep text clear of the overlapping
  countdown. The shared renderer now shrinks unusually long questions until
  they fit the available panel height. Updated overlay CSS and
  `public/overlays/general.js`; JavaScript syntax and diff checks passed.
- 2026-11-28: Changed the combined game title and category from truncated
  single-line text to natural wrapping, with the shared renderer measuring and
  shrinking the title only as needed to fit within two lines. Updated all nine
  overlay title styles and `public/overlays/general.js`.
- 2026-11-28: Restored the previous question font sizes after review and kept
  the added bottom padding in all nine question panels. The countdown remains
  clear of the question while the established text sizing is preserved.
- 2026-11-28: Added the shared question-panel bottom padding to the reusable
  template, aligned every category title base size with General, and updated
  question rendering to shrink text only when its measured height exceeds the
  padded panel. The font reduction proceeds in small steps from the normal
  size, stopping once the question fits. Updated the nine registered overlays,
  `public/overlays/templates/overlay-template.html`, and shared runtime/docs.
- 2026-11-28: Increased theme title readability after review by removing the
  `.78` title zoom, widening themed title banners to 80%, and moving the side
  ornaments outward to preserve spacing. The title fitter now keeps a 4.4
  font-size floor for ordinary configured titles while retaining two-line fit.
- 2026-11-28: Fixed the leaderboard renderer so it removes the empty-state
  prompt as soon as player rows are present. Updated `public/overlays/general.js`;
  the shared runtime applies to all registered themes.
- 2026-11-28: Moved the explanation fact from the flow below the answer stack
  to a floating banner on the right beside the answers and above the lower
  live-chat area. Added matching positioning to all nine presentations and the
  reusable overlay template; the existing reveal event and fact content remain
  unchanged.
- 2026-11-28: Changed the default game title to `¿Qué tanto sabes de ` in the
  server configuration and control panel. The shared title renderer attaches
  the localized category directly and closes the question (for example,
  `¿Qué tanto sabes de Fútbol?`). Updated the simulator's expected default and
  project documentation.
- 2026-11-28: Added a fixed 3-second answer grace after the question deadline.
  The published deadline and visible countdown remain unchanged; reveal waits
  until the grace closes, then includes late response counts and base points
  for correct late answers. Pause/resume and runtime duration changes preserve
  their existing control behavior.
- 2026-11-28: Reworked all registered pause screens into animated full-screen
  invitations with the approved text “¿TE CREES TAN INTELIGENTE?
  ¡DEMÚESTRALO!” Removed the previous public-chat status line, retained theme
  accents, and added the same pause screen to the reusable template with proper
  pause-state accessibility updates.
