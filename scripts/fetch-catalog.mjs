import fs from 'node:fs/promises';

const base = 'https://wertigo.ru';

async function getLocs(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const xml = await res.text();
  return xml.split('<loc>').slice(1).map((part) => part.split('</loc>')[0].trim());
}

let locs = await getLocs(base + '/sitemap.xml');
if (locs.some((u) => u.endsWith('.xml'))) {
  const nested = [];
  for (const u of locs) nested.push(...await getLocs(u));
  locs = nested;
}

const paths = Array.from(new Set(locs.map((u) => new URL(u).pathname))).sort();

function decode(s) {
  return s.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>').trim();
}

async function fetchTitle(path) {
  const res = await fetch(base + path, { signal: AbortSignal.timeout(20000) });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let html = '';
  while (html.length < 300000) {
    const chunk = await reader.read();
    if (chunk.done) break;
    html += decoder.decode(chunk.value, { stream: true });
    if (html.includes('</title>')) break;
  }
  await reader.cancel().catch(() => {});
  const start = html.indexOf('<title>');
  const end = html.indexOf('</title>');
  const raw = start >= 0 && end > start ? decode(html.slice(start + 7, end)) : path;
  const title = raw.split(' | Wertigo')[0].split(' — Wertigo')[0].split(' - Wertigo')[0].trim() || raw;
  return { path, title };
}

const items = new Array(paths.length);
const failures = [];
let next = 0;

async function worker() {
  while (next < paths.length) {
    const i = next++;
    try {
      items[i] = await fetchTitle(paths[i]);
    } catch (e) {
      failures.push(paths[i] + ' ' + e.message);
      items[i] = { path: paths[i], title: paths[i] };
    }
  }
}

await Promise.all(Array.from({ length: 16 }, () => worker()));
await fs.mkdir(new URL('../data/', import.meta.url), { recursive: true });
await fs.writeFile(new URL('../data/catalog.json', import.meta.url), JSON.stringify(items, null, 2), 'utf8');
console.log('pages ' + items.length);
console.log('failures ' + failures.length);
console.log(failures.slice(0, 20));
console.log(items.slice(0, 25));
