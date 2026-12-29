// Creature Rancher — game content.
// Source: "Creature Rancher" Google Sheet (Content Design + Mapping Tables tabs).
// Entries marked `added: true` fill gaps the sheet left open (e.g. rideable creatures without a mount row).

export const RARITY_ORDER = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
export const RARITY_COLOR = {
  Common: '#c9d3d8', Uncommon: '#5fd068', Rare: '#45a6ff',
  Epic: '#c061ff', Legendary: '#ffae2b', Mythic: '#ff4f6d',
};
export const rarityRank = (r) => RARITY_ORDER.indexOf(r);

export const TAMING = {
  threshold: { Common: 30, Uncommon: 50, Rare: 80, Epic: 120, Legendary: 180 }, // trust needed
  refuse: { Common: 0.05, Uncommon: 0.1, Rare: 0.18, Epic: 0.25, Legendary: 0.3 }, // chance a food is refused
  exp: { Common: 40, Uncommon: 80, Rare: 180, Epic: 400, Legendary: 900 },
  gold: { Common: 10, Uncommon: 25, Rare: 60, Epic: 150, Legendary: 400 },
};
export const SPAWN_WEIGHT = { Common: 60, Uncommon: 25, Rare: 10, Epic: 4, Legendary: 1 };

// ---------------------------------------------------------------- BIOMES (B001–B008) + spawn zones (Z001–Z007)
export const BIOMES = {
  city: {
    key: 'city', id: 'B008', name: 'Neon City Hub', terrain: 'Urban hub', weatherText: 'Clear', weather: 'neon',
    hazard: null, hazardText: 'None', minLevel: 1, levelRange: 'All', feature: 'Warehouse, shops', icon: '🏙️',
    sky: 0x0b0d1f, fog: 0x383958, fogNear: 22, fogFar: 144, hemi: [0xc5d1ff, 0xcf98ac, 1.55], sun: [0xb5cfff, 1.35],
    zones: [], forage: [],
  },
  forest: {
    key: 'forest', id: 'B001', name: 'Greenleaf Forest', terrain: 'Grasslands, trees', weatherText: 'Clear, Rain', weather: 'rain?',
    hazard: null, hazardText: 'None', minLevel: 1, levelRange: '1–10', feature: 'Starter creatures', icon: '🌲',
    sky: 0x9fd6f5, fog: 0x96daf8, fogNear: 24, fogFar: 148, hemi: [0x9fcdff, 0xffdec2, 1.72], sun: [0xffe4aa, 3.15],
    zones: [
      { id: 'Z001', terrain: 'Meadows', density: 'High', rare: 1.0, max: 20 },
      { id: 'Z002', terrain: 'Deep woods', density: 'Medium', rare: 1.3, max: 15 },
    ],
    forage: [
      { item: 'F001', prop: 'bush', count: 16, qty: [1, 2] },
      { item: 'F002', prop: 'root', count: 8, qty: [1, 2] },
    ],
  },
  desert: {
    key: 'desert', id: 'B002', name: 'Sandspire Desert', terrain: 'Sand dunes, ruins', weatherText: 'Heat waves', weather: 'sand',
    hazard: 'heat', hazardText: 'Heat drain', minLevel: 10, levelRange: '10–20', feature: 'Rare burrow creatures', icon: '🏜️',
    sky: 0xf3d9a4, fog: 0xffdda8, fogNear: 22, fogFar: 140, hemi: [0xc9e0ff, 0xffc882, 1.65], sun: [0xffe0a1, 2.0],
    zones: [{ id: 'Z003', terrain: 'Dunes', density: 'Medium', rare: 1.5, max: 12 }],
    forage: [
      { item: 'F002', prop: 'root', count: 10, qty: [1, 2] },
      { gold: [20, 50], prop: 'urn', count: 8 },
    ],
  },
  snow: {
    key: 'snow', id: 'B003', name: 'Frostveil Peaks', terrain: 'Snow, ice cliffs', weatherText: 'Blizzard', weather: 'snow',
    hazard: 'ice', hazardText: 'Slippery ice', minLevel: 20, levelRange: '20–30', feature: 'Ice mounts', icon: '🏔️',
    sky: 0xcfe0ee, fog: 0xd3e4f8, fogNear: 20, fogFar: 115, hemi: [0xabd2ff, 0xdeeaff, 1.55], sun: [0xffeddd, 1.95],
    zones: [{ id: 'Z004', terrain: 'Ice fields', density: 'Low', rare: 1.8, max: 10 }],
    forage: [{ item: 'F004', prop: 'icehole', count: 10, qty: [1, 2] }],
  },
  sea: {
    key: 'sea', id: 'B004', name: 'Coraldeep Sea', terrain: 'Ocean reefs', weatherText: 'Storms', weather: 'rain',
    hazard: 'oxygen', hazardText: 'Oxygen drain', minLevel: 25, levelRange: '25–40', feature: 'Swim mounts', icon: '🌊',
    sky: 0x7fb0d8, fog: 0x8fc6e3, fogNear: 34, fogFar: 208, hemi: [0xb5deff, 0xacdcce, 1.7], sun: [0xfff0cf, 1.85],
    zones: [{ id: 'Z007', terrain: 'Coral reefs', density: 'High', rare: 1.2, max: 18 }],
    forage: [{ item: 'F004', prop: 'fishspot', count: 12, qty: [1, 2] }],
  },
  volcano: {
    key: 'volcano', id: 'B005', name: 'Emberfall Volcano', terrain: 'Lava fields', weatherText: 'Ash storms', weather: 'ash',
    hazard: 'lava', hazardText: 'Burn damage', minLevel: 35, levelRange: '35–50', feature: 'Fire legendary', icon: '🌋',
    sky: 0x3a1f1a, fog: 0x91534e, fogNear: 16, fogFar: 125, hemi: [0xffd5bf, 0xff8c69, 1.4], sun: [0xffac76, 1.6],
    zones: [{ id: 'Z005', terrain: 'Lava rivers', density: 'Very low', rare: 2.5, max: 5 }],
    forage: [{ item: 'F005', prop: 'nuttree', count: 10, qty: [1, 1] }],
  },
  sky: {
    key: 'sky', id: 'B006', name: 'Skyreach Isles', terrain: 'Floating islands', weatherText: 'Wind gusts', weather: 'none',
    hazard: 'fall', hazardText: 'Fall damage', minLevel: 40, levelRange: '40–60', feature: 'Flying mounts', icon: '☁️',
    sky: 0x8fd0ff, fog: 0x7bc4ff, fogNear: 32, fogFar: 200, hemi: [0xc2e8ff, 0xffeccb, 1.55], sun: [0xffe8bb, 1.9],
    zones: [{ id: 'Z006', terrain: 'Floating cliffs', density: 'Low', rare: 2.0, max: 8 }],
    forage: [{ item: 'F006', prop: 'flower', count: 14, qty: [1, 1] }],
  },
  caves: {
    key: 'caves', id: 'B007', name: 'Crystal Hollow', terrain: 'Underground caves', weatherText: 'Mist', weather: 'spores',
    hazard: 'dark', hazardText: 'Vision blur', minLevel: 50, levelRange: '50–70', feature: 'Crystal creatures', icon: '💎',
    sky: 0x0a0812, fog: 0x221d42, fogNear: 6, fogFar: 48, hemi: [0xcabfff, 0xcb99c9, 1.48], sun: [0xd0d5ff, 0.78],
    // Sheet has no spawn zone for caves — added one.
    zones: [{ id: 'Z008', terrain: 'Crystal grottos', density: 'Medium', rare: 1.5, max: 12, added: true }],
    forage: [
      { item: 'F007', prop: 'crystal', count: 6, qty: [1, 1] },
      { item: 'F002', prop: 'root', count: 8, qty: [1, 2] },
    ],
  },
};
export const BIOME_ORDER = ['city', 'forest', 'desert', 'snow', 'sea', 'volcano', 'sky', 'caves'];

