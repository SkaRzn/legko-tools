import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import ffmpegPath from 'ffmpeg-static';

const run = promisify(execFile);
const base = 'http://127.0.0.1:3100';
const passed = [];
function pass(name, detail = '') {
  passed.push(name);
  console.log('PASS ' + name + (detail ? ' ' + detail : ''));
}
async function processFile(operation, files, params = {}) {
  const form = new FormData();
  form.append('operation', operation);
  form.append('params', JSON.stringify(params));
  files.forEach((file) => form.append('files', new Blob([file.data], { type: file.type || 'application/octet-stream' }), file.name));
  const response = await fetch(base + '/api/process', { method: 'POST', body: form });
  const data = Buffer.from(await response.arrayBuffer());
  if (!response.ok) throw new Error(operation + ' HTTP ' + response.status + ' ' + data.toString('utf8').slice(0, 500));
  return { data, name: decodeURIComponent(response.headers.get('x-filename') || ''), type: response.headers.get('content-type') || '' };
}
async function zipNames(data) {
  const zip = await JSZip.loadAsync(data);
  return Object.keys(zip.files).filter((name) => !zip.files[name].dir);
}

const health = await fetch(base + '/api/health');
assert.equal(health.status, 200);
pass('health');

const removedExact = new Set(['/barcode-country','/compass/qibla','/share-photo','/typing-speed-test','/white-screen','/convert/document/delete-pdf-pages','/convert/document/excel-to-pdf','/convert/document/extract-pdf-pages','/convert/document/jfif-to-pdf','/convert/document/jpg-to-pdf','/convert/document/pdf-to-gif','/convert/document/pdf-to-heic','/convert/document/pdf-to-jpg','/convert/document/pdf-to-png','/convert/document/pdf-to-tiff','/convert/document/pdf-to-webp','/convert/document/png-to-pdf','/convert/document/powerpoint-to-pdf','/convert/document/reorder-pdf-pages','/convert/document/scan-to-pdf','/convert/document/split-pdf','/convert/document/webp-to-pdf','/convert/document/word-to-pdf','/edit/image/belyy-fon-na-foto','/edit/image/black-and-white','/edit/image/brightness','/edit/image/foto-dlya-avito','/edit/image/foto-dlya-marketpleysov','/edit/image/foto-dlya-ozon','/edit/image/foto-dlya-wildberries','/edit/image/foto-dlya-yandex-marketa','/edit/image/foto-na-dokumenty','/edit/image/foto-tovara-na-belom-fone','/edit/image/kartinki-dlya-yandex-direkta','/edit/image/make-square','/edit/image/mirror','/edit/image/oblozhka-vk','/edit/image/prevyu-dlya-youtube','/edit/image/razmer-avatarki-max','/edit/image/razmer-avatarki-telegram','/edit/image/razmer-avatarki-vk','/edit/image/razmer-foto-dlya-posta-vk','/edit/image/razmer-foto-dlya-storis','/edit/image/rounded-corners','/edit/image/shapka-dlya-youtube','/edit/image/sharpen','/edit/video/slow-down']);
const catalog = [
  ...JSON.parse(await readFile('src/catalog.json', 'utf8')).filter((entry) => {
    if (removedExact.has(entry.path)) return false;
    if (/^\/compress\/image\/.+/.test(entry.path)) return false;
    if (/^\/convert\/(audio|video|image)\/.+/.test(entry.path)) return /(ocr|to-text|extract-audio)/.test(entry.path);
    if (/^\/convert\/document\/(merge-pdf|image-to-pdf|jpg-to-pdf)\/.+/.test(entry.path)) return false;
    if (/^\/(password-generator|qr-generator|printable-paper|countdown)\/.+/.test(entry.path)) return false;
    if (/^\/text\/(case-converter|compare|fancy-text|length|replace-symbol)\/.+/.test(entry.path)) return false;
    if (/^\/edit\/image\/(blur|crop|resize)\/.+/.test(entry.path)) return false;
    if (/^\/translate\/(word|excel|powerpoint|pdf)$/.test(entry.path)) return false;
    return true;
  }),
  { path: '/convert/document/document-to-pdf' },
  { path: '/convert/document/pdf-pages' },
  { path: '/edit/image/presets' }
];
let cursor = 0;
const pageFailures = [];
async function pageWorker() {
  while (cursor < catalog.length) {
    const entry = catalog[cursor++];
    try {
      const response = await fetch(base + entry.path);
      const html = await response.text();
      if (response.status !== 200) pageFailures.push(entry.path + ' HTTP ' + response.status);
      if (/подключаются в следующем|подключаются следующим|Проверка устройства подключается|Функции этого инструмента подключаются/.test(html)) pageFailures.push(entry.path + ' placeholder');
    } catch (error) {
      pageFailures.push(entry.path + ' ' + error.message);
    }
  }
}
await Promise.all(Array.from({ length: 16 }, pageWorker));
assert.deepEqual(pageFailures, []);
pass('all catalog pages', String(catalog.length));

