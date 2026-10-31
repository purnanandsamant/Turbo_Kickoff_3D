# Turbo Kickoff 3D PRD

Oct 12, 2026 · Anand Samant

> Converted from `Turbo Kickoff 3D PRD.pdf`. A "Decisions" section at the end records
> clarifications agreed on before the build started.

## Overview

Turbo Kickoff 3D is a browser game where two players drive rocket-boosted cars around a 3D
stadium and knock a giant ball into the other team's goal. It runs in any modern desktop
browser with no install, and both players share one keyboard (or two gamepads) on the same
screen. "Turbo Kickoff 3D" is a working title; rename freely.

### Goals

- A match is fun within 10 seconds of opening the page: pick a car, pick a stadium, play.
- It looks good: lit 3D stadiums, shiny cars, particles, camera shake, goal celebrations.
- Players can choose from at least 6 car designs, 8 colors and 4 stadiums before each match.
- The code is clean and modular, so a parent and kid can add new cars and stadiums later by
  editing one config file.

### Non-goals for version 1

- Online multiplayer, accounts, chat or leaderboards
- Aerial flying, wall driving or advanced Rocket League mechanics
- Mobile touch controls (nice-to-have later)
- In-app purchases or ads

### Players

- Primary: a child and a parent or friend playing side by side on one laptop or desktop.
- Secondary: a single player against a simple computer-controlled opponent (bot).

## Tech stack and project structure

Build with Three.js for 3D rendering and Rapier for physics, bundled by Vite in TypeScript.
All of it is free and open source, and the result is a static site that deploys anywhere.

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript | Catches mistakes early; Claude Code works well with it |
| Build tool | Vite | Instant dev server with hot reload; `npm run build` makes a static site |
| 3D rendering | Three.js (latest stable) | The standard browser 3D library, huge community |
| Physics | Rapier (`@dimforge/rapier3d-compat`) | Fast, stable rigid bodies and collisions for cars and ball |
| Post-processing | Three.js `EffectComposer` (bloom, FXAA) | Glow on boost flames, stadium lights and goal flashes |
| Audio | Howler.js | Simple sound playback with volume and looping |
| UI menus | Plain HTML/CSS overlay on the canvas | Easier to style than drawing menus in 3D |
| 3D models | Kenney Car Kit and Kenney Sports Pack (CC0, glTF) | Free, consistent low-poly style, no attribution required |
| Hosting | GitHub Pages, Netlify or itch.io | Free static hosting with a shareable link |

### Folder structure

```
turbo-kickoff-3d/
  index.html
  package.json
  vite.config.ts
  public/
    models/cars/       # .glb car models
    models/stadium/    # goals, stands, props
    textures/          # grass, skyboxes
    audio/             # engine, kick, crowd, music
  src/
    main.ts            # boots the app, owns the game loop
    config/
      cars.ts          # car list: name, model file, stats
      stadiums.ts      # stadium list: name, theme settings
      game.ts          # match length, field size, physics tuning
    core/
      Game.ts          # scene manager and state machine
      Input.ts         # keyboard + gamepad mapping
      Physics.ts       # Rapier world wrapper
      Audio.ts
    entities/
      Car.ts
      Ball.ts
      Arena.ts
    fx/
      Particles.ts     # boost flames, smoke, confetti
      CameraRig.ts     # follow cam, shake, replays
    ai/
      Bot.ts
    ui/
      screens/         # title, garage, stadium select, HUD, results
```

Rule for Claude Code: anything a kid might want to change (car speed, colors, match length,
new stadium) lives in `src/config/`, never hard-coded in game logic.

## Core gameplay

One car per side, one ball, first to score the most goals in 3 minutes wins. Driving should
feel arcade-like: grippy, fast and forgiving, never like a realistic racing sim.

### Arena

- Rectangular field about 100 x 60 units with rounded corners so the ball never gets stuck.
- Invisible walls and a ceiling around the field; the visible stands sit outside them.
- One goal at each end, about 18 wide x 7 tall x 6 deep, with a glowing goal line.
- A sensor box inside each goal detects a score when the whole ball crosses the line.