// ---------------------------------------------------------------- CREATURES (C001–C015)
// types → which foods they prefer (taming_foods.preferred_creature_type)
// shape/colors/size → procedural low-poly model; spd → wander speed; habitat land|amphi|water
export const CREATURES = {
  C001: { id: 'C001', name: 'Leafbun', species: 'Plant Rabbit', biome: 'forest', rarity: 'Common', rideable: false, role: 'Starter pet', trait: 'Boosts crop growth', types: ['Forest'], shape: 'bunny', colors: [0x8bc34a, 0xfff176], size: 0.7, spd: 2.6, icon: '🐰' },
  C002: { id: 'C002', name: 'Barkhorn', species: 'Forest Deer', biome: 'forest', rarity: 'Uncommon', rideable: true, role: 'Scout mount', trait: 'Fast stamina regen', types: ['Forest'], shape: 'deer', colors: [0x8d6e63, 0x9ccc65], size: 1.25, spd: 3.4, icon: '🦌' },
  C003: { id: 'C003', name: 'Pebbletoad', species: 'Rock Frog', biome: 'forest', rarity: 'Common', rideable: false, role: 'Collector', trait: 'Finds hidden items', types: ['Earth', 'Forest'], shape: 'frog', colors: [0x9e9e9e, 0x7cb342], size: 0.75, spd: 2.0, icon: '🐸' },
  C004: { id: 'C004', name: 'Sandram', species: 'Desert Ram', biome: 'desert', rarity: 'Uncommon', rideable: true, role: 'Charger mount', trait: 'High sprint burst', types: ['Earth'], shape: 'ram', colors: [0xe8d3a8, 0x8d6e63], size: 1.2, spd: 3.2, icon: '🐏' },
  C005: { id: 'C005', name: 'Duneserp', species: 'Sand Serpent', biome: 'desert', rarity: 'Rare', rideable: true, role: 'Dig mount', trait: 'Burrows underground', types: ['Earth', 'Carnivore'], shape: 'serpent', colors: [0xd4a056, 0x8d5524], size: 1.4, spd: 3.0, icon: '🐍' },
  C006: { id: 'C006', name: 'Frostpaw', species: 'Ice Wolf', biome: 'snow', rarity: 'Rare', rideable: true, role: 'Tracker mount', trait: 'Detects rare creatures', types: ['Carnivore', 'Ice/Water'], shape: 'wolf', colors: [0xe3f2fd, 0x64b5f6], size: 1.2, spd: 3.8, icon: '🐺' },
  C007: { id: 'C007', name: 'Glaciraptor', species: 'Ice Raptor', biome: 'snow', rarity: 'Epic', rideable: true, role: 'Speed mount', trait: 'Extreme sprint speed', types: ['Carnivore', 'Ice/Water'], shape: 'raptor', colors: [0x81d4fa, 0xe1f5fe], size: 1.35, spd: 4.4, icon: '🦖' },
  C008: { id: 'C008', name: 'Reefling', species: 'Coral Turtle', biome: 'sea', rarity: 'Common', rideable: true, role: 'Swim mount', trait: 'Infinite underwater', types: ['Ice/Water'], shape: 'turtle', colors: [0x26a69a, 0xff8a65], size: 1.0, spd: 1.8, habitat: 'amphi', icon: '🐢' },
  C009: { id: 'C009', name: 'Tideray', species: 'Ocean Ray', biome: 'sea', rarity: 'Rare', rideable: true, role: 'Glide mount', trait: 'Water-to-air glide', types: ['Ice/Water', 'Flying'], shape: 'ray', colors: [0x1565c0, 0x4fc3f7], size: 1.4, spd: 3.2, habitat: 'water', icon: '🐠' },
  C010: { id: 'C010', name: 'Lavaback', species: 'Magma Turtle', biome: 'volcano', rarity: 'Epic', rideable: true, role: 'Tank mount', trait: 'Lava immunity', types: ['Fire', 'Earth'], shape: 'turtle', colors: [0x4e342e, 0xff5722], glow: true, size: 1.5, spd: 1.6, lavaProof: true, icon: '🌋' },
  C011: { id: 'C011', name: 'Emberdrake', species: 'Fire Dragon', biome: 'volcano', rarity: 'Legendary', rideable: true, role: 'Combat mount', trait: 'Fire breath', types: ['Fire', 'Flying'], shape: 'dragon', colors: [0xc62828, 0xffb300], size: 1.9, spd: 3.6, lavaProof: true, icon: '🐉' },
  C012: { id: 'C012', name: 'Skyswoop', species: 'Sky Hawk', biome: 'sky', rarity: 'Common', rideable: true, role: 'Glide mount', trait: 'Infinite glide', types: ['Flying', 'Carnivore'], shape: 'bird', colors: [0x90a4ae, 0xfafafa], size: 1.1, spd: 3.4, flyer: true, icon: '🦅' },
  C013: { id: 'C013', name: 'Stormgriff', species: 'Storm Griffin', biome: 'sky', rarity: 'Legendary', rideable: true, role: 'Flight mount', trait: 'Storm dash', types: ['Flying'], shape: 'griffin', colors: [0xfdd835, 0x5c6bc0], size: 1.8, spd: 4.0, flyer: true, icon: '⚡' },
  C014: { id: 'C014', name: 'Glowmole', species: 'Crystal Mole', biome: 'caves', rarity: 'Common', rideable: false, role: 'Miner pet', trait: 'Finds rare ores', types: ['Crystal', 'Earth'], shape: 'mole', colors: [0x6d4c41, 0x80deea], glow: true, size: 0.8, spd: 1.8, icon: '🦔' },
  C015: { id: 'C015', name: 'Prismstag', species: 'Crystal Stag', biome: 'caves', rarity: 'Epic', rideable: true, role: 'Teleport mount', trait: 'Short blink teleport', types: ['Crystal'], shape: 'stag', colors: [0xb39ddb, 0xe1bee7], glow: true, size: 1.45, spd: 3.6, icon: '💠' },
};
export const CREATURE_LIST = Object.values(CREATURES);

