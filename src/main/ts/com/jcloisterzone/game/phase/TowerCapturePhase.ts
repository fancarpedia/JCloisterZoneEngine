import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import type { ClassToken } from "../../../../lang/Class.js";
import type { Arr, List } from "../../../../io/vavr/SeqTypes.js";
import { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import type { Position } from "../../board/Position.js";
import type { TowerReach } from "../../event/FollowerCaptured.js";
import { Castle } from "../../feature/Castle.js";
import { Tower } from "../../feature/Tower.js";
import { Follower } from "../../figure/Follower.js";
import type { Player } from "../../Player.js";
import { CaptureFollowerAction } from "../../action/CaptureFollowerAction.js";
import { SelectPrisonerToExchangeAction } from "../../action/SelectPrisonerToExchangeAction.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import { TokenPlacedEvent } from "../../event/TokenPlacedEvent.js";
import type { CaptureFollowerMessage } from "../../io/message/CaptureFollowerMessage.js";
import { CaptureFollowerMessage as CaptureFollowerMessageClass } from "../../io/message/CaptureFollowerMessage.js";
import type { ExchangeFollowerChoiceMessage } from "../../io/message/ExchangeFollowerChoiceMessage.js";
import { ExchangeFollowerChoiceMessage as ExchangeFollowerChoiceMessageClass } from "../../io/message/ExchangeFollowerChoiceMessage.js";
import { CaptureMeeple } from "../../reducers/CaptureMeeple.js";
import { PrisonersExchage } from "../../reducers/PrisonersExchage.js";
import type { PayRansomMessage } from "../../io/message/PayRansomMessage.js";
import type { Capability } from "../Capability.js";
import { TowerCapability } from "../capability/TowerCapability.js";
import { ActionsState } from "../state/ActionsState.js";
import type { GameState } from "../state/GameState.js";
import { Phase, type PhaseHandler } from "./Phase.js";
import type { StepResult } from "./StepResult.js";

const TOWER_CLS = TowerCapability as unknown as ClassToken<Capability<Arr<List<Follower>>>>;

/** After a tower piece is placed, offers the follower(s) in range to capture. */
export class TowerCapturePhase extends Phase {
  static readonly simpleName = "TowerCapturePhase";

  enter(state: GameState): StepResult {
    const event = state.getEvents().last() as TokenPlacedEvent;
    const token = event.getToken() as TowerCapability.TowerToken;
    const ptr = event.getPointer() as FeaturePointer;
    const tower = state.getFeature(ptr) as Tower;
    const towerHeight = tower.getPieces().size();
    const towerPos = ptr.getPosition();
    const isStraight = token === TowerCapability.TowerToken.TOWER_PIECE;

    const opts: MeeplePointer[] = [];
    for (const t of state.getDeployedMeeples()) {
      const m = t._1;
      const fp = t._2;
      if (!(m instanceof Follower)) continue;
      if (!TowerCapturePhase.inReach(isStraight, towerPos, towerHeight, fp.getPosition())) continue;
      if (state.getFeature(fp) instanceof Castle) continue;
      opts.push(new MeeplePointer(fp, m.getId()));
    }

    if (opts.length === 0) return this.next(state);

    const options: Set<MeeplePointer> = HashSet.ofAll(opts);
    state = state.setPlayerActions(
      new ActionsState(
        state.getTurnPlayer()!,
        new CaptureFollowerAction(options) as unknown as PlayerAction<unknown>,
        true,
      ),
    );
    return this.promote(state);
  }

  /** A tower piece reaches along its lines (straight: the row and column; black: the diagonals) as
   *  far as the tower is high. */
  static inReach(isStraight: boolean, towerPos: Position, height: number, pos: Position): boolean {
    const aligned = isStraight
      ? pos.x === towerPos.x || pos.y === towerPos.y
      : Math.abs(pos.x - towerPos.x) === Math.abs(pos.y - towerPos.y);
    if (!aligned) return false;
    const dist = isStraight ? pos.squareDistance(towerPos) : pos.diagonalDistance(towerPos);
    return dist <= height;
  }

  /** What a tower reaches now, its piece just placed: the piece, the height and the placed tiles in
   *  its reach (recorded on the placement and the capture, so the history shows the board as it
   *  was). */
  static reachOf(state: GameState, ptr: FeaturePointer, token: TowerCapability.TowerToken): TowerReach {
    const height = (state.getFeature(ptr) as Tower).getPieces().size();
    const isStraight = token === TowerCapability.TowerToken.TOWER_PIECE;
    const range: Position[] = [];
    for (const t of state.getPlacedTiles()) {
      if (TowerCapturePhase.inReach(isStraight, ptr.getPosition(), height, t._1)) range.push(t._1);
    }
    return { piece: token.name(), height, range };
  }

  handleCaptureFollower(state: GameState, msg: CaptureFollowerMessage): StepResult {
    const ptr = msg.getPointer()!;
    const player = state.getActivePlayer()!;
    const meeple = state
      .getDeployedMeeples()
      .find((m) => ptr.match(m._1))
      .map((t) => t._1)
      .getOrNull() as Follower | null;
    if (meeple === null) throw new Error("Pointer doesn't match any meeple");
    // only a follower in the tower's reach, as offered
    this.offeredAction(state, CaptureFollowerAction, (a) => this.hasOption(a, ptr));
    // the tower that captures: the one whose piece was just placed (the event that led here)
    const towerPlaced = state
      .getEvents()
      .reverse()
      .find((e) => e instanceof TokenPlacedEvent && e.getPointer() instanceof FeaturePointer)
      .getOrNull() as TokenPlacedEvent | null;
    const tower = towerPlaced ? (towerPlaced.getPointer() as FeaturePointer) : null;
    const reach = towerPlaced
      ? towerPlaced.getReach() ??
        TowerCapturePhase.reachOf(state, tower!, towerPlaced.getToken() as TowerCapability.TowerToken)
      : null;
    state = new CaptureMeeple(meeple, tower, reach).apply(state);

    // skip exchange when the player's OWN follower was captured
    if (!player.equals(meeple.getPlayer())) {
      return this.exchangeOrChoose(state, player, meeple);
    }
    state = this.clearActions(state);
    return this.next(state);
  }

  /** The prisoner exchange for a just captured opponent follower, from the jailer's prison AS
   *  IT IS NOW: nothing of the player's there → no exchange; one follower type → exchanged
   *  automatically; more types → the player chooses (SelectPrisonerToExchangeAction). */
  private exchangeOrChoose(state: GameState, player: Player, meeple: Follower): StepResult {
    const captured = this.getPrisonersCapturedBy(state, player, meeple.getPlayer());
    // group prisoners by follower class
    const byClass = new globalThis.Map<unknown, Follower[]>();
    for (const f of captured) {
      const k = f.constructor;
      (byClass.get(k) ?? byClass.set(k, []).get(k)!).push(f);
    }
    if (byClass.size === 1) {
      // only one follower type captured → exchange automatically
      const exchangeFor = [...byClass.values()][0][0];
      state = new PrisonersExchage(meeple, exchangeFor).apply(state);
    } else if (byClass.size > 1) {
      let options: Set<Follower> = HashSet.empty<Follower>();
      for (const list of byClass.values()) options = options.add(list[0]);
      const action = new SelectPrisonerToExchangeAction(meeple, options);
      state = state.setPlayerActions(
        new ActionsState(player, action as unknown as PlayerAction<unknown>, false),
      );
      return this.promote(state);
    }
    state = this.clearActions(state);
    return this.next(state);
  }

  /** No ransom while the prisoner exchange choice is open: the exchange belongs to the capture
   *  and must be settled first (a ransom paid meanwhile used to leave the bought-back follower
   *  among the choices). The client disables the ransom click then ('exchange-pending').
   *  Otherwise the usual ransom handling. */
  override handlePayRansom(state: GameState, msg: PayRansomMessage): StepResult {
    const pending = state.getPlayerActions()?.getActions()
      .find((a) => a instanceof SelectPrisonerToExchangeAction)
      .getOrNull() ?? null;
    if (pending !== null) {
      throw new Error("Ransom cannot be paid before the prisoner exchange is chosen.");
    }
    return super.handlePayRansom(state, msg);
  }

  handleExchangeFollowerChoice(state: GameState, msg: ExchangeFollowerChoiceMessage): StepResult {
    const action = (state.getPlayerActions()?.getActions()
      .find((a) => a instanceof SelectPrisonerToExchangeAction)
      .getOrNull() ?? null) as SelectPrisonerToExchangeAction | null;
    if (action === null) throw new Error("No prisoner exchange is pending");

    const follower = action.getJustCapturedFollower(); // the opponent's follower just captured
    const jailer = follower.getPlayer(); // holds the prisoners to exchange for it
    const owner = state.getActivePlayer()!; // chooses which of their own prisoners comes back

    // it must be one of the offered choices...
    const offered = action.getOptions().find((f) => f.getId() === msg.getMeepleId()).getOrNull();
    if (offered === null) throw new Error("Not an offered prisoner: " + msg.getMeepleId());
    // ...and STILL in the jailer's prison: a ransom paid meanwhile may have freed it, and an
    // "exchange" for a free follower would release the captured one for nothing
    const exchangeFor = this.getPrisonersCapturedBy(state, owner, jailer)
      .find((f) => f.getId() === msg.getMeepleId())
      .getOrNull();
    if (exchangeFor === null) throw new Error("Prisoner is no longer captured: " + msg.getMeepleId());

    state = new PrisonersExchage(follower, exchangeFor).apply(state);
    state = this.clearActions(state);
    return this.next(state);
  }

  private getPrisonersCapturedBy(
    state: GameState,
    owner: Player,
    jailer: Player,
  ): List<Follower> {
    return state
      .getCapabilityModel<Arr<List<Follower>>>(TOWER_CLS)!
      .get(jailer.getIndex())
      .filter((f) => f.getPlayer().equals(owner)) as List<Follower>;
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(CaptureFollowerMessageClass, this.handleCaptureFollower);
    m.set(ExchangeFollowerChoiceMessageClass, this.handleExchangeFollowerChoice);
    return m;
  }
}
