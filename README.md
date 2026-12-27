# Tremuloides

An offline-first camera web app (PWA) for Android that turns photos into art with **algorithmic lenses**: shaders and classic image processing, no generative AI. Named for *Populus tremuloides*, the quaking aspen.

**App:** https://leemark.github.io/tremuloides/. Open it in Chrome on Android, then choose **Install** (or ⋮ → Add to Home screen).

Built for field use. Once installed, it works with no connection at all. When you're back online, it downloads updates in the background and shows a **Reload** banner.

## Lenses
| Lens | What it does |
|---|---|
| Original | Plain photo, so you can re-edit it later with any lens |
| Ink & Wash (default) | Painterly strokes (anisotropic Kuwahara), palette stylization, ink edges |
| Long Exposure | Seconds of live frames stacked into one photo: silky water, wind-blurred aspens, light trails |
| Quake | Time displacement (Rows, Columns, Radial, Luma) and slit-scan from live video |
| Stained Glass | Voronoi panes (jump flooding) packed along edges, with lead came, glow and glass texture |
| Aerochrome | Infrared film: leaves turn crimson, skies go deep (plus Hot pink and Mono IR) |
| Papercut | Layered paper cut-outs with soft shadows, like a shadow box |
| Ridgeline Score | Traces the skyline and plays it as a melody (Play, WAV, MIDI on saved photos) |
| Flow Painter | Brush strokes that follow the shapes in the scene, painted coarse to fine, with finer strokes on faces |
| Impasto | Flow Painter's brushwork as thick oil paint, with light raking across the ridges |
| Pointillism | The photo rebuilt from dots of pure pigment that blend in your eye, as Seurat painted |
| Topo | Light as elevation: contour map with index lines, hillshade and plotter-ready SVG export |
| Risograph | Two or three spot inks, halftone or grain, slightly off-register |
| Posterize | Flat bands of lightness, colors kept |

Each lens has a README in `src/lenses/<id>/` explaining its algorithm. Flow Painter, Impasto and Pointillism paint faces with extra care when the browser can detect faces (on Android Chrome: chrome://flags → Experimental Web Platform features).

## Using it
- **Shutter** takes a full-resolution photo through the current lens.
- **Video** (live lenses such as Ink & Wash, Stained Glass, Posterize): switch to *Video* above the shutter, tap *5 s / 10 s / 15 s* to pick a length, and tap the red shutter. The clip records exactly what the viewfinder shows (MP4 where supported, otherwise WebM). You can swipe to another lens mid-clip. Sound is optional (Settings).
- **Pinch** to zoom, **tap** to focus and meter, then slide the ☀ bar for exposure (where the phone's camera allows).
- **Swipe** sideways on the viewfinder to change lens. **Press and hold** to see the unprocessed original.
- **Tap the lens name** to switch lenses. **⚙** (bottom right) opens this lens's settings, with App settings one tap away. Settings are remembered per lens. **Presets** at the top give one-tap looks; **＋ Save** keeps your own. **Overlay** adds ink lines or contours over any lens.
- **Crop and rotate** in the editor (imports and Re-edit): tap **Crop** at the top. Use the Original lens for a plain crop.
- **Import** (Gallery or the picture icon in the camera) brings in photos already on your phone, keeping their date and location. Pick one to open it in the editor, or many to add them to the gallery selected, ready for **Apply lens**. On Android you can also **Share → Tremuloides** from Google Photos.
- In the **Gallery** you can share, save, re-edit (originals are kept), or delete. **Compare** makes a before/after reveal video or a side-by-side image. **Select → Apply lens** re-renders many photos with one lens.
- **Phone album** (Settings): choose a folder such as Pictures › Tremuloides once, and every photo (and, optionally, its original) is also saved there as a normal file. Uses the File System Access API (Chrome 132+ on Android).
- **Field Log** (Gallery → chart icon) is a color diary of the trip: palette stripes, an elevation chart, a map, and an exportable chromatograph poster.
- **Settings** shows the version, offline status, the update check, storage, and Diagnostics (with *Copy diagnostics* for bug reports).

## iPhone
Works in Safari on iOS 16.4+. Add it to the Home Screen (Share → Add to Home Screen) so Safari keeps your photos and it runs offline. Not available on iPhone: the Phone album folder (use Share → Save Image) and Share → Tremuloides from other apps. Photos come from the camera stream, not the full-resolution camera; for full-resolution shots, take them with the Camera app and Import.

## Development
```
npm ci
npm run dev             # http://localhost:5173/?demo=1 uses a procedural test scene instead of the camera
npm run typecheck
npm test
npm run build
npm run check:offline   # fails on external URLs or an incomplete precache
npm run check           # everything above
npm run smoke           # optional headless Chromium check of every lens (see docs/TESTING.md)
```

- **Deploy:** every push to `main` runs `.github/workflows/deploy.yml`. It runs the checks, builds with `BASE_PATH=/<repo>/`, and publishes to GitHub Pages. This needs repo Settings → Pages → Source = **GitHub Actions**.
- **Icons:** `public/icon.svg` and the PNGs are generated by `python3 scripts/make-icons.py` (needs Pillow) and committed.

## Documentation
| Doc | For |
|---|---|
| [AGENTS.md](AGENTS.md) | Working rules for coding agents (and humans): hard rules, PR format, adding a lens |
| [PRD.md](PRD.md) | The product spec and milestones |
| [docs/STATUS.md](docs/STATUS.md) | Where things stand: lenses, features, what's tested, limitations, backlog |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code fits together |
| [docs/GOTCHAS.md](docs/GOTCHAS.md) | Traps already found and their fixes |
| [docs/TESTING.md](docs/TESTING.md) | Headless smoke test and the on-phone checklist |
| [PROMPTS.md](PROMPTS.md) | Copy-paste prompts for agent tasks |
| [CHANGELOG.md](CHANGELOG.md) | User-facing release notes (the newest entry shows in the app) |

## Layout
```
src/
  main.ts       boot, one-time migrations, share-target inbox
  app/          router, screens (viewfinder, editor, gallery, detail, settings, fieldlog), capture pipeline, UI helpers,
                import, crop, video clips, timelapse/compare animation, batch
  camera/       camera stream, still capture + orientation fix, zoom/focus/exposure, procedural test pattern
  gl/           WebGL2 kit, renderer (live preview + final render), overlays, shared shaders
  lenses/       one folder per lens (index.ts, shaders/, README.md, pure helpers) + registry.ts, types.ts
  color/        Oklab/Oklch, k-means (worker), palettes
  fieldlog/     per-photo palettes and warm index (worker), trips, chromatograph poster
  storage/      IndexedDB (captures, blobs, logs, kv) with versioned migrations; settings; presets; phone album
  pwa/          service worker registration and update flow
  diagnostics/  event log and the copyable report
  util/         PRNG, ids, EXIF read/write, Safari-safe canvas helpers, crop geometry, faces, platform
public/         icons, share-target.js (imported into the service worker)
scripts/        check-offline.mjs (CI gate), smoke.mjs (headless lens check), make-icons.py
tests/          Vitest unit tests
```
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how these fit together.
