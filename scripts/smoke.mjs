#!/usr/bin/env node
/**
 * Headless smoke test: opens the built app in Chromium (software WebGL), shows every lens on the
 * procedural test scene (?demo=1), and optionally imports a real photo and renders it through each
 * lens that works on stills. Saves screenshots to smoke-out/ and fails on page or console errors.
 *
 * This is how an agent without a phone checks that lenses actually draw something. It is not part
 * of `npm run check` (CI has no browser); run it by hand after `npm run build`.
 *
 *   npm run build
 *   npm run smoke                                   # every lens, live viewfinder only
 *   npm run smoke -- --photo ~/aspens.jpg           # plus a full render of each still-capable lens
 *   npm run smoke -- --lens ink-wash,topo --photo ~/aspens.jpg
 *
 * Needs playwright-core (not a project dependency, so CI and installs stay lean) and a Chromium:
 *   npm i --no-save playwright-core          # or set PLAYWRIGHT_CORE=/path/to/playwright-core
 *   CHROMIUM=/path/to/chrome npm run smoke   # default: first match of /opt/pw-browsers/chromium-*
 *
 * Notes from experience: keep deviceScaleFactor at 1 (SwiftShader hangs at 2), and expect still
 * lenses such as Flow Painter to take a minute or more per render on software WebGL.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'smoke-out');
const PORT = 4179;
const BASE = `http://127.0.0.1:${PORT}/`;
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

// ---------- args ----------
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const photo = opt('photo') ? resolve(opt('photo')) : undefined;
const timeoutMs = Number(opt('timeout') ?? 300) * 1000;
const allLenses = readdirSync(join(ROOT, 'src/lenses'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(ROOT, 'src/lenses', d.name, 'index.ts')))
  .map((d) => d.name);
const lenses = opt('lens') ? opt('lens').split(',') : allLenses;
// Temporal lenses need live video, so they can't render an imported still.
const LIVE_ONLY = new Set(['quake', 'long-exposure']);

if (!existsSync(join(ROOT, 'dist/index.html'))) fail('dist/ not found. Run `npm run build` first (default base, no BASE_PATH).');
if (photo && !existsSync(photo)) fail(`Photo not found: ${photo}`);
for (const id of lenses) if (!allLenses.includes(id)) fail(`Unknown lens "${id}". Lenses: ${allLenses.join(', ')}`);

// ---------- playwright + chromium ----------
async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const spec of [process.env.PLAYWRIGHT_CORE, 'playwright-core'].filter(Boolean)) {
    try {
      return require(spec);
    } catch {
      /* try the next */
    }
  }
  fail('playwright-core not found. Install it without saving: `npm i --no-save playwright-core`, or set PLAYWRIGHT_CORE.');
}

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const root = '/opt/pw-browsers';
  if (existsSync(root)) {
    for (const d of readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const p = join(root, d, sub, 'chrome');
        if (existsSync(p)) return p;
      }
    }
  }
  fail('No Chromium found. Set CHROMIUM=/path/to/chrome.');
}

function fail(msg) {
  console.error(`smoke: ${msg}`);
  process.exit(2);
}

// ---------- preview server ----------
async function startPreview() {
  const vite = join(ROOT, 'node_modules/.bin/vite');
  const proc = spawn(vite, ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return proc;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  proc.kill();
  fail(`vite preview did not start on port ${PORT}.`);
}

// ---------- run ----------
const { chromium } = await loadPlaywright();
mkdirSync(OUT, { recursive: true });
const server = await startPreview();
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: ['--no-sandbox', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--disable-background-networking', '--no-first-run'],
});

const results = [];
try {
  for (const id of lenses) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    // Start on this lens, with 2048 px renders so software WebGL finishes in reasonable time.
    // Flags live at trem:flag:<name>. defaultLens must be set or main.ts's one-time migration resets
    // the lens to Ink & Wash; the others keep first-run hints and What's new toasts out of the shots.
    await ctx.addInitScript(
      ([lensId, version]) => {
        try {
          localStorage.setItem('trem:settings', JSON.stringify({ currentLens: lensId, maxRenderEdge: 2048, locationTagging: false }));
          localStorage.setItem('trem:flag:defaultLens', 'ink-wash');
          localStorage.setItem('trem:flag:hintControlsFlip', '1');
          localStorage.setItem('trem:flag:lastSeenVersion', version);
        } catch {
          /* storage blocked: defaults */
        }
      },
      [id, VERSION],
    );
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });
    const row = { id, live: 'skipped', still: photo && !LIVE_ONLY.has(id) ? 'pending' : 'n/a', errors };
    try {
      await page.goto(`${BASE}?demo=1`);
      await page.waitForSelector('.shutter', { timeout: 30000 });
      await page.waitForTimeout(2000); // let the lens settle (palettes, seeds, history)
      await page.screenshot({ path: join(OUT, `${id}-live.png`) });
      // Guard against silently testing the wrong lens (as happened before the flags above).
      const shown = await page.evaluate(() => JSON.parse(localStorage.getItem('trem:settings') ?? '{}').currentLens);
      if (shown !== id) throw new Error(`viewfinder is on "${shown}", not "${id}"`);
      row.live = 'ok';
      if (row.still === 'pending') {
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[aria-label="Import photos"]')]);
        await chooser.setFiles([photo]);
        await page.waitForSelector('.screen.editor .crop-btn:not([disabled])', { timeout: 60000 });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(OUT, `${id}-editor.png`) });
        const t0 = Date.now();
        await page.click('button:has-text("Render & save")');
        await page.waitForSelector('.screen.detail', { timeout: timeoutMs });
        await page.waitForTimeout(800);
        await page.screenshot({ path: join(OUT, `${id}-render.png`) });
        row.still = `ok ${((Date.now() - t0) / 1000).toFixed(1)}s`;
      }
    } catch (e) {
      errors.push(`test: ${e.message.split('\n')[0]}`);
      await page.screenshot({ path: join(OUT, `${id}-error.png`) }).catch(() => {});
      if (row.still === 'pending') row.still = 'failed';
    }
    results.push(row);
    console.log(`${errors.length ? '✗' : '✓'} ${id.padEnd(15)} live: ${row.live.padEnd(8)} still: ${row.still}`);
    for (const e of errors) console.log(`    ${e}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((r) => r.errors.length);
console.log(`\nsmoke: ${results.length - failed.length}/${results.length} lenses clean. Screenshots in smoke-out/.`);
process.exit(failed.length ? 1 : 0);
