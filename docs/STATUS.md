# Status

Where Tremuloides stands, for whoever works on it next. Update this file in any PR that ships a feature, changes a limitation, or finishes a backlog item. Last updated for **v0.28.1** (December 2026).

## In one paragraph
All eight PRD milestones (M1–M8) shipped in October 2026, before and during Mark's San Juans trip, followed by six more lenses and a long list of features (video clips, presets, overlays, camera controls, batch, compare, import, share target, crop, iPhone pass). The app is in daily use on Mark's Android phone. Work since then has been lens quality (Flow Painter faces) and new painterly lenses (Impasto, Pointillism). There is no open milestone; new work comes as one-lens or one-feature PRs (see `PROMPTS.md`).

## Lenses (14)

| id | Name | Kind | Version | Notes |
|---|---|---|---|---|
| `original` | Original | realtime | 1 | Passthrough. Plain imports are saved with this lens. |
| `ink-wash` | Ink & Wash | realtime | 4 | **Default lens.** Anisotropic Kuwahara, palettes (Gouache default, Auto via worker k-means, San Juan, Mono ink), XDoG ink. |
| `quake` | Quake | temporal | 1 | Rows / Columns / Radial / Luma time displacement, slit-scan (toggle capture). Camera only. |
| `long-exposure` | Long Exposure | temporal | 1 | 1–10 s stack with handheld alignment (`align.ts`); Smooth / Light trails / Ghost. Camera only. |
| `stained-glass` | Stained Glass | realtime | 3 | Jump-flood Voronoi, edge-attracted seeds, lead, glow. |
| `flow-painter` | Flow Painter | still | 6 | Hertzmann-style strokes along a structure-tensor field, coarse to fine; faces painted finer (v4–v6); Timelapse action. |
| `impasto` | Impasto | still | 1 | Flow Painter strokes as thick, lit oil paint; Timelapse. |
| `pointillism` | Pointillism | still | 1 | Divisionist dots of pure pigment (Seurat palette), faces finer; Timelapse. |
| `aerochrome` | Aerochrome | realtime | 1 | Infrared film looks. |
| `papercut` | Papercut | realtime | 1 | Layered paper cut-outs with shadows. |
| `ridgeline` | Ridgeline Score | realtime | 2 | Skyline → melody; Play / WAV / MIDI actions. |
| `topo` | Topo | realtime | 2 | GPU contours live and final; worker contours for the SVG action. |
| `risograph` | Risograph | realtime | 1 | Two or three spot inks, halftone or grain, misregistration. |
| `posterize` | Posterize | realtime | 1 | Oklab lightness bands. |

Each lens folder has a README with the algorithm, params and references.

## Features beyond the milestones (version shipped)
- Phone album folder via File System Access, with EXIF in saved files (0.6, 0.6.1)
- Video clips of live lenses, 5/10/15 s, optional sound (0.10)
- Flow Painter Timelapse video (0.12), later shared by Impasto and Pointillism
- Compare: reveal video and side-by-side (0.13)
- Batch "Apply lens" to a selection (0.14)
- Presets, built-in and user (0.15)
- Ink or contour overlay on any lens (0.16)
- Camera controls: pinch zoom, tap focus/meter, exposure (0.17)
- Photo import (multi-select, EXIF date/GPS), Android share target (0.22)
- Controls flip: lens name opens the picker, ⚙ opens lens settings (0.23)
- iPhone/Safari compatibility pass (0.24)
- Crop and 90° rotate in the editor (0.25)
- Face-aware painting for Flow Painter, Impasto and Pointillism (0.26–0.28)
- Headless smoke script, `npm run smoke` (0.28.1)

## Tested where
- **Android Chrome (Mark's phone):** the target. Used in the field during the October 2026 trip; each merge is checked on the phone with the steps in `docs/TESTING.md`.
- **Headless Chromium (SwiftShader):** every lens, live and saved, via `npm run smoke`.
- **iPhone/Safari: not tested on a real device.** The 0.24 pass was a code audit against known Safari behaviour; WebKit couldn't be downloaded in the agent sandbox. The first iPhone tester should follow the v0.24.0 checklist in `docs/TESTING.md` and send diagnostics.

## Known limitations
- Final renders are capped at `MAX_TEXTURE_SIZE` and the Max render size setting (default 4096 px long edge). Full-resolution tiled rendering is backlog B2.
- Face-aware painting needs Chrome's experimental `FaceDetector` (chrome://flags → Experimental Web Platform features). Without it, faces get no special treatment.
- Crop rotates in 90° steps only (no fine straightening). Cropped originals are re-encoded as JPEG 95%, capped at 16.7 MP.
- Android Back while a sheet or the crop screen is open leaves the underlying screen.
- HEIC photos can't be opened by Chrome on Android; the app explains and asks for JPEG.
- The phone album folder needs Chrome 132+ on Android (File System Access); not on iPhone.
- iPhone: no share target, no album folder, stills come from the video stream.

## Backlog and ideas (none scheduled)
- **B2** Tiled rendering beyond `MAX_TEXTURE_SIZE` for full-resolution imports.
- **B3** Capacitor wrapper and signed APK from GitHub Actions.
- **B7** WebGPU code path.
- Shareable preset links (the rest of B5).
- Straighten tool (free-angle rotate with auto-crop) in the crop screen.
- Router-aware overlays, so Back closes a sheet or the crop screen first.
- A real-iPhone test pass.
- Lens ideas discussed but not built: a rotoscope/video-cartoon look was explored and spun off as a separate app; it's out of scope here, since segmentation would need an ML model.

## Downstream
`leemark/painterly` (native Android) ports Ink & Wash, Flow Painter, Impasto and Pointillism from this repo. Changes to what those lenses draw should be flagged in the PR so Painterly can follow.

## Rules that still bind
`AGENTS.md` (hard rules, PR format) and `PRD.md` (spec) govern. In short: offline only, no ML, permanent lens ids, additive migrations, ref-px params, nothing hard-coded to `/`, every PR passes `npm run check` with a version bump, a user-facing CHANGELOG entry and phone test steps.
