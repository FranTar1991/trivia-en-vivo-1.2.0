# Trivia en Vivo — Current Architecture

Last updated: 2026-11-27
Scope: Current architecture and approved migration work.

## Project inventory

- `server.js`: Node.js entry point. Initializes Express, HTTP, and Socket.IO; composes `GameEngine` and `SocketManager`; owns TikTok integration and startup/shutdown. Environment values are imported from the config module.
- `src/config/index.js`: Owns environment-variable reads, defaults, the default game title, supported runtime question durations, and the root question-file path.
- `src/questions/QuestionRepository.js`: Reads and parses numbered question banks (`preguntas.txt`, `preguntas2.txt`, etc.), groups valid questions by round, and preserves the existing warning/error behavior.
- `src/scoring/ScoringService.js`: Calculates points for correct answers using the existing remaining-time formula.
- `src/ranking/RankingService.js`: Owns an instance-local player map, score updates, top-list retrieval, and clearing.
- `public/index.html`: Phone-first portrait broadcast overlay with embedded CSS/JavaScript. It follows the supplied live-pill, crown-topped title banner, magenta instruction strip, framed question/timer/answer column, trophy pedestal, and separate ranking panel composition. It preserves the looping upward gold particle canvas and renders questions, an enlarged countdown ring overlapping the question panel, dimensional answer cards, response counts, answer reveal, a live leaderboard with equal-size circular avatars, top-three avatar rings, stacked names/points, and rank movement indicators (without rank numbers), pause screen, round podiums with profile avatars and fallbacks, Spanish set champion ceremony, sound, confetti, and welcome notifications. The configured title is displayed as arbitrary text, independent of question/category content; the configurable timer remains server-driven.
- `public/assets/`: Local SVG artwork extracted from the supplied Gemini broadcast HTML plus theme-specific Geography and Football artwork. Decorative assets contain no text; the existing rising gold particle canvas remains active.
- `public/control.html`: Operator panel with embedded browser JavaScript for game/TikTok controls, manual test-player votes, automatic/manual next-set controls, and live game-title/question-duration settings.
- `preguntas.txt` and `preguntas2.txt`: Current numeric-format test banks. The root bank has two questions in one round, tagged Geography and General respectively; the second bank has two General rounds with one question each. `QuestionRepository` resolves Set 2 directly to root `preguntas2.txt`.
- `package.json` / `package-lock.json`: CommonJS package with `npm start` (`node server.js`); dependencies are Express 4, Socket.IO 4, and `tiktok-live-connector` (declared as `latest`).
- `iniciar.sh` and `INICIAR.command`: macOS startup helpers. The shell script checks for Node, runs `npm install` if `node_modules` is missing, opens the game and control panel in a browser, then runs `node server.js`.
- `LEEME.txt`: Spanish setup and usage notes, including local URLs, TikTok connection instructions, simulator controls, question editing, and environment examples.
- `AGENTS.md`: Project-specific collaboration, data format, and change workflow instructions.
- No extracted game engine, environment example, README.md, Docker, database, or cloud deployment configuration is present. Built-in `node:test` coverage includes simulator integration and question, scoring, and ranking tests.

At the initial Phase 1 inspection, the repository was on `main` and had the earlier numeric-answer `AGENTS.md` modification. Phase 2 preserved that documentation, established branch `architecture-refactor`, committed the architecture and baseline docs, and added the simulator regression test before application refactoring.

## Current architecture and responsibilities

The application is a single-process modularity level of zero: one CommonJS entry point creates the web server, reads questions, manages the game, handles Socket.IO, and integrates TikTok. The frontend pages are static files hosted by Express. There is one in-memory game session and no persistence across process restarts.

### Startup and configuration

`server.js` imports configuration from `src/config/index.js`, creates an Express app, wraps it in an HTTP server, attaches Socket.IO, serves `public/`, exposes `GET /health` and `GET /estado`, and begins listening. Once listening, it starts the game once and leaves TikTok disconnected until an operator connects from the control panel. Startup errors are logged, and listen errors (including an occupied port) set a failing process exit code.

Current configuration read from the environment by `src/config/index.js`:

| Variable | Current behavior |
| --- | --- |
| `PORT` | Listening port; defaults to `3000`. |
| `SEGUNDOS` | Question duration in seconds; defaults to `20`. |
| `PAUSA_FIN_RONDA` | Round intermission in milliseconds; defaults to `11000`. |
| `TIKTOK_USER` | Default TikTok username; defaults to `fran.tardencilla`; a panel request can select another username. |
| `SIN_TIKTOK` | When set to `1`, connection attempts report test mode and do not create a TikTok connection. |

