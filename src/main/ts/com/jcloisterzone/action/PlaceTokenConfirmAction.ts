import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** Confirms a just-placed token (answered by PLACE_TOKEN_CONFIRM). */
export class PlaceTokenConfirmAction extends AbstractPlayerAction<void> {
  static readonly simpleName = "PlaceTokenConfirmAction";

  constructor() {
    super(null);
  }
}
