import type { Player } from "../Player.js";
import type { Position } from "../board/Position.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { Feature } from "../feature/Feature.js";
import type { Token } from "../game/Token.js";
import type { Vector } from "../../../io/vavr/SeqTypes.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** A player received supply tokens (trade goods, gold, ...). */
export class TokenReceivedEvent extends PlayEvent {
  static readonly simpleName = "TokenReceivedEvent";

  private sourceFeature: Feature | null = null;
  private sourcePositions: Vector<Position> | null = null;
  // TS-only: how many pieces came from each source position (gold taken off several tiles), so the
  // history can draw them back where they lay
  private sourceCounts: ReadonlyArray<readonly [Position, number]> | null = null;
  // TS-only, a holder tile (Cleric, Serf — always count 1): what it was won with (cloisters scored,
  // farmers a barn removed, farm size), and for the Serf's barn variant the barn and the farmers its
  // placement removed (they have left the board; the history draws them back)
  private wonWith: number | null = null;
  private sourceBarn: FeaturePointer | null = null;
  private sourceMeeples: ReadonlyArray<{ readonly type: string; readonly player: number; readonly from: FeaturePointer }> | null = null;
  // TS-only: what was counted for the award without being won (the Serf's farm: the completed cities
  // and castles it supplies), one pointer each
  private sourceInvolved: ReadonlyArray<FeaturePointer> | null = null;
  // TS-only: the places of the feature it was won with as they were then (the Serf's farm as it was
  // established — it may grow later)
  private sourcePlaces: ReadonlyArray<FeaturePointer> | null = null;

  constructor(
    metadata: PlayEventMeta,
    private readonly player: Player,
    private readonly token: Token,
    private readonly count: number,
  ) {
    super(metadata);
  }

  getToken(): Token {
    return this.token;
  }
  getPlayer(): Player {
    return this.player;
  }
  getCount(): number {
    return this.count;
  }
  getSourceFeature(): Feature | null {
    return this.sourceFeature;
  }
  setSourceFeature(sourceFeature: Feature | null): void {
    this.sourceFeature = sourceFeature;
  }
  getSourcePositions(): Vector<Position> | null {
    return this.sourcePositions;
  }
  setSourcePositions(sourcePositions: Vector<Position> | null): void {
    this.sourcePositions = sourcePositions;
  }
  getSourceCounts(): ReadonlyArray<readonly [Position, number]> | null {
    return this.sourceCounts;
  }
  setSourceCounts(sourceCounts: ReadonlyArray<readonly [Position, number]> | null): void {
    this.sourceCounts = sourceCounts;
  }
  getWonWith(): number | null {
    return this.wonWith;
  }
  setWonWith(wonWith: number | null): void {
    this.wonWith = wonWith;
  }
  getSourceBarn(): FeaturePointer | null {
    return this.sourceBarn;
  }
  setSourceBarn(sourceBarn: FeaturePointer | null): void {
    this.sourceBarn = sourceBarn;
  }
  getSourcePlaces(): ReadonlyArray<FeaturePointer> | null {
    return this.sourcePlaces;
  }

  setSourcePlaces(sourcePlaces: ReadonlyArray<FeaturePointer> | null): void {
    this.sourcePlaces = sourcePlaces;
  }

  getSourceInvolved(): ReadonlyArray<FeaturePointer> | null {
    return this.sourceInvolved;
  }

  setSourceInvolved(sourceInvolved: ReadonlyArray<FeaturePointer> | null): void {
    this.sourceInvolved = sourceInvolved;
  }

  getSourceMeeples(): ReadonlyArray<{ readonly type: string; readonly player: number; readonly from: FeaturePointer }> | null {
    return this.sourceMeeples;
  }
  setSourceMeeples(
    sourceMeeples: ReadonlyArray<{ readonly type: string; readonly player: number; readonly from: FeaturePointer }> | null,
  ): void {
    this.sourceMeeples = sourceMeeples;
  }
}
