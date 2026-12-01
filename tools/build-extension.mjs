// Builds the Chrome extension into build/extension from an explicit allowlist, so the
// package carries only the check: no server code, OCR, legacy pages or unused data.
//
//   node tools/build-extension.mjs      # then chrome://extensions → Load unpacked → build/extension
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'extension');

// [source, destination] relative to the repository root and to the package.
export const FILES = [
  // The source folder has no manifest.json on purpose: Chrome refuses to load it, so nobody
  // loads the incomplete source by mistake. Load build/extension.
  ['extension/manifest.source.json', 'manifest.json'],
  ['extension/background.js', 'background.js'],
  ['extension/capture.js', 'capture.js'],
  ['extension/welcome.html', 'welcome.html'],
  ['extension/welcome.js', 'welcome.js'],
  ['extension/icons', 'icons'],
  ['extension/_locales', '_locales'],
  ['dist/i18n.js', 'i18n.js'],
  ['dist/seller-check.html', 'seller-check.html'],
  ['dist/seller-check.css', 'seller-check.css'],
  ['dist/seller-check.js', 'seller-check.js'],
  ['dist/seller-evidence.js', 'seller-evidence.js'],
  ['dist/engine.js', 'engine.js'],
  ['dist/ledwall.js', 'ledwall.js'],
  ['dist/fonts/titillium-web-latin-400-normal.woff2', 'fonts/titillium-web-latin-400-normal.woff2'],
  ['dist/fonts/titillium-web-latin-600-normal.woff2', 'fonts/titillium-web-latin-600-normal.woff2'],
  ['dist/fonts/titillium-web-latin-700-normal.woff2', 'fonts/titillium-web-latin-700-normal.woff2'],
  ['dist/fonts/LICENSE-titillium-web.txt', 'fonts/LICENSE-titillium-web.txt'],
  ['dist/icon.svg', 'icon.svg'],
  ['dist/manifest.webmanifest', 'manifest.webmanifest'],
  ['dist/vendor', 'vendor'],
  ['dist/fonts/jost-latin-wght-normal.woff2', 'fonts/jost-latin-wght-normal.woff2'],
  ['dist/fonts/LICENSE-jost.txt', 'fonts/LICENSE-jost.txt'],
  ['dist/rules-practice', 'rules-practice'],
  ['LICENSE', 'LICENSE'],
  ['NOTICE.md', 'NOTICE.md']
];

// The register without VAT numbers or legal names (often a person's name): the check
// needs only the address and the entry code.
function slimRegister(data) {
  const keep = ['domain', 'name', 'code', 'codes', 'common', 'region'];
  return { ...data, entries: data.entries.map(e => Object.fromEntries(keep.filter(k => k in e).map(k => [k, e[k]]))) };
}

// The AIFA snapshot without marketing-authorisation holders: no company names ship.
function slimMedicines(data) {
  const row = r => r.slice(0, 4);
  const { holders, ...rest } = data;
  return { ...rest, columns: data.columns.slice(0, 4), names: data.names.map(row), ingredients: data.ingredients.map(row), strengths: data.strengths };
}

async function listFiles(dir) {
  const files = [];
  for (const name of await readdir(dir)) {
    const path = join(dir, name);
    if ((await stat(path)).isDirectory()) files.push(...await listFiles(path));
    else files.push(path);
  }
  return files;
}

export async function build() {
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'data'), { recursive: true });
  for (const [from, to] of FILES) await cp(join(root, from), join(out, to), { recursive: true });
  const register = JSON.parse(await readFile(join(root, 'dist/data/register.json'), 'utf8'));
  const medicines = JSON.parse(await readFile(join(root, 'dist/data/medicines.json'), 'utf8'));
  await writeFile(join(out, 'data/register.json'), JSON.stringify(slimRegister(register)));
  await writeFile(join(out, 'data/medicines.json'), JSON.stringify(slimMedicines(medicines)));
  await cp(join(root, 'dist/data/aic.json'), join(out, 'data/aic.json'));

  // MV3 extension pages refuse inline scripts: fail the build rather than ship a dead page.
  const files = await listFiles(out);
  for (const file of files.filter(f => f.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) throw new Error('Inline script in ' + relative(out, file));
  }
  let bytes = 0;
  for (const file of files) bytes += (await stat(file)).size;
  return { out, files: files.map(f => relative(out, f)).sort(), bytes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { out: dir, files, bytes } = await build();
  console.log(`${relative(root, dir)}: ${files.length} files, ${(bytes / 1e6).toFixed(2)} MB`);
}