// ---------------------------------------------------------------- MOUNTS (M001–M008 + gap fills)
// keyed by creature id
export const MOUNTS = {
  C002: { id: 'M001', type: 'Ground', speed: 1.3, stamina: 100, ability: 'Forest Sprint', bond: 3 },
  C004: { id: 'M002', type: 'Ground', speed: 1.5, stamina: 90, ability: 'Dash Charge', bond: 4 },
  C006: { id: 'M003', type: 'Ground', speed: 1.6, stamina: 110, ability: 'Ice Trail', bond: 5 },
  C008: { id: 'M004', type: 'Water', speed: 1.4, stamina: Infinity, ability: 'Deep Swim', bond: 3 },
  C012: { id: 'M005', type: 'Air', speed: 1.3, stamina: Infinity, ability: 'Glide', bond: 2 },
  C013: { id: 'M006', type: 'Air', speed: 2.0, stamina: 120, ability: 'Storm Dash', bond: 6 },
  C010: { id: 'M007', type: 'Ground', speed: 1.2, stamina: 200, ability: 'Lava Walk', bond: 5 },
  C015: { id: 'M008', type: 'Teleport', speed: 1.5, stamina: 80, ability: 'Blink Jump', bond: 6 },
  // Rideable in the creature list but missing from the mounts table:
  C005: { id: 'M009', type: 'Ground', speed: 1.4, stamina: 100, ability: 'Burrow', bond: 4, added: true },
  C007: { id: 'M010', type: 'Ground', speed: 1.9, stamina: 90, ability: 'Raptor Sprint', bond: 5, added: true },
  C009: { id: 'M011', type: 'Water', speed: 1.6, stamina: Infinity, ability: 'Water Glide', bond: 4, added: true },
  C011: { id: 'M012', type: 'Air', speed: 1.8, stamina: 150, ability: 'Fire Breath', bond: 6, added: true },
};

