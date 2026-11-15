#!/usr/bin/env node
// Makes test pictures ("looks") for a soul with Leonardo's API, so the style can be judged before any of this
// runs on its own. It spends real API balance: each picture is one generation, and --cutout adds one
// background removal per picture. Nothing here runs on the server.
//
//   node --env-file=.dev.vars scripts/soul-look.mjs --name archvyz --topic "architectural rendering, lighting, materials"
//
// Options:
//   --name <word>        file name stem for the results (required)
//   --topic "<words>"    what the soul knows, in a few words: the only thing about the soul that goes to Leonardo (required)
//   --count <1-4>        pictures to make (default 2)
//   --model <id>         Leonardo model string (default flux-pro-2.0, the one the recipe below was read from)
//   --ref <file>         reference image of the house ghost (default design/round-2/landing/assets/img/ghost-eyes.webp)
//   --cutout             also remove the background of each picture (model remove-bg)
//   --cut <file>         make no new picture: remove the background of this one (a file made earlier), then the small WebP
//   --attach-file <file> spend nothing at Leonardo: set this finished file (PNG, WebP or JPEG, at most 600,000 bytes) as the look of --attach <soul_id>
//   --attach <soul_id>   set the first finished picture as that soul's look: PUT <site>/api/admin/souls/<id>/look (needs ADMIN_SECRET)
//   --site <origin>      where --attach sends it (default http://127.0.0.1:8787)
//   --out <dir>          where results are written (default .look-tests, which git ignores)
//
// LEONARDO_API_KEY must be in the environment (for example a line in .dev.vars). It is sent only to
// cloud.leonardo.ai in the Authorization header, and is never printed or written to a file.
//
// Request shapes, read from Leonardo's docs on 15 Nov 2026:
//   upload    POST /api/rest/v1/init-image {extension} -> uploadInitImage {id, url, fields}; then a form POST to that url
//   generate  POST /api/rest/v2/generations {model, parameters: {width, height, prompt, quantity, guidances: {image_reference: [{image: {id, type}}]}}, public: false}
//   result    GET  /api/rest/v1/generations/<id>
//   cut-out   POST /api/rest/v2/generations {model: "remove-bg", parameters: {size, type, format, guidances: {image_reference: [...]}}, public: false}
// The shape of the result reply is not in the pages that were read, so this script looks for a status and for
// image addresses wherever they are, and prints the reply's outline if it finds neither.

import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const API = 'https://cloud.leonardo.ai/api/rest';
const args = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);
const fail = (msg) => { console.error(msg); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mimeOf = (b) => (b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : 'application/octet-stream');
const extOf = (b) => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })[mimeOf(b)] ?? 'bin';

const KEY = (process.env.LEONARDO_API_KEY ?? '').trim();
const name = (opt('name') ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
const topic = (opt('topic') ?? '').replace(/[^\p{L}\p{N} ,.&+'-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
const count = Math.min(4, Math.max(1, Number(opt('count', '2')) || 2));
const model = opt('model', 'flux-pro-2.0');
const refFile = opt('ref', 'design/round-2/landing/assets/img/ghost-eyes.webp');
const outDir = opt('out', '.look-tests');
const attach = opt('attach');
const cutFile = opt('cut');
const attachFile = opt('attach-file');
const site = (opt('site', 'http://127.0.0.1:8787') ?? '').replace(/\/+$/, '');

if (attachFile) {
  // No Leonardo call at all: send a finished file to the site's admin route.
  if (!attach || !/^soul_[0-9A-Z]{6,20}$/.test(attach)) fail('--attach-file needs --attach <soul_id>, such as soul_F0Q67DKWRE. Nothing was sent.');
  const secret = (process.env.ADMIN_SECRET ?? '').trim();
  if (!secret) fail('--attach-file needs ADMIN_SECRET in the environment. Nothing was sent.');
  const bytes = new Uint8Array(await readFile(attachFile));
  if (bytes.length > 600_000) fail(`That file is ${bytes.length.toLocaleString('en-GB')} bytes. The site takes at most 600,000. Nothing was sent.`);
  const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[extOf(bytes)];
  if (!type) fail('That file is not a PNG, WebP or JPEG. Nothing was sent.');
  const res = await fetch(`${site}/api/admin/souls/${attach}/look`, { method: 'PUT', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': type }, body: bytes });
  const text = await res.text();
  console.log(res.ok ? `Set as the look of ${attach} on ${site}.` : `${site} refused it: ${res.status} ${text.slice(0, 200)}`);
  // Let the connection close before leaving: on Windows, leaving at once can crash Node on the way out.
  await sleep(300);
  process.exit(res.ok ? 0 : 1);
}
if (!cutFile && (!name || !topic)) fail('Usage: node --env-file=.dev.vars scripts/soul-look.mjs --name <word> --topic "<what the soul knows>" [--count 2] [--cutout] [--attach soul_ID]');
if (!KEY) fail('LEONARDO_API_KEY is not set. Add a line LEONARDO_API_KEY=... to .dev.vars and run with --env-file=.dev.vars. Nothing was sent.');
if (attach && !/^soul_[0-9A-Z]{6,20}$/.test(attach)) fail('--attach wants a soul id such as soul_F0Q67DKWRE. Nothing was sent.');
if (attach && !(process.env.ADMIN_SECRET ?? '').trim()) fail('--attach needs ADMIN_SECRET in the environment. Nothing was sent.');

// The topic is the only text about the soul that leaves this machine. The soul's own words never do.
const PROMPT = [
  'The same character as in the reference image: a small ghost made of soft white needle-felted wool, with simple black bead eyes, pink felt cheeks and a small smile, in the same proportions, with the same fuzzy felt texture and soft studio light.',
  `Keep the ghost exactly as it is and change only what it wears and the one object it holds, so that it reads at a glance as an expert in: ${topic}.`,
  'The outfit and the object are made of felt and stitched thread too. One character, whole body, centred, facing the viewer, on a plain flat pale background. No text, no letters, no logo, no watermark, no second character.',
].join(' ');

const headers = { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}` };
let spent = [];

async function api(method, pathname, body) {
  const res = await fetch(`${API}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) fail(`Leonardo answered ${res.status} to ${method} ${pathname}: ${text.slice(0, 600)}`);
  return data;
}

/** Every value in `obj` for which `pick` returns something, found anywhere in the reply. */
function findAll(obj, pick, out = []) {
  if (Array.isArray(obj)) for (const v of obj) findAll(v, pick, out);
  else if (obj && typeof obj === 'object') {
    const got = pick(obj);
    if (got !== undefined) out.push(got);
    for (const v of Object.values(obj)) findAll(v, pick, out);
  }
  return out;
}
const outline = (obj, depth = 0) =>
  depth > 3 || !obj || typeof obj !== 'object' ? typeof obj : Array.isArray(obj) ? [outline(obj[0], depth + 1)] : Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, outline(v, depth + 1)]));

