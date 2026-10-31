# Turbo Kickoff 3D

A 3D car soccer game for the browser. Two players share one keyboard (or two
gamepads) on a split screen, or one player takes on a computer bot. Pick a car,
a paint color, a boost trail and a stadium, then knock the giant ball into the
other goal.

No install, no accounts, no ads, no online features.

## Play it on your computer

You need [Node.js](https://nodejs.org) (the LTS version).

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

## Controls

| | Player 1 | Player 2 | Gamepad |
|---|---|---|---|
| Drive | W A S D | Arrow keys | Triggers + left stick |
| Jump (press twice to flip) | Space | Right Ctrl or Enter | A / Cross |
| Boost | Left Shift | Right Shift | B / Circle |
| Handbrake (drift) | C | / | X / Square |
| Ball cam | Q | . | Y / Triangle |
| Pause | Esc | Esc | Start |

Every key can be changed in **Settings**. In 1-player mode, both keyboard
layouts drive your car.

## Make it your own

Almost everything a kid might want to change lives in `src/config/`:

| File | What's in it |
|---|---|
| `src/config/cars.ts` | The six cars (shape and stats), paint colors, boost trails, goal explosions |
| `src/config/stadiums.ts` | The four stadiums: sky, lights, field, scenery, sounds, grip |
| `src/config/game.ts` | Field and goal size, ball bounciness, driving feel, boost, match length, bot difficulty, camera, glow |
| `src/config/controls.ts` | The normal keyboard layout for each player |

To add a car, copy one entry in `CARS`, give it a new `id` and `name`, and
change its numbers. To add a stadium, copy one entry in `STADIUMS`.

## Put it online (GitHub Pages)

1. Create a new repository on GitHub and push this folder to its `main` branch.
2. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` builds and publishes the game.
   After a minute or two it's live at `https://<your-username>.github.io/<repository-name>/`.

Every later push to `main` updates the live game.

## How it's built

TypeScript, [three.js](https://threejs.org) for 3D, [Rapier](https://rapier.rs)
for physics, [Howler.js](https://howlerjs.com) for sound, bundled by
[Vite](https://vite.dev). All cars, stadiums, sounds and music are made in code,
so there are no asset files. See `CREDITS.md` and `PRD.md`.
