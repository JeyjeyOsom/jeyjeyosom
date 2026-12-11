# Portfolio World

Juan's personal portfolio, designed as a 16-bit side-scrolling game world: modern UI components embedded in a retro game layout, fusing his two identities — building for the internet and running.

## Language

### Modes

**Browse Mode**:
The default experience: a normally scrollable, game-styled page where all content is reachable without playing.
_Avoid_: normal mode, static mode, recruiter mode

**Play Mode**:
The opt-in experience entered via Press Start, where keyboard input drives the Runner through the World instead of scrolling.
_Avoid_: game mode, interactive mode

**Roam Mode**:
The opt-in experience where the keyboard, a gamepad or a touch screen moves the Runner freely around the Overworld: a third Mode beside Browse Mode and Play Mode, with its own entrances.
_Avoid_: 3D mode, explore mode, free roam, game mode

**Press Start**:
The visible invitation on the Title Screen that switches a visitor from Browse Mode to Play Mode.

### World

**World**:
The single continuous spatial layout holding all content; scrolling in Browse Mode and running in Play Mode traverse the same World.
_Avoid_: map, page, site

**Zone**:
One themed region of the World corresponding to one content section (About, Skills, Experience, Projects, Running, Contact).
_Avoid_: section, screen, area

**Overworld**:
The 3D pixel-art island the Runner roams in Roam Mode: a picture of Juan's training route, a loop road with one Landmark per Zone in the World's order. It holds no content of its own, and its sky is the World's: Dusk or Dawn (or, with YOUR CLOCK on in the Roam menu, the visitor's own time of day: night, dawn, daytime, dusk), with a passing shower of rain now and then (or held clear or rainy from the Roam menu): showers run from drizzle to downpour, gusts lean the trees and the rain, the heaviest bring lightning and thunder, and the Runner splashes through the puddles they leave. Dry days have cloud shadows drifting over the island, and gulls ride the breeze over the beach. A tan dog waits by the pasture gate and, once the Runner has been by, runs at his side.
_Avoid_: 3D world, map, hub, island, level

**Landmark**:
The structure in the Overworld that stands for one Zone and is the door to it: opening a Landmark leaves the Overworld for Browse Mode at that Zone. Coming back puts the Runner at the Landmark of whichever Zone is then on screen, so scrolling the World moves him along the road.
_Avoid_: building, portal, gate, checkpoint, interactive point

**Runner**:
The pixel-art avatar of Juan: in Play Mode his position in the World *is* the scroll position; in Browse Mode he runs in place on the Title Screen track; in Roam Mode he moves freely around the Overworld. The one asset that must be unmistakably Juan.
_Avoid_: player, character, sprite (for the concept; "sprite" is fine for the image asset)

**Reticle**:
Four gold pixel corner brackets that follow the mouse everywhere in the World, a step behind it and snapped to the 16-bit grid. Faint at rest, they brighten over anything clickable and make a Target Lock on it; over a card they spread one art pixel; and they pinch in while the button is held. The system cursor stays inside them: the Reticle frames the cursor or the thing under it, it doesn't replace the cursor. Mouse and pen only, hidden under reduced motion and in Play Mode.
_Avoid_: custom cursor, cursor follower, crosshair

**Target Lock**:
The Reticle over anything clickable: its brackets leave the cursor and spring out to frame the thing, two art pixels clear of it, like a menu cursor in a 16-bit game. The swing overshoots by about an art pixel and settles within a quarter second; the frame pinches in a pixel while the button is held, and springs back to the cursor when it leaves. Nothing bigger than a large button is locked onto: past that, the Reticle only spreads.
_Avoid_: snap, magnet, focus ring (that's the keyboard's)

