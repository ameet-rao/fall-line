# Fall Line

A snowboarding game you play with your body in front of a webcam, or with the keyboard. Play it: https://ameet-rao.github.io/fall-line/

- **Run it locally:** serve this folder over HTTP (`npx serve .`) and open it. There is no build step. Three.js 0.188.0 is included, and so are the fonts (Outfit and Quicksand, SIL Open Font License).
- **Tests:** `node --test tests/*.test.js` (37 tests: scoring, physics, tracking, gestures; one needs a private recording and is skipped without it).
- **Tuning:** press the backtick key in the game to edit every number live, or change `src/config.js`.
- **Test hook:** open with `#dev` to get the game object as `window.fl`.

| Folder | What is in it |
|---|---|
| `src/sim` | Mountain, physics, points and the self-playing rider. No graphics, no page. |
| `src/track` | Camera, pose model worker, filters, calibration, gestures |
| `src/render` | Snow, trail, spray, light, sky, ice, trees, final image, cameras |
| `src/rider` | The rider's body, poses, ribbons and outfits |
| `src/ui`, `src/audio`, `src/input` | Screens and HUD, synthesized sound, keyboard |
| `vendor` | MediaPipe runtime and pose models, packed as JSON because the artifact host won't serve `.wasm` or `.task` files (`tools/pack_vendor.mjs`) |
| `tools/build_rider.py` | Rebuilds `assets/rider.json` |

Changes from the PRD: WebGL 2 with custom shaders instead of WebGPU, plain JavaScript modules instead of TypeScript and Vite, MSAA instead of TRAA, hand-written Web Audio instead of Tone.js.
