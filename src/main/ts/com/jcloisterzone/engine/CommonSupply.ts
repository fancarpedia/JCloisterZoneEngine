import type { Map as VMap } from "../../../io/vavr/Map.js";
import type { Tile } from "../board/Tile.js";
import { City } from "../feature/City.js";
import { TokenPlacedEvent } from "../event/TokenPlacedEvent.js";
import { MiniFollower } from "../figure/MiniFollower.js";
import { BiggestFeatureAward } from "../game/BiggestFeatureAward.js";
import type { Token } from "../game/Token.js";
import { AnimalToken } from "../game/capability/AnimalToken.js";
import { BardsLuteCapability } from "../game/capability/BardsLuteCapability.js";
import type { BazaarCapabilityModel } from "../game/capability/BazaarCapabilityModel.js";
import { BazaarCapability } from "../game/capability/BazaarCapability.js";
import { ClericCapability, type ClericModel } from "../game/capability/ClericCapability.js";
import { FerriesCapability } from "../game/capability/FerriesCapability.js";
import type { FerriesCapabilityModel } from "../game/capability/FerriesCapabilityModel.js";
import { GoldminesCapability } from "../game/capability/GoldminesCapability.js";
import { MiniMeepleCapability } from "../game/capability/MiniMeepleCapability.js";
import { RoyalPrivilegesCapability } from "../game/capability/RoyalPrivilegesCapability.js";
import { SerfCapability } from "../game/capability/SerfCapability.js";
import { TradeGoodsCapability } from "../game/capability/TradeGoodsCapability.js";
import type { GameState } from "../game/state/GameState.js";

/** One kind of piece lying in the common supply: a token, a neutral figure or a meeple type
 *  (`player`: whose colour it has — a Mini Meeple not yet earned belongs to its player). */
export interface CommonSupplyItem {
  readonly kind: "token" | "figure" | "meeple";
  readonly id: string;
  readonly count: number;
  readonly player?: number;
}

/** Gold pieces a gold mine tile brings into the game. */
export const GOLD_PER_MINE = 2;

/**
 * The common supply (TS-only, for the client's strip under the tile pack counter): every piece
 * of the game lying there now, with neither a player nor on the board. Order = the strip's order;
 * only pieces of this game with at least one there.
 *
 *  - Royal Privilege tokens: the revealed ones waiting to be dealt again (all − board − piles).
 *  - Wine / grain / cloth: one per tile with a city of that good (owner's rule 2026-12-20: tiles
 *    are counted, not symbols) − what the players hold.
 *  - King, Robber Baron, Serf, Cleric: until a player gets it.
 *  - Monastery tokens: ClericCapability's own supply.
 *  - Fairy, dragon, mage, witch, Black Fairy, Big Top, courier: while not on the board (the Big
 *    Top also once scored at the final scoring: it goes back to the supply).
 *  - Ferries: one per ferry tile − on the board. Bards' notes: one per lute tile − on the board.
 *  - Gold: 2 per gold mine tile − held − lying on the board.
 *  - Mini Meeples not yet earned, one entry per player (in their colour): the per-player cap −
 *    the Minis they have (a Mini exists only once earned).
 *
 * The game's tiles are wherever they are now: the pack (every group), the board, the discarded
 * tiles, the drawn tile and the bazaar's auction. A pre-draw hand is secret, the engine never
 * holds it: its tiles are not counted.
 */
