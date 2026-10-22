// Checks that the privacy notice (public/privacy-notice.json) covers every field the form templates collect.
//
//   node tools/check-privacy-notice.mjs "<path to the API's wwwroot/forms folder>"
//
// Run it whenever a form template or the notice changes (SIDH-PRIV-08). It fails (exit 1) if
//   - a form template collects a field the notice does not itemise (NOT-05),
//   - the notice itemises a field the template does not have,
//   - a language is missing text that English has, or lists different fields,
//   - the notice is marked APPROVED but still contains a [placeholder].
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const noticePath = join(here, '..', 'public', 'privacy-notice.json');
const formsDir = process.argv[2];
if (!formsDir) { console.error('Usage: node tools/check-privacy-notice.mjs <forms folder>'); process.exit(2); }

const notice = JSON.parse(readFileSync(noticePath, 'utf8'));
const problems = [];
const langs = notice.languages ?? ['en'];

// 1. every language has every common string and UI string English has
for (const l of langs) {
  for (const section of ['ui', 'common']) {
    for (const key of Object.keys(notice[section].en)) {
      if (notice[section][l]?.[key] === undefined) problems.push(`${section}.${l}.${key} is missing`);
    }
  }
}

// 2. the fields each template collects (form controls with a name) vs the fields the notice itemises
const templates = readdirSync(formsDir).filter((f) => f.endsWith('.html') && !/-v\d+\.html$/i.test(f));
for (const file of templates) {
  const key = basename(file, '.html');
  const html = readFileSync(join(formsDir, file), 'utf8');
  const collected = new Set([...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map((m) => m[1]));
  const form = notice.forms[key];
  if (!form) { problems.push(`${file}: no entry for form "${key}" in the notice`); continue; }

  for (const l of langs) {
    const items = form[l]?.items;
    if (!items) { problems.push(`${key}: no ${l} text`); continue; }
    const listed = new Set(items.flatMap((i) => i.fields ?? []));
    for (const f of collected) if (!listed.has(f)) problems.push(`${key} (${l}): the form collects "${f}" but the notice does not itemise it`);
    for (const f of listed) if (!collected.has(f)) problems.push(`${key} (${l}): the notice itemises "${f}" but the form does not collect it`);
    for (const i of items) if (!i.item || !i.why) problems.push(`${key} (${l}): an item has no text or no purpose`);
  }
  const enFields = JSON.stringify(form.en.items.map((i) => i.fields));
  for (const l of langs.filter((x) => x !== 'en')) {
    if (JSON.stringify(form[l]?.items?.map((i) => i.fields)) !== enFields) problems.push(`${key}: the ${l} items do not match the English items one for one`);
  }
}
for (const key of Object.keys(notice.forms)) {
  if (!templates.some((f) => basename(f, '.html') === key)) problems.push(`The notice has an entry for "${key}" but there is no such template`);
}

// 3. an approved notice has no placeholders left
if (notice.status !== 'DRAFT') {
  const text = JSON.stringify({ ...notice, status: undefined });
  const left = [...new Set(text.match(/\[[^\]]{2,80}\]/g) ?? [])];
  if (left.length) problems.push(`Status is "${notice.status}" but placeholders remain: ${left.slice(0, 8).join(' ')}${left.length > 8 ? ' …' : ''}`);
}

console.log(`Notice version ${notice.version}, status ${notice.status}; ${templates.length} form template(s); languages: ${langs.join(', ')}`);
if (problems.length) { console.error(`\n${problems.length} problem(s):`); problems.forEach((p) => console.error(' - ' + p)); process.exit(1); }
console.log('OK: every field the forms collect is itemised in every language, and the languages match.');
