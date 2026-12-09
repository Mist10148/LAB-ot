# Hand traces

Recorded hand traces (P8-278) go here as `*.json`, **only after the team approves each one**. A trace holds the 21 hand points and a time per frame, never a picture (`trace.ts` `isTrace` rejects anything else). `hand.replay.test.ts` replays every file here, next to the synthetic traces made in `trace.fixture.ts`.

How to record one: [docs/plans/hand-mode.md](../../../../../../../docs/plans/hand-mode.md#recorder-p8-278).
