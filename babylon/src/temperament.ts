// Every balancing value for creature emotions lives here, as plain data.
// Statistics run from 0 to 100, distances are metres and rates are per second.

export type Mood =
  'calm' | 'alert' | 'cautious' | 'curious' | 'frightened' | 'panicked' | 'comfortable' | 'affectionate' | 'defensive'

export type Personality = {
  sensitivity: number // multiplies stress and lost safety
  space: number // multiplies the personal and comfort zones
  trustRate: number // multiplies earned trust
  curiosity: number // divides the calm time needed before investigating
  social: number // multiplies the petting cooldown's inverse
}
export const personalities = {
  playful: { sensitivity: 1.05, space: 0.91, trustRate: 1.04, curiosity: 1.55, social: 1.38 },
  adventurous: { sensitivity: 0.88, space: 0.96, trustRate: 1, curiosity: 1.68, social: 0.94 },
  timid: { sensitivity: 1.3, space: 1.1, trustRate: 0.9, curiosity: 0.9, social: 1 },
  curious: { sensitivity: 1, space: 0.9, trustRate: 1, curiosity: 1.8, social: 1 },
  affectionate: { sensitivity: 0.85, space: 0.8, trustRate: 1.25, curiosity: 1.3, social: 1.6 },
  independent: { sensitivity: 0.9, space: 1.25, trustRate: 0.9, curiosity: 0.8, social: 0.5 },
  proud: { sensitivity: 0.8, space: 1.15, trustRate: 0.65, curiosity: 0.8, social: 0.8 },
} satisfies Record<string, Personality>
export type PersonalityId = keyof typeof personalities

// A rule fires once all of its conditions have held for `hold` seconds and the
// creature has been in its mood for `stay` seconds. The first match wins.
export type When = {
  stressAbove?: number
  stressBelow?: number
  safetyAbove?: number
  safetyBelow?: number
  trustAbove?: number
  trustBelow?: number
  rushed?: boolean // a player is closing in too fast
  crowded?: boolean // an insufficiently trusted player is in personal space
  noticed?: boolean // a player is inside the awareness zone
  near?: boolean // a player is inside the comfort zone
  settled?: number // seconds of respectful behaviour from the nearest player
}
export type Rule = { from: Mood[]; to: Mood; when: When; hold?: number; stay?: number; why: string }

const relaxed: Mood[] = ['alert', 'cautious', 'curious', 'comfortable', 'affectionate']
const open: Mood[] = ['comfortable', 'affectionate']
export const rules: Rule[] = [
  { from: ['frightened'], to: 'panicked', when: { stressAbove: 82 }, why: 'stress became excessive' },
  { from: relaxed, to: 'frightened', when: { stressAbove: 52 }, why: 'too much stress' },
  { from: relaxed, to: 'frightened', when: { safetyBelow: 22 }, why: 'felt unsafe' },
  {
    from: ['panicked'],
    to: 'frightened',
    when: { stressBelow: 58, rushed: false },
    stay: 4,
    hold: 1,
    why: 'got away',
  },
  {
    from: ['frightened', 'defensive'],
    to: 'cautious',
    when: { stressBelow: 38, safetyAbove: 35, rushed: false },
    stay: 3,
    hold: 1.5,
    why: 'had room to recover',
  },
  { from: ['calm'], to: 'alert', when: { noticed: true }, hold: 0.25, why: 'noticed a player' },
  {
    from: ['alert', 'curious'],
    to: 'cautious',
    when: { rushed: true, near: true },
    hold: 0.15,
    why: 'approached too fast',
  },
  { from: ['alert', 'curious'], to: 'cautious', when: { crowded: true }, hold: 0.6, why: 'personal space entered' },
  { from: ['alert', 'curious'], to: 'cautious', when: { safetyBelow: 42 }, hold: 0.4, why: 'unsure of its safety' },
  { from: open, to: 'cautious', when: { stressAbove: 38 }, hold: 0.3, why: 'became stressed' },
  { from: open, to: 'cautious', when: { safetyBelow: 45 }, hold: 0.3, why: 'stopped feeling safe' },
  {
    from: ['cautious'],
    to: 'calm',
    when: { noticed: false, stressBelow: 26, safetyAbove: 50 },
    hold: 2,
    stay: 2,
    why: 'was left alone',
  },
  {
    from: ['cautious'],
    to: 'curious',
    when: { settled: 5, safetyAbove: 52, stressBelow: 30 },
    hold: 1,
    stay: 3,
    why: 'player gave it time',
  },
  {
    from: ['alert'],
    to: 'curious',
    when: { near: true, settled: 2.5, safetyAbove: 52, stressBelow: 32 },
    hold: 0.5,
    stay: 1.5,
    why: 'player behaved respectfully',
  },
  { from: ['alert', 'curious'], to: 'calm', when: { noticed: false }, hold: 2, why: 'player left' },
  {
    from: ['curious'],
    to: 'comfortable',
    when: { trustAbove: 18, safetyAbove: 62, stressBelow: 26, settled: 4 },
    hold: 1,
    stay: 2,
    why: 'learned the player is gentle',
  },
  { from: ['comfortable'], to: 'affectionate', when: { trustAbove: 65, near: true }, hold: 2, why: 'deep trust' },
  { from: ['affectionate'], to: 'comfortable', when: { trustBelow: 58 }, hold: 1, why: 'trust faded' },
  { from: open, to: 'calm', when: { noticed: false }, hold: 3, why: 'player left' },
]