const fixtureDir = path.join(process.cwd(), '.smoke-fixtures');
await mkdir(fixtureDir, { recursive: true });
const png = await sharp({ create: { width: 320, height: 240, channels: 4, background: '#ffffff' } })
  .composite([{ input: Buffer.from('<svg width="320" height="240"><rect x="70" y="45" width="180" height="150" rx="24" fill="#d84645"/><text x="160" y="132" text-anchor="middle" font-family="Arial" font-size="34" fill="white">HELLO</text></svg>') }])
  .png().toBuffer();
const pngFile = { name: 'sample.png', type: 'image/png', data: png };

let result = await processFile('image-convert', [pngFile], { format: 'jpg', quality: 90 });
assert.equal((await sharp(result.data).metadata()).format, 'jpeg');
pass('image convert');

result = await processFile('image-compress', [pngFile], { format: 'jpg', targetKb: 30, level: 1 });
assert.ok(result.data.length <= 30 * 1024);
pass('image compress target', String(result.data.length));

result = await processFile('image-edit', [pngFile], { action: 'resize', width: 160, height: 0, format: 'webp', quality: 90 });
assert.equal((await sharp(result.data).metadata()).width, 160);
pass('image resize');

result = await processFile('image-edit', [pngFile], { action: 'remove-background', threshold: 42 });
assert.equal((await sharp(result.data).metadata()).hasAlpha, true);
pass('image remove background');

result = await processFile('image-edit', [pngFile, pngFile], { action: 'collage', columns: 2, width: 160, height: 160, background: '#ffffff' });
assert.equal((await sharp(result.data).metadata()).width, 320);
pass('image collage');

result = await processFile('image-edit', [pngFile, pngFile], { action: 'gif-maker', width: 160, height: 120, duration: 0.2 });
assert.equal(result.data.subarray(0, 3).toString(), 'GIF');
pass('gif maker');

result = await processFile('image-edit', [pngFile], { action: 'split', rows: 2, columns: 2 });
assert.equal((await zipNames(result.data)).length, 4);
pass('image split');

result = await processFile('favicon', [pngFile], { name: 'Smoke', background: '#ffffff' });
assert.ok((await zipNames(result.data)).includes('favicon.ico'));
pass('favicon');

async function makePdf(label) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < 2; index++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(label + ' page ' + (index + 1), { x: 60, y: 760, size: 24, font });
  }
  return Buffer.from(await pdf.save());
}
const pdfA = await makePdf('Alpha');
const pdfB = await makePdf('Beta');
const pdfFile = { name: 'alpha.pdf', type: 'application/pdf', data: pdfA };
const pdfFileB = { name: 'beta.pdf', type: 'application/pdf', data: pdfB };

result = await processFile('pdf-merge', [pdfFile, pdfFileB]);
assert.equal((await PDFDocument.load(result.data)).getPageCount(), 4);
pass('pdf merge');

result = await processFile('pdf-extract-pages', [pdfFile], { pages: '2' });
assert.equal((await PDFDocument.load(result.data)).getPageCount(), 1);
pass('pdf extract pages');

result = await processFile('pdf-split', [pdfFile], { pages: '' });
assert.equal((await zipNames(result.data)).length, 2);
pass('pdf split');

for (const operation of ['pdf-rotate', 'pdf-watermark', 'pdf-number', 'pdf-compress']) {
  const params = operation === 'pdf-rotate' ? { angle: 90, pages: '1' } : operation === 'pdf-watermark' ? { text: 'Smoke', opacity: 0.3 } : operation === 'pdf-number' ? { start: 5 } : { level: 1, flatten: false };
  result = await processFile(operation, [pdfFile], params);
  assert.equal(result.data.subarray(0, 4).toString(), '%PDF');
  pass(operation);
}

result = await processFile('pdf-to-text', [pdfFile]);
assert.match(result.data.toString('utf8'), /Alpha page 1/);
pass('pdf to text');

result = await processFile('pdf-to-image', [pdfFile], { format: 'png', dpi: 100, pages: '1' });
assert.equal((await sharp(result.data).metadata()).format, 'png');
pass('pdf to image');

result = await processFile('pdf-protect', [pdfFile], { password: 'smoke123' });
const protectedPdf = result.data;
result = await processFile('pdf-unlock', [{ name: 'protected.pdf', type: 'application/pdf', data: protectedPdf }], { password: 'smoke123' });
assert.equal(result.data.subarray(0, 4).toString(), '%PDF');
pass('pdf protect and unlock');

result = await processFile('image-to-pdf', [pngFile, pngFile], { pageSize: 'a4' });
assert.equal((await PDFDocument.load(result.data)).getPageCount(), 2);
pass('image to pdf');

const docxZip = new JSZip();
docxZip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>Hello document</w:t></w:r></w:p></w:body></w:document>');
const docx = await docxZip.generateAsync({ type: 'nodebuffer' });
result = await processFile('document-to-pdf', [{ name: 'sample.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', data: docx }]);
assert.equal(result.data.subarray(0, 4).toString(), '%PDF');
pass('docx to pdf');

