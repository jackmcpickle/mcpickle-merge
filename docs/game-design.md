# Game design

Working title: **Driftlight**. A foggy floating island. You merge what grows there, the merges make
light, and the light burns the fog away. The theme is a placeholder; the rules don't depend on it.

All tunable numbers live in `engine/balance.blood`. This document explains why they exist.

## What we borrow, and from where

| Idea | Seen in | Our version |
|---|---|---|
| 5 items make 2, 3 make 1 | [Merge Dragons tips](https://zyngasupport.helpshift.com/hc/en/82-merge-dragons/section/1059-tips-tricks/) | Same. Greed (wait for 5) against speed (merge 3 now). |
| Chain reactions pay a bonus | Same page | Cascades: a merge that completes another group merges again. |
| Merging next to stuck items heals their land | Same page | Foggy items can't move but can join a merge. Joining clears their fog. |
| Long item chains create curiosity | [GameRefinery](https://www.gamerefinery.com/why-merge-could-be-the-new-match3/) | First-time discoveries pay a bonus and fill a collection book. |
| A growing board shows progress | Same article | Fog clears tile by tile, then a new island. |
| Orders give merging a purpose | [Merge-2 economics](https://www.gameeconomistconsulting.com/the-economics-of-merge-games/) | Three open orders, swappable for free on a cooldown. |
| Space, not a clock, creates tension | [The making of Match 3D](https://www.deconstructoroffun.com/blog/the-making-of-match-3d) | The board can fill up. The timer never makes you lose. |

What we leave out: loot boxes, and anything that can only be bought.

## Core loop

1. **Tap the Wellspring** to spend a charge and get a basic item.
2. **Merge** 3 or more touching items. Merges give light and experience.
3. **Light clears fog**, nearest tile first, which frees space and stuck items.
4. **Deliver orders** for coins and experience.
5. **Spend coins** on upgrades. **Level up** to unlock new item families.

Clear every fog tile to finish the island and move to a harder one.

## Flow: the bonus timer

The Match 3D article says timers "add stress, and stress kills retention unless the base loop is
genuinely satisfying". So Flow only ever adds:

- A merge starts Flow and a countdown. Another merge before it ends raises the streak.
- Each streak step adds to a multiplier on light and experience, up to a cap.
- The window starts generous and tightens as the streak grows.
- Merging 5 or more counts as two steps, so patient play builds Flow too.
- Every fifth step is a **Surge**: it refunds Wellspring charges, so good play extends a session.
- When the countdown ends, you lose the multiplier and nothing else.

**Calm mode** swaps the clock for moves: the streak survives a few non-merging actions. Its cap is
slightly lower. Players can switch at any time.

## Other mechanics

- **Cascades.** Each extra link pays more than the last.
- **Creatures.** Eggs merge into creatures, which bring items while you play and while you're away
  (up to a limit). Higher tiers work faster.
- **Light orbs.** Tap one to spend it. Value grows faster than merge cost, so holding out pays.
- **Lucky merges.** A small chance of a free extra item.
- **Selling.** Any loose item can be sold, so a full board is never a dead end.

## Two currencies

| | Coins | Diamonds |
|---|---|---|
| Earned from | Orders, discoveries, selling, daily visits | Levels, tier 4+ discoveries, islands, daily visits |
| Spent on | Upgrades, seeds | Extra hints, Wellspring refills |
| Pace | Thousands an hour | About 37 over the first island |

Diamonds only buy convenience, so they could be sold later without locking anyone out. Nothing is
for sale today.

**Before selling diamonds:** saves live in the player's browser and can be edited. Paid balances
need a server that owns the ledger, plus accounts, receipts and refunds.

- **Hints** reveal the biggest merge one drag away. One is free every two minutes, then a diamond.
  A hint with nothing to show costs nothing.
- **Seeds** cost coins and make most of the next 10 Wellspring taps bring one chosen family.
- **Daily visits** pay more each day for a week. The seventh day pays 5 diamonds.
- **The recipe book** shows every item as a silhouette until it is found.

## Progression by timescale

| Timescale | Hook |
|---|---|
| Seconds | Flow, cascades, lucky merges |
| Minutes | Orders, fog tiles, Surges |
| Session | Level-ups, discoveries, upgrades |
| Days | Creatures' offline finds, finishing islands, the collection book |

## Later, once the core is fun

Weekend islands with their own goals, daily order sets, decorating finished islands, a satchel for
storing items, fog nests that fight back.

## Balance targets

These are our own starting guesses, to be corrected by playtests. `pnpm balance` checks them with
three simulated players: casual (slow, merges 3s), planner (waits for 5s) and speedy (fast merges).

- First merge in under 10 seconds for players who want it, and level 2 in under 3 minutes.
- First island done in 1 to 4 hours of active play.
- The fastest style finishes no more than twice as quickly as the slowest.
- Calm mode takes no more than 25% longer than timed mode for the same player.
- The board is full for less than 10% of actions.
