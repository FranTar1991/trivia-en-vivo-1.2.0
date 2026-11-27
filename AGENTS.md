# AGENTS.md --- TikTok Trivia LIVE

## Project purpose

This is a Node.js trivia game intended to run alongside a TikTok LIVE.
Viewers answer multiple-choice questions in the LIVE chat. The game
displays the current question, a countdown, four answer choices,
response statistics, and a leaderboard.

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
    -   Loads `preguntas.txt`.
    -   Owns the game state, question timing, answer validation,
        scoring, ranking, pause/resume behavior, and server-to-browser
        Socket.IO events.
    -   Contains the TikTok connection/event integration and a
        simulator/test-control path. Treat those as separate concerns
        when editing.
-   `public/index.html` (or the actual HTML entry file in the project)
    -   Browser game display and client-side behavior.
    -   Shows the title, instructions, question, countdown, four answer
        cards, response counts, facts, and leaderboard.
    -   Receives game state/events from the server through Socket.IO.
-   `preguntas.txt`
    -   Question bank read by `server.js`.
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
A: Primera respuesta
B: Segunda respuesta
C: Tercera respuesta
D: Cuarta respuesta
correcta: B
dato: Explicación breve que se muestra después de revelar la respuesta.
```

Important details: - `ronda` groups questions into rounds. - `pregunta`
is the question text. - Options are keyed internally as `A`, `B`, `C`,
and `D`. - `correcta` stores the correct internal letter. - `dato` is
the explanatory fact shown after the answer is revealed. - Each question
must have all four options and a valid correct answer. - Preserve
Spanish wording and accents where present. - Do not add new fields such
as `categoria:` unless the parser is deliberately updated and the user
approves the format change. - Avoid repeating questions from earlier
sessions. Before creating a new bank, compare against the existing bank
and any available project question-history file. If no complete history
exists, say that duplicate-free status cannot be guaranteed.

## Answer input: visible numbers versus internal keys

The intended viewer experience discussed in the project is to show
numbered choices (`1)`, `2)`, `3)`, `4)`) and let viewers submit `1`,
`2`, `3`, or `4` in chat.

The server can preserve the existing question-bank format by translating
numeric input to the internal keys:

-   `1` → `A`
-   `2` → `B`
-   `3` → `C`
-   `4` → `D`

This mapping must be consistent across: - the visible answer-card labels
in the HTML; - the on-screen instruction text; - server-side chat answer
parsing; - the simulator/test-answer generator; - any answer-count or
result display.

Do not change `preguntas.txt` to numeric option keys unless the parser
and the user-approved data format are intentionally being migrated.

**Important snapshot warning:** The supplied project snapshots are not
fully consistent. One supplied `server.js` snapshot uses a numeric-input
regex (`[1-4]`) and maps it to `ABCD`, while another uses letters
(`[abcd]`). The supplied HTML snapshots still contain instructions
telling viewers to send A/B/C/D. One simulator snippet also generates
letter answers. Therefore, inspect the actual project folder and
reconcile these paths before claiming numeric voting is completely
implemented. Do not blindly overwrite the current files with an older
snapshot.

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
-   The supplied HTML uses the answer keys `A`--`D` as color/style
    identifiers. Numeric labels should not accidentally break those
    internal style mappings.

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
6.  Report the exact files changed, tests run, and any limitations.

## Current known follow-up checks

-   Verify whether the active HTML displays `1)`, `2)`, `3)`, `4)` and
    tells viewers to submit `1`--`4`.
-   Verify whether the active server accepts numeric answers and maps
    them to `A`--`D`.
-   Verify whether the simulator generates numeric answers rather than
    letters.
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
