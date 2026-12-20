import type { DonkeyAction } from "../../action/DonkeyAction.js";
import type { Position } from "../../board/Position.js";
import { isInstanceOfCompletable, type Completable } from "../../feature/Completable.js";
import type { GameState } from "../../game/state/GameState.js";
import { Donkey } from "../../figure/neutral/Donkey.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The donkey of Village Life (element `donkey`): a neutral figure; the feature it stands on may
 * not be completed.
 *
 * level 1 - one rating: a city or road under the donkey will not be completed while it stands
 *           there, so its owners lose a share of what completing it would add. So the donkey
 *           goes to the feature an opponent is about to finish, and off the AI's own.
 *           The engine offers every tile of the board, every turn. The donkey matters only
 *           where it blocks something: the tiles searched are the few with the biggest open
 *           features another player holds ({@link donkeyOptions}).
 *           Moving the donkey takes the place of a meeple that turn.
 * level 2 - the rating of level 1; the look-ahead does not search where the opponent would move
 *           the donkey.
 * Easy plays level 1, Medium and Hard play level 2.
 */

/** How many tiles the donkey is tried on. */
const DONKEY_OPTIONS = 4;

/** The tiles picked for the board of this size, player and donkey (see donkeyOptions). */
let cache: { key: string; kept: Position[] } | null = null;

/** The tiles worth moving the donkey to: those with the biggest open features that another
 *  player holds (the donkey keeps a feature from being completed - nobody blocks its own). */
export function donkeyOptions(state: GameState, action: DonkeyAction): Position[] {
  // EXPERIMENT ONLY: an AI that leaves the donkey where it is
  if (AiTuning.off.has("donkey")) return [];
  const me = state.getActivePlayer();
  // The search asks for every place the drawn tile can go, and the board is the same but for
  // that tile: the tiles are picked once per turn part (rating every tile of the board each
  // time is what made a game with the donkey slow).
  const donkey = state.getNeutralFigures().getDonkeyDeployment();
  const key = `${state.getPlacedTiles().size()}:${me === null ? -1 : me.getIndex()}:${donkey === null ? "" : donkey.toString()}`;
  let kept: Position[];
  if (cache !== null && cache.key === key) {
    kept = cache.kept.filter((pos) => action.getOptions().contains(pos));
  } else {
    const rated: Array<{ pos: Position; size: number }> = [];
    for (const pos of action.getOptions()) {
      if (state.getPlacedTile(pos) === null) continue;
      let size = 0;
      for (const entry of state.getTileFeatures2(pos)) {
        const feature = entry._2 as unknown;
        if (!isInstanceOfCompletable(feature)) continue;
        const completable = feature as Completable;
        if (!completable.isOpen(state)) continue;
        const owners = completable.getOwners(state);
        if (owners.isEmpty()) continue;
        if (me !== null && owners.size() === 1 && owners.head().getIndex() === me.getIndex()) continue;
        size = Math.max(size, completable.getTilePositions().size());
      }
      if (size > 0) rated.push({ pos, size });
    }
    rated.sort((x, y) => y.size - x.size);
    kept = rated.slice(0, DONKEY_OPTIONS).map((x) => x.pos);
    cache = { key, kept };
  }
  // nothing to block: one tile, so that the move stays possible
  if (kept.length === 0) {
    for (const pos of action.getOptions()) return [pos];
  }
  return kept;
}

AiTuning.define({
  donkeyBlock: 0.2, // the share lost of what completing a feature under the donkey would add
});

function rateDonkey(ctx: AiContext): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("donkey")) return 0.0;
  const pos = ctx.state.getNeutralFigures().getDonkeyDeployment();
  if (pos === null) return 0.0;
  let r = 0.0;
  for (const entry of ctx.state.getTileFeatures2(pos)) {
    const cr = ctx.completables.get(entry._2 as unknown as object);
    if (cr === undefined) continue;
    const full = ctx.completablePoints(cr);
    const lost = AiTuning.tune.donkeyBlock! * (full - cr.getIncompletePoints());
    if (lost <= 0) continue;
    for (const owner of cr.getOwners()) r -= ctx.ptsforPlayer(owner, lost);
  }
  return r;
}

export const DonkeyAiCapability: AiCapability = {
  id: "donkey",
  elements: ["donkey"],
  levels: {
    1: { terms: [{ order: 320, name: "donkey", rate: rateDonkey }] },
    2: {
      terms: [{ order: 320, name: "donkey", rate: rateDonkey }],
      lookahead: withoutOpponentFigure(Donkey as never),
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
  // donkeyOptions keeps the tiles it picked for the board from one position to the next
  searchInOrder: true,
};
