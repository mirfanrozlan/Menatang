import type { Mind, Why } from './mind'

// What a careful observer would notice. Never exposes the raw statistics.
export function refusal(name: string, why: Why) {
  return {
    far: 'Move a little closer to ' + name,
    busy: name + ' is busy',
    panicked: name + ' is too frightened to come near',
    frightened: name + ' is too frightened',
    unsafe: name + ' does not feel safe yet',
    stressed: name + ' needs some space',
    trust: name + ' does not know you well enough',
    cautious: name + ' watches you cautiously',
    cooldown: name + ' has had enough for now',
    full: name + ' is not hungry',
    dislike: name + ' turns its nose up at that',
    unsure: name + ' has never seen that food. Try setting it down',
  }[why]
}
export function posture(m: Mind) {
  return {
    calm: 'It nibbles at the clover, paying you no attention.',
    alert: 'It lifts its head and looks your way.',
    cautious: 'It lowers its ears and watches your movements carefully.',
    curious: 'It tilts its head and sniffs the air towards you.',
    frightened: 'Its ears are flat and it is trembling. It wants to get away.',
    panicked: 'It is running for safety.',
    comfortable: 'It sits at ease, blinking slowly.',
    affectionate: 'It leans towards you, hoping for attention.',
    defensive: 'It stands its ground and will not let you pass.',
  }[m.mood]
}