export function commonSupply(state: GameState): CommonSupplyItem[] {
  const elements = state.getElements();
  const on = (id: string): boolean => {
    const v = elements.get(id).getOrNull();
    return v !== null && v !== undefined && v !== false && v !== 0;
  };
  const ps = state.getPlayers();
  const playerCount = ps.getPlayers().size();
  const held = (token: Token): number => {
    let sum = 0;
    for (let i = 0; i < playerCount; i++) sum += ps.getPlayerTokenCount(i, token);
    return sum;
  };
  const items: CommonSupplyItem[] = [];
  const add = (kind: CommonSupplyItem["kind"], id: string, count: number, player?: number): void => {
    if (count > 0) items.push(player === undefined ? { kind, id, count } : { kind, id, count, player });
  };

  const tiles = gameTiles(state);
  const tilesWith = (test: (t: Tile) => boolean): number => tiles.filter(test).length;

  const rp = RoyalPrivilegesCapability.getModel(state);
  if (on("royal-privileges") && rp !== null) {
    const all = RoyalPrivilegesCapability.TYPES.reduce((sum, t) => sum + t.count, 0);
    add("token", "ROYAL_PRIVILEGE", all - rp.board.length - rp.piles.reduce((a, b) => a + b, 0));
  }
  if (on("traders")) {
    for (const good of [TradeGoodsCapability.TradeGoods.WINE, TradeGoodsCapability.TradeGoods.GRAIN, TradeGoodsCapability.TradeGoods.CLOTH]) {
      add("token", good.name(), tilesWith((t) => tileHasGood(state, t, good)) - held(good));
    }
  }
  const awards: Array<[string, Token]> = [
    ["king", BiggestFeatureAward.KING as unknown as Token],
    ["robber", BiggestFeatureAward.ROBBER as unknown as Token],
    ["serf", SerfCapability.SerfToken.SERF],
    ["cleric", ClericCapability.ClericToken.CLERIC],
  ];
  for (const [element, token] of awards) {
    if (on(element)) add("token", token.name(), held(token) > 0 ? 0 : 1);
  }
  if (on("cleric") && state.hasCapability(ClericCapability as never)) {
    const model = state.getCapabilityModel<ClericModel>(ClericCapability as never);
    if (model) add("token", ClericCapability.ClericToken.CLOISTER_TOKEN.name(), model.supply);
  }

  const nf = state.getNeutralFigures();
  const figures: Array<[string, string, unknown]> = [
    ["fairy", "fairy", nf.getFairyDeployment()],
    ["dragon", "dragon", nf.getDragonDeployment()],
    ["mage", "mage", nf.getMageDeployment()],
    ["witch", "witch", nf.getWitchDeployment()],
    ["black-fairy", "black-fairy", nf.getBlackFairyDeployment()],
    ["big-top", "bigtop", bigTopScoredAtEnd(state) ? null : nf.getBigTopDeployment()],
    ["courier", "courier", nf.getCourierDeployment()],
  ];
  for (const [element, figure, placed] of figures) {
    if (on(element)) add("figure", figure, placed === null ? 1 : 0);
  }

  if (on("ferry") && state.hasCapability(FerriesCapability as never)) {
    const model = state.getCapabilityModel<FerriesCapabilityModel>(FerriesCapability as never);
    const onBoard = model ? model.getFerries().size() : 0;
    add("token", FerriesCapability.FerryToken.FERRY.name(), tilesWith((t) => t.hasModifier(FerriesCapability.LAKE_FERRY)) - onBoard);
  }
  if (on("bards-lute") && state.hasCapability(BardsLuteCapability as never)) {
    const onBoard = [...BardsLuteCapability.getNotes(state)].length;
    add("token", BardsLuteCapability.BardsLuteToken.BARDS_NOTE.name(), tilesWith((t) => t.hasModifier(BardsLuteCapability.BARDS_LUTE)) - onBoard);
  }
  if (on("gold") && state.hasCapability(GoldminesCapability as never)) {
    const model = state.getCapabilityModel<VMap<unknown, number>>(GoldminesCapability as never);
    let lying = 0;
    if (model) for (const t of model) lying += t._2;
    const total = tilesWith((t) => t.hasModifier(GoldminesCapability.GOLDMINE)) * GOLD_PER_MINE;
    add("token", GoldminesCapability.GoldToken.GOLD.name(), total - held(GoldminesCapability.GoldToken.GOLD) - lying);
  }
  if (on("mini-follower") && state.hasCapability(MiniMeepleCapability as never)) {
    const cap = state.getCapabilityModel<number>(MiniMeepleCapability as never) ?? 0;
    const followers = ps.getFollowers();
    for (let i = 0; i < playerCount; i++) {
      let minis = 0;
      for (const f of followers.get(i)) if (f instanceof MiniFollower) minis++;
      add("meeple", "MiniFollower", cap - minis, i);
    }
  }
  return items;
}

/** Every tile of the game the engine holds now (see commonSupply). */
function gameTiles(state: GameState): Tile[] {
  const tiles: Tile[] = [];
  const pack = state.getTilePack();
  if (pack) for (const g of pack.getGroups()) for (const t of g._2.getTiles()) tiles.push(t);
  for (const pt of state.getPlacedTiles()) tiles.push(pt._2.getTile());
  for (const t of state.getDiscardedTiles()) tiles.push(t);
  // drawn from the pack, so in none of the above. No identity checks: the copies of a tile are
  // one shared Tile object, so a drawn copy would look "already counted" while its twins are
  // still in the pack (a drawn ferry tile went missing that way, 2026-12-20)
  const drawn = state.getDrawnTile();
  if (drawn !== null) tiles.push(drawn);
  if (state.hasCapability(BazaarCapability as never)) {
    // the auctioned tiles not yet placed (a placed one is on the board and left the auction)
    const supply = state.getCapabilityModel<BazaarCapabilityModel>(BazaarCapability as never)?.getSupply();
    if (supply) for (const item of supply) tiles.push(item.getTile());
  }
  return tiles;
}

/** Has the tile a city of trade good `good`? (once per tile: tiles are counted, not symbols) */
function tileHasGood(state: GameState, tile: Tile, good: TradeGoodsCapability.TradeGoods): boolean {
  for (const t of tile.getInitialFeatures()) {
    if (!(t._2 instanceof City)) continue;
    const goods = t._2.getModifier<VMap<TradeGoodsCapability.TradeGoods, number>>(
      state,
      TradeGoodsCapability.TRADE_GOODS,
      null as unknown as VMap<TradeGoodsCapability.TradeGoods, number>,
    );
    if (goods && goods.get(good).getOrElse(0) > 0) return true;
  }
  return false;
}

/** The Big Top was scored at the final scoring: it is back in the common supply. */
function bigTopScoredAtEnd(state: GameState): boolean {
  for (const ev of state.getEvents()) {
    if (!(ev instanceof TokenPlacedEvent) || !(ev.getToken() instanceof AnimalToken)) continue;
    const cause = ev.getCause();
    if (cause && cause.type === "rule" && cause.name === "final-scoring") return true;
  }
  return false;
}
