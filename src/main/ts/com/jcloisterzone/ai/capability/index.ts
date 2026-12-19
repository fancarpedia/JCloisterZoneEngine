// Every AiCapability of the engine, registered in one fixed order. The order is the order the
// capabilities are asked in wherever several add to the same sum, so it is part of how the AI
// plays: add new capabilities at the end.
import { AiCapabilities } from "./AiCapabilities.js";
import { AbbeyAiCapability } from "./AbbeyAiCapability.js";
import { AcrobatsAiCapability } from "./AcrobatsAiCapability.js";
import { BarnAiCapability } from "./BarnAiCapability.js";
import { BazaarAiCapability } from "./BazaarAiCapability.js";
import { BigFollowerAiCapability } from "./BigFollowerAiCapability.js";
import { BigTopAiCapability } from "./BigTopAiCapability.js";
import { BridgeAiCapability } from "./BridgeAiCapability.js";
import { BuilderAiCapability } from "./BuilderAiCapability.js";
import { CastleAiCapability } from "./CastleAiCapability.js";
import { CathedralAiCapability } from "./CathedralAiCapability.js";
import { ChurchAiCapability } from "./ChurchAiCapability.js";
import { CoreAiCapability } from "./CoreAiCapability.js";
import { CountAiCapability } from "./CountAiCapability.js";
import { DragonAiCapability } from "./DragonAiCapability.js";
import { FairyAiCapability } from "./FairyAiCapability.js";
import { FarmersAiCapability } from "./FarmersAiCapability.js";
import { HillAiCapability } from "./HillAiCapability.js";
import { InnAiCapability } from "./InnAiCapability.js";
import { KingAiCapability } from "./KingAiCapability.js";
import { LabyrinthAiCapability } from "./LabyrinthAiCapability.js";
import { MayorAiCapability } from "./MayorAiCapability.js";
import { PigAiCapability } from "./PigAiCapability.js";
import { PigHerdAiCapability } from "./PigHerdAiCapability.js";
import { PortalAiCapability } from "./PortalAiCapability.js";
import { PrincessAiCapability } from "./PrincessAiCapability.js";
import { RingmasterAiCapability } from "./RingmasterAiCapability.js";
import { RiverAiCapability } from "./RiverAiCapability.js";
import { RobberAiCapability } from "./RobberAiCapability.js";
import { ShepherdAiCapability } from "./ShepherdAiCapability.js";
import { ShrineAiCapability } from "./ShrineAiCapability.js";
import { TowerAiCapability } from "./TowerAiCapability.js";
import { TradersAiCapability } from "./TradersAiCapability.js";
import { VineyardAiCapability } from "./VineyardAiCapability.js";
import { WagonAiCapability } from "./WagonAiCapability.js";
import { WaterfallAiCapability } from "./WaterfallAiCapability.js";
import { WellAiCapability } from "./WellAiCapability.js";
import { WindRoseAiCapability } from "./WindRoseAiCapability.js";

