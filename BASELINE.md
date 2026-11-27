# Existing Game Regression Baseline

Recorded 2026-11-27 on branch `architecture-refactor`, before application refactoring.

## Automated simulator check

Run with Node.js (global `WebSocket` API required):

```sh
node --test tests/simulator.test.js
```

The test launches the existing `server.js` as a child process with `SIN_TIKTOK=1`, a temporary loopback port, and `SEGUNDOS=4`. It connects using the existing Socket.IO / Engine.IO WebSocket transport and drives the same `ctl` simulator and pause/resume commands as the control panel. It does not install dependencies or connect to TikTok.

The passing integration test verifies:

- The game starts with a parsed question containing numeric option keys `1`, `2`, `3`, and `4`.
- Test mode is reported and TikTok remains disconnected.
- Pausing a live question reports positive remaining time and prevents reveal during the pause.
- Ten simulator vote attempts made while paused are not included in the accepted response count.
- Resuming publishes the updated question deadline.
- The simulator's 50 numeric votes are accepted and counted at reveal.
- The four answer counts sum to 50; correct count matches the count for the correct numeric option.
- The reveal includes a ranking, and awarded points remain within the existing 100–200 speed-scoring range.

Result at baseline: 1 test passed, 0 failed. The run took approximately six seconds including server startup and cleanup. The test process is terminated after reveal so it does not wait through the normal 10-second reveal interval.

## Current behavior observed

- Normal startup reads `PORT` (default `3000`), reads the root `preguntas.txt`, and starts the first question immediately after the HTTP server begins listening.
- Production defaults are 20 seconds per question, 10 seconds between reveal and the next question, and 11 seconds for the round intermission.
- The server accepts the first valid `1`–`4` vote per participant for the active question. The simulator uses unique participant IDs and random numeric choices.
- Points are calculated from time remaining as 100 base points plus up to 100 speed points. Correct answers are added to the in-memory ranking during reveal; the ranking is reset between rounds.
- The game exposes pause, resume, skip, simulate-votes, and simulate-welcome controls through the `ctl` Socket.IO event.
- The TikTok connection is not started automatically. With `SIN_TIKTOK=1`, a connection request remains in test mode without creating a TikTok connection.

## Manual regression scenarios still needed

These scenarios are not established by the automated simulator check and should be exercised in a browser/control panel as the refactor proceeds:

1. Verify visible option text, timer, reveal styling, response percentages, and leaderboard rendering.
2. Send malformed chat input, duplicate participant votes, and a vote after question close; confirm those inputs do not affect accepted counts or score.
3. Exercise skip and pause/resume during question, reveal, and round intermission.
4. Observe progression through the final question and into the next round; confirm score reset and podium.
5. Verify empty/malformed question-file warning and retry behavior using a disposable copy of the data, not the original question bank.
6. Verify TikTok connect, chat, member, disconnect, and error handling separately when live integration testing is available.

Do not treat the live TikTok or visual checks as completed based on the automated simulator test.
