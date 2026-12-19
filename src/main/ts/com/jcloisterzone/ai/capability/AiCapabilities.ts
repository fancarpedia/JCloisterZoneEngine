import type { GameState } from "../../game/state/GameState.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import type { Player } from "../../Player.js";
import type { AiContext } from "./AiContext.js";

/**
 * AiCapabilities: what the AI knows, one capability per game element.
 *
 * The AI of a game is not one fixed ranking per level. It is assembled from the AiCapabilities
 * of the elements that are switched on in that game (`setup.elements`: farmers, big-follower,
 * inn, cathedral, builder, ...), so every combination of elements gets exactly the AI it needs:
 * the base game with or without farmers, the big follower without the Inns & Cathedrals tiles.
 *
 * Every capability is one file in this folder and defines its LEVELS in that file. `easy` is
 * always defined. A level that is missing falls down to the next lower one that exists: combo
 * plays it at medium, medium at easy ({@link AiCapabilities.resolve}, the only place that knows).
 *
 * What the AI is offered for follows from the same data: a game can have AI players when every
 * element switched on is claimed by a registered capability ({@link AiCapabilities.support}),
 * and {@link AiCapabilities.manifest} tells a client the same without running a game.
 *
 * Adding a capability: a new file `XyzAiCapability.ts` that exports an {@link AiCapability}
 * (its id, the elements it plays, its levels), and one line in `index.ts`.
 */

/** The AI levels, weakest first. */
export type AiLevel = "easy" | "medium" | "combo";

export const AI_LEVELS: readonly AiLevel[] = ["easy", "medium", "combo"];

/** The level a request asks for. No level, or one this engine does not know (a request from an
 *  older client, a level of a newer one) is "easy" - the AI every client has always had. */
export function parseAiLevel(level: unknown): AiLevel {
  return level === "medium" || level === "combo" ? level : "easy";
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
  /** For a look-ahead AI (combo), about the opponent's answer it plays out. */
  lookahead?: {
    /** false: this move of the opponent is not worth searching. */
    keepOpponentOption?(state: GameState, msg: ReplayableMessage): boolean;
  };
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
  /** Its levels. Easy is always defined; a missing one falls down (combo → medium → easy). */
  levels: { easy: AiCapabilityLevel; medium?: AiCapabilityLevel; combo?: AiCapabilityLevel };
}

/** A capability at the level it is really played at. */
export interface AiResolved {
  capability: AiCapability;
  /** The level asked for. */
  asked: AiLevel;
  /** The level that is defined and used (the asked one, or the next lower). */
  level: AiLevel;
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
  /** The capabilities of this game with the level each is really played at. */
  capabilities: Array<{ id: string; level: AiLevel }>;
}

export interface AiManifest {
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
    /** The levels this capability defines itself. */
    levels: AiLevel[];
  }>;
}

/** Is a value of `setup.elements` switched on? (a count above 0, true, a variant name) */
function isOn(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return false;
  if (typeof value === "number") return value > 0;
  if (typeof value === "string") return value !== "" && value !== "0" && value !== "false";
  return true;
}

/** The capabilities of one game at one level, ready to rate and to list moves. */
export class AiAssembly {
  readonly level: AiLevel;
  readonly parts: readonly AiResolved[];
  /** All terms of all parts, in the order they are summed. */
  readonly terms: readonly AiTerm[];
  private readonly prepares: Array<(ctx: AiContext) => void> = [];
  private readonly extensions = new Map<string, AiExtension[]>();
  private readonly optionSources: Array<(state: GameState, player: Player) => ReplayableMessage[]> = [];
  private readonly opponentFilters: Array<(state: GameState, msg: ReplayableMessage) => boolean> = [];

  constructor(level: AiLevel, parts: AiResolved[]) {
    this.level = level;
    this.parts = parts;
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
}

const registry: AiCapability[] = [];

export const AiCapabilities = {
  /** Registers a capability. The order of registration is the order the capabilities are
   *  asked in (index.ts registers them all, in one fixed order). */
  register(capability: AiCapability): void {
    if (registry.some((c) => c.id === capability.id)) {
      throw new Error("AiCapability registered twice: " + capability.id);
    }
    registry.push(capability);
  },

  all(): readonly AiCapability[] {
    return registry;
  },

  /** The capability at `level`, or at the next lower level it defines: combo → medium → easy. */
  resolve(capability: AiCapability, level: AiLevel): AiResolved {
    for (let i = AI_LEVELS.indexOf(level); i >= 0; i--) {
      const used = AI_LEVELS[i]!;
      const def = capability.levels[used];
      if (def !== undefined) return { capability, asked: level, level: used, def };
    }
    throw new Error("AiCapability without an easy level: " + capability.id);
  },

  /** Is the capability part of a game with these elements? */
  isActive(capability: AiCapability, elements: (id: string) => unknown): boolean {
    if (capability.always) return true;
    return (capability.elements ?? []).some((id) => isOn(elements(id)));
  },

  /** The capabilities of a game with these elements, each at the level it is played at. */
  select(elements: (id: string) => unknown, level: AiLevel): AiResolved[] {
    return registry
      .filter((c) => AiCapabilities.isActive(c, elements))
      .map((c) => AiCapabilities.resolve(c, level));
  },

  /** The AI of the game this state belongs to, at `level`. */
  assemble(state: GameState, level: AiLevel): AiAssembly {
    const elements = state.getElements();
    return new AiAssembly(
      level,
      AiCapabilities.select((id) => elements.get(id).getOrNull(), level),
    );
  },

  /** Can the AI play a setup with these elements and rules, and how at `level`? */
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
        levels: AI_LEVELS.filter((l) => c.levels[l] !== undefined),
      };
    });
    return { levels: AI_LEVELS, elements, rules, capabilities };
  },
};