`PAUSA_REVELAR` is currently a fixed 10,000 ms constant and the leaderboard limit is a fixed 20. The question file path is derived from the config module location and remains fixed to root `preguntas.txt`; it is not configurable. Local launch is `npm start` or `node server.js`; on macOS, `bash iniciar.sh` / `INICIAR.command` also opens browsers.

The control panel can change the game title during runtime (default “Quién es el más inteligente”, maximum 35 characters) and select a question duration of 15, 20, 25, or 30 seconds. The active question gets a fresh countdown when its duration changes. New questions use the selected duration. The startup `SEGUNDOS` setting remains supported; when it uses a value outside the selector choices, the control panel shows that current value until an allowed duration is selected.

### Game state, question loading, and rules

The `GameEngine` instance owns the active game's question rounds and indexes, phase, question deadline, timer handle, responses, pending pause action, latest reveal and podium, championship tally, completed-set result, game title, and runtime question duration. A runtime duration change resets the active question deadline and server timer; subsequent questions use the selected duration. The operator can reset the full game from the control panel; the engine reloads Set 1, clears rankings and championship state, returns next-set mode to manual, and starts the first question. TikTok connection/status remains in `server.js` and is not changed by a game reset. The application still runs one game per process, while each engine and ranking service instance owns independent game/ranking data.

`QuestionRepository.load(setNumber)` synchronously reads the root `preguntas.txt` for set 1 and `preguntasN.txt` for later sets, parses a bank-level `tema:` header block as well as optional per-question `tema:` overrides inside individual question blocks, and parses numeric options `1`–`4`, `ronda`, `pregunta`, `correcta`, and `dato`, ignoring incomplete question blocks with the existing warning. Supported theme values are `General`, `History`, `Geography`, `Science and technology`, `World records`, `Famous people`, `Countries and capitals`, `Weird facts`, `Mathematics`, and `Football`; missing or unknown values default to `General`. Each parsed question carries its canonical theme to the browser in the existing `pregunta` payload. The main question screen changes its category badge and applies the current category tint; Geography and Football also select their existing artwork. Podium, pause, and champion screens are unaffected. Rounds are returned in first-seen order, with questions kept in their original order within each round. The engine reloads the selected set on each question advance, so edits can be picked up later; there is no filesystem watcher. Missing-file errors propagate to the existing catch-and-retry behavior in `siguiente()`.

Future visual themes should use separate HTML templates based on user-supplied designs, with a shared client runtime binding placeholders for the live title, question, answers, timer, avatars, and ranking. The existing overlay remains the General fallback. The selected question's canonical `tema` determines which presentation template is loaded; game rules and Socket.IO contracts remain shared.

The game phases are represented by string values such as `espera`, `pregunta`, `revelar`, `fin_ronda`, `pausa`, and `set_completado`. The engine owns timing and progression through `setTimeout`: it presents a question, reveals after `SEGUNDOS`, advances after a fixed reveal interval, and transitions between rounds after `PAUSA_FIN_RONDA`. Skipping an active question emits the answer reveal and advances after 1.5 seconds; ordinary answers retain the configured reveal interval. Intermediate rounds reset the points leaderboard. The engine separately records one round victory for each player tied for the highest round score; championship counts persist through the set. After the final round's usual podium interval, the engine enters `set_completado`, emits `set_completado` with any co-champions, and preserves the final round results. The phone-first portrait player display uses the Spanish heading “¡Saluden al campeón!” (pluralized for co-champions), shows tied champions side by side, truncates long names with an ellipsis, and sends `set_celebracion_finalizada` after the ceremony. Then the engine follows the active automatic/manual mode. It does not wrap to the first round. If no valid questions load, it retries after five seconds. Pause/resume stores remaining question time or a pending transition, then schedules continuation.

`responder()` accepts one numeric chat response per participant for the active question. `ScoringService` preserves the existing formula for correct answers: 100 base points plus up to 100 speed points based on remaining time, rounded with `Math.round`; incorrect answers score zero. The response is stored and a throttled response count is emitted. Correct answers update the instance-local leaderboard during reveal. `RankingService` preserves participant ids, name updates, descending point order, and the top-20 limit. Ranking is cleared at round transitions; the top three appear in the round podium. TikTok participant identifiers are used as ranking keys, with generated identifiers for anonymous messages.

### HTTP, Socket.IO, and frontend contracts

HTTP serves `public/`. `GET /health` returns `{ "status": "ok" }` as a lightweight process liveness response. `GET /estado` remains the application status snapshot containing TikTok status/user, phase, pause state, current round, total rounds, and player count.

The current Socket.IO contract (names and payload shapes should be treated as compatibility requirements during refactoring):