// ---------------------------------------------------------------- ABILITIES (A001–A005 + traits)
// type: Passive (automatic), Mount (Q while riding), Active (Q while following or riding)
export const ABILITIES = {
  C001: { name: 'Green Thumb', type: 'Passive', cd: 0, effect: '+1 item whenever you forage', bond: 1, key: 'forage' },
  C002: { id: 'A001', name: 'Forest Sprint', type: 'Mount', cd: 10, effect: 'Speed boost', bond: 3, key: 'sprint' },
  C003: { name: 'Treasure Nose', type: 'Passive', cd: 0, effect: 'Finds hidden items every minute', bond: 1, key: 'finder' },
  C004: { name: 'Dash Charge', type: 'Mount', cd: 8, effect: 'Burst forward', bond: 4, key: 'dash' },
  C005: { name: 'Burrow', type: 'Mount', cd: 12, effect: 'Tunnel: fast and hazard-immune', bond: 4, key: 'burrow' },
  C006: { id: 'A002', name: 'Tracker Sense', type: 'Passive', cd: 0, effect: 'Reveal rare creatures on the minimap', bond: 2, key: 'tracker' },
  C007: { name: 'Raptor Sprint', type: 'Mount', cd: 12, effect: 'Extreme sprint', bond: 5, key: 'sprint2' },
  C008: { name: 'Deep Swim', type: 'Passive', cd: 0, effect: 'Fast swimming, no oxygen drain while riding', bond: 3, key: 'swim' },
  C009: { name: 'Water Glide', type: 'Passive', cd: 0, effect: 'Swim and glide while riding', bond: 4, key: 'swim' },
  C010: { name: 'Lava Walk', type: 'Passive', cd: 0, effect: 'Lava immunity while riding', bond: 5, key: 'lavawalk' },
  C011: { id: 'A003', name: 'Fire Breath', type: 'Active', cd: 20, effect: 'Calms nearby wild creatures', bond: 5, key: 'firebreath' },
  C012: { name: 'Glide', type: 'Passive', cd: 0, effect: 'Infinite glide while riding', bond: 2, key: 'glide' },
  C013: { id: 'A004', name: 'Storm Dash', type: 'Mount', cd: 15, effect: 'Air burst movement', bond: 6, key: 'stormdash' },
  C014: { name: 'Ore Sniffer', type: 'Passive', cd: 0, effect: 'Digs up gems and gold, lights up caves', bond: 1, key: 'ore' },
  C015: { id: 'A005', name: 'Blink Jump', type: 'Mount', cd: 8, effect: 'Short teleport', bond: 4, key: 'blink' },
};