**Pixel Lens**:
The World seen through the Reticle: the page around the cursor is cut into two-art-pixel tiles that spread apart from it, with gaps opening between them in the page's own background color (night navy in Dusk, morning white in Dawn, easing between them with the rest of the page through the sky cycle), widest at the cursor and closing up toward the edge so the lens meets the page without a seam. The tiles stay on the page's own grid, scrolling with it, and only the push follows the Reticle, to the pixel: as it moves, each tile it passes is shoved aside and settles back, so the gaps travel across the page rather than riding along as a fixed pattern. It opens as the Reticle arrives, spreads wider over a card, closes during a Target Lock so the label inside the frame reads clearly, and bursts open while the button is held. The tiles it pushes apart are where the Pixel Cube turns. It never hangs past the viewport's top or left edge, where Chromium would show the page shifted and mirrored. It distorts the live page through `backdrop-filter: url(#pixel-lens)`, which only Chromium renders, so elsewhere the Reticle carries on without it.
_Avoid_: magnifier, fisheye, distortion

**Pixel Cube**:
The page under the Pixel Lens as a Rubik's cube: the tiles the lens pushes apart are the ones that shift around. The page is cut into faces of three by three cubelets, each three lens tiles a side, fixed to the page. Moving the pointer across a face turns the layer it crosses into along with it: sideways, the row; up or down, the column. Scrolling under a still pointer turns the column under it the way the page moves. The cubelets wrap round the face, a lens tile at a time, with thin seams in the panels' border color while the face is turned. A face solves itself, undoing its turns in reverse, once the pointer rests on it or leaves it. The turns only show in a square around the Reticle, well inside the lens, so the page outside it never changes. Nothing turns during a Target Lock, and every turned face solves straight away, so the label in the frame reads whole; nothing turns while the Overworld covers the page either.
_Avoid_: scramble effect, glitch, separate cube faces

**Pixel Burst**:
The World's hover accent: when the mouse or pen enters anything clickable, or a card marked `data-pixel-burst`, a sparse ring of about twenty art pixels in Palette gold and sunset breaks off its outline and steps outward on the 16-bit grid, fading out within a fifth of a second. A quiet accent, not a firework. It fires on entry only, never on touch, under reduced motion, or in Play Mode. Drawn on the same layer as the Reticle.
_Avoid_: hover animation, particles, sparkle

**Edge Light**:
A card marked `data-pixel-burst` catching the Reticle's light: while the pointer is over it, the card's pixel border lights up nearest the pointer, in hard bands of pale gold, gold and sunset, like 16-bit shading, and fades out in steps when the pointer leaves. It's part of the page, so the Pixel Lens bends it and the Pixel Cube turns it with the rest. Off whenever the Reticle is.
_Avoid_: glow, spotlight, border gradient

### Zones

**Title Screen**:
The hero Zone: Runner mid-stride, tagline, and Press Start.
_Avoid_: hero, landing

**Stats Screen**:
The About Zone, framed as a character/player card.
_Avoid_: bio, about section

**Close-Up**:
The dialog opened by the INSPECT chip on the Stats Screen portrait: the Runner's detailed pixel bust beside the actual race photo he was drawn from, the bust vouching "Yep, that's me!" — the proof of the Runner's "unmistakably Juan" clause. Works in both Modes; the photo is the one real photograph in the World.
_Avoid_: lightbox, popup, photo viewer

**Inventory**:
The Skills Zone, framed as an item inventory. Items carry no self-assigned ratings: each shows its field record — the quests and levels it was used in — and the current core kit (the stack the Stats Screen bio names) is marked EQUIPPED.
_Avoid_: skills list, skill bars, percentages, levels

**Quest Log**:
The Experience Zone: past roles as completed quests, the current role as the active quest.
_Avoid_: resume, work history

**Level Select**:
The Projects Zone: each project a level card with cartridge art.
_Avoid_: project grid, gallery

**Records Screen**:
The Running Zone: PRs, mileage, and races rendered as a game records table, fed by Run Data.
_Avoid_: Strava section, fitness section

**Save Point**:
The Contact Zone: the contact form framed as saving your progress / NPC dialog.
_Avoid_: contact section, footer form

### Play Mode mechanics

**Gel**:
The World's collectible: an energy gel drawn as a small gold pixel packet. In Play Mode it is the run's score, streamed endlessly at the Runner (ground runs and jump arcs) while he runs, faster as the run goes on; the count accumulates without cap, survives Esc within a visit, and resets on Retry or page load, and the Save Point acknowledges it. In the Overworld, Gels make the Gel trail: until the visitor has stood at every Landmark's door (the SIGHTSEER Medal), a line of them runs from the start arch along the road to the next Landmark not yet reached, then on to the one after; running over one takes it with a chime, and scores nothing. Invisible in Browse Mode.
_Avoid_: coins, points, pickups