| Direction | Event | Current payload / purpose |
| --- | --- | --- |
| Browser → server | `pausar`, `reanudar` | No payload; direct game controls. |
| Browser → server | `ctl` | `{ accion, ... }`; handles pause/resume/toggle, skip, random simulation, manual numeric votes for two stable test players, live title/duration settings, game reset, welcome simulation, TikTok connect/disconnect, automatic/manual next-set mode, manual next-set start, and champion-ceremony completion. |
| Server → browser | `estado` | Initial snapshot: phase/pause, question, reveal, podium, ranking, and response count. |
| Server → browser | `pregunta` | Public question fields including round/index, text, numeric options, duration, deadline, and server time. |
| Server → browser | `revelar` | Correct numeric option, fact, numeric-keyed answer counts, response total, correct count, ranking, and last-question flag. |
| Server → browser | `conteo` | Number of responses received. |
| Server → browser | `ranking` | Array of leaderboard entries, optionally including a profile image URL. |
| Server → browser | `pausa` | Pause flag plus remaining time / prior phase when pausing. |
| Server → browser | `reanudar_pregunta` | Updated deadline, server time, and current duration. |
| Server → browser | `configuracion_juego` | Current game title and question duration for immediate overlay updates. |
| Server → browser | `fin_ronda` | Podium, current/next round, round count, and intermission duration. |
| Server → browser | `set_completado` | Set number, round count, co-champions, maximum round victories, and the set victory table. |
| Server → browser | `estado_control` | Phase/pause and round fields for operator controls. |
| Server → browser | `estado_tiktok` | TikTok state, username, connecting and connected flags. |
| Server → browser | `bienvenida` | `{ nombre }`, for member join notices and simulated joins. |

`public/index.html` listens to the game events and renders state. It uses the numeric option keys directly for labels, option content, reveal correctness, and counts. `public/control.html` sends `ctl` commands and listens to `estado_control` / `estado_tiktok`. Socket event handling and game rules are currently interleaved in `server.js`.

### TikTok integration

The integration uses the existing `tiktok-live-connector`, loaded with dynamic `import()` from the CommonJS server. The operator manually starts or stops a connection from the control panel. `extraerUsuario()` maps several possible TikTok payload locations to an application id/name pair. Member events become `bienvenida`; chat events extract text and pass it to `responder()`. TikTok lifecycle state is broadcast through `estado_tiktok`. This adapter-like behavior is currently implemented directly in `server.js` and emits Socket.IO events itself.

## Dependencies and deployment characteristics

- Runtime dependencies are Express, Socket.IO, and the existing TikTok connector. The browser Socket.IO client is served by Socket.IO at `/socket.io/socket.io.js`; there are no frontend build dependencies.
- The server uses `process.env.PORT`, and filesystem paths use `__dirname`; there is no machine-specific absolute project path in the runtime server.
- Runtime data and session state are process-local/in-memory. Restarts lose the leaderboard and game progress.
- `SIGINT` and `SIGTERM` trigger guarded graceful shutdown: the game timer is stopped, TikTok disconnect is attempted, and Socket.IO closes its clients and the HTTP server. Shutdown errors are logged and set a nonzero exit code.
- There is no structured logger. Built-in `node:test` coverage handles simulator and extracted-service regressions.
- Multiple Node processes would each run an unrelated game and in-memory ranking. Socket.IO's default in-process adapter is used.
- `tiktok-live-connector` is declared as `latest`, which can make installs change over time despite the lockfile; dependency update policy should be decided before deployment.
- The convenience launch script is macOS-oriented. The Node.js server itself uses portable Node, Express, Socket.IO, and `__dirname` paths; Linux hosting has not been verified.

## Main architectural risks to manage

1. Game rules, wall-clock timers, network I/O, filesystem reads, logging, and TikTok integration share a single large file and module scope. Extraction can change transition ordering or timer cancellation if boundaries are not characterized first.
2. There is one implicit global session. A future multi-creator design needs an explicit session boundary; merely moving the current variables into another module would preserve the singleton coupling.
3. Socket.IO payloads are consumed directly by both HTML pages. Changing field names, event ordering, or initial snapshot behavior can break clients even if game rules remain equivalent.
4. The parser silently skips malformed blocks (with a warning) and the game retries when no valid questions remain. Stricter validation or a new error path could change behavior.
5. The code depends on real time and `setTimeout`, making deterministic progression tests difficult until time/scheduling can be controlled without changing production timing semantics.
6. TikTok is not connected in ordinary startup, but live connection lifecycle behavior is external and needs separate manual regression coverage.
7. Automated coverage includes simulator integration plus focused question, scoring, and ranking tests. Repository tests compare all current questions against the pre-extraction parser. Coverage does not yet characterize every pause phase, round transition, malformed/duplicate/late chat vote, or live TikTok lifecycle.

## Incremental migration plan