// ---------------------------------------------------------------- ITEMS (taming foods F001–F008 + items I001–I010)
export const ITEMS = {
  F001: { id: 'F001', name: 'Sweet Berry', cat: 'Food', rarity: 'Common', bond: 10, prefers: 'Forest', effect: 'Minor bond', icon: '🍓', price: 10, usable: true },
  F002: { id: 'F002', name: 'Crunch Root', cat: 'Food', rarity: 'Common', bond: 12, prefers: 'Earth', effect: 'Minor bond', icon: '🥕', price: 12, usable: true },
  F003: { id: 'F003', name: 'Juicy Meat', cat: 'Food', rarity: 'Uncommon', bond: 18, prefers: 'Carnivore', effect: 'Medium bond', icon: '🍖', price: 30, usable: true },
  F004: { id: 'F004', name: 'Chill Fish', cat: 'Food', rarity: 'Uncommon', bond: 20, prefers: 'Ice/Water', effect: 'Medium bond', icon: '🐟', price: 35, usable: true },
  F005: { id: 'F005', name: 'Ember Nut', cat: 'Food', rarity: 'Rare', bond: 30, prefers: 'Fire', effect: 'Major bond', icon: '🌰', price: 90, usable: true },
  F006: { id: 'F006', name: 'Sky Nectar', cat: 'Food', rarity: 'Rare', bond: 30, prefers: 'Flying', effect: 'Major bond', icon: '🍯', price: 90, usable: true },
  F007: { id: 'F007', name: 'Crystal Treat', cat: 'Food', rarity: 'Epic', bond: 45, prefers: 'Crystal', effect: 'Massive bond', icon: '🍬', price: 220, usable: true },
  F008: { id: 'F008', name: 'Golden Feast', cat: 'Food', rarity: 'Legendary', bond: 80, prefers: 'Any', effect: 'Guaranteed tame', icon: '🍱', gems: 25, usable: true },
  I001: { id: 'I001', name: 'Small Bag', cat: 'Bag', rarity: 'Common', slots: 10, effect: '+10 inventory slots', icon: '👝', price: 150, gear: true },
  I002: { id: 'I002', name: 'Medium Bag', cat: 'Bag', rarity: 'Uncommon', slots: 25, effect: '+25 inventory slots', icon: '🎒', price: 600, gear: true },
  I003: { id: 'I003', name: 'Large Bag', cat: 'Bag', rarity: 'Rare', slots: 50, effect: '+50 inventory slots', icon: '🧳', price: 2000, gear: true },
  I004: { id: 'I004', name: 'Bond Booster', cat: 'Consumable', rarity: 'Uncommon', usable: true, effect: '+20 bond to active creature', icon: '💖', price: 120 },
  I005: { id: 'I005', name: 'Speed Potion', cat: 'Consumable', rarity: 'Rare', usable: true, effect: '+20% speed for 5 min', icon: '🧪', price: 200 },
  I006: { id: 'I006', name: 'Mount Saddle', cat: 'Equipment', rarity: 'Common', effect: 'Enables riding', icon: '🐴', price: 100, gear: true },
  I007: { id: 'I007', name: 'Glide Harness', cat: 'Equipment', rarity: 'Rare', effect: 'Enables gliding on flying mounts', icon: '🪂', price: 700, gear: true },
  I008: { id: 'I008', name: 'Swim Fins', cat: 'Equipment', rarity: 'Rare', effect: 'Enables underwater sprint', icon: '🤿', price: 700, gear: true },
  I009: { id: 'I009', name: 'Creature Skin Pack', cat: 'Cosmetic', rarity: 'Epic', usable: true, effect: 'Recolors your active creature', icon: '🎨', gems: 15 },
  I010: { id: 'I010', name: 'Teleport Scroll', cat: 'Utility', rarity: 'Rare', usable: true, effect: 'Return to Neon City', icon: '📜', price: 60 },
};
export const SHOP_STOCK = ['F001', 'F002', 'F003', 'F004', 'F005', 'F006', 'F007', 'F008', 'I004', 'I005', 'I010', 'I009', 'I006', 'I007', 'I008', 'I001', 'I002', 'I003'];
export const sellPrice = (id) => Math.floor((ITEMS[id].price || 0) * 0.4);

