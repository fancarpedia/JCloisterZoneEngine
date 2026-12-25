import type { GameState } from "../../game/state/GameState.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import type { Player } from "../../Player.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * AiCapabilities: what the AI knows, one capability per game element.
 *
 * The AI of a game is not one fixed ranking per level. It is assembled from the AiCapabilities
 * of the elements that are switched on in that game (`setup.elements`: farmers, big-follower,
 * inn, cathedral, builder, ...), so every combination of elements gets exactly the AI it needs:
 * the base game with or without farmers, the big follower without the Inns & Cathedrals tiles.
 *
 * Every capability is one file in this folder and defines its LEVELS in that file, numbered
 * from 1 (level 1 is always defined; a capability has as many as it needs, 2, 4 or 10), and
 * says in `players` which of them each AI player plays: `{ easy: 1, medium: 4, hard: 10 }`,
 * or `{ easy: 1, medium: 1, hard: 2 }` where Medium knows no more than Easy. There is no
 * falling down: what a player plays is written in the capability
 * ({@link AiCapabilities.resolve}).
 *
 * What the AI is offered for follows from the same data: a game can have AI players when every
 * element switched on is claimed by a registered capability ({@link AiCapabilities.support}),
 * and {@link AiCapabilities.manifest} tells a client the same without running a game.
 *
 * Adding a capability: a new file `XyzAiCapability.ts` that exports an {@link AiCapability}
 * (its id, the elements it plays, its levels), and one line in `index.ts`.
 */

/** The AI players, weakest first: "easy" (EasyAiPlayer), "medium" (MediumAiPlayer), "hard"
 *  (HardAiPlayer). */
export type AiLevel = "easy" | "medium" | "hard";

export const AI_LEVELS: readonly AiLevel[] = ["easy", "medium", "hard"];

/** The player a request asks for. No level, or one this engine does not know, is "easy" - the
 *  AI every client has always had. The names of before Easy / Medium / Hard are still read:
 *  "combo" was the look-ahead player that is Medium now, "advanced" the one that is Hard. */
export function parseAiLevel(level: unknown): AiLevel {
  if (level === "medium" || level === "combo") return "medium";
  if (level === "hard" || level === "advanced") return "hard";
  return "easy";
}

/** One rating of a position: its value is added to the position's ranking. The terms of all
 *  capabilities run in the order of `order` (the order of the sum matters: a different one can
 *  round differently and flip a tie between two moves). */
export interface AiTerm {
  order: number;
  name: string;
  rate(ctx: AiContext): number;
}

/** Adds to a running sum at a named point inside another capability's term (the farmers' fields
 *  inside the features sum, their penalty inside a player's open features). */
export type AiExtension = (ctx: AiContext, value: number, ...args: never[]) => number;

/** What one level of a capability contributes. Everything is optional: a level may be empty
 *  (the element needs no judgement of its own, the engine's scoring already covers it). */
export interface AiCapabilityLevel {
  /** Before the terms of a position run: set what this level changes in the shared context. */
  prepare?(ctx: AiContext): void;
  /** The ratings of this level. */
  terms?: AiTerm[];
  /** Additions to named points of other terms. */
  extend?: Record<string, AiExtension>;
  /** Moves that are not among the player actions of the state (they are added to them). */
  options?(state: GameState, player: Player): ReplayableMessage[];
  /** For a look-ahead AI (Medium, Hard), about the opponent's answer it plays out. */
  lookahead?: {
    /** false: this move of the opponent is not worth searching. */
    keepOpponentOption?(state: GameState, msg: ReplayableMessage): boolean;
  };
  /** For a look-ahead AI: the random the search ends a turn with, so that every move is judged
   *  by the same luck (null: nothing of this capability is drawn there). */
  turnEndRandom?(state: GameState): number | null;
  /** For a look-ahead AI: the move `msg` rolls a die in the middle of the turn, and is judged by
   *  the average of this many rolls, spread evenly (0: not a roll of this capability). */
  averageRolls?(state: GameState, msg: ReplayableMessage): number;
}

export interface AiCapability {
  /** Unique, kebab-case. */
  id: string;
  /** Part of every game (the core). */
  always?: boolean;
  /** The setup elements it plays: it is part of a game that has one of them switched on. */
  elements?: string[];
  /** The rules (their setup keys) it plays at any value. */
  rules?: string[];
  /** false: the code is here, but the AI is not offered for these elements (not good enough
   *  yet). Default true. */
  supported?: boolean;
  /** Its levels by number. Level 1 is always defined; the numbers above it are the
   *  capability's own (they need not be without gaps). */
  levels: { 1: AiCapabilityLevel; [level: number]: AiCapabilityLevel };
  /** The level each AI player plays this capability at: a number of `levels`. */
  players: Record<AiLevel, number>;
  /** true: what it rates or offers depends on what the search looked at before (it keeps
   *  something between positions), so the look-ahead of a game with it is not shared with
   *  helper threads - there the tries would come in another order (ParallelSearch). */
  searchInOrder?: boolean;
}