### Cars

- Each car is a single box-shaped physics body with a 3D model on top (no per-wheel physics in v1).
- Driving forces applied each physics step: throttle, reverse, steering (only while moving), handbrake drift.
- Jump: a short upward impulse when grounded; a second press in the air gives a small flip in the steering direction.
- Boost: extra forward force while held. A boost meter (0–100) drains while boosting and refills slowly, plus +25 from glowing boost pads on the field.
- Auto-upright: if a car is on its roof or side for 1.5 seconds, it flips back onto its wheels.
- Cars bump each other with real physics but cannot be destroyed.

### Ball

- Large sphere (about 3x car height), bouncy (restitution 0.75), light air drag.
- Hits from a boosting car launch it harder, so speed matters.
- A soft speed cap stops it from tunneling through walls; enable Rapier's continuous collision detection (CCD) for the ball.

### Controls

| Action | Player 1 (keyboard) | Player 2 (keyboard) | Gamepad |
|---|---|---|---|
| Accelerate / reverse | W / S | Up / Down arrow | Right / left trigger |
| Steer | A / D | Left / Right arrow | Left stick |
| Jump | Space | Right Ctrl or Enter | A (Cross) |
| Boost | Left Shift | Right Shift | B (Circle) |
| Handbrake | Left Ctrl or C | `/` | X (Square) |
| Camera: ball cam on/off | Q | `.` | Y (Triangle) |
| Pause | Esc | Esc | Start |

Gamepads are detected automatically with the browser Gamepad API. When a gamepad connects,
it takes over the next free player slot.

### Match flow

1. 3-2-1-GO countdown; cars locked in kickoff positions, ball at center.
2. Play for 3:00 (configurable: 2, 3 or 5 minutes, or first to 5 goals).
3. On a goal: slow-motion moment, explosion of confetti in the scorer's color, score update, then a 3-second replay of the goal, then reset to kickoff.
4. If tied at 0:00: overtime, next goal wins.
5. Results screen with winner, score and simple stats (shots, saves, boost used).

### Modes

- 2-player split screen (default): screen split side by side, each player gets their own camera.
- 1 player vs bot: bot difficulty Easy / Medium / Hard. The bot drives toward a point behind the ball lined up with the opponent's goal, and boosts when far away. Easy is slow and misses on purpose.

## Cars and stadiums

Players pick a car body, a paint color and a boost trail before every match, then pick a
stadium. Every option is defined in `src/config/`, so adding one means adding a line, not new code.

### Car designs (6 at launch)

Each car has small stat differences shown as bars in the garage. Stats stay within about
±15% of each other so no car is unbeatable.

| Car | Look | Speed | Turning | Weight |
|---|---|---|---|---|
| Bolt | Low sports car, wedge nose | High | Medium | Light |
| Brick | Boxy van, wide bumper | Low | Low | Heavy |
| Dune | Off-road buggy, big wheels | Medium | High | Light |
| Comet | Futuristic racer with fins | High | High | Light |
| Rumble | Monster truck | Low | Medium | Heavy |
| Taxi | Classic city taxi | Medium | Medium | Medium |

Use Kenney Car Kit models where they fit, and simple procedural Three.js meshes (boxes,
cylinders, bevels) where they don't.

### Customization

- Paint: 8 colors (red, orange, yellow, green, teal, blue, purple, pink). Players cannot pick the same color; Player 1 defaults to blue, Player 2 to orange.
- Boost trail: Fire, Rainbow, Lightning, Bubbles.
- Goal explosion: Confetti, Fireworks, Stars.
- Car selection is remembered between matches using `localStorage`.

### Stadiums (4 at launch)

| Stadium | Setting | Lighting | Special touch |
|---|---|---|---|
| Sunny Park | Green grass, blue sky | Bright daylight, soft shadows | Birds fly over, cheering crowd |
| Night Lights | Dark sky, floodlights | Four light towers, bloom glow | Fireworks after goals |
| Snow Bowl | Snowy field, pine trees | Cool overcast light | Falling snow, slightly slippery cars |
| Neon City | Glowing grid floor, skyscrapers | Neon purple and cyan | Pulsing field lines to the music |