**Oncoming Traffic**:
Pixel cars and motorcycles that pass right-to-left through the Runner's lane while he is running — slow at first, faster as the run clock builds; jumped over or they cause a Stumble. Decorative on the Title Screen in Browse Mode; a hazard only in Play Mode, and the road empties when the Runner stands still. In the Overworld, cars lap the loop road against the Runner and wait whenever he is in their way, brake lamps lit, with a polite honk if he lingers; a car never shoves him. Vehicle colors are identities, not theme roles; headlights follow the sky (lit at Dusk). The World's scroll speed never changes: difficulty ramps the stream, Zones stay readable.
_Avoid_: enemies, obstacles (they never block World progress)

**Stumble**:
What a Traffic hit costs: one notch off the Health Bar, behind a brief invincibility flash — no knockback, no lost Gels, no lost World progress.
_Avoid_: death, damage numbers

**Health Bar**:
Three notches of HP in the Play Mode HUD. It never recovers mid-run; at zero the run ends in Game Over, where Retry starts a fresh run (full health, score zero, slow stream) and the Runner's place in the World is kept.
_Avoid_: lives, hearts, respawn

### Roam Mode mechanics

**Pace**:
The Runner's current speed in the Overworld, shown in minutes per kilometre the way a running watch shows it.
_Avoid_: speed, speedometer, km/h

**Lap**:
One circuit of the Overworld's loop road in the running direction, from the start/finish line at the Title Screen's Landmark back to it, timed on the Runner's watch. Eight checkpoints along the road must be passed in order, on the road, so cutting across the island doesn't count; a door, fast travel or a respawn drops the Lap in progress. The best Lap is kept in the visitor's browser.
_Avoid_: race, round, time trial

**Ghost**:
The dithered copy of the Runner that retraces the visitor's best Lap while they run another, so they can race themselves.
_Avoid_: replay, shadow

**Quest Road**:
The stretch of loop road before the Quest Log's Landmark, where a standing stone carved with the year each quest began rises from the verge as the Runner passes, oldest first, and the HUD counts the years while he is on it. Only the years come from the Quest Log; its content stays on the page.
_Avoid_: timeline, career path

**Medal**:
A small thing done in the Overworld (a full Lap, a moo out of every cow, the end of the pier, a secret or two), announced by a toast and listed in the Roam menu. Medals are kept in the visitor's browser, every one can be earned on a static host, and none ever gates content.
_Avoid_: achievement, trophy, badge

**Kit**:
Another pair of colours for the Runner's singlet in Roam Mode, unlocked by the number of Medals and worn from the Roam menu. The cap, face, bib, shorts and shoes stay his, and the default Race Kit is his race-photo singlet.
_Avoid_: skin, costume, outfit

### Assets & data

**Cartridge Art**:
The pixel-art cover image representing one project on its level card.
_Avoid_: thumbnail, cover image

**Run Data**:
Juan's running stats (PRs, mileage, races) as a baked JSON snapshot (data/run-data.json), not fetched live by visitors. Refreshed by requesting the Huawei Health privacy export (his Watch GT5 Pro records runs there) and running scripts/import-huawei-data.mjs on the zip; races and official PRs are hand-kept in data/run-overrides.json. Strava was the original source but its API moved behind a paid subscription in June 2026.
_Avoid_: live stats, Strava feed

**Sunset-Runner Palette**:
The project's own 16-bit palette, deliberately not borrowed from any existing game. It has two skies: **Dusk** (the default dark theme: warm oranges and purples over dark UI chrome) and **Dawn** (the light theme: an early-morning sunrise of pale blues, rose, and amber). Palette tokens are roles named after the dusk theme (`dusk-950` = page background, `cream-100` = primary text, …) whose values live as CSS variables in index.css; `html.dawn` re-points every role.
_Avoid_: synthwave, vaporwave, dark mode/light mode (say Dusk and Dawn)
