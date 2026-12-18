# Lanternfall

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/DrOooctopus/lanternfall/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/DrOooctopus/lanternfall/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

Keep three harbour lanterns lit. Outwit the Storm Warden, card by card.

Lanternfall is an original single-player card duel. The Warden telegraphs its
next move before you act, so every turn is a small visible puzzle: block the
threatened lane, race an empty lane, or spend oil on a spell that changes the
arithmetic.

## Play

Open `game/index.html` in a desktop browser. No build step, no network.
Or serve it:

```sh
node serve.ts
# then open http://localhost:8080
```

## How a duel works

1. Three lanes, Harbour, Reef and Lighthouse, each with its own passive:
   Harbour heals your creature, Reef bites attackers back, Lighthouse hits
   the rival keeper harder.
2. You hold a 24-card deck and a hand of five. Oil starts at 2, grows by 1 a
   turn and caps at 6. Creatures occupy lanes; spells flare, mend, draw,
   shield and refuel.
3. The Warden's intent is printed before you move and marked on the lane it
   threatens. On End turn your ready creatures strike, the Warden acts
   exactly as foretold, then its creatures strike back.
4. Empty-lane hits on a keeper are halved, so holding lanes beats racing
   blindly. At 10 health or less, last-light surge gives your creatures
   +1 attack for the comeback.
5. Three difficulties (Calm Tide, Storm, Tempest), score with undo and hint
   penalties, undo within the current turn, a hint that explains the risk
   and one concrete answer, a full rules panel, best scores in localStorage,
   keyboard play (1-7, arrows, Enter, E, U, H, R, M), synthesised WebAudio
   sound and a reduced-motion toggle.

## Layout

- `game/` — the playable game as static files: `index.html` plus
  `game/src/game.js`, which holds the card pool, lane passives, telegraphed
  opponent, combat, undo snapshots, hint evaluation, scoring and sound
- `screenshots/` — real renders of the game: the opening duel, a hinted
  mid-game, the last-light comeback, and the rules panel
- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to the output and writes `dossier.json` via
  `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