/** A capability at the level it is really played at. */
export interface AiResolved {
  capability: AiCapability;
  /** The AI player it is played by. */
  player: AiLevel;
  /** The level of the capability that player plays (`capability.players[player]`). */
  level: number;
  def: AiCapabilityLevel;
}

/** What the support query answers. */
export interface AiSupport {
  /** May AI players sit in this game? (No unclaimed element. Rules: see `rules`.) */
  ok: boolean;
  /** The elements switched on that no capability plays. */
  elements: string[];
  /** The rules given that no capability plays at any value: the AI plays them only at their
   *  default, which the caller knows (the engine has no table of rule defaults). */
  rules: string[];
  /** The capabilities of this game with the level each is played at. */
  capabilities: Array<{ id: string; level: number }>;
}

export interface AiManifest {
  /** The AI players. */
  levels: readonly AiLevel[];
  /** Every element the AI plays. */
  elements: string[];
  /** Every rule the AI plays at any value. */
  rules: string[];
  capabilities: Array<{
    id: string;
    always: boolean;
    supported: boolean;
    elements: string[];
    rules: string[];
    /** The numbers of the levels this capability defines. */
    levels: number[];
    /** The level each AI player plays it at. */
    players: Record<AiLevel, number>;
  }>;
}

/** Is a value of `setup.elements` switched on? (a count above 0, true, a variant name) */
function isOn(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return false;
  if (typeof value === "number") return value > 0;
  if (typeof value === "string") return value !== "" && value !== "0" && value !== "false";
  return true;
}

/** The capabilities of one game for one AI player, ready to rate and to list moves. */
export class AiAssembly {
  readonly level: AiLevel;
  readonly parts: readonly AiResolved[];
  /** All terms of all parts, in the order they are summed. */
  readonly terms: readonly AiTerm[];
  /** A part asks for the look-ahead to run in order, on one thread (AiCapability.searchInOrder). */
  readonly searchInOrder: boolean;
  private readonly prepares: Array<(ctx: AiContext) => void> = [];
  private readonly extensions = new Map<string, AiExtension[]>();
  private readonly optionSources: Array<(state: GameState, player: Player) => ReplayableMessage[]> = [];
  private readonly opponentFilters: Array<(state: GameState, msg: ReplayableMessage) => boolean> = [];
  private readonly turnEndRandoms: Array<(state: GameState) => number | null> = [];
  private readonly averageRollSources: Array<(state: GameState, msg: ReplayableMessage) => number> = [];

  constructor(level: AiLevel, parts: AiResolved[]) {
    this.level = level;
    this.parts = parts;
    this.searchInOrder = parts.some((p) => p.capability.searchInOrder === true);
    const terms: AiTerm[] = [];
    for (const part of parts) {
      const def = part.def;
      if (def.prepare) this.prepares.push(def.prepare.bind(def));
      if (def.terms) terms.push(...def.terms);
      for (const [point, ext] of Object.entries(def.extend ?? {})) {
        const list = this.extensions.get(point);
        if (list) list.push(ext);
        else this.extensions.set(point, [ext]);
      }
      if (def.options) this.optionSources.push(def.options.bind(def));
      const keep = def.lookahead?.keepOpponentOption;
      if (keep) this.opponentFilters.push(keep);
      if (def.turnEndRandom) this.turnEndRandoms.push(def.turnEndRandom.bind(def));
      if (def.averageRolls) this.averageRollSources.push(def.averageRolls.bind(def));
    }
    // a stable sort: terms of the same order keep the order of their capabilities
    this.terms = terms
      .map((term, i) => ({ term, i }))
      .sort((a, b) => a.term.order - b.term.order || a.i - b.i)
      .map((x) => x.term);
  }

  has(id: string): boolean {
    return this.parts.some((p) => p.capability.id === id);
  }

  /** The level the capability `id` is played at in this game (0: not part of it). */
  levelOf(id: string): number {
    const part = this.parts.find((p) => p.capability.id === id);
    return part === undefined ? 0 : part.level;
  }

  prepare(ctx: AiContext): void {
    for (const prepare of this.prepares) prepare(ctx);
  }

  fold(point: string, ctx: AiContext, value: number, args: unknown[]): number {
    const list = this.extensions.get(point);
    if (list === undefined) return value;
    for (const ext of list) value = (ext as (c: AiContext, v: number, ...a: unknown[]) => number)(ctx, value, ...args);
    return value;
  }

  /** The moves of `player` the capabilities add to the player actions of the state. */
  options(state: GameState, player: Player): ReplayableMessage[] {
    if (this.optionSources.length === 0) return [];
    const result: ReplayableMessage[] = [];
    for (const source of this.optionSources) result.push(...source(state, player));
    return result;
  }

  /** Is this move of the opponent worth searching in a look-ahead? */
  keepOpponentOption(state: GameState, msg: ReplayableMessage): boolean {
    for (const keep of this.opponentFilters) if (!keep(state, msg)) return false;
    return true;
  }