// ---------------------------------------------------------------- PROGRESSION TIERS (T001–T005)
export const TIERS = [
  { id: 'T001', name: 'Beginner Tamer', min: 1, max: 10, unlocks: 'Riding basics' },
  { id: 'T002', name: 'Field Explorer', min: 11, max: 20, unlocks: 'Desert access' },
  { id: 'T003', name: 'Elite Rider', min: 21, max: 30, unlocks: 'Ice mounts' },
  { id: 'T004', name: 'Master Tamer', min: 31, max: 45, unlocks: 'Flying mounts' },
  { id: 'T005', name: 'Myth Hunter', min: 46, max: 60, unlocks: 'Legendary creatures' },
];
export const tierFor = (level) => TIERS.find((t) => level >= t.min && level <= t.max) || TIERS[TIERS.length - 1];

// ---------------------------------------------------------------- NPCS (N001–N005)
export const NPCS = {
  N001: {
    id: 'N001', name: 'Ranger Kai', role: 'Guide', biome: 'forest', interaction: 'Tutorial', color: 0x2e7d32,
    lines: [
      "Welcome to Greenleaf Forest, tamer! Every creature here can become your partner — you just have to earn its trust.",
      "Walk up to a wild creature and press E. Feed it food it likes (look for the ♥) until its trust meter fills.",
      "Rare creatures are skittish. Walk, don't sprint, when you get close — or they'll bolt.",
      "Gather berries and roots from bushes. Bond with your partner and, once you have a Mount Saddle, press R to ride.",
      "The Portal Gate behind me leads to Neon City, where you can shop, store items, and manage your stable.",
    ],
  },
  N002: { id: 'N002', name: 'Trader Luma', role: 'Merchant', biome: 'city', interaction: 'Shop', color: 0xec407a },
  N003: { id: 'N003', name: 'Professor Moss', role: 'Researcher', biome: 'city', interaction: 'Creature upgrades', color: 0x8d6e63 },
  N004: {
    id: 'N004', name: 'Captain Tide', role: 'Transport', biome: 'sea', interaction: 'Boat travel', color: 0x1565c0,
    lines: [
      "Ahoy! The reefs out there are full of life, but the deep water steals your breath. Watch your oxygen bar.",
      "Ride a Reefling or a Tideray and you can swim as long as you like. Want a lift somewhere? My boat goes anywhere the portals do.",
    ],
  },
  N005: {
    id: 'N005', name: 'Skywarden Zeph', role: 'Gatekeeper', biome: 'sky', interaction: 'Unlock access', color: 0x7e57c2,
    lines: [
      "Few tamers make it to the Skyreach Isles. Mind the gaps — the fall is long and the wind is fickle.",
      "With a Glide Harness, a flying mount lets you hold Space to glide between islands.",
      "Legend says a Stormgriff nests on the far islands. Only a true Myth Hunter can earn its trust.",
    ],
  },
};

