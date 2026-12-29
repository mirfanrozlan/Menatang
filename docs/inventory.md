# Inventory, hotbar and held items: phase report

Babylon version only. The art style, tamer, creatures, map, lighting and camera are as they were.

## 1. What was there already

- A simple bag: a list of stacks in shared code (`js/game.js`) that quests also read, shown as a plain feeding panel.
- Berry and root gathering, creature feelings, hand feeding, setting food down, petting and taming.
- The tamer has no skeleton. It is built from separate moving parts, so items attach to a new palm point on one arm.
- There were no item models or icons besides the berry.

## 2. Architecture

| File in `babylon/src` | Responsibility |
| --- | --- |
| `items.ts` | Item registry, starting kit and slot counts. Data only. |
| `inventory.ts` | Slots, stacking, moving and splitting; hotbar shortcuts. No rendering. |
| `play.ts` | Rules: equip, use, offer, gather, drop, pick up. |
| `wares.ts` | Item models in the hand and on the ground. |
| `pack.ts` | Backpack window, hotbar markup, drag and drop. |

`wares.ts` replaces `morsels.ts`. Also changed: `mind.ts`, `temperament.ts`, `instinct.ts`, `notes.ts`, `actors.ts`, `hud.ts`, `main.ts`, `index.html`, `style.css`, and the tests. New tests are in `tests/inventory.test.mjs`.

There is one record of what you own: the original list, now with slot positions. The hotbar stores item ids only and reads amounts from the bag. `Inventory` works on any list and any capacity, so chests, a warehouse or a server can reuse it. Creatures stay separate.

## 3. Items

| Brief | In game | Stack | Use |
| --- | --- | --- | --- |
| Wild Berries | Sweet Berry (existing) | 99 | Feed |
| Carrot | Crunch Root (existing) | 99 | Feed |
| Apple | Apple | 99 | Feed; unfamiliar to Leafbun |
| Water Flask | Water Flask | 1 | Restores stamina, 20 s cooldown |
| Grooming Brush | Grooming Brush | 1 | Brush a trusting creature; cannot be dropped |
| Lantern | Lantern | 1 | Light or snuff the flame (visual only) |
| Wood, Stone | Wood, Stone | 99 | None yet |

The two existing foods keep their names because quests refer to them. New games start with 5 berries, 3 roots, 3 apples and the three tools. A few apples, logs and stones lie near trees and rocks.

![All eight items in the hand](inventory/held.png)

## 4. Backpack and hotbar

- 24 slots with filters, descriptions, hold, split, drop and feed-partner actions.
- Drag to move, merge or swap. Drag to the hotbar, or choose an item and press 1-8. Drag off the hotbar to remove.
- The hotbar shows number, icon, amount, selection and cooldown. A new kind of item takes the first empty shortcut. Running out clears it.

![Backpack](inventory/pack.png)

## 5. Holding, gathering and dropping

- Choosing a slot shows the item in the hand. Choosing it again, an empty slot or X empties the hands. Hands are empty while riding.
- If only part of a harvest fits, the rest is left on the ground. If nothing fits, the plant is not harvested.
- Drop one, some or all. Items land on clear ground nearby and stay until picked up. Picking up does not count as gathering for quests.

![Dropped items](inventory/ground.png)

## 6. Creatures

- Favourite food helps a calm, hungry Leafbun settle sooner and come closer. Unfamiliar food interests it less, and a stranger's must be set down first. Disliked foods are supported, but no Leafbun food is set as disliked.
- Tools have a threat value. The brush makes a Leafbun that does not know you uneasy.
- Held items never lower stress or restore safety. A frightened Leafbun still refuses food.
- Feeding uses the held food, and it is only spent once eaten. Petting needs empty hands. Brushing follows the petting rules and shares its cooldown.

![Feeding](inventory/feed.png)

## 7. Controls

| Input | Action |
| --- | --- |
| 1-8, or click a slot | Hold that item |
| Quick click on the world | Use the held item (dragging still turns the camera) |
| E | Gather, pick up, talk, or offer held food |
| X | Empty your hands |
| Z | Walk softly (was X) |
| T | Set down one of the held item |
| F | Pet, with empty hands |
| I, Esc | Backpack, close or cancel |

The scroll wheel still zooms, so it does not change slots.

## 8. Tests

TypeScript and the production build are clean. All 40 unit tests pass, and so does the existing browser suite in quick mode (its partner feeding step now uses the new backpack). There is no lint setup.

| Scenario | Rules test | Browser |
| --- | --- | --- |
| A Gathering, B Stacking | Pass | Gathering, in the existing suite |
| C Hotbar assignment | Pass | Pass, by dragging and by number key |
| D Equipping, E Switching | Pass | Pass, never more than one held model |
| F Feeding | Pass, exactly one eaten | Pass |
| G Refused feeding | Pass | Not run |
| H Petting | Pass | Pass, from staged trust |
| I Drop and pick up | Pass | Pass |
| J Last item | Pass | Not run |
| K Full backpack | Pass | Not run |
| L Input conflicts | - | Pass: walking, camera drag, zoom, backpack open |

One test also makes 6,000 random moves, splits, drops and pickups, checking after each that nothing was lost or duplicated.

Performance on an Apple M4 at 1280 x 720, High: 60 fps before and after (the display cap). Median draw calls went from 197 to 221, mostly from items on the ground.

## 9. Missing assets and limits

- No finger, drinking or brushing animations. The arm rises to carry, and brushing reuses the petting stroke.
- The lantern does not light its surroundings.
- No sounds.
- Nothing is saved on reload, like the rest of this version.
- Barkhorn and Pebbletoad can be fed held food, but only Leafbun reacts to what you hold.
- Phones can use the hotbar and backpack, but there is still no touch movement.

## 10. Suggested next phase

Saving progress, since there is now more to lose on a reload. After that, a use for wood and stone, or a ranch storage chest.