export const leafbun = {
  species: 'C001',
  personality: 'timid' as PersonalityId,
  response: 'flee' as 'flee' | 'defend', // defenders turn 'defensive' instead of frightened
  start: { safety: 50, trust: 10, stress: 20, hunger: 40 },
  zones: { aware: 12, comfort: 6.5, personal: 2.3, hand: 2.9, pet: 2.5 },
  approach: { gentle: 2.4, startle: 3 }, // walking softly is 2 m/s, jogging 6, sprinting 9.6
  safety: { base: 78, rise: 3, fall: 8, crowd: 20, rush: 42, familiar: 24 }, // familiar: metres from home
  stress: { recover: 3.5, rush: 38, intrude: 9, linger: 2.5, cornered: 9, startle: 5 },
  trust: { presence: 1, presenceCap: 10, chase: 1.5, chaseCap: 8, fatigue: 0.85, fatigueFades: 45 },
  refusal: { stress: 4, memory: 15, patience: 3, trust: 2 }, // the third ignored warning costs trust
  hunger: { rise: 0.35, meal: 16, full: 21 },
  // Foods by item id. Anything not listed is unfamiliar until it has been tried.
  tastes: { favourite: ['F001'], familiar: ['F002'], disliked: [] as string[] },
  // How a held item changes things. It never lowers stress or restores safety.
  held: { lure: 1.2, threat: 40, known: 35, newFood: 24 },
  pet: { safety: 65, trust: 40, stress: 35, reward: 5, calms: 8, cooldown: 20, time: 2.4 },
  feed: { safety: 40, stress: 45, reward: 8, favourite: 1.25, placed: 0.6, calms: 5, cooldown: 6, time: 1.4 },
  tame: { trust: 50 },
  move: { stroll: 2.6, retreat: 1.2, approach: 1.1, flee: 6.6, panic: 8, leash: 30, breath: 8 },
  think: { near: 0.1, middle: 0.4, far: 1.5 }, // seconds between emotional updates
}
export type Nature = typeof leafbun
// The other two forest species keep their snack menu, movement and food values.
// Share the perception, stress, consent and recovery logic with Leafbun.
function woodland(species: string, personal: number, petTrust: number, trust: number, favourite: string[]): Nature {
  return {
    ...leafbun,
    species,
    start: { ...leafbun.start, trust: 0, hunger: 100 },
    zones: { ...leafbun.zones, personal },
    tastes: { ...leafbun.tastes, favourite },
    pet: { ...leafbun.pet, trust: petTrust },
    tame: { trust },
    trust: { ...leafbun.trust, presenceCap: 0 },
  }
}
export const natures = {
  C001: leafbun,
  C002: woodland('C002', 2.5, 28, 50, ['F001']),
  C003: woodland('C003', 1.9, 16, 30, ['F001', 'F002']),
}