// ---------------------------------------------------------------- STRUCTURES (S001–S006)  — city layout
export const STRUCTURES = [
  { id: 'S001', name: 'Warehouse', type: 'warehouse', purpose: 'Storage', pos: [-28, -4] },
  { id: 'S002', name: 'Creature Stable', type: 'stable', purpose: 'Creature management', pos: [28, -4] },
  { id: 'S003', name: 'Market Stall', type: 'shop', purpose: 'Buy/sell', pos: [-18, 20], npc: 'N002' },
  { id: 'S004', name: 'Research Lab', type: 'lab', purpose: 'Creature upgrades', pos: [18, 20], npc: 'N003' },
  { id: 'S005', name: 'Portal Gate', type: 'portal', purpose: 'Map travel', pos: [0, -26] },
  // S006 Ranch Plot (Forest, breeding/farming) — planned for a later version.
];

// ---------------------------------------------------------------- QUESTS
export const STORY_QUESTS = [
  { id: 'Q001', name: 'Welcome, Tamer', npc: 'Ranger Kai', desc: 'Gather 3 Sweet Berries from the red-dotted bushes. [E] to gather.', obj: { type: 'forage', item: 'F001', count: 3 }, reward: { exp: 50, gold: 50 } },
  { id: 'Q002', name: 'First Friend', npc: 'Ranger Kai', desc: 'Walk up to a wild creature, press [E] and feed it until it trusts you.', obj: { type: 'tame', count: 1 }, reward: { exp: 100, gold: 100, items: { F001: 5 } } },
  { id: 'Q003', name: 'Growing Bond', npc: 'Ranger Kai', desc: 'Raise any creature to Bond Lv 3. Feed it from your bag [I], keep it following you, or train it at the Research Lab.', obj: { type: 'bond', level: 3 }, reward: { exp: 120, gear: 'I006' } },
  { id: 'Q004', name: 'Saddle Up', npc: 'Ranger Kai', desc: 'Ride a mount for 300 m. Barkhorn (Bond 3) is a great first mount. [R] to ride.', obj: { type: 'ride', distance: 300 }, reward: { exp: 150, gold: 150 } },
  { id: 'Q005', name: 'Field Explorer', npc: 'Ranger Kai', desc: 'Reach player level 10 to unlock Sandspire Desert.', obj: { type: 'level', level: 10 }, reward: { gold: 300, gems: 5 } },
  { id: 'Q006', name: 'Desert Wanderer', npc: 'Trader Luma', desc: 'Tame a creature in Sandspire Desert. Riding protects you from the heat.', obj: { type: 'tame', count: 1, biome: 'desert' }, reward: { exp: 300, gold: 250 } },
  { id: 'Q007', name: 'A Rare Find', npc: 'Professor Moss', desc: 'Tame a Rare (or rarer) creature.', obj: { type: 'tame', count: 1, minRarity: 'Rare' }, reward: { exp: 300, gold: 300, items: { F005: 2 } } },
  { id: 'Q008', name: 'Elite Rider', npc: 'Professor Moss', desc: 'Reach level 20 to brave Frostveil Peaks.', obj: { type: 'level', level: 20 }, reward: { gold: 500, gems: 10 } },
  { id: 'Q009', name: 'Cold Paws', npc: 'Professor Moss', desc: 'Tame a creature in Frostveil Peaks.', obj: { type: 'tame', count: 1, biome: 'snow' }, reward: { exp: 500, gold: 400 } },
  { id: 'Q010', name: 'Epic Tamer', npc: 'Professor Moss', desc: 'Tame an Epic (or rarer) creature.', obj: { type: 'tame', count: 1, minRarity: 'Epic' }, reward: { exp: 800, gold: 800, gems: 10 } },
  { id: 'Q011', name: 'Master Tamer', npc: 'Skywarden Zeph', desc: 'Reach level 31. The skies are calling.', obj: { type: 'level', level: 31 }, reward: { gold: 1000, gems: 15 } },
  { id: 'Q012', name: 'Myth Hunter', npc: 'Skywarden Zeph', desc: 'Tame a Legendary creature.', obj: { type: 'tame', count: 1, minRarity: 'Legendary' }, reward: { exp: 2000, gold: 2000, gems: 30 } },
  { id: 'Q013', name: 'Living Bestiary', npc: 'Professor Moss', desc: 'Own all 15 species of creature.', obj: { type: 'species', count: 15 }, reward: { gems: 100 } },
];

