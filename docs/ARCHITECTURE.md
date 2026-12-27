# Architecture

How Tremuloides is put together, for anyone (human or agent) picking up the code. Read this after `AGENTS.md` (working rules) and before changing anything structural. `PRD.md` is the product spec, `docs/STATUS.md` is where things stand, and `docs/GOTCHAS.md` lists the traps already found.

Everything runs in the browser: there's no backend, no network at runtime, and no ML model. Vanilla TypeScript and DOM, WebGL2 for pixels, IndexedDB for storage, Web Workers for heavy CPU work, and a Workbox service worker for offline use.

## Map

```
src/
  main.ts            boot: services, PWA, global error handlers, one-time migrations, share-target inbox, router
  version.ts         build constants (__APP_VERSION__, __BUILD_SHA__, __BUILD_DATE__, __WHATS_NEW__ from vite.config.ts)
  app/
    app.ts           stack router (Route union, history-backed so Android Back works)
    services.ts      the Services bag every screen gets (renderer, store, settings, presets, pwa, busy, queue, fieldlog, album, diag)
    screens/         viewfinder, editor, gallery, detail, settings, fieldlog — each createX(app, …) → { el, mount, unmount }
    capture.ts       processAndSave / saveCaptureResult / saveClip: everything that writes a capture
    pipeline.ts      decodeForRender, renderToImage (face detection, final render, encode, thumbnail), canvasToBlob
    queue.ts busy.ts background capture queue; global "busy" + progress (blocks the update banner)
    params-ui.ts     param controls generated from ParamSpec, preset bar, overlay controls
    ui.ts            h() DOM helper, ICONS, toast, openSheet, dialogs, banner
    import.ts import-ui.ts share-inbox.ts   photo import (picker, EXIF date/GPS, HEIC message), Android share target
    crop-ui.ts       full-screen crop/rotate used by the editor
    video.ts         ClipRecorder (MediaRecorder over canvas.captureStream)
    animate.ts       GLAnimator: records a private WebGL canvas (timelapse, compare reveal)
    compare.ts batch.ts export.ts share.ts geo.ts
  camera/            CameraSource (getUserMedia, ImageCapture), TestPatternSource (?demo=1), controls (zoom/focus/EV), orient (upright fix)
  gl/
    kit.ts           GLKit: programs, textures, targets (rgba8 / rgba16f with fallback), draw, drawInstanced, readPixels, refScale
    renderer.ts      owns the WebGL2 canvas and lens instances; drawPreview (live) and renderFinal (full res)
    fit.ts adaptive.ts history.ts   sizing, adaptive preview scale, temporal frame ring buffer
    overlay/         ink / contour overlay drawn over any lens
    shaders/         shared GLSL: fullscreen vertex shader, color.glsl (sRGB/Oklab), display, copy, reveal
  lenses/
    types.ts         Lens, LensInstance, ParamSpec, RenderRequest, LensAction (the contract)
    registry.ts      LENSES in picker order, DEFAULT_LENS_ID, STILL_LENSES
    params.ts        defaults, validation, sanitizing stored params
    <id>/            index.ts (the Lens), shaders/*.glsl (?raw), README.md (algorithm, params, references), pure helpers (plan.ts …)
  color/             Oklab/Oklch, k-means, nearest color, palette worker (Ink & Wash Auto)
  fieldlog/          per-capture palette + warm index (worker), trips, chromatograph poster
  storage/           db.ts (IndexedDB + migrations), captures.ts (CaptureStore), settings.ts, presets.ts, album.ts (phone folder), types.ts
  pwa/pwa.ts         service worker registration, offline-ready, update check and banner flow
  diagnostics/       log ring buffer, global handlers, copyable report
  util/              prng, ids, format, exif (write), exif-read, canvas (Safari-safe helpers, crop), crop (geometry), faces, platform, changelog
public/share-target.js   imported into the generated service worker; receives Android "Share → Tremuloides" POSTs
scripts/             check-offline.mjs (CI gate), smoke.mjs (headless lens check), make-icons.py
tests/               Vitest, one file per module (node environment, fake-indexeddb)
```

## Boot (`src/main.ts`)

1. `createServices()` builds the renderer (WebGL2; if it fails, `rendererError` is kept and screens say so), the capture store, settings, presets, album, Field Log service and the PWA manager.
2. Global error handlers write to the diagnostics log.
3. One-time migrations run, keyed by `trem:flag:*` (for example `defaultLens`, which resets the current lens to Ink & Wash once).
4. `App.start()` shows the viewfinder. A `?shared=N` URL (from the share target) pulls files from the share inbox and imports them.

## Screens and routing

