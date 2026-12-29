# Creature feelings, trust and petting: phase 1 report

Leafbun is the test creature, in the Babylon version only. Everything runs locally with no AI service.

## 1. What was there already

- Babylon.js 9.40, TypeScript and esbuild. Game rules (`play.ts`) were already separate from rendering.
- Reused: the bag and foods, taming rewards, quests, partner and bond, petting for partners, wild spawning, terrain and tree collisions, the HUD and the procedural models.
- Missing: any slow walk (the normal pace is 6 m/s), navigation meshes, rigged or animated model files, and sound.
- The brief describes a realistic "Cinematic Natural Fantasy" look. The realistic prototype was removed earlier at the owner's request, so this phase keeps the current stylised look.

## 2. Architecture

| File in `babylon/src` | Responsibility |
| --- | --- |
| `temperament.ts` | All balancing: personalities, mood rules, Leafbun's values. Data only. |
| `mind.ts` | Safety, stress, hunger, trust per player, moods, and whether an interaction is allowed. No rendering, input or bag access. |
| `instinct.ts` | Movement: watching, backing off, fleeing, hiding, approaching, eating. |
| `notes.ts` | The words a player sees. |
| `wares.ts` | Items in the hand and in the grass (replaced `morsels.ts`). |

Also changed: `play.ts` (interactions), `actors.ts` (body language), `hud.ts` (card and overlay), `main.ts`, `hearts.ts`, `index.html`, `style.css` and `tests/forest.test.mjs`. New tests are in `tests/feelings.test.mjs`.

For later multiplayer, creatures and players have ids, trust is stored per player, `Mind` can run on a server, and `snapshot()` gives a client what it needs to draw.

## 3. Moods

Calm, alert, cautious, curious, frightened, panicked, comfortable and affectionate are all in use. Defensive is supported for future species: set `response: 'defend'`. Rules are data with hold times and minimum stays, so moods do not flicker. Each change records its reason.

![Seven moods, posed for the camera](feelings/moods.png)

## 4. Safety, trust and stress

- **Safety** falls when someone rushes in, crowds it or it is cornered. It rises with calm, and is a little lower far from home.
- **Stress** rises from rushing, sudden bursts of speed, intrusion, unwanted touching and being trapped. It fades when things are quiet.
- **Trust** belongs to one player. Calm company earns at most 10 points per player, ever. Food and petting earn more, with diminishing returns. Chasing and repeated pestering lose some, within limits.

## 5. How it reads the player

It uses distance, speed towards the creature, sudden acceleration, time spent behaving well, and soft walking. Zones are awareness 12 m, comfort 7.2 m and personal space 2.5 m, shrinking as trust grows. Feelings update 10 times a second nearby, and down to once every 1.5 s far away.

## 6. Petting and feeding

- **Petting** needs safety of 65, trust of 40, stress below 35, a settled mood and being within 2.5 m. The reward comes once, at the end, followed by a 20 s cooldown. Walking, jumping, Escape, a fright or a threat ends it with no reward.
- **Refusals** say why. One mistake costs nothing but a little stress; the third ignored warning starts to cost trust.
- **Hand feeding** needs a settled, hungry Leafbun. The food leaves the bag only once eaten.
- **Setting food down** works for a cautious Leafbun, if you then step away. Uneaten food stays there, and you can pick it up again.
- **Befriending** replaces the old feed-to-tame panel for Leafbun, at trust 50. Barkhorn and Pebbletoad are tamed as before.
- A tamed Leafbun leaves this system and always accepts petting, as before.

![Petting](feelings/petting.png)
![Feeding by hand](feelings/feeding.png)

## 7. Personalities

Timid (Leafbun), curious, affectionate, independent and proud. Each is a set of multipliers for sensitivity, space, trust, curiosity and sociability.

## 8. Escape and recovery

It picks the clearest way out, slides around trunks and rocks, runs for cover when panicked, tires after 8 s, and is pulled back towards home. Left alone, it recovers through frightened and cautious to calm.

## 9. Controls and debug overlay

Z walk softly (X in the first version), E offer held food, T set it down, F pet with empty hands, V observe, B befriend. Holding and dropping items came later: see [inventory.md](inventory.md).

Press the backquote key (`` ` ``) or open `/babylon/?debug` for the developer overlay. It is off by default.

![Chase, with the debug overlay on](feelings/chase-debug.png)

## 10. Values to tune

All in `temperament.ts`: starting values 50 safety, 10 trust, 20 stress and 40 hunger; petting +5 and feeding +8 (x1.25 for a favourite, x0.6 if set down, then the timid multiplier of 0.9); feeding cooldown 6 s.

## 11. Test results

TypeScript and the production build are clean. All 24 unit tests pass. The existing browser suite passes in its quick mode. The project has no lint setup.

| Scenario | Result |
| --- | --- |
| A Respectful approach | Pass. Calm, alert, curious, comfortable in 25 s. Also played in the browser. |
| B Aggressive approach | Pass, jogging and sprinting. Also played in the browser. |
| C Unwanted petting | Pass |
| D Recovery | Pass. 23 s from panic to calm. Also seen in the browser. |
| E Successful petting | Pass. Also played in the browser, starting from staged trust. |
| F Conditional feeding | Pass, by hand and set down. Hand feeding also played in the browser. |
| G Interruption | Pass for walking away, cancelling, a threat and distance |
| H Trust per player | Pass, using a simulated second player |

Also covered: no trust farming, escape routes stay on the map and out of trunks, and a full befriending from first sight (about 65 s and 4 berries).

## 12. Performance

Apple M4, 1280 x 720, High, camera turning, 600 frames:

| | Before | After |
| --- | --- | --- |
| Median frame | 16.7 ms (60 fps) | 16.7 ms (60 fps) |
| Median draw calls | 164 | 190 |
| Game logic per frame | 0.07 ms | 0.11 ms |

60 fps is the display cap. No phone or low-end laptop was measured.

## 13. Missing assets

- No rigged models or animation clips. All motion is code moving separate parts: Leafbun's head, ears, eyes and legs, and the tamer's body and arms. Petting is lined up by position and timing; it is not a synchronised animation.
- No sounds.
- The tamer has no crouch or soft-walk pose, only a slower step.
- Only Leafbun has a moving head and ears.

## 14. Known limitations

- Progress and trust reset on reload, like the rest of this version.
- Escape steering is local and has no pathfinding.
- The world has no predators or weather threats yet. `alarm()` is the hook for them.
- Affection starts at trust 65, but befriending opens at 50, so many players will not see it in the wild.
- Phones can use the buttons on the card, but this version has no touch movement.

## 15. Suggested next phase

Play it and tune the values first. Then bring Barkhorn and Pebbletoad into the system, let tamed partners keep their feelings, and add a few sounds.