Each stadium config sets: field texture, skybox, light setup, fog color, stand and prop
models, crowd color, ambient sound, and optional physics tweaks (for example, lower grip in Snow Bowl).

### Crowd

Stands are filled with simple instanced low-poly figures (one `InstancedMesh`, thousands of
copies) that bob up and down, and jump and wave when a goal is scored. Crowd color is split
between the two players' paint colors.

## Graphics, camera, animation and audio

The target look is bright, colorful, toy-like low-poly: clean shapes, strong lighting and
lots of motion feedback, closer to a cartoon than a realistic sim.

### Rendering

- `MeshStandardMaterial` with an environment map so cars look glossy.
- One directional "sun" light with soft shadows (shadow map 2048) on cars, ball and goals; ambient or hemisphere light for fill.
- Post-processing: bloom (boost flames, neon, goal lights), FXAA anti-aliasing, a light vignette.
- Grass field with mowed stripes, painted center circle and boxes, and a glowing goal line.
- A soft blob shadow under the ball that grows as the ball gets higher, so players can judge where it will land.

### Camera

- Follow camera behind and above each car, smoothed with damping.
- Ball cam (toggle): camera stays behind the car but always looks toward the ball.
- Camera shake on big hits, goals and landings from jumps.
- Slight field-of-view widening while boosting to sell the speed.
- Goal replay camera: a slow cinematic orbit around the goal for 3 seconds.
- Kickoff intro: a sweeping fly-over of the stadium before the countdown.

### Animation and effects

- Wheels spin with speed and turn with steering.
- Car body leans in turns and squashes slightly on landing.
- Boost trail particles in the chosen style; tire smoke while drifting; dust or snow puffs on landing.
- Ball trail that appears when the ball moves fast.
- Goal: slow-motion for 0.5 seconds, screen flash, chosen goal explosion, crowd jumps, scoreboard flashes the scorer's color.
- Boost pads glow and pulse; they dim for 4 seconds after being picked up.
- Menu screens: cars rotate slowly on a turntable in a lit garage.

### Audio

- Engine hum whose pitch rises with speed, one per car.
- Boost whoosh, jump, landing thud, ball kick (louder for harder hits), car-to-car bump.
- Countdown beeps, referee whistle, goal horn, crowd cheer and constant crowd murmur.
- Upbeat background music loop in menus and matches, with a separate volume slider.
- Free sources: Kenney audio packs, freesound.org (check each license), or Pixabay music.
- Browsers block sound until the player clicks, so start audio from the title screen's Play button.

## Screens and UI flow

A player reaches kickoff in four screens, and after a match can jump straight to a rematch,
back to the garage, or to the main menu.

Flow: Title → Mode select → Garage → Stadium select → Match (↔ Pause) → Results →
(Rematch → Match | Change cars → Garage | Main menu → Title).

- **Title screen:** big animated logo over a stadium fly-over; buttons for Play, Settings and How to Play. The first click also unlocks audio.
- **Mode select:** 2 players (split screen) or 1 player vs bot with Easy / Medium / Hard; match length.
- **Garage:** two halves of the screen, one per player. Each player cycles cars with left/right, paint with up/down, and confirms with Jump. Cars spin on a turntable with their stat bars.
- **Stadium select:** four large preview cards with a short animated preview; either player can pick, or choose Random.
- **Match HUD:** score and timer at top center, each player's boost meter as a circular gauge in their bottom corner, "GOAL!" banner and replay label during goals.
- **Pause:** Resume, Restart, Settings, Quit to menu.
- **Results:** winner banner in their color, final score, stats (goals, shots, saves, boost used), and buttons for Rematch, Change cars, Main menu.
- **Settings:** volume sliders, graphics quality, control remapping, motion-sensitivity toggles.

## Performance, accessibility and kid safety