`App` (`app/app.ts`) is a stack router. `navigate()` pushes a route and a history entry, `back()` uses `history.back()`, and `replace()` swaps the top without a new entry. Each screen is a factory returning `{ el, mount, unmount }`. `unmount` must release everything: the camera, rAF loops, object URLs and bitmaps. Sheets (`openSheet`) and the crop screen are overlays on top of a screen, not routes, so Android Back leaves the screen beneath them.

Routes: `viewfinder`, `gallery` (optionally with `select` ids), `detail` (capture id), `editor` (an `EditorInput`: a blob plus lens, params, seed, overlay and parent), `settings`, `fieldlog`.

The viewfinder layout since v0.23: the **lens name at the top opens the lens picker**, and **⚙ at the bottom right opens the current lens's settings** (presets, params, overlay), with App settings in that sheet's header. Swipe changes lens; press and hold shows the original; pinch zooms; tap focuses.

## The lens contract (`lenses/types.ts`)

A `Lens` is metadata plus `create(kit) → LensInstance`.

- **kind**: `realtime` (live and stills), `temporal` (needs frame history: Quake, Long Exposure; not in the editor), or `still` (progressive final render with a lighter live preview: Flow Painter, Impasto, Pointillism). Ridgeline is `realtime` (the skyline previews live) with its music in photo-screen actions.
- **params**: `ParamSpec[]` (range / toggle / select / color). The settings UI is generated from them, values are stored per lens (`trem:params:<id>`), and `params.ts` sanitizes stored values against the spec, so removing or renaming a param can't crash old data.
- **id** is permanent (stored in captures). Bump **version** when output changes materially.
- **seeded**: the same input, params, seed and version must give the same output. Use `util/prng`.
- **captureStyle(params)**: `'still'` (default), `'burst'` or `'toggle'` for temporal capture via `beginCapture` / `feedCapture` / `finishCapture`.
- **usesFaces**: the final render detects faces first (browser `FaceDetector`, `util/faces.ts`) and passes `faces` in 0–1 boxes. No detector means no faces, never an error.
- **actions**: extra buttons on the photo screen for captures made with the lens: Ridgeline Play/WAV/MIDI, Topo SVG, Timelapse for Flow Painter, Impasto and Pointillism.

`render(req, target)` is the same code path for preview and final, at different sizes, with `quality: 'preview' | 'final'`. Progressive lenses may return a Promise, report `onProgress`, and honour `timelapse` (draw in batches and await `frame()`).

### Conventions every lens follows
- **Image space:** the input texture's v = 0 is the **top** row. `GLKit.upload` never flips; the display shader does the flip for the screen.
- **Resolution independence:** spatial params are in reference px at a 1080 px short edge; multiply by `refScale(width, height)`.
- **Precision:** phones may give you half floats or mediump. Use `ensureTarget(…, 'rgba16f')` (it falls back to rgba8) and keep stored values well away from denormals (see GOTCHAS, Flow Painter).
- **Release:** `dispose()` deletes every program, texture and target. The renderer caches one instance per lens and trims unused ones.
- **CPU work** that isn't trivial goes in pure modules (`plan.ts`, `seeds.ts`, `skyline.ts` …) with unit tests, or in a worker if it's heavy (k-means, contours).

## Rendering

`Renderer` (`gl/renderer.ts`) owns one WebGL2 canvas.
- **Live:** `setInput(video|bitmap)` uploads a frame; `drawPreview({lens, params, seed, fit, scale, overlay, showOriginal})` renders the lens into a target sized by `lensRenderSize` (screen size × adaptive scale, capped by `MAX_TEXTURE_SIZE`), applies the overlay, and draws to the canvas with cover/contain fit. `AdaptiveScale` lowers the scale when FPS drops.
- **Final:** `renderFinal(bitmap, w, h, lens, params, seed, onProgress, overlay, faces)` renders into a fresh target at full size and returns top-down `ImageData`. The size comes from `decodeForRender` (long edge ≤ the Max render size setting and the texture limit).
- **Temporal:** `FrameHistoryBuffer` is a `TEXTURE_2D_ARRAY` ring sized to a memory budget.

## Capture → storage

```
shutter ─┬─ still lens style ─► CameraSource.takeStill (ImageCapture, else video frame)
         │                      └► queue.add(processAndSave)  (UI is free for the next shot)
         ├─ burst / toggle ─────► renderer.begin/feed/finishCapture ─► saveCaptureResult
         └─ video mode ─────────► ClipRecorder(canvas) ─► saveClip
editor / re-edit / batch / new seed ─► processAndSave

processAndSave: decodeForRender → renderToImage (faces? → renderFinal → encode → thumb)
              → CaptureStore.save(record, {output, thumb, original?})
when the queue empties (and at launch): Field Log analyses new captures, the phone album copies new files
```