result = await processFile('document-translate', [{ name: 'sample.txt', type: 'text/plain', data: Buffer.from('Привет мир') }], { source: 'ru', target: 'en', format: 'txt' });
assert.match(result.data.toString('utf8'), /hello/i);
pass('document translate');

const wavPath = path.join(fixtureDir, 'tone.wav');
const mp4Path = path.join(fixtureDir, 'clip.mp4');
await run(ffmpegPath, ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'pcm_s16le', wavPath]);
await run(ffmpegPath, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=15:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=1', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', mp4Path]);
const wavFile = { name: 'tone.wav', type: 'audio/wav', data: await readFile(wavPath) };
const mp4File = { name: 'clip.mp4', type: 'video/mp4', data: await readFile(mp4Path) };

result = await processFile('media-convert', [wavFile], { format: 'mp3', bitrate: 128 });
assert.ok(result.data.length > 1000);
pass('audio convert');

result = await processFile('media-convert', [mp4File], { format: 'webm', audioBitrate: 96, crf: 32 });
assert.ok(result.data.length > 1000);
pass('video convert');

result = await processFile('media-compress', [mp4File], { format: 'mp4', level: 2, targetMb: 0, audioBitrate: 48 });
assert.ok(result.data.length > 1000);
pass('video compress');

result = await processFile('audio-edit', [wavFile], { action: 'trim', format: 'mp3', start: 0.1, end: 0.6 });
assert.ok(result.data.length > 500);
pass('audio trim');

result = await processFile('video-edit', [mp4File], { action: 'extract-frame', format: 'jpg', time: 0.2 });
assert.equal((await sharp(result.data).metadata()).format, 'jpeg');
pass('video extract frame');

result = await processFile('video-edit', [mp4File], { action: 'mute', format: 'mp4' });
assert.ok(result.data.length > 1000);
pass('video mute');

const archiveZip = new JSZip();
archiveZip.file('folder/hello.txt', 'archive content');
const archiveData = await archiveZip.generateAsync({ type: 'nodebuffer' });
result = await processFile('archive-extract', [{ name: 'sample.zip', type: 'application/zip', data: archiveData }]);
assert.ok((await zipNames(result.data)).includes('folder/hello.txt'));
pass('archive extract zip');

const sevenZip = path.join(process.cwd(), 'node_modules', '7zip-bin', process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux', 'x64', process.platform === 'win32' ? '7za.exe' : '7za');
const sevenPath = path.join(fixtureDir, 'sample.7z');
await run(sevenZip, ['a', '-y', sevenPath, wavPath]);
result = await processFile('archive-extract', [{ name: 'sample.7z', type: 'application/x-7z-compressed', data: await readFile(sevenPath) }]);
assert.ok((await zipNames(result.data)).some((name) => name.endsWith('tone.wav')));
pass('archive extract 7z');

const ocrPng = await sharp(Buffer.from('<svg width="900" height="260"><rect width="100%" height="100%" fill="white"/><text x="60" y="160" font-family="Arial" font-size="110" fill="black">HELLO 123</text></svg>')).png().toBuffer();
result = await processFile('ocr-image', [{ name: 'ocr.png', type: 'image/png', data: ocrPng }], { language: 'eng' });
assert.match(result.data.toString('utf8'), /HELLO/i);
pass('ocr image', result.data.toString('utf8').trim().slice(0, 40));

async function storageUpload(kind, extra) {
  const form = new FormData();
  form.append('kind', kind);
  Object.entries(extra).forEach(([key, value]) => form.append(key, value));
  form.append('files', new Blob([Buffer.from('shared content')], { type: 'text/plain' }), 'shared.txt');
  const response = await fetch(base + '/api/storage', { method: 'POST', body: form });
  assert.equal(response.status, 200);
  return response.json();
}
const shared = await storageUpload('share', { expiryDays: '7', password: 'secret' });
let response = await fetch(base + '/api/storage?kind=share&id=' + shared.id);
assert.equal(response.status, 401);
response = await fetch(base + '/api/storage?kind=share&id=' + shared.id + '&download=0&password=secret');
assert.equal(await response.text(), 'shared content');
pass('share storage password');

const owner = 'smoke-owner';
const cloud = await storageUpload('cloud', { owner, folder: 'Smoke folder' });
response = await fetch(base + '/api/storage?kind=cloud&owner=' + owner);
const cloudList = await response.json();
assert.ok(cloudList.items.some((item) => item.id === cloud.id));
response = await fetch(base + '/api/storage', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: cloud.id, owner }) });
assert.equal(response.status, 200);
pass('cloud storage');

response = await fetch(base + '/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Smoke test' }] }) });
assert.equal(response.status, 200);
assert.ok((await response.json()).text);
pass('ai endpoint');

console.log('TOTAL PASS ' + passed.length);