The game must hold 60 frames per second in split screen on a typical 3–4-year-old laptop in
Chrome, and it must be safe for a young child to play alone.

### Performance

- Physics runs at a fixed 60 steps per second, separate from rendering, so gameplay is the same on fast and slow machines.
- Total download under 30 MB; first match playable within 10 seconds on home broadband.
- Graphics quality setting: Low (no shadows, no bloom, fewer crowd figures), Medium, High. Default to Medium; auto-drop to Low if frame rate stays under 40 for 5 seconds.
- Reuse particles from a pool instead of creating new objects every frame.
- Use instancing for crowd and props; compress models with glTF + Draco or meshopt.

### Accessibility

- Big, readable fonts on all menus; all menus work with keyboard and gamepad, not only mouse.
- Every control can be remapped in Settings.
- Color-blind friendly: teams also differ by a symbol (circle vs triangle) on the car roof and scoreboard, not only by color.
- Options to turn off camera shake, screen flash and slow-motion for players sensitive to motion.
- Separate volume sliders for music, effects and crowd.

### Kid safety

- No online features, chat, accounts, ads, tracking or purchases.
- No external links inside the game.
- No personal data stored; `localStorage` holds only settings and last car choices.

## Build milestones and acceptance criteria

Build in 7 milestones, each one playable on its own. Finish and test one milestone before
starting the next.

1. **Skeleton:** Vite + TypeScript + Three.js + Rapier project runs; a gray field, walls, two goals and a ball are visible.
   - [ ] `npm install` then `npm run dev` opens the game in the browser with no errors
   - [ ] The ball drops onto the field and bounces off the walls
2. **Driving:** two box cars with keyboard controls, jump and boost.
   - [ ] Both players can drive at the same time on one keyboard
   - [ ] Boost meter drains and refills; boost pads refill it
   - [ ] A flipped car rights itself within 2 seconds
3. **Soccer rules:** goals, scoring, timer, kickoff reset, overtime, results screen.
   - [ ] Ball fully crossing the line scores exactly once
   - [ ] Tied games go to overtime; the next goal wins
4. **Split screen and cameras:** two viewports, follow cam, ball cam, shake.
   - [ ] Each player sees their own car at all times
   - [ ] Ball cam toggles per player
5. **Cars and garage:** 6 car models, paint, boost trails, garage screen with turntable.
   - [ ] All 6 cars, 8 colors and 4 trails are selectable and show in the match
   - [ ] Choices are remembered after a page reload
6. **Stadiums and polish:** 4 stadiums, crowd, particles, goal celebration and replay, audio, bloom.
   - [ ] Each stadium looks clearly different and plays its own ambient sound
   - [ ] Goal shows slow-motion, explosion, crowd cheer and a 3-second replay
7. **Bot, settings and ship:** single-player bot, gamepads, settings, quality levels, deploy.
   - [ ] Easy bot is beatable by a young child; Hard bot is a challenge for an adult
   - [ ] Gamepads work for both players
   - [ ] Holds 60 fps at Medium quality in split screen on the family laptop
   - [ ] `npm run build` output is live on GitHub Pages or itch.io with a shareable link

**Done means:** a full 3-minute split-screen match with any car and any stadium plays start
to finish with no errors in the browser console.

## Decisions (agreed Oct 31, 2026)

1. 8 paint colors (the "4 colors" in Goals was a typo).
2. Stadium is picked by either player or Random; no voting.
3. Garage has four rows per player: car, paint, boost trail, goal explosion. Up/down picks the row, left/right changes it, Jump confirms.
4. The project lives in this folder (not a nested `turbo-kickoff-3d/`).
5. Git is initialised in Milestone 1; commits happen only after a milestone is approved.
6. Keyboard layout as in the PRD; check for keyboard ghosting in Milestone 2 and move keys if needed.
7. Settings and How to Play are overlays reachable from Title and Pause.
8. Sound effects from Kenney CC0 packs; background music is a synthesized loop made in code.
9. Deploy target: GitHub Pages.