- A **Capture** (`storage/types.ts`) records the lens id and version, params, seed, size, source (`camera | import | derived`), parent, method, geo, overlay, output type (image or `video/*`), clip duration, album-saved time and app version. Blobs live in a separate store, keyed from the record.
- **Location** never blocks capture: a pending geolocation promise is attached when it resolves.
- **Originals** are kept by default, so any capture can be re-edited or re-rendered. Cropping in the editor saves a cropped original, so Compare and re-edits line up.
- **Imports** of plain photos are saved as `lensId: 'original'`, `source: 'import'`, with the file itself as the output. EXIF date and GPS come from `photoMeta()`.

### IndexedDB (`storage/db.ts`)
Database `tremuloides`, schema version = `MIGRATIONS.length` (currently 2): `captures` (keyPath `id`, index `createdAt`), `blobs`, `logs` (diagnostics ring), and `kv` (structured values such as the album folder handle). **Migrations are append-only and additive, never delete captures, and each one has a test** (`tests/storage.test.ts`). New optional fields on `Capture` don't need a migration: readers must tolerate their absence.

### localStorage (`trem:` prefix, via `safeKV`, safe when storage is blocked)
- `trem:settings`: the `Settings` JSON, merged over `DEFAULT_SETTINGS` and validated on load.
- `trem:params:<lensId>`: last params per lens.
- `trem:presets`: user presets. Built-ins are in `storage/presets.ts`.
- `trem:flag:<name>`: one-time flags: `offlineReady`, `lastSeenVersion` (What's new), `defaultLens`, `hintControlsFlip`, `albumSince`, `trip`.

## Offline, updates and the service worker

- `vite-plugin-pwa` (generateSW, `registerType: 'prompt'`) precaches every built asset. `scripts/check-offline.mjs` fails the build on any external URL or a missing precache entry.
- `PwaManager` reports offline-ready, checks for updates on launch, on becoming visible and on demand, and raises the **Reload** banner. It never auto-reloads, and the banner waits while `busy` is set (renders, recordings).
- `version.json` (emitted at build) is fetched with a cache-busting query to say what an update contains. The newest `CHANGELOG.md` entry is embedded as the "What's new" toast, so **write changelog entries for users**.
- **Share target:** the manifest's `share_target` POSTs to `<base>share-target`. `public/share-target.js` (added to the SW with `importScripts`) stores the files in Cache Storage (`trem-share-inbox`) and redirects to `?shared=N`.
- `base` comes from `BASE_PATH` (Pages serves `/tremuloides/`). Never hard-code `/`; use `import.meta.env.BASE_URL`.

## Workers

Module workers (`new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' })`), each with a small client that falls back gracefully:
- `color/palette.worker.ts`: k-means palettes for Ink & Wash Auto.
- `fieldlog/fieldlog.worker.ts`: per-capture palette and warm index.
- `lenses/topo/contours.worker.ts`: marching squares and simplification for the SVG export.

## Diagnostics

`logEvent(level, source, message, detail)` writes to an in-memory and IndexedDB ring (200 entries). Settings → Diagnostics shows the device report (`diagnostics/report.ts`: GL info, camera settings and capabilities, storage, SW state, platform and capabilities, recent errors), and **Copy diagnostics** puts it on the clipboard as JSON. When you add something that can fail on a device, log it with a clear source so Mark can paste the report into a task.

## Testing

- `npm run check` = typecheck + Vitest + build + check:offline. CI runs it on every PR; deploy runs it again on `main` with `BASE_PATH`.
- **Unit tests** cover the pure parts: color math, k-means, PRNG, params, registry integrity (unique ids, valid specs, a README per lens), migrations, EXIF, crop geometry, import, video and compare timing, lens planning modules.
- **Headless smoke** (`npm run smoke`, see `docs/TESTING.md`): builds nothing itself. It opens `dist/` in Chromium with SwiftShader WebGL, shows every lens on `?demo=1`, optionally renders a real photo through each still-capable lens, and saves screenshots in `smoke-out/`. **Look at the screenshots.** A clean run only means nothing threw.
- **On the phone:** `docs/TESTING.md` has numbered steps per version; Mark follows them after merging.

## Related, outside this repo
- **Painterly** (`leemark/painterly`) is a native Android app that ports Ink & Wash, Flow Painter, Impasto and Pointillism from this repo: the shaders nearly word for word, and `plan.ts` and `src/color/` as Kotlin. Lens READMEs that mention Painterly mean this app. If you change what one of those lenses draws, say in the PR that Painterly needs the same change, and have the Tremuloides PR merged first.
- A rotoscope-video app idea started here and moved to its own project; nothing of it is in this codebase.