async function uploadReference(file) {
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpeg', 'jpg');
  if (!['png', 'jpg', 'webp'].includes(ext)) fail(`The image must be a png, jpg or webp file: ${file}`);
  const bytes = await readFile(file);
  const init = (await api('POST', '/v1/init-image', { extension: ext })).uploadInitImage;
  const form = new FormData();
  for (const [k, v] of Object.entries(JSON.parse(init.fields))) form.append(k, String(v));
  form.append('file', new Blob([bytes]), path.basename(file));
  const up = await fetch(init.url, { method: 'POST', body: form });           // no Authorization header here, as the docs say
  if (up.status !== 204 && !up.ok) fail(`The reference upload answered ${up.status}. Nothing was generated.`);
  return init.id;
}

async function start(body) {
  const reply = await api('POST', '/v2/generations', body);
  const id = findAll(reply, (o) => (typeof o.generationId === 'string' ? o.generationId : undefined))[0];
  const cost = findAll(reply, (o) => (o.apiCreditCost !== undefined && o.apiCreditCost !== null ? o.apiCreditCost : undefined))[0];
  if (cost !== undefined) spent.push(cost);
  if (!id) fail(`No generation id in the reply: ${JSON.stringify(outline(reply))}`);
  return id;
}

async function waitFor(id, label) {
  for (let i = 0; i < 45; i++) {
    await sleep(4000);
    const reply = await api('GET', `/v1/generations/${encodeURIComponent(id)}`);
    const status = String(findAll(reply, (o) => (typeof o.status === 'string' ? o.status : undefined))[0] ?? '').toUpperCase();
    const images = findAll(reply, (o) => (typeof o.url === 'string' && /^https:\/\//.test(o.url) ? { url: o.url, id: typeof o.id === 'string' ? o.id : null } : undefined));
    if (/FAIL|ERROR|REJECT/.test(status)) fail(`${label} failed at Leonardo (status ${status}).`);
    if (images.length > 0 && (status === '' || /COMPLETE|SUCCE|DONE|FINISH/.test(status))) return images;
    if (i === 44) fail(`${label} was not ready after 3 minutes. Reply outline: ${JSON.stringify(outline(reply))}`);
  }
  return [];
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) fail(`A finished picture could not be downloaded (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

/** PNG or JPEG bytes to a 640 px WebP through headless Chromium (Playwright is already a dev dependency). Null if that is not available. */
async function toWebp(bytes, mime) {
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const b64 = Buffer.from(bytes).toString('base64');
      const out = await page.evaluate(async ({ b64, mime }) => {
        const img = new Image();
        img.src = `data:${mime};base64,${b64}`;
        await img.decode();
        const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.86));
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (const x of buf) s += String.fromCharCode(x);
        return btoa(s);
      }, { b64, mime });
      return new Uint8Array(Buffer.from(out, 'base64'));
    } finally { await browser.close(); }
  } catch {
    return toWebpWithPillow(bytes);
  }
}

/** The same through Python's Pillow, for a machine where Playwright's browser is not installed. Null if that fails too. */
async function toWebpWithPillow(bytes) {
  const dir = os.tmpdir();
  const src = path.join(dir, `soul-look-${process.pid}.img`);
  const dst = path.join(dir, `soul-look-${process.pid}.webp`);
  const code = 'import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1])\nim = im.convert("RGBA" if "A" in im.getbands() else "RGB")\nim.thumbnail((640, 640), Image.LANCZOS)\nim.save(sys.argv[2], "WEBP", quality=86, method=6)\n';
  try {
    await writeFile(src, bytes);
    await new Promise((ok, no) => execFile('python', ['-P', '-c', code, src, dst], { timeout: 60_000 }, (e) => (e ? no(e) : ok())));
    return new Uint8Array(await readFile(dst));
  } catch {
    return null;
  }
}


await mkdir(outDir, { recursive: true });

if (cutFile) {
  // No new picture: one background removal of a file made earlier, then the small WebP the site would serve.
  const stem = `${path.basename(cutFile).replace(/\.[a-z0-9]+$/i, '')}-cutout`;
  const id = await uploadReference(cutFile);
  console.log('Picture uploaded. Removing its background…');
  const cutId = await start({
    model: 'remove-bg',
    parameters: { size: 'auto', type: 'auto', format: 'png', guidances: { image_reference: [{ image: { id, type: 'UPLOADED' } }] } },
    public: false,
  });
  const cut = await waitFor(cutId, 'The cut-out');
  if (!cut[0]) fail('Leonardo returned no cut-out.');
  const bytes = await download(cut[0].url);
  await writeFile(path.join(outDir, `${stem}.${extOf(bytes)}`), bytes);
  console.log(`Written to ${outDir}:\n  ${stem}.${extOf(bytes)}`);
  const webp = await toWebp(bytes, mimeOf(bytes));
  if (webp) {
    await writeFile(path.join(outDir, `${stem}.webp`), webp);
    console.log(`  ${stem}.webp (${Math.round(webp.length / 1024)} KB, the size the site would serve)`);
    if (attach) {
      const res = await fetch(`${site}/api/admin/souls/${attach}/look`, { method: 'PUT', headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET.trim()}`, 'Content-Type': 'image/webp' }, body: webp });
      console.log(res.ok ? `Set as the look of ${attach} on ${site}.` : `${site} refused the picture for ${attach}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
  } else console.log('The small WebP could not be made here (neither Playwright nor Pillow worked).');
  console.log(spent.length ? `Cost reported by Leonardo: ${spent.join(' + ')} (their unit).` : 'Leonardo did not report a cost in its reply.');
  process.exit(0);
}

console.log(`Topic sent to Leonardo: "${topic}". Model: ${model}. Pictures: ${count}${flag('cutout') ? ', each with a cut-out' : ''}.`);
const refId = await uploadReference(refFile);
console.log('Reference ghost uploaded.');

const genId = await start({
  model,
  parameters: { width: 1024, height: 1024, prompt: PROMPT, quantity: count, guidances: { image_reference: [{ image: { id: refId, type: 'UPLOADED' } }] } },
  public: false,
});
console.log('Generation started. Waiting…');
const made = (await waitFor(genId, 'The generation')).slice(0, count);

const written = [];
for (let i = 0; i < made.length; i++) {
  let bytes = await download(made[i].url);
  let stem = `${name}-${i + 1}`;
  await writeFile(path.join(outDir, `${stem}.${extOf(bytes)}`), bytes);
  written.push(`${stem}.${extOf(bytes)}`);
  if (flag('cutout') && made[i].id) {
    const cutId = await start({
      model: 'remove-bg',
      parameters: { size: 'auto', type: 'auto', format: 'png', guidances: { image_reference: [{ image: { id: made[i].id, type: 'GENERATED' } }] } },
      public: false,
    });
    const cut = await waitFor(cutId, 'The cut-out');
    if (cut[0]) {
      bytes = await download(cut[0].url);
      stem = `${stem}-cutout`;
      await writeFile(path.join(outDir, `${stem}.${extOf(bytes)}`), bytes);
      written.push(`${stem}.${extOf(bytes)}`);
    }
  } else if (flag('cutout')) console.log(`Picture ${i + 1} came without an id, so its background could not be removed.`);
  const webp = await toWebp(bytes, mimeOf(bytes));
  if (webp) {
    await writeFile(path.join(outDir, `${stem}.webp`), webp);
    written.push(`${stem}.webp (${Math.round(webp.length / 1024)} KB, the size the site would serve)`);
    if (attach && i === 0) {
      const res = await fetch(`${site}/api/admin/souls/${attach}/look`, { method: 'PUT', headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET.trim()}`, 'Content-Type': 'image/webp' }, body: webp });
      console.log(res.ok ? `Set as the look of ${attach} on ${site}.` : `${site} refused the picture for ${attach}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
  } else if (attach && i === 0) console.log('The picture was not attached: it could not be turned into a small WebP here (Playwright did not start).');
}

console.log(`Written to ${outDir}:`);
for (const w of written) console.log(`  ${w}`);
console.log(spent.length ? `Cost reported by Leonardo for these calls: ${spent.join(' + ')} (their unit).` : 'Leonardo did not report a cost in its replies. Check the balance on the API page.');