  /** The random a searched turn ends with (null: where the random stands). */
  turnEndRandom(state: GameState): number | null {
    for (const source of this.turnEndRandoms) {
      const random = source(state);
      if (random !== null) return random;
    }
    return null;
  }

  /** How many rolls the move `msg` is judged by (0: by the one the search rolls, if any). */
  averageRolls(state: GameState, msg: ReplayableMessage): number {
    let rolls = 0;
    for (const source of this.averageRollSources) rolls = Math.max(rolls, source(state, msg));
    return rolls;
  }
}

const registry: AiCapability[] = [];

export const AiCapabilities = {
  /** Registers a capability. The order of registration is the order the capabilities are
   *  asked in (index.ts registers them all, in one fixed order). */
  register(capability: AiCapability): void {
    if (registry.some((c) => c.id === capability.id)) {
      throw new Error("AiCapability registered twice: " + capability.id);
    }
    AiCapabilities.check(capability);
    registry.push(capability);
  },

  all(): readonly AiCapability[] {
    return registry;
  },

  /** Throws when the definition is not complete: level 1, and a defined level for every player. */
  check(capability: AiCapability): void {
    if (capability.levels[1] === undefined) throw new Error("AiCapability without level 1: " + capability.id);
    for (const player of AI_LEVELS) {
      const level = capability.players?.[player];
      if (level === undefined || capability.levels[level] === undefined) {
        throw new Error(`AiCapability ${capability.id}: no level for the ${player} player (${String(level)})`);
      }
    }
  },

  /** The numbers of the levels the capability defines, lowest first. */
  levelsOf(capability: AiCapability): number[] {
    return Object.keys(capability.levels)
      .map(Number)
      .sort((a, b) => a - b);
  },

  /** The capability at the level the AI player `player` plays it at. */
  resolve(capability: AiCapability, player: AiLevel): AiResolved {
    // EXPERIMENT ONLY (scripts/ai-match.mjs `--a-tune level:core=2`): another level than the
    // capability's own for this player, to measure a new level against the one below it
    const tried = AiTuning.tune["level:" + capability.id];
    const level = tried !== undefined && tried > 0 ? tried : capability.players[player];
    const def = capability.levels[level];
    if (def === undefined) {
      throw new Error(`AiCapability ${capability.id}: no level for the ${player} player (${String(level)})`);
    }
    return { capability, player, level, def };
  },

  /** Is the capability part of a game with these elements? */
  isActive(capability: AiCapability, elements: (id: string) => unknown): boolean {
    if (capability.always) return true;
    return (capability.elements ?? []).some((id) => isOn(elements(id)));
  },

  /** The capabilities of a game with these elements, each at the level `level` (a player) plays it at. */
  select(elements: (id: string) => unknown, level: AiLevel): AiResolved[] {
    return registry
      .filter((c) => AiCapabilities.isActive(c, elements))
      .map((c) => AiCapabilities.resolve(c, level));
  },

  /** The AI of the game this state belongs to, for the AI player `level`. */
  assemble(state: GameState, level: AiLevel): AiAssembly {
    const elements = state.getElements();
    return new AiAssembly(
      level,
      AiCapabilities.select((id) => elements.get(id).getOrNull(), level),
    );
  },

  /** Can the AI play a setup with these elements and rules, and how does the player `level`? */
  support(
    elements: Record<string, unknown>,
    rules: Record<string, unknown> = {},
    level: AiLevel = "easy",
  ): AiSupport {
    const claimed = new Set<string>();
    const claimedRules = new Set<string>();
    for (const c of registry) {
      if (c.supported === false) continue;
      for (const id of c.elements ?? []) claimed.add(id);
      for (const id of c.rules ?? []) claimedRules.add(id);
    }
    const badElements = Object.entries(elements)
      .filter(([id, value]) => isOn(value) && !claimed.has(id))
      .map(([id]) => id);
    const badRules = Object.keys(rules).filter((id) => !claimedRules.has(id));
    return {
      ok: badElements.length === 0,
      elements: badElements,
      rules: badRules,
      capabilities: AiCapabilities.select((id) => elements[id], level).map((r) => ({
        id: r.capability.id,
        level: r.level,
      })),
    };
  },

  /** Everything a client needs to know what the AI plays, without a game. */
  manifest(): AiManifest {
    const elements: string[] = [];
    const rules: string[] = [];
    const capabilities = registry.map((c) => {
      const supported = c.supported !== false;
      if (supported) {
        for (const id of c.elements ?? []) if (!elements.includes(id)) elements.push(id);
        for (const id of c.rules ?? []) if (!rules.includes(id)) rules.push(id);
      }
      return {
        id: c.id,
        always: c.always === true,
        supported,
        elements: [...(c.elements ?? [])],
        rules: [...(c.rules ?? [])],
        levels: AiCapabilities.levelsOf(c),
        players: { ...c.players },
      };
    });
    return { levels: AI_LEVELS, elements, rules, capabilities };
  },
};
