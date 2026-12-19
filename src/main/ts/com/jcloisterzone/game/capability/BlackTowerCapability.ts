import { Capability } from "../Capability.js";

/**
 * Black Tower variant (affects Tower piece distribution).
 * A marker capability: it has no model or behaviour of its own;
 * TowerCapability.onStartGame checks hasCapability(BlackTowerCapability).
 */
export class BlackTowerCapability extends Capability<void> {}

Capability.register(BlackTowerCapability);
