// The game setups and the seeded random shared by the AI scripts (ai-match.mjs, ai-record.mjs).

// The City of Carcassonne: twelve tiles, four by three, in place of the start tile
const COUNT_START = [];
for (let i = 0; i < 12; i++) COUNT_START.push({ tile: "CO/" + (i + 1), x: (i % 4) - 2, y: Math.floor(i / 4) - 1, rotation: 0 });

export const CONFIGS = {
  basic: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true },
  },
  nofarm: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7 },
  },
  inns: {
    xmls: ["basic.xml", "inns_and_cathedrals.xml"],
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1 },
    elements: { "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true },
  },
  // Inns & Cathedrals with the C3.1 rule: an unfinished inn road or cathedral city scores as a plain one
  innsc31: {
    xmls: ["basic.xml", "inns_and_cathedrals.xml"],
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1 },
    elements: { "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true },
    rules: { "inn-and-cathedral-final-scoring": "ignore" },
  },
  tb: {
    xmls: ["basic.xml", "traders_and_builders.xml"],
    sets: { "basic:1": 1, "traders-and-builders:1": 1 },
    elements: { "small-follower": 7, farmers: true, builder: 1, pig: 1, traders: true, "pig-herd": true },
  },
  // The Tower (Exp. 4)
  tower: {
    xmls: ["basic.xml", "tower.xml"],
    sets: { "basic:1": 1, "tower:1": 1 },
    elements: { "small-follower": 7, farmers: true, tower: 1 },
  },
  // ...with the Black Tower fan expansion (black and white floors)
  blacktower: {
    xmls: ["basic.xml", "tower.xml"],
    sets: { "basic:1": 1, "tower:1": 1 },
    elements: { "small-follower": 7, farmers: true, tower: 1, "black-tower": 1 },
  },
  // Abbey & Mayor (Exp. 5); the wagon moves by the C2 rule unless `rules` says C1
  am: {
    xmls: ["basic.xml", "abbey_and_mayor.xml"],
    sets: { "basic:1": 1, "abbey-and-mayor:1": 1 },
    elements: { "small-follower": 7, farmers: true, abbey: 1, barn: 1, mayor: 1, wagon: 1 },
  },
  amc1: {
    xmls: ["basic.xml", "abbey_and_mayor.xml"],
    sets: { "basic:1": 1, "abbey-and-mayor:1": 1 },
    elements: { "small-follower": 7, farmers: true, abbey: 1, barn: 1, mayor: 1, wagon: 1 },
    rules: { "wagon-move": "C1" },
  },
  // smoke setups of the expansions still to get their AiCapabilities
  kr: {
    xmls: ["basic.xml", "king_and_robber.xml"],
    sets: { "basic:1": 1, "king-and-robber:1": 1 },
    elements: { "small-follower": 7, farmers: true, king: true, robber: true },
  },
  count: {
    xmls: ["basic.xml", "count.xml"],
    sets: { "basic:1": 1, count: 1 },
    elements: { "small-follower": 7, farmers: true, count: 1 },
    start: COUNT_START,
  },
  bcb: {
    xmls: ["basic.xml", "bridges_castles_and_bazaars.xml"],
    sets: { "basic:1": 1, "bridges-castles-and-bazaars:1": 1 },
    elements: { "small-follower": 7, farmers: true, bridge: 3, castle: 3, bazaar: true },
  },
  hs: {
    xmls: ["basic.xml", "hills_and_sheep.xml"],
    sets: { "basic:1": 1, "hills-and-sheep:1": 1 },
    elements: { "small-follower": 7, farmers: true, shepherd: 1, hill: true, vineyard: true },
  },
  bigtop: {
    xmls: ["basic.xml", "under_the_big_top.xml"],
    sets: { "basic:1": 1, "under-the-big-top:1": 1 },
    elements: { "small-follower": 7, farmers: true, "big-top": 1, ringmaster: 1, acrobats: true },
  },
  pd: {
    xmls: ["basic.xml", "princess_and_dragon.xml"],
    sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
    elements: { "small-follower": 7, farmers: true, dragon: 1, fairy: 1, princess: true, portal: true },
  },
  // the pieces after the big expansions: one setup per piece or small expansion
  // The Cult: shrines and the monastery challenge
  cult: {
    xmls: ["basic.xml", "cult.xml"],
    sets: { "basic:1": 1, "cult/6": 1 },
    elements: { "small-follower": 7, farmers: true, shrine: true },
  },
  // gardens, the abbot and vineyards, with the vineyards counted for gardens too
  abbotvine: {
    xmls: ["basic.xml", "hills_and_sheep.xml"],
    sets: { "basic:2": 1, "hills-and-sheep:1": 1 },
    elements: { "small-follower": 7, farmers: true, garden: true, abbot: 1, vineyard: true },
    rules: { "vineyards-for-garden": true },
  },
  garden: {
    xmls: ["basic.xml"],
    sets: { "basic:2": 1 },
    elements: { "small-follower": 7, farmers: true, garden: true, abbot: 1 },
  },
  // gardens and the abbot with the hills, which hide tiles under them (round 25)
  abbothill: {
    xmls: ["basic.xml", "hills_and_sheep.xml"],
    sets: { "basic:2": 1, "hills-and-sheep:1": 1 },
    elements: { "small-follower": 7, farmers: true, garden: true, abbot: 1, hill: true },
  },
  phantom: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, phantom: 1 },
  },
  mage: {
    xmls: ["basic.xml", "mage_and_witch.xml"],
    sets: { "basic:1": 1, "mage-and-witch:1": 1 },
    elements: { "small-follower": 7, farmers: true, mage: 1, witch: 1 },
  },
  gold: {
    xmls: ["basic.xml", "goldmines.xml"],
    sets: { "basic:1": 1, "goldmines": 1 },
    elements: { "small-follower": 7, farmers: true, gold: true },
  },
  ferry: {
    xmls: ["basic.xml", "ferries.xml"],
    sets: { "basic:1": 1, "ferries": 1 },
    elements: { "small-follower": 7, farmers: true, ferry: 8 },
  },
  festival: {
    xmls: ["basic.xml", "festival.xml"],
    sets: { "basic:1": 1, "festival": 1 },
    elements: { "small-follower": 7, farmers: true, festival: true },
  },
  siege: {
    xmls: ["basic.xml", "siege.xml"],
    sets: { "basic:1": 1, "siege/besiegers": 1 },
    elements: { "small-follower": 7, farmers: true, siege: true, escape: true },
  },
  families: {
    xmls: ["basic.xml", "family-feud.xml"],
    sets: { "basic:1": 1, "family-feud": 1 },
    elements: { "small-follower": 7, farmers: true, families: true },
  },
  robbersson: {
    xmls: ["basic.xml", "robbers-son.xml"],
    sets: { "basic:1": 1, "robbers-son": 1 },
    elements: { "small-follower": 7, farmers: true, "robbers-son": true },
  },
  porxada: {
    xmls: ["basic.xml", "la-porxada.xml"],
    sets: { "basic:1": 1, "la-porxada": 1 },
    elements: { "small-follower": 7, farmers: true, "la-porxada": true },
  },
  village: {
    xmls: ["basic.xml", "village-life.xml"],
    sets: { "basic:1": 1, "village-life": 1 },
    elements: { "small-follower": 7, farmers: true, flowers: true, marketplace: true, donkey: 1, windmill: 1 },
  },
  meteorite: {
    xmls: ["basic.xml", "meteorites.xml"],
    sets: { "basic:1": 1, "meteorites": 1 },
    elements: { "small-follower": 7, farmers: true, meteorite: true },
  },
  fishhut: {
    xmls: ["basic.xml", "river.xml", "fish-huts.xml"],
    sets: { "basic:1": 1, "river/1:1": 1, "fish-huts/river": 1 },
    elements: { "small-follower": 7, farmers: true, fishhut: true, river: true },
  },
  fishermen: {
    xmls: ["basic.xml", "fishermen.xml"],
    sets: { "basic:1": 1, "fishermen": 1 },
    elements: { "small-follower": 7, farmers: true, fishermen: true },
  },
  // Darmstadt: three sets of its three tiles, so that the churches come often enough to measure
  church: {
    xmls: ["basic.xml", "darmstadt.xml"],
    sets: { "basic:1": 1, "darmstadt": 3 },
    elements: { "small-follower": 7, farmers: true, church: true },
  },
  watchtower: {
    xmls: ["basic.xml", "watchtowers.xml"],
    sets: { "basic:1": 1, "watchtowers": 1 },
    elements: { "small-follower": 7, farmers: true, watchtower: true },
  },
  courier: {
    xmls: ["basic.xml", "the-courier.xml"],
    sets: { "basic:1": 1, "the-courier": 1 },
    elements: { "small-follower": 7, farmers: true, courier: 1 },
  },
  tunnel: {
    xmls: ["basic.xml", "tunnel.xml"],
    sets: { "basic:1": 1, "tunnel": 1 },
    elements: { "small-follower": 7, farmers: true, tunnel: 2 },
  },
  corn: {
    xmls: ["basic.xml", "corn_circles.xml"],
    sets: { "basic:1": 1, "corn-circles/1": 1, "corn-circles/2": 1 },
    elements: { "small-follower": 7, farmers: true, "corn-circle": true },
  },
  flier: {
    xmls: ["basic.xml", "flier.xml"],
    sets: { "basic:1": 1, "flier:1": 1 },
    elements: { "small-follower": 7, farmers: true, flier: true },
  },
  russian: {
    xmls: ["basic.xml", "russian_promos.xml"],
    sets: { "basic:1": 1, "russian-promos/2013": 1, "russian-promos/2016": 1 },
    elements: { "small-follower": 7, farmers: true, yaga: true, "russian-trap": true },
  },
  gamblers: {
    xmls: ["basic.xml", "gamblers-luck.xml"],
    sets: { "basic:1": 1, "gamblers-luck": 1 },
    elements: { "small-follower": 7, farmers: true, gamblersluck: true },
  },
  monasteries: {
    xmls: ["basic.xml", "monasteries.xml"],
    sets: { "basic:1": 1, "monasteries": 1 },
    elements: { "small-follower": 7, farmers: true, monastery: true },
  },
  cleric: {
    xmls: ["basic.xml", "cleric-and-serf.xml"],
    sets: { "basic:1": 1, "cleric-and-serf": 1 },
    elements: { "small-follower": 7, farmers: true, cleric: true, serf: true },
  },
  kingdoms: {
    xmls: ["basic.xml", "the-kingdoms.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "kingdom-palace": 1 },
  },
  bards: {
    xmls: ["basic.xml", "bards-of-carcassonne.xml"],
    sets: { "basic:1": 1, "bards-of-carcassonne": 1 },
    elements: { "small-follower": 7, farmers: true, "bards-lute": true },
  },
  sneznik: {
    xmls: ["basic.xml", "decinsky-sneznik.xml"],
    sets: { "basic:1": 1, "decinsky-sneznik": 1 },
    elements: { "small-follower": 7, farmers: true, "decinsky-sneznik": 1 },
  },
  little: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "little-buildings": 3 },
  },
  obelisk: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, obelisk: 1 },
  },
  mini: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "mini-follower": 3 },
  },
  cheese: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "curd-cheese": true },
  },
  privileges: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "royal-privileges": true },
  },
  blackfairy: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true, "black-fairy": 1 },
  },
  // more tile sets, for the trial games
  citygates: {
    xmls: ["basic.xml", "the-city-gates.xml"],
    sets: { "basic:1": 1, "the-city-gates": 1 },
    elements: { "small-follower": 7, farmers: true, families: true, tunnel: 2 },
  },
  actiontiles: {
    xmls: ["basic.xml", "action-tiles.xml"],
    sets: { "basic:1": 1, "action-tiles": 1 },
    elements: { "small-follower": 7, farmers: true, mage: 1, witch: 1, flier: true },
  },
  fm2: {
    xmls: ["basic.xml", "the-flying-machines-2.xml"],
    sets: { "basic:1": 1, "the-flying-machines-2": 1 },
    elements: { "small-follower": 7, farmers: true, flier: true },
  },
  cathars: {
    xmls: ["basic.xml", "siege.xml"],
    sets: { "basic:1": 1, "siege/cathars": 1 },
    elements: { "small-follower": 7, farmers: true, siege: true, escape: true },
  },
  bigtopc1: {
    xmls: ["basic.xml", "under_the_big_top_c1.xml"],
    sets: { "basic:1": 1, "under-the-big-top-c1": 1 },
    elements: { "small-follower": 7, farmers: true, "big-top": 1, ringmaster: 1, acrobats: true },
  },
  all: {
    xmls: ["basic.xml", "inns_and_cathedrals.xml", "traders_and_builders.xml"],
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1, "traders-and-builders:1": 1 },
    elements: {
      "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true,
      builder: 1, pig: 1, traders: true, "pig-herd": true,
    },
  },
};

/** Round 22: mixes of expansions - the configs above merged (tiles, sets and elements). */
function mix(...names) {
  const parts = names.map((n) => CONFIGS[n]);
  const xmls = [...new Set(parts.flatMap((c) => c.xmls))];
  const sets = Object.assign({}, ...parts.map((c) => c.sets));
  const elements = Object.assign({}, ...parts.map((c) => c.elements));
  const start = parts.find((c) => c.start)?.start;
  return start ? { xmls, sets, elements, start } : { xmls, sets, elements };
}
Object.assign(CONFIGS, {
  mixbb5: mix("inns", "tb", "pd", "tower", "am"),
  mixitp: mix("inns", "tb", "pd"),
  mixtowerpd: mix("tower", "pd"),
  mixhsam: mix("hs", "am"),
  mixkrbcb: mix("kr", "bcb"),
  mixsmall: mix("mage", "little", "phantom", "blackfairy"),
  mixbigtoppd: mix("bigtop", "pd"),
  mixfamtb: mix("families", "tb"),
  // round 23: a long game with the abbey (abbey timing by split games)
  mixbigam: mix("inns", "tb", "am", "kr", "families"),
});

/** Small seeded PRNG (mulberry32), returns floats in [0, 1). */
export function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
