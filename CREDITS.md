# Credits

Every outside asset and library used in Turbo Kickoff 3D, with its license.

## Libraries

| Library | License | Use |
|---|---|---|
| [three.js](https://threejs.org) | MIT | 3D rendering |
| [Rapier](https://rapier.rs) (`@dimforge/rapier3d-compat`) | Apache-2.0 | Physics |
| [Howler.js](https://howlerjs.com) | MIT | Audio playback |
| [Vite](https://vite.dev) | MIT | Dev server and build |
| [TypeScript](https://www.typescriptlang.org) | Apache-2.0 | Language |

## 3D models, textures and sounds

None. All six cars, the arena, the ball and the garage are built from simple
shapes in code (`src/entities/CarModel.ts`, shapes set in `src/config/cars.ts`),
so there are no model files to credit.

## Sounds and music

None from outside. Every sound effect (engine, boost, kick, horn, crowd, birds,
wind...) and the background music loop are generated in code with the browser's
Web Audio synthesizer (`src/core/AudioSynth.ts`) and played with Howler.js.

## Stadium scenery

Sky, stands, crowd, trees, pine trees, skyscrapers and field patterns are all
built in code (`src/entities/Stadium.ts`, settings in `src/config/stadiums.ts`).
