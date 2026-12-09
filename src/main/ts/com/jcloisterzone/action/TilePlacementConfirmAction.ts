import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** Confirm a tile placement (Meteorites) — the crater tile must be confirmed before the
 *  meteorite-impact die is rolled. `royalPrivilege`: the tile lies on a Royal Privilege token, so
 *  the confirmation is the player choosing the token's rotation (TILE_CONFIRM `rotation`). */
export class TilePlacementConfirmAction extends AbstractPlayerAction<void> {
  static readonly simpleName = "TilePlacementConfirmAction";

  private readonly royalPrivilege: boolean;

  constructor(royalPrivilege = false) {
    super(null);
    this.royalPrivilege = royalPrivilege;
  }

  isRoyalPrivilege(): boolean {
    return this.royalPrivilege;
  }
}
