import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(repoRoot, 'multi-format-file-compression-website');
const outDir = path.join(repoRoot, 'screenshots');
const base = 'http://127.0.0.1:3100';
const pages = [
  ['home.png', '/'],
  ['tools.png', '/tools'],
  ['blog.png', '/blog'],
  ['compress-image.png', '/compress/image'],
  ['convert-image.png', '/convert/image'],
  ['convert-audio.png', '/convert/audio'],
  ['convert-video.png', '/convert/video'],
  ['image-presets.png', '/edit/image/presets'],
  ['qr-generator.png', '/qr-generator'],
  ['percent-calculator.png', '/calculators/percent-calculator']
];
const browsers = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];
const browser = browsers.find((candidate) => existsSync(candidate));
if (!browser) throw new Error('Microsoft Edge or Google Chrome was not found.');

async function healthy() {
  try {
    const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(2000) });
    return response.ok;
  } catch {
    return false;
  }
}

let server = null;
try {
  if (!(await healthy())) {
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3100'], {
      cwd: appDir,
      stdio: 'ignore',
      windowsHide: true
    });
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (await healthy()) { ready = true; break; }
    }
    if (!ready) throw new Error('Local server did not start on port 3100.');
  }
  await mkdir(outDir, { recursive: true });
  const profileDir = path.join(os.tmpdir(), 'legko-screenshots-' + Date.now());
  for (const [name, route] of pages) {
    const file = path.join(outDir, name);
    await run(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--hide-scrollbars',
      '--window-size=1440,1000',
      '--virtual-time-budget=8000',
      '--user-data-dir=' + profileDir,
      '--screenshot=' + file,
      base + route
    ], { timeout: 60000, windowsHide: true });
    const info = await stat(file);
    if (info.size < 10000) throw new Error('Screenshot looks empty: ' + name);
    console.log(name + ' ' + info.size);
  }
} finally {
  if (server) server.kill();
}