Keep a single Node process and the existing local launch commands. Migrate in small steps, retaining the existing Socket.IO contract, question data, UI, TikTok package, scoring, timing, and game rules:

1. **Baseline (Phase 2, completed):** Preserved the reviewed `AGENTS.md` change, created a migration branch and documentation commit, and added a simulator regression test plus manual regression checklist in `BASELINE.md`.
2. **Configuration (Phase 3, completed):** Extracted environment/default values and the root question path into `src/config/index.js`, preserving current names and behavior.
3. **Questions (Phase 4, completed):** Moved parsing/loading behind `QuestionRepository`. Preserved current numeric text format, content, grouping order, invalid-block warning behavior, missing-file errors, and reload timing.
4. **Scoring and ranking (Phase 5, completed):** Extracted point calculation and per-instance leaderboard state. Preserved the current point formula, round reset, participant identity handling, sort order, and limits.
5. **Game engine:** Move state and transitions into an instance that receives configuration and collaborators instead of importing Express, Socket.IO, or TikTok. Keep one instance for the current application. Inject scheduling only if tests need it and production ordering remains identical.
6. **TikTok adapter:** Move the existing connection, event listeners, and payload-to-application mapping without changing library options or connection lifecycle. The adapter should deliver application-level chat/member events to the game/application layer.
7. **Socket manager and server composition:** Move Socket.IO registration/emission wiring out of game rules, then leave `server.js` responsible for dependency construction, routes, startup, and shutdown. Maintain all event names/payloads and initial state behavior.
8. **Cloud-readiness and reliable shutdown (completed):** Added the `/health` liveness endpoint, startup error reporting, and graceful `SIGINT`/`SIGTERM` cleanup of the game timer, TikTok connection, Socket.IO clients, and HTTP server. Kept the existing `/estado` payload and single-process application model.

After each approved step, run automated tests and local smoke/manual checks before proceeding to another module extraction.

## Baseline scenarios not yet covered automatically

- Startup with the current question bank and startup with TikTok disabled.
- Initial question and all four numeric choices render; one numeric vote is accepted per participant.
- Invalid vote text and duplicate votes are ignored; no vote is accepted once the question closes.
- Speed-based points are awarded only for correct answers; reveal counts and leaderboard are correct.
- Normal question advance, end-of-round podium, round transition, and score reset.
- Pause/resume during question, reveal, and round intermission; skip behavior in each applicable phase.
- Empty or malformed question data warning/retry behavior, without replacing the supplied question bank.
- New Socket.IO connection receives a consistent initial snapshot and both browser pages receive all expected events.
- TikTok remains disconnected at startup and the existing simulator covers vote/welcome activity without connecting.

The `/estado` response and the exact event payloads above should also be captured as compatibility fixtures or documented assertions if tests are added.

## Migration progress

- Phase 2 baseline: completed and committed as `13c6ee9`.
- Phase 3 configuration extraction: completed and committed as `db5d1f4`. Environment settings/defaults and the root question-file path now live in `src/config/index.js`; the 20-second default and `SEGUNDOS` override are preserved.
- Phase 4 question repository extraction: completed and committed as `d384a30`. `QuestionRepository.load()` owns question-file reading and parsing and retains numeric option keys, content, grouping/order, warning/error behavior, and reload-on-advance timing.
- Phase 5 scoring and ranking extraction: completed in the working tree. `ScoringService` and instance-local `RankingService` preserve score calculations and leaderboard behavior. Focused service tests and simulator regression pass.
- Phase 8 cloud readiness: completed and committed as `fc37e61`. Added `/health`, guarded shutdown, `GameEngine.stop()`, and startup/listen error handling.
- Multiple question sets, Phase 1: implemented in the working tree. `QuestionRepository` resolves numbered bank paths; `GameEngine` tracks round victories separately from round points and stops at set completion with co-champion ties supported. Added focused championship tests.
- Multiple question sets, Phase 2: implemented in the working tree. The control panel selects automatic or manual next-set progression. The engine checks only the next sequential bank, prevents duplicate starts, preserves completed results until a valid next bank starts, and reports missing/invalid files without retry loops.
- Multiple question sets, Phase 3: implemented in the working tree. The final round podium remains before the full-screen gold champion ceremony. Co-champions appear side by side; optional profile image URLs travel with player results, with a local simulator portrait and a designed fallback for missing/failed images. Long podium and champion names are truncated. The ceremony completion signal gates auto/manual progression. The player display is designed for phones in portrait orientation. Browser visual review covered a narrow 9:16 viewport, valid local avatar, no-avatar fallback, and long test name. Live TikTok avatar delivery was not tested.


The operator panel also provides a confirmation-protected full-game reset. The `reiniciar_juego` control action clears session progress and starts Set 1 again while leaving the TikTok connection intact.