import { GardenAiCapability } from "./GardenAiCapability.js";
import { AbbotAiCapability } from "./AbbotAiCapability.js";
import { PhantomAiCapability } from "./PhantomAiCapability.js";
import { MageWitchAiCapability } from "./MageWitchAiCapability.js";
import { GoldAiCapability } from "./GoldAiCapability.js";
import { FerryAiCapability } from "./FerryAiCapability.js";
import { TunnelAiCapability } from "./TunnelAiCapability.js";
import { FestivalAiCapability } from "./FestivalAiCapability.js";
import { SiegeAiCapability } from "./SiegeAiCapability.js";
import { FamiliesAiCapability } from "./FamiliesAiCapability.js";
import { RobbersSonAiCapability } from "./RobbersSonAiCapability.js";
import { LaPorxadaAiCapability } from "./LaPorxadaAiCapability.js";
import { FlowersAiCapability } from "./FlowersAiCapability.js";
import { MarketplaceAiCapability } from "./MarketplaceAiCapability.js";
import { DonkeyAiCapability } from "./DonkeyAiCapability.js";
import { WindmillAiCapability } from "./WindmillAiCapability.js";
import { MeteoriteAiCapability } from "./MeteoriteAiCapability.js";
import { FishHutAiCapability } from "./FishHutAiCapability.js";
import { FishermenAiCapability } from "./FishermenAiCapability.js";
import { WatchtowerAiCapability } from "./WatchtowerAiCapability.js";
import { CourierAiCapability } from "./CourierAiCapability.js";
import { CornCircleAiCapability } from "./CornCircleAiCapability.js";
import { FlierAiCapability } from "./FlierAiCapability.js";
import { RussianTrapAiCapability } from "./RussianTrapAiCapability.js";
import { YagaAiCapability } from "./YagaAiCapability.js";
import { GamblersLuckAiCapability } from "./GamblersLuckAiCapability.js";
import { MonasteriesAiCapability } from "./MonasteriesAiCapability.js";
import { ClericAiCapability } from "./ClericAiCapability.js";
import { SerfAiCapability } from "./SerfAiCapability.js";
import { KingdomPalaceAiCapability } from "./KingdomPalaceAiCapability.js";
import { BardsLuteAiCapability } from "./BardsLuteAiCapability.js";
import { DecinskySneznikAiCapability } from "./DecinskySneznikAiCapability.js";
import { LittleBuildingsAiCapability } from "./LittleBuildingsAiCapability.js";
import { ObeliskAiCapability } from "./ObeliskAiCapability.js";
import { MiniFollowerAiCapability } from "./MiniFollowerAiCapability.js";
import { CurdCheeseAiCapability } from "./CurdCheeseAiCapability.js";
import { RoyalPrivilegesAiCapability } from "./RoyalPrivilegesAiCapability.js";
import { BlackFairyAiCapability } from "./BlackFairyAiCapability.js";
for (const capability of [
  CoreAiCapability,
  FarmersAiCapability,
  BigFollowerAiCapability,
  InnAiCapability,
  CathedralAiCapability,
  BuilderAiCapability,
  PigAiCapability,
  PigHerdAiCapability,
  TradersAiCapability,
  ShrineAiCapability,
  WellAiCapability,
  WaterfallAiCapability,
  RiverAiCapability,
  WindRoseAiCapability,
  LabyrinthAiCapability,
  ChurchAiCapability,
  DragonAiCapability,
  TowerAiCapability,
  AbbeyAiCapability,
  BarnAiCapability,
  MayorAiCapability,
  WagonAiCapability,
  KingAiCapability,
  RobberAiCapability,
  CountAiCapability,
  BridgeAiCapability,
  CastleAiCapability,
  BazaarAiCapability,
  ShepherdAiCapability,
  HillAiCapability,
  VineyardAiCapability,
  BigTopAiCapability,
  AcrobatsAiCapability,
  RingmasterAiCapability,
  FairyAiCapability,
  PrincessAiCapability,
  PortalAiCapability,
  GardenAiCapability,
  AbbotAiCapability,
  PhantomAiCapability,
  MageWitchAiCapability,
  GoldAiCapability,
  FerryAiCapability,
  TunnelAiCapability,
  FestivalAiCapability,
  SiegeAiCapability,
  FamiliesAiCapability,
  RobbersSonAiCapability,
  LaPorxadaAiCapability,
  FlowersAiCapability,
  MarketplaceAiCapability,
  DonkeyAiCapability,
  WindmillAiCapability,
  MeteoriteAiCapability,
  FishHutAiCapability,
  FishermenAiCapability,
  WatchtowerAiCapability,
  CourierAiCapability,
  CornCircleAiCapability,
  FlierAiCapability,
  RussianTrapAiCapability,
  YagaAiCapability,
  GamblersLuckAiCapability,
  MonasteriesAiCapability,
  ClericAiCapability,
  SerfAiCapability,
  KingdomPalaceAiCapability,
  BardsLuteAiCapability,
  DecinskySneznikAiCapability,
  LittleBuildingsAiCapability,
  ObeliskAiCapability,
  MiniFollowerAiCapability,
  CurdCheeseAiCapability,
  RoyalPrivilegesAiCapability,
  BlackFairyAiCapability,
]) {
  AiCapabilities.register(capability);
}

export { AiCapabilities };
