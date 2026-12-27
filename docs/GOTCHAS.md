# Gotchas

Traps already hit in this codebase, what they looked like, and where the fix lives. Add to this file when you find a new one; it's cheaper than finding it twice. Newest knowledge wins: if an entry is stale, fix it.

## GPU and rendering

- **Textures are image space: v = 0 is the top row.** `GLKit.upload` never flips (`UNPACK_FLIP_Y_WEBGL` is ignored for `ImageBitmap` anyway), and `readPixels` results are returned top-down. Only the display shader flips for the screen. Mixing conventions shows up as upside-down finals or previews that don't match saves.
- **Phone GPUs lose precision that desktop/SwiftShader keeps.** Flow Painter's structure tensor (products of small gradients) underflowed to half-float denormals on Mark's phone, so every stroke went flat and horizontal (v0.9.1). The fix is in `lenses/flow-painter/shaders/tensor.frag.glsl`: normalize gradients (divide by ε) before squaring and store a doubled-angle vector encoded `v · 0.5 + 0.5`. Rule: never store tiny values in rgba16f/rgba8; scale them into a sane range first, and don't trust a SwiftShader result to prove phone precision.
- **`rgba16f` targets aren't guaranteed.** Use `kit.ensureTarget(…, 'rgba16f')`, which falls back to rgba8. Check `kit.halfFloatTargets` if you really need the range.
- **Spatial params scale with resolution.** Multiply ref-px params by `refScale(w, h)`, or the 2048 px save looks different from the 800 px preview.
- **Four lenses have a downstream copy.** Ink & Wash, Flow Painter, Impasto and Pointillism are ported to `leemark/painterly` (Kotlin + the same shaders). A silent change to their output here leaves Painterly behind; flag it in the PR.
- **Lens ids are permanent; versions are not.** Captures store `lensId` and `lensVersion`. Rename the display name freely, never the id. Bump `version` when output changes materially.

## Browsers and devices

- **`showDirectoryPicker` must be called on `window`.** Stored unbound, it throws "Illegal invocation" (v0.8.1). Use `nativePicker()` in `storage/album.ts`.
- **MediaRecorder drops the first moments of a stream.** Timelapse videos started blurry or mid-paint until `GLAnimator.start(first)` added a warm-up (`app/animate.ts`).
- **HEIC:** Chrome on Android can't decode HEIC. Imports show a plain-language message (`app/import.ts` `decodeFailureReason`) instead of failing silently.
- **Face detection** uses the browser's `FaceDetector` (Shape Detection API). On Android Chrome it's behind chrome://flags → Experimental Web Platform features. Without it lenses get no faces and paint as before. No ML model may ship with the app (PRD non-goal), so don't "fix" this by bundling one.
- **Safari / iPhone** (v0.24.0, from a code audit; no real device has tested it yet):
  - OffscreenCanvas only since 16.4 → `canvas2d()` falls back to a DOM canvas.
  - `createImageBitmap` resize options can be ignored → `resizeTo()` checks the size and draws the resize itself.
  - Canvases above ~16.7 MP fail → `MAX_CANVAS_PIXELS` caps crops and encodes.
  - Web Audio is muted by the silent switch unless `navigator.audioSession.type = 'playback'` (Ridgeline).
  - Pinch zooms the page unless `gesturestart` / `gesturechange` / `gestureend` are prevented (viewfinder stage).
  - Long-press pops "Save Image" unless `-webkit-touch-callout: none`.
  - Not available: File System Access (album folder), share target, ImageCapture full-res photos.
- **Android Back pops the route, not overlays.** Sheets and the crop screen sit on top of a screen; Back leaves that screen. Cancel with their ✕. (Intercepting Back would need the router to know about overlays.)

## Algorithms that fooled us

- **Ridgeline traced lake reflections as the skyline** (v0.17.1). Sky is now a 4-connected flood fill seeded from the top of the frame (`lenses/ridgeline/skyline.ts`), so reflected sky below the ridge isn't connected to real sky.
- **Ink & Wash San Juan palette** turned browns green and gold red until the palette got Umber, Ochre and Pale Sky plus a strength slider (v0.11.0). Fixed palettes need swatches for the "boring" colors too.

## App behaviour that surprises tests

- **main.ts runs one-time migrations keyed by flags.** On a fresh profile, the `defaultLens` migration sets the current lens to Ink & Wash. A test that only writes `trem:settings` with another lens silently ends up testing Ink & Wash. Also set `trem:flag:defaultLens = 'ink-wash'`. `scripts/smoke.mjs` does this and checks the lens actually shown.
- **Flags live at `trem:flag:<name>`**, settings at `trem:settings`, per-lens params at `trem:params:<id>`. First-run UI (the controls hint `hintControlsFlip`, What's new via `lastSeenVersion`) can cover screenshots unless those flags are set.
- **Imports through the editor:** a single picked photo opens the editor, not the gallery. Multi-select imports go straight to the gallery as `lensId: 'original'` captures, pre-selected. Plain imports are not copied to the phone album (they're already on the phone).
- **The newest CHANGELOG entry ships in the app** as the "What's new" toast. Write it for a user, short and plain.

## Build, CI and the sandbox

- **No external URLs in `dist/`.** `check:offline` scans every shipped text file. Even a doc link in a string fails it, unless it's on the short allow-list in `scripts/check-offline.mjs` (non-fetching identifiers only).
- **`BASE_PATH`:** Pages builds use `/tremuloides/`. Local `npm run build` uses `/`. The smoke script expects the default build.
- **Headless Chromium:** use `--use-angle=swiftshader-webgl --enable-unsafe-swiftshader` and `deviceScaleFactor: 1` (2 hangs SwiftShader). Software WebGL is slow but finishes. It proves code paths and layout, not phone precision or speed.
- **Agent sandboxes** have usually allowed npm and GitHub only. WebKit can't be downloaded there, so Safari behaviour can't be tested headlessly; `gh` GraphQL is blocked (use `gh api` REST). Don't burn time retrying blocked hosts.
- **Shell chains:** a failing `grep` in an `a && b && c` chain silently skips the rest. Once that skipped writing a lens README before a PR opened. Check that every file you meant to write exists before pushing.