export const ACHIEVEMENTS = [
  { id: 'AC01', name: 'First Bond', desc: 'Tame your first creature', gems: 5, check: (s) => s.stats.tamed >= 1 },
  { id: 'AC02', name: 'Growing Ranch', desc: 'Own 5 creatures', gems: 10, check: (s) => s.creatures.length >= 5 },
  { id: 'AC03', name: 'Rare Find', desc: 'Own a Rare creature', gems: 10, check: (s) => s.creatures.some((c) => rarityRank(CREATURES[c.id].rarity) >= 2) },
  { id: 'AC04', name: 'Epic Tamer', desc: 'Own an Epic creature', gems: 20, check: (s) => s.creatures.some((c) => rarityRank(CREATURES[c.id].rarity) >= 3) },
  { id: 'AC05', name: 'Legend Keeper', desc: 'Own a Legendary creature', gems: 50, check: (s) => s.creatures.some((c) => rarityRank(CREATURES[c.id].rarity) >= 4) },
  { id: 'AC06', name: 'Saddle Sore', desc: 'Ride 1 km in total', gems: 10, check: (s) => s.stats.rideDist >= 1000 },
  { id: 'AC07', name: 'Forager', desc: 'Gather 100 items', gems: 10, check: (s) => s.stats.foraged >= 100 },
  { id: 'AC08', name: 'Globetrotter', desc: 'Visit every biome', gems: 30, check: (s) => BIOME_ORDER.every((k) => s.visited[k]) },
  { id: 'AC09', name: 'Best Friends', desc: 'Reach Bond Lv 10 with a creature', gems: 25, check: (s) => s.creatures.some((c) => c.bond >= 10) },
  { id: 'AC10', name: 'Living Bestiary', desc: 'Own all 15 species', gems: 100, check: (s) => new Set(s.creatures.map((c) => c.id)).size >= 15 },
  { id: 'AC11', name: 'Good Pets', desc: 'Pet your partner 25 times', gems: 10, check: (s) => s.stats.petted >= 25 },
];

// ---------------------------------------------------------------- visual look per biome (exposure, sky dome and bloom)
// top: sky colour overhead (horizon uses the biome fog colour); sun: direction of the sun/moon;
// bloom: [strength, radius, threshold] — threshold is in HDR units, so bright snow/sand don't glow.
export const LOOK = {
  city: { exposure: 1.3, top: 0x101538, sunDir: [-0.55, 0.89, -0.4], sunColor: 0xc8d0ff, sunSize: 0.6, bloom: [0.38, 0.4, 1.15], stars: true },
  forest: { exposure: 1.25, top: 0x126fce, sunDir: [0.84, 0.67, -0.34], sunColor: 0xfff1c8, sunSize: 1, bloom: [0.22, 0.35, 1.4] },
  desert: { exposure: 1.15, top: 0x538fd1, sunDir: [0.65, 0.92, -0.25], sunColor: 0xfff4d0, sunSize: 1.3, bloom: [0.2, 0.35, 1.65] },
  snow: { exposure: 1.1, top: 0x779cd0, sunDir: [0.75, 0.58, -0.4], sunColor: 0xffffff, sunSize: 0.9, bloom: [0.17, 0.35, 1.9] },
  sea: { exposure: 1.2, top: 0x377dbc, sunDir: [0.6, 0.6, -0.3], sunColor: 0xfff6e0, sunSize: 1, bloom: [0.23, 0.4, 1.55] },
  volcano: { exposure: 1.28, top: 0x381f3c, sunDir: [-0.3, 0.42, -0.8], sunColor: 0xff7043, sunSize: 1.4, bloom: [0.48, 0.45, 1.18] },
  sky: { exposure: 1.1, top: 0x3d8cee, sunDir: [0.65, 0.7, -0.45], sunColor: 0xffffff, sunSize: 1.1, bloom: [0.2, 0.35, 1.65] },
  caves: { exposure: 1.25, top: 0x05030a, sunDir: [0, 1, 0], sunColor: 0x000000, sunSize: 0, bloom: [0.45, 0.42, 1.1] },
};
