import { execFile, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import * as mupdf from 'mupdf';
import Tesseract from 'tesseract.js';

export const runtime = 'nodejs';
export const maxDuration = 900;

const run = promisify(execFile);
const ffmpeg = path.join(process.cwd(), 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const sevenZip = path.join(process.cwd(), 'node_modules', '7zip-bin', process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux', 'x64', process.platform === 'win32' ? '7za.exe' : '7za');

type Params = Record<string, unknown>;
type Upload = { name: string; ext: string; base: string; buffer: Buffer; filePath: string };
type Entry = { name: string; data: Buffer };

function pStr(params: Params, key: string, fallback = '') {
  const value = params[key];
  return typeof value === 'string' && value ? value : fallback;
}
function pNum(params: Params, key: string, fallback = 0) {
  const value = Number(params[key]);
  return Number.isFinite(value) && value !== 0 ? value : fallback;
}
function pBool(params: Params, key: string) {
  return params[key] === true || params[key] === '1' || params[key] === 'true';
}
function extName(name: string) {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}
function baseName(name: string) {
  return name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'file';
}
function mimeFor(ext: string) {
  const map: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', tiff: 'image/tiff', tif: 'image/tiff', heic: 'image/heic', heif: 'image/heif', ico: 'image/x-icon', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain;charset=utf-8', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac', mp4: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', avi: 'video/x-msvideo' };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}
function out(data: Buffer, name: string, type?: string) {
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': type || mimeFor(extName(name)), 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(name), 'X-Filename': encodeURIComponent(name), 'Cache-Control': 'no-store' } });
}
async function zipEntries(entries: Entry[]) {
  const zip = new JSZip();
  entries.forEach((entry) => zip.file(entry.name, entry.data));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
function parsePages(spec: string, total: number) {
  if (!spec.trim()) return Array.from({ length: total }, (_value, index) => index);
  const result: number[] = [];
  spec.split(',').forEach((part) => {
    const clean = part.trim();
    if (!clean) return;
    if (clean.includes('-')) {
      const bits = clean.split('-').map((value) => Number(value.trim()));
      const start = Math.max(1, bits[0] || 1);
      const end = Math.min(total, bits[1] || start);
      for (let page = start; page <= end; page++) result.push(page - 1);
    } else {
      const page = Number(clean);
      if (page >= 1 && page <= total) result.push(page - 1);
    }
  });
  return result;
}
function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function decodeXml(value: string) {
  return value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
async function textPdf(text: string) {
  const wrapped: string[] = [];
  text.replace(/\r/g, '').split('\n').forEach((line) => {
    if (!line.trim()) { wrapped.push(''); return; }
    let rest = line.trim();
    while (rest.length > 92) {
      let cut = rest.lastIndexOf(' ', 92);
      if (cut < 40) cut = 92;
      wrapped.push(rest.slice(0, cut));
      rest = rest.slice(cut).trim();
    }
    wrapped.push(rest);
  });
  const pdf = await PDFDocument.create();
  const perPage = 42;
  for (let start = 0; start < Math.max(1, wrapped.length); start += perPage) {
    const lines = wrapped.slice(start, start + perPage);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754"><rect width="100%" height="100%" fill="white"/>' + lines.map((line, index) => '<text x="70" y="' + (92 + index * 38) + '" font-family="Arial, sans-serif" font-size="27" fill="#111827">' + escapeXml(line) + '</text>').join('') + '</svg>';
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const image = await pdf.embedPng(png);
    const page = pdf.addPage([595, 842]);
    page.drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  }
  return Buffer.from(await pdf.save());
}
async function extractText(upload: Upload) {
  const ext = upload.ext;
  if (['txt', 'md', 'csv', 'log', 'json', 'xml', 'html', 'htm'].includes(ext)) return upload.buffer.toString('utf8');
  if (ext === 'pdf') return pdfText(upload.buffer);
  const zip = await JSZip.loadAsync(upload.buffer);
  const read = async (name: string) => {
    const file = zip.file(name);
    return file ? file.async('string') : '';
  };
  if (ext === 'docx') {
    const xml = await read('word/document.xml');
    return xml.split('</w:p>').map((paragraph) => Array.from(paragraph.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)).map((match) => decodeXml(match[1])).join('')).filter(Boolean).join('\n');
  }
  if (ext === 'pptx') {
    const names = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort();
    const slides: string[] = [];
    for (const name of names) {
      const xml = await read(name);
      slides.push(Array.from(xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)).map((match) => decodeXml(match[1])).join(' '));
    }
    return slides.filter(Boolean).join('\n\n');
  }
  if (ext === 'xlsx') {
    const shared = await read('xl/sharedStrings.xml');
    const strings = shared.split('</si>').map((item) => Array.from(item.matchAll(/<t[^>]*>([^<]*)<\/t>/g)).map((match) => decodeXml(match[1])).join('')).filter(Boolean);
    if (strings.length) return strings.join('\n');
    const names = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort();
    const values: string[] = [];
    for (const name of names) {
      const xml = await read(name);
      values.push(...Array.from(xml.matchAll(/<v>([^<]*)<\/v>/g)).map((match) => decodeXml(match[1])));
    }
    return values.join('\n');
  }
  if (ext === 'odt' || ext === 'ods' || ext === 'odp') {
    const xml = await read('content.xml');
    return decodeXml(xml.replace(/<\/text:p>/g, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  throw new Error('Формат документа пока не поддерживается для извлечения текста.');
}
async function translateText(text: string, source: string, target: string) {
  if (!text.trim() || source === target) return text;
  const chunks: string[] = [];
  let current = '';
  text.split(/(?<=[.!?\n])\s+/).forEach((part) => {
    if ((current + ' ' + part).length > 430 && current) { chunks.push(current); current = part; }
    else current = current ? current + ' ' + part : part;
  });
  if (current) chunks.push(current);
  const translated: string[] = [];
  for (const chunk of chunks.slice(0, 120)) {
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(chunk) + '&langpair=' + encodeURIComponent(source + '|' + target);
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Сервис перевода временно недоступен.');
    const data = await response.json() as { responseData?: { translatedText?: string } };
    translated.push(data.responseData?.translatedText || chunk);
  }
  return translated.join(' ');
}
function icoFromPng(png: Buffer) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  header[6] = 0; header[7] = 0; header[8] = 0; header[9] = 0;
  header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png]);
}
async function encodeSharp(image: any, format: string, quality: number) {
  const clean = format.toLowerCase();
  if (clean === 'jpg' || clean === 'jpeg' || clean === 'jfif') return image.jpeg({ quality, mozjpeg: true }).toBuffer();
  if (clean === 'png') return image.png({ compressionLevel: 9 }).toBuffer();
  if (clean === 'webp') return image.webp({ quality }).toBuffer();
  if (clean === 'avif') return image.avif({ quality, effort: 4 }).toBuffer();
  if (clean === 'tiff' || clean === 'tif') return image.tiff({ compression: 'lzw' }).toBuffer();
  if (clean === 'gif') return image.gif().toBuffer();
  if (clean === 'heic' || clean === 'heif') return image.heif({ quality, compression: 'hevc' }).toBuffer();
  if (clean === 'ico') {
    const png = await image.resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    return icoFromPng(png);
  }
  if (clean === 'svg') {
    const png = await image.png().toBuffer();
    const meta = await sharp(png).metadata();
    return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + (meta.width || 0) + '" height="' + (meta.height || 0) + '" viewBox="0 0 ' + (meta.width || 0) + ' ' + (meta.height || 0) + '"><image width="100%" height="100%" href="data:image/png;base64,' + png.toString('base64') + '"/></svg>');
  }
  throw new Error('Неподдерживаемый формат изображения.');
}
async function convertImage(upload: Upload, params: Params) {
  const format = pStr(params, 'format', 'jpg').toLowerCase();
  const quality = Math.max(1, Math.min(100, pNum(params, 'quality', 86)));
  let image: any = sharp(upload.buffer, { limitInputPixels: 80000000, animated: format === 'gif' }).rotate();
  const width = pNum(params, 'width'); const height = pNum(params, 'height');
  if (width || height) image = image.resize({ width: width || undefined, height: height || undefined, fit: pStr(params, 'fit', 'inside') as any, background: pStr(params, 'background', '#ffffff') });
  if (pBool(params, 'grayscale')) image = image.grayscale();
  const data = await encodeSharp(image, format, quality);
  return out(data, upload.base + '.' + format);
}
async function compressImage(upload: Upload, params: Params) {
  const format = pStr(params, 'format', upload.ext === 'jpeg' ? 'jpg' : upload.ext || 'jpg').toLowerCase();
  const targetKb = pNum(params, 'targetKb');
  const level = pNum(params, 'level', 1);
  const meta = await sharp(upload.buffer, { limitInputPixels: 80000000 }).metadata();
  let best: Buffer | null = null;
  const qualities = targetKb ? [92, 84, 76, 68, 58, 48, 38, 28, 20] : [[88, 72, 48][level] || 72];
  for (const quality of qualities) {
    for (const scale of targetKb ? [1, 0.85, 0.7, 0.55, 0.42, 0.32] : [1]) {
      let image: any = sharp(upload.buffer, { limitInputPixels: 80000000, animated: format === 'gif' }).rotate();
      const maxSide = pNum(params, 'maxSide');
      const width = Math.round((meta.width || 0) * scale);
      if (scale < 1 || maxSide) image = image.resize({ width: maxSide ? Math.min(width || maxSide, maxSide) : width || undefined, height: maxSide || undefined, fit: 'inside', withoutEnlargement: true });
      if (format === 'png') image = image.png({ palette: true, quality, compressionLevel: 9 });
      const data = format === 'png' ? await image.toBuffer() : await encodeSharp(image, format, quality);
      if (!best || data.length < best.length) best = data;
      if (targetKb && data.length <= targetKb * 1024) return out(data, upload.base + '-compressed.' + format);
      if (!targetKb) break;
    }
  }
  if (!best) throw new Error('Не удалось сжать изображение.');
  return out(best, upload.base + '-compressed.' + format);
}
async function removeBackground(upload: Upload, params: Params) {
  const prepared = sharp(upload.buffer, { limitInputPixels: 80000000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).ensureAlpha();
  const result = await prepared.raw().toBuffer({ resolveWithObject: true });
  const data = Buffer.from(result.data); const width = result.info.width; const height = result.info.height;
  const corners = [0, width - 1, (height - 1) * width, height * width - 1];
  const target = [0, 1, 2].map((channel) => corners.reduce((sum, pixel) => sum + data[pixel * 4 + channel], 0) / corners.length);
  const threshold = pNum(params, 'threshold', 42);
  const visited = new Uint8Array(width * height); const queue: number[] = [];
  const matches = (pixel: number) => {
    const offset = pixel * 4;
    if (data[offset + 3] < 12) return true;
    const distance = Math.sqrt(Math.pow(data[offset] - target[0], 2) + Math.pow(data[offset + 1] - target[1], 2) + Math.pow(data[offset + 2] - target[2], 2));
    return distance <= threshold;
  };
  for (let x = 0; x < width; x++) { queue.push(x, (height - 1) * width + x); }
  for (let y = 0; y < height; y++) { queue.push(y * width, y * width + width - 1); }
  for (let index = 0; index < queue.length; index++) {
    const pixel = queue[index];
    if (visited[pixel] || !matches(pixel)) continue;
    visited[pixel] = 1; data[pixel * 4 + 3] = 0;
    const x = pixel % width; const y = Math.floor(pixel / width);
    if (x > 0) queue.push(pixel - 1);
    if (x < width - 1) queue.push(pixel + 1);
    if (y > 0) queue.push(pixel - width);
    if (y < height - 1) queue.push(pixel + width);
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}
async function editImage(uploads: Upload[], params: Params, dir: string) {
  const upload = uploads[0];
  const action = pStr(params, 'action', 'resize');
  const quality = Math.max(1, Math.min(100, pNum(params, 'quality', 90)));
  let format = pStr(params, 'format', upload.ext === 'jpeg' ? 'jpg' : upload.ext || 'png').toLowerCase();
  const meta = await sharp(upload.buffer, { limitInputPixels: 80000000 }).metadata();
  const sourceWidth = meta.width || 1; const sourceHeight = meta.height || 1;
  if (action === 'remove-background') return out(await removeBackground(upload, params), upload.base + '-no-background.png');
  if (action === 'white-background' || action === 'product-white') {
    let image: any = sharp(await removeBackground(upload, params)).flatten({ background: '#ffffff' });
    if (action === 'product-white') image = image.resize(pNum(params, 'width', 1200), pNum(params, 'height', 1200), { fit: pStr(params, 'fit', 'contain') as any, background: '#ffffff' });
    return out(await image.jpeg({ quality, mozjpeg: true }).toBuffer(), upload.base + '-white-background.jpg');
  }
  if (action === 'collage') {
    const columns = Math.max(1, Math.min(8, pNum(params, 'columns', 2)));
    const cellWidth = pNum(params, 'width', 600); const cellHeight = pNum(params, 'height', 600);
    const rows = Math.ceil(uploads.length / columns);
    const composites = [];
    for (let index = 0; index < uploads.length; index++) {
      const tile = await sharp(uploads[index].buffer).rotate().resize(cellWidth, cellHeight, { fit: 'cover' }).png().toBuffer();
      composites.push({ input: tile, left: (index % columns) * cellWidth, top: Math.floor(index / columns) * cellHeight });
    }
    const data = await sharp({ create: { width: columns * cellWidth, height: rows * cellHeight, channels: 4, background: pStr(params, 'background', '#ffffff') } }).composite(composites).png().toBuffer();
    return out(data, 'collage.png');
  }
  if (action === 'split') {
    const rows = Math.max(1, pNum(params, 'rows', 2)); const columns = Math.max(1, pNum(params, 'columns', 2));
    const tileWidth = Math.floor(sourceWidth / columns); const tileHeight = Math.floor(sourceHeight / rows);
    const entries: Entry[] = [];
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const data = await sharp(upload.buffer).rotate().extract({ left: column * tileWidth, top: row * tileHeight, width: column === columns - 1 ? sourceWidth - column * tileWidth : tileWidth, height: row === rows - 1 ? sourceHeight - row * tileHeight : tileHeight }).png().toBuffer();
      entries.push({ name: upload.base + '-' + (row + 1) + '-' + (column + 1) + '.png', data });
    }
    return out(await zipEntries(entries), upload.base + '-parts.zip');
  }
  if (action === 'overlay') {
    if (!uploads[1]) throw new Error('Добавьте второе изображение для наложения.');
    const targetWidth = Math.max(16, Math.round(sourceWidth * pNum(params, 'scale', 35) / 100));
    let overlay: any = sharp(uploads[1].buffer).rotate().resize({ width: targetWidth }).ensureAlpha();
    const opacity = Math.max(0.05, Math.min(1, pNum(params, 'opacity', 1)));
    if (opacity < 1) {
      const raw = await overlay.raw().toBuffer({ resolveWithObject: true });
      const pixels = Buffer.from(raw.data);
      for (let index = 3; index < pixels.length; index += 4) pixels[index] = Math.round(pixels[index] * opacity);
      overlay = sharp(pixels, { raw: raw.info });
    }
    const overlayBuffer = await overlay.png().toBuffer();
    const data = await sharp(upload.buffer).rotate().composite([{ input: overlayBuffer, gravity: pStr(params, 'position', 'southeast') as any }]).png().toBuffer();
    return out(data, upload.base + '-overlay.png');
  }
  if (action === 'gif-maker') {
    const width = pNum(params, 'width', 800); const height = pNum(params, 'height', 800); const duration = Math.max(0.05, pNum(params, 'duration', 0.5));
    const listPath = path.join(dir, 'frames.txt'); const outputPath = path.join(dir, 'animation.gif');
    const lines = uploads.flatMap((item) => ["file '" + item.filePath.replace(/\\/g, '/') + "'", 'duration ' + duration]);
    lines.push("file '" + uploads[uploads.length - 1].filePath.replace(/\\/g, '/') + "'");
    await writeFile(listPath, lines.join('\n'));
    await run(ffmpeg, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-vf', 'scale=' + width + ':' + height + ':force_original_aspect_ratio=decrease,pad=' + width + ':' + height + ':(ow-iw)/2:(oh-ih)/2:color=white,fps=' + Math.max(1, Math.round(1 / duration)), outputPath], { timeout: 300000, maxBuffer: 1024 * 1024 });
    return out(await readFile(outputPath), 'animation.gif');
  }
  if ((action === 'blur' || action === 'pixelate') && pBool(params, 'region')) {
    const left = Math.round(sourceWidth * pNum(params, 'left', 25) / 100);
    const top = Math.round(sourceHeight * pNum(params, 'top', 25) / 100);
    const width = Math.max(8, Math.round(sourceWidth * pNum(params, 'regionWidth', 50) / 100));
    const height = Math.max(8, Math.round(sourceHeight * pNum(params, 'regionHeight', 50) / 100));
    let region: any = sharp(upload.buffer).rotate().extract({ left, top, width: Math.min(width, sourceWidth - left), height: Math.min(height, sourceHeight - top) });
    if (action === 'blur') region = region.blur(pNum(params, 'amount', 18));
    else region = region.resize(Math.max(4, Math.round(width / pNum(params, 'amount', 12))), Math.max(4, Math.round(height / pNum(params, 'amount', 12))), { fit: 'fill' }).resize(width, height, { fit: 'fill', kernel: 'nearest' });
    const regionBuffer = await region.png().toBuffer();
    const data = await sharp(upload.buffer).rotate().composite([{ input: regionBuffer, left, top }]).png().toBuffer();
    return out(data, upload.base + '-' + action + '.png');
  }
  let image: any = sharp(upload.buffer, { limitInputPixels: 80000000, animated: format === 'gif' }).rotate();
  if (action === 'resize') {
    const percent = pNum(params, 'percent');
    image = image.resize({ width: percent ? Math.round(sourceWidth * percent / 100) : pNum(params, 'width') || undefined, height: percent ? Math.round(sourceHeight * percent / 100) : pNum(params, 'height') || undefined, fit: pStr(params, 'fit', 'inside') as any, background: pStr(params, 'background', '#ffffff'), withoutEnlargement: !pBool(params, 'enlarge') });
  } else if (action === 'crop') {
    const aspectWidth = pNum(params, 'aspectWidth'); const aspectHeight = pNum(params, 'aspectHeight');
    let width = pNum(params, 'width', sourceWidth); let height = pNum(params, 'height', sourceHeight);
    if (aspectWidth && aspectHeight) {
      const ratio = aspectWidth / aspectHeight;
      if (sourceWidth / sourceHeight > ratio) { height = sourceHeight; width = Math.round(height * ratio); }
      else { width = sourceWidth; height = Math.round(width / ratio); }
    }
    const left = Math.max(0, Math.min(sourceWidth - width, pNum(params, 'left', Math.round((sourceWidth - width) / 2))));
    const top = Math.max(0, Math.min(sourceHeight - height, pNum(params, 'top', Math.round((sourceHeight - height) / 2))));
    image = image.extract({ left, top, width: Math.min(width, sourceWidth - left), height: Math.min(height, sourceHeight - top) });
    if (pBool(params, 'circle')) {
      const mask = Buffer.from('<svg width="' + width + '" height="' + height + '"><ellipse cx="' + width / 2 + '" cy="' + height / 2 + '" rx="' + width / 2 + '" ry="' + height / 2 + '" fill="white"/></svg>');
      image = image.composite([{ input: mask, blend: 'dest-in' }]); format = 'png';
    }
  } else if (action === 'rotate') image = image.rotate(pNum(params, 'angle', 90), { background: pStr(params, 'background', '#ffffff') });
  else if (action === 'mirror') image = pStr(params, 'direction', 'horizontal') === 'vertical' ? image.flip() : image.flop();
  else if (action === 'blur') image = image.blur(pNum(params, 'amount', 8));
  else if (action === 'sharpen') image = image.sharpen({ sigma: pNum(params, 'amount', 1.5) });
  else if (action === 'brightness' || action === 'color-adjustments') {
    image = image.modulate({ brightness: pNum(params, 'brightness', 1), saturation: pNum(params, 'saturation', 1), hue: pNum(params, 'hue', 0) });
    const contrast = pNum(params, 'contrast', 1);
    if (contrast !== 1) image = image.linear(contrast, 128 * (1 - contrast));
  } else if (action === 'black-and-white') image = image.grayscale();
  else if (action === 'pixelate') {
    const factor = Math.max(2, pNum(params, 'amount', 12));
    image = image.resize(Math.max(4, Math.round(sourceWidth / factor)), Math.max(4, Math.round(sourceHeight / factor)), { fit: 'fill' }).resize(sourceWidth, sourceHeight, { fit: 'fill', kernel: 'nearest' });
  } else if (action === 'rounded-corners') {
    const radius = pNum(params, 'radius', 60);
    const mask = Buffer.from('<svg width="' + sourceWidth + '" height="' + sourceHeight + '"><rect width="100%" height="100%" rx="' + radius + '" ry="' + radius + '" fill="white"/></svg>');
    image = image.composite([{ input: mask, blend: 'dest-in' }]); format = 'png';
  } else if (action === 'make-square' || action === 'preset') {
    const width = pNum(params, 'width', Math.max(sourceWidth, sourceHeight));
    const height = pNum(params, 'height', width);
    image = image.resize(width, height, { fit: pStr(params, 'fit', 'contain') as any, background: pStr(params, 'background', '#ffffff') });
  } else if (action === 'white-background') image = image.flatten({ background: '#ffffff' });
  else if (action === 'watermark') {
    const text = escapeXml(pStr(params, 'text', 'Легко'));
    const fontSize = pNum(params, 'fontSize', Math.max(28, Math.round(sourceWidth / 18)));
    const opacity = Math.max(0.05, Math.min(1, pNum(params, 'opacity', 0.35)));
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + sourceWidth + '" height="' + sourceHeight + '"><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-weight="700" font-size="' + fontSize + '" fill="' + pStr(params, 'color', '#ffffff') + '" fill-opacity="' + opacity + '" transform="rotate(-30 ' + sourceWidth / 2 + ' ' + sourceHeight / 2 + ')">' + text + '</text></svg>';
    image = image.composite([{ input: Buffer.from(svg) }]);
  } else if (action !== 'remove-metadata') throw new Error('Неизвестное действие редактирования изображения.');
  const data = await encodeSharp(image, format, quality);
  return out(data, upload.base + '-' + action + '.' + format);
}
async function favicon(upload: Upload, params: Params) {
  const sizes = [16, 32, 48, 64, 128, 180, 192, 512];
  const entries: Entry[] = [];
  for (const size of sizes) {
    const data = await sharp(upload.buffer).rotate().resize(size, size, { fit: 'contain', background: pStr(params, 'background', '#00000000') }).png().toBuffer();
    entries.push({ name: 'favicon-' + size + 'x' + size + '.png', data });
    if (size === 512) entries.push({ name: 'favicon.ico', data: icoFromPng(await sharp(upload.buffer).rotate().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()) });
  }
  entries.push({ name: 'site.webmanifest', data: Buffer.from(JSON.stringify({ name: pStr(params, 'name', 'Site'), short_name: pStr(params, 'name', 'Site'), icons: [{ src: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' }, { src: '/favicon-512x512.png', sizes: '512x512', type: 'image/png' }], display: 'standalone' }, null, 2)) });
  entries.push({ name: 'favicon.html', data: Buffer.from('<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="apple-touch-icon" href="/favicon-180x180.png">\n<link rel="manifest" href="/site.webmanifest">\n') });
  return out(await zipEntries(entries), 'favicon.zip');
}
async function pdfText(buffer: Buffer, password = '') {
  const doc: any = mupdf.Document.openDocument(buffer, 'application/pdf');
  try {
    if (doc.needsPassword()) {
      if (!password || !doc.authenticatePassword(password)) throw new Error('PDF защищён паролем.');
    }
    const pages: string[] = [];
    for (let index = 0; index < doc.countPages(); index++) {
      const page: any = doc.loadPage(index);
      try { pages.push(page.toStructuredText('preserve-whitespace').asText()); }
      finally { page.destroy?.(); }
    }
    return pages.join('\n\n');
  } finally { doc.destroy?.(); }
}
async function renderPdf(buffer: Buffer, format: string, dpi: number, spec: string, password = '') {
  const doc: any = mupdf.Document.openDocument(buffer, 'application/pdf');
  try {
    if (doc.needsPassword() && (!password || !doc.authenticatePassword(password))) throw new Error('PDF защищён паролем.');
    const indices = parsePages(spec, doc.countPages());
    const entries: Entry[] = [];
    const scale = Math.max(0.5, Math.min(4, dpi / 72));
    for (const index of indices) {
      const page: any = doc.loadPage(index);
      let pixmap: any;
      try {
        pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
        let data: Buffer;
        if (format === 'jpg' || format === 'jpeg') data = Buffer.from(pixmap.asJPEG(90));
        else if (format === 'png') data = Buffer.from(pixmap.asPNG());
        else data = await sharp(Buffer.from(pixmap.asPNG())).toFormat(format as any, { quality: 90 }).toBuffer();
        entries.push({ name: 'page-' + (index + 1) + '.' + format, data });
      } finally { pixmap?.destroy?.(); page.destroy?.(); }
    }
    return entries;
  } finally { doc.destroy?.(); }
}
async function extractPdfImages(buffer: Buffer) {
  const doc: any = mupdf.Document.openDocument(buffer, 'application/pdf');
  const entries: Entry[] = [];
  try {
    const count = doc.countObjects();
    for (let id = 1; id < count; id++) {
      const object: any = doc.newIndirect(id);
      try {
        if (!object.isStream() || object.get('Subtype').toString() !== '/Image') continue;
        const image: any = doc.loadImage(object);
        let pixmap: any; let rgb: any;
        try {
          pixmap = image.toPixmap();
          rgb = pixmap.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
          entries.push({ name: 'image-' + (entries.length + 1) + '.png', data: Buffer.from(rgb.asPNG()) });
        } finally { rgb?.destroy?.(); pixmap?.destroy?.(); image.destroy?.(); }
      } catch { /* Unsupported image object. */ }
      finally { object.destroy?.(); }
    }
  } finally { doc.destroy?.(); }
  return entries;
}
async function pdfCompressStream(upload: Upload, level: number, flatten: boolean, dir: string) {
  const outputPath = path.join(dir, 'compressed.pdf');
  const resultName = upload.base + '-compressed.pdf';
  let child: ReturnType<typeof spawn> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (line: string) => { try { controller.enqueue(encoder.encode(line + '\n')); } catch {} };
      const progress = (message: string) => send('PROGRESS\t' + message.replace(/[\t\r\n]+/g, ' '));
      let stderrBuffer = '';
      const handleLine = (raw: string) => {
        const line = raw.trim();
        if (!line) return;
        if (line.startsWith('PDF image ')) {
          const parts = line.split(' ');
          progress('Сжатие изображения ' + parts[2] + ' (' + parts[3] + ')');
          return;
        }
        if (line.startsWith('PDF objects ')) {
          const match = line.match(/PDF objects (\d+)\/(\d+)/);
          if (match) {
            const done = Number(match[1]);
            const total = Math.max(1, Number(match[2]));
            progress('Проверка PDF: ' + Math.min(100, Math.round(done * 100 / total)) + '%');
          }
          return;
        }
        if (line === 'Saving optimized PDF') { progress('Сохранение сжатого PDF'); return; }
        if (line.startsWith('Flattening page ')) progress('Дополнительное сжатие: страница ' + line.slice('Flattening page '.length).replace('/', ' из '));
      };
      try {
        progress('Подготовка PDF');
        await new Promise<void>((resolve, reject) => {
          child = spawn(process.execPath, [path.join(process.cwd(), 'scripts/pdf.mjs'), upload.filePath, outputPath, String(level), flatten ? 'yes' : 'no'], { stdio: ['ignore', 'ignore', 'pipe'] });
          const timer = setTimeout(() => child?.kill(), 600000);
          child.stderr?.setEncoding('utf8');
          child.stderr?.on('data', (chunk: string) => {
            stderrBuffer += chunk;
            const lines = stderrBuffer.split(/\r?\n/);
            stderrBuffer = lines.pop() || '';
            lines.forEach(handleLine);
          });
          child.on('error', (error) => { clearTimeout(timer); reject(error); });
          child.on('close', (code) => {
            clearTimeout(timer);
            if (stderrBuffer) handleLine(stderrBuffer);
            if (code === 0) resolve();
            else reject(Object.assign(new Error(code === 12 ? 'PDF защищён паролем. Загрузите копию без защиты.' : 'Не удалось сжать PDF. Проверьте файл и параметры.'), { code }));
          });
        });
        progress('Подготовка результата');
        const data = await readFile(outputPath);
        send('RESULT\t' + encodeURIComponent(resultName) + '\tapplication/pdf');
        controller.enqueue(new Uint8Array(data));
      } catch (error: any) {
        send('ERROR\t' + encodeURIComponent(error?.message || 'Не удалось сжать PDF.'));
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 2 }).catch(() => undefined);
        try { controller.close(); } catch {}
      }
    },
    cancel() { child?.kill(); }
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

async function pdfOperation(uploads: Upload[], params: Params, operation: string, dir: string, progress = false) {
  const upload = uploads[0];
  if (operation === 'pdf-compress') {
    const outputPath = path.join(dir, 'compressed.pdf');
    const levelRaw = Number(params.level);
    const level = [0, 1, 2].includes(levelRaw) ? levelRaw : 1;
    if (progress) return pdfCompressStream(upload, level, pBool(params, 'flatten'), dir);
    await run(process.execPath, [path.join(process.cwd(), 'scripts/pdf.mjs'), upload.filePath, outputPath, String(level), pBool(params, 'flatten') ? 'yes' : 'no'], { timeout: 600000, maxBuffer: 1024 * 1024 });
    return out(await readFile(outputPath), upload.base + '-compressed.pdf');
  }
  if (operation === 'pdf-to-text') return out(Buffer.from(await pdfText(upload.buffer, pStr(params, 'password')), 'utf8'), upload.base + '.txt');
  if (operation === 'pdf-ocr') {
    const entries = await renderPdf(upload.buffer, 'png', pNum(params, 'dpi', 200), pStr(params, 'pages'), pStr(params, 'password'));
    const texts: string[] = [];
    for (const entry of entries.slice(0, 30)) {
      const result: any = await Tesseract.recognize(entry.data as any, pStr(params, 'language', 'rus+eng'));
      texts.push(result.data.text);
    }
    return out(Buffer.from(texts.join('\n\n'), 'utf8'), upload.base + '-ocr.txt');
  }
  if (operation === 'pdf-to-image') {
    const format = pStr(params, 'format', 'jpg').toLowerCase();
    const entries = await renderPdf(upload.buffer, format, pNum(params, 'dpi', 150), pStr(params, 'pages'), pStr(params, 'password'));
    if (entries.length === 1) return out(entries[0].data, upload.base + '-' + entries[0].name);
    return out(await zipEntries(entries), upload.base + '-pages.zip');
  }
  if (operation === 'pdf-extract-images') {
    const entries = await extractPdfImages(upload.buffer);
    if (!entries.length) throw new Error('В PDF не найдено встроенных изображений.');
    return out(await zipEntries(entries), upload.base + '-images.zip');
  }
  if (operation === 'pdf-protect' || operation === 'pdf-unlock') {
    const password = pStr(params, 'password');
    if (operation === 'pdf-protect' && !password) throw new Error('Задайте пароль для PDF.');
    if (password.includes(',')) throw new Error('Пароль PDF не должен содержать запятую.');
    const doc: any = mupdf.Document.openDocument(upload.buffer, 'application/pdf');
    try {
      if (doc.needsPassword() && !doc.authenticatePassword(password)) throw new Error('Неверный пароль PDF.');
      const options = operation === 'pdf-protect' ? 'garbage=4,compress=yes,encrypt=aes-256,user-password=' + password + ',owner-password=' + password : 'garbage=4,compress=yes,decrypt=yes';
      const saved: any = doc.saveToBuffer(options);
      const data = Buffer.from(saved.asUint8Array());
      saved.destroy?.();
      return out(data, upload.base + (operation === 'pdf-protect' ? '-protected.pdf' : '-unlocked.pdf'));
    } finally { doc.destroy?.(); }
  }
  const source = await PDFDocument.load(upload.buffer, { ignoreEncryption: true });
  const total = source.getPageCount();
  if (operation === 'pdf-merge') {
    const merged = await PDFDocument.create();
    for (const item of uploads) {
      const doc = await PDFDocument.load(item.buffer, { ignoreEncryption: true });
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }
    return out(Buffer.from(await merged.save()), 'merged.pdf');
  }
  if (operation === 'pdf-split') {
    const spec = pStr(params, 'pages');
    const groups = spec ? spec.split(';').map((group) => parsePages(group, total)) : Array.from({ length: total }, (_value, index) => [index]);
    const entries: Entry[] = [];
    for (let index = 0; index < groups.length; index++) {
      const doc = await PDFDocument.create();
      const pages = await doc.copyPages(source, groups[index]);
      pages.forEach((page) => doc.addPage(page));
      entries.push({ name: upload.base + '-part-' + (index + 1) + '.pdf', data: Buffer.from(await doc.save()) });
    }
    return out(await zipEntries(entries), upload.base + '-split.zip');
  }
  if (operation === 'pdf-extract-pages' || operation === 'pdf-reorder' || operation === 'pdf-delete-pages') {
    let indices = parsePages(pStr(params, 'pages'), total);
    if (operation === 'pdf-delete-pages') indices = Array.from({ length: total }, (_value, index) => index).filter((index) => !indices.includes(index));
    if (!indices.length) throw new Error('Укажите страницы в формате 1,3-5.');
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(source, indices);
    pages.forEach((page) => doc.addPage(page));
    return out(Buffer.from(await doc.save()), upload.base + '-' + operation.replace('pdf-', '') + '.pdf');
  }
  if (operation === 'pdf-rotate') {
    const indices = parsePages(pStr(params, 'pages'), total);
    const angle = pNum(params, 'angle', 90);
    indices.forEach((index) => {
      const page = source.getPage(index);
      page.setRotation(degrees((page.getRotation().angle + angle) % 360));
    });
    return out(Buffer.from(await source.save()), upload.base + '-rotated.pdf');
  }
  if (operation === 'pdf-watermark') {
    const text = escapeXml(pStr(params, 'text', 'Легко'));
    const opacity = Math.max(0.05, Math.min(1, pNum(params, 'opacity', 0.28)));
    const cache = new Map<string, any>();
    for (const page of source.getPages()) {
      const size = page.getSize(); const key = Math.round(size.width) + 'x' + Math.round(size.height);
      if (!cache.has(key)) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754"><text x="50%" y="50%" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="110" fill="#6b7280" transform="rotate(-35 620 877)">' + text + '</text></svg>';
        cache.set(key, await source.embedPng(await sharp(Buffer.from(svg)).png().toBuffer()));
      }
      page.drawImage(cache.get(key), { x: 0, y: 0, width: size.width, height: size.height, opacity });
    }
    return out(Buffer.from(await source.save()), upload.base + '-watermark.pdf');
  }
  if (operation === 'pdf-number') {
    const font = await source.embedFont(StandardFonts.Helvetica);
    const start = pNum(params, 'start', 1);
    source.getPages().forEach((page, index) => {
      const size = page.getSize(); const label = String(start + index);
      const width = font.widthOfTextAtSize(label, 11);
      page.drawText(label, { x: (size.width - width) / 2, y: 24, size: 11, font, color: rgb(0.25, 0.28, 0.34) });
    });
    return out(Buffer.from(await source.save()), upload.base + '-numbered.pdf');
  }
  throw new Error('Неизвестная операция с PDF.');
}
async function imagesToPdf(uploads: Upload[], params: Params) {
  const pdf = await PDFDocument.create();
  for (const upload of uploads) {
    const imageBuffer = await sharp(upload.buffer, { limitInputPixels: 80000000 }).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer();
    const image = await pdf.embedJpg(imageBuffer);
    if (pStr(params, 'pageSize', 'a4') === 'fit') {
      const page = pdf.addPage([image.width, image.height]);
      page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
    } else {
      const landscape = image.width > image.height;
      const pageWidth = landscape ? 842 : 595; const pageHeight = landscape ? 595 : 842;
      const scale = Math.min((pageWidth - 48) / image.width, (pageHeight - 48) / image.height);
      const width = image.width * scale; const height = image.height * scale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(image, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
    }
  }
  return out(Buffer.from(await pdf.save()), 'images.pdf');
}
async function mediaDuration(filePath: string) {
  try {
    await run(ffmpeg, ['-hide_banner', '-i', filePath], { timeout: 30000, maxBuffer: 1024 * 1024 });
  } catch (error: any) {
    const match = String(error.stderr || '').match(/Duration: (\d+):(\d+):([\d.]+)/);
    if (match) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }
  return 0;
}
function audioCodec(format: string) {
  if (format === 'mp3') return 'libmp3lame';
  if (format === 'wav') return 'pcm_s16le';
  if (format === 'flac') return 'flac';
  if (format === 'ogg') return 'libvorbis';
  return 'aac';
}
async function convertMedia(upload: Upload, params: Params, dir: string, compress = false) {
  const audioFormats = ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac'];
  const format = pStr(params, 'format', compress && ['mp4','mov','mkv','webm','avi'].includes(upload.ext) ? 'mp4' : compress ? 'mp3' : 'mp4').toLowerCase();
  const outputPath = path.join(dir, 'output.' + format);
  const args = ['-y', '-i', upload.filePath];
  const level = Math.max(0, Math.min(2, pNum(params, 'level', 1)));
  if (audioFormats.includes(format)) {
    args.push('-vn', '-c:a', audioCodec(format));
    if (format !== 'wav' && format !== 'flac') args.push('-b:a', pNum(params, 'bitrate', compress ? [160, 96, 64][level] : 192) + 'k');
  } else {
    const filters: string[] = [];
    const width = pNum(params, 'width'); const height = pNum(params, 'height');
    const maxSide = compress ? [1920, 1280, 854][level] : 0;
    if (width || height) filters.push('scale=' + (width || -2) + ':' + (height || -2));
    else if (maxSide) filters.push("scale=w='min(iw," + maxSide + ")':h='min(ih," + maxSide + ")':force_original_aspect_ratio=decrease:force_divisible_by=2");
    if (filters.length) args.push('-vf', filters.join(','));
    if (pNum(params, 'fps')) args.push('-r', String(pNum(params, 'fps')));
    if (format === 'webm') args.push('-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(compress ? [28, 34, 40][level] : 30), '-c:a', 'libopus');
    else if (format === 'avi') args.push('-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'libmp3lame');
    else {
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(compress ? [23, 28, 34][level] : pNum(params, 'crf', 23)), '-pix_fmt', 'yuv420p', '-c:a', 'aac');
      const targetMb = pNum(params, 'targetMb');
      if (targetMb) {
        const duration = await mediaDuration(upload.filePath);
        if (duration > 0) {
          const totalKbps = Math.max(120, Math.floor(targetMb * 8192 / duration));
          args.push('-maxrate', Math.max(80, totalKbps - 128) + 'k', '-bufsize', Math.max(160, (totalKbps - 128) * 2) + 'k');
        }
      }
      if (format === 'mp4' || format === 'mov') args.push('-movflags', '+faststart');
    }
    args.push('-b:a', pNum(params, 'audioBitrate', compress ? [128, 80, 48][level] : 160) + 'k');
  }
  args.push(outputPath);
  await run(ffmpeg, args, { timeout: 900000, maxBuffer: 1024 * 1024 });
  return out(await readFile(outputPath), upload.base + (compress ? '-compressed.' : '.') + format);
}
function atempoChain(speed: number) {
  const parts: string[] = [];
  let rest = speed;
  while (rest > 2) { parts.push('atempo=2'); rest /= 2; }
  while (rest < 0.5) { parts.push('atempo=0.5'); rest /= 0.5; }
  parts.push('atempo=' + rest.toFixed(4));
  return parts.join(',');
}
async function editMedia(uploads: Upload[], params: Params, dir: string, kind: string) {
  const upload = uploads[0];
  const action = pStr(params, 'action', 'trim');
  const format = pStr(params, 'format', kind === 'audio' ? 'mp3' : 'mp4').toLowerCase();
  const outputPath = path.join(dir, 'edited.' + format);
  let args: string[] = ['-y'];
  if (action === 'merge') {
    const listPath = path.join(dir, 'merge.txt');
    await writeFile(listPath, uploads.map((item) => "file '" + item.filePath.replace(/\\/g, '/') + "'").join('\n'));
    args.push('-f', 'concat', '-safe', '0', '-i', listPath);
    if (kind === 'audio') args.push('-vn', '-c:a', audioCodec(format));
    else args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac');
  } else if (action === 'add-audio') {
    if (!uploads[1]) throw new Error('Добавьте аудиофайл.');
    args.push('-i', upload.filePath, '-i', uploads[1].filePath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-shortest');
  } else {
    const start = pNum(params, 'start'); const end = pNum(params, 'end');
    if (start) args.push('-ss', String(start));
    args.push('-i', upload.filePath);
    if (end > start) args.push('-t', String(end - start));
    if (action === 'extract-frame') {
      args = ['-y', '-ss', String(pNum(params, 'time', start)), '-i', upload.filePath, '-frames:v', '1', '-q:v', '2'];
    } else if (kind === 'audio') {
      args.push('-vn');
      if (action === 'volume') args.push('-af', 'volume=' + pNum(params, 'volume', 1));
      if (action === 'speed') args.push('-af', atempoChain(Math.max(0.25, Math.min(4, pNum(params, 'speed', 1)))));
      args.push('-c:a', audioCodec(format));
    } else {
      const filters: string[] = [];
      if (action === 'resize') filters.push('scale=' + (pNum(params, 'width') || -2) + ':' + (pNum(params, 'height') || -2));
      if (action === 'crop') filters.push('crop=' + pNum(params, 'width', 1280) + ':' + pNum(params, 'height', 720) + ':' + pNum(params, 'left') + ':' + pNum(params, 'top'));
      if (action === 'rotate') filters.push(pNum(params, 'angle', 90) === 180 ? 'hflip,vflip' : pNum(params, 'angle', 90) < 0 ? 'transpose=2' : 'transpose=1');
      if (action === 'speed') filters.push('setpts=PTS/' + Math.max(0.25, Math.min(4, pNum(params, 'speed', 1))));
      if (filters.length) args.push('-vf', filters.join(','));
      if (action === 'mute') args.push('-an', '-c:v', 'copy');
      else {
        args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac');
        if (action === 'speed') args.push('-af', atempoChain(Math.max(0.25, Math.min(4, pNum(params, 'speed', 1)))));
        if (action === 'volume') args.push('-af', 'volume=' + pNum(params, 'volume', 1));
      }
    }
  }
  args.push(outputPath);
  await run(ffmpeg, args, { timeout: 900000, maxBuffer: 1024 * 1024 });
  return out(await readFile(outputPath), upload.base + '-' + action + '.' + format);
}
async function walkFiles(root: string, prefix = ''): Promise<Entry[]> {
  const entries: Entry[] = [];
  const items = await readdir(root, { withFileTypes: true });
  for (const item of items) {
    const full = path.join(root, item.name);
    const name = prefix ? prefix + '/' + item.name : item.name;
    if (item.isDirectory()) entries.push(...await walkFiles(full, name));
    else if (item.isFile()) entries.push({ name, data: await readFile(full) });
  }
  return entries;
}
async function extractArchive(upload: Upload, params: Params, dir: string) {
  const outputDir = path.join(dir, 'archive');
  await mkdir(outputDir, { recursive: true });
  const args = ['x', upload.filePath, '-o' + outputDir, '-y'];
  const password = pStr(params, 'password');
  if (password) args.push('-p' + password);
  await run(sevenZip, args, { timeout: 600000, maxBuffer: 4 * 1024 * 1024 });
  const entries = await walkFiles(outputDir);
  if (!entries.length) throw new Error('Архив пуст или защищён паролем.');
  return out(await zipEntries(entries), upload.base + '-extracted.zip');
}

export async function POST(request: Request) {
  let dir = '';
  try {
    const form = await request.formData();
    const operation = String(form.get('operation') || '');
    const params = JSON.parse(String(form.get('params') || '{}')) as Params;
    const files = form.getAll('files').filter((item): item is File => item instanceof File);
    if (!operation || !files.length) return Response.json({ error: 'Выберите файл и действие.' }, { status: 400 });
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    if (files.some((file) => file.size > 200 * 1024 * 1024) || totalSize > 600 * 1024 * 1024) return Response.json({ error: 'Размер одного файла должен быть до 200 МБ, общий размер до 600 МБ.' }, { status: 413 });
    dir = await mkdtemp(path.join(tmpdir(), 'legko-tools-'));
    const uploads: Upload[] = [];
    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      const ext = extName(file.name);
      const filePath = path.join(dir, 'input-' + index + (ext ? '.' + ext : ''));
      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(filePath, buffer);
      uploads.push({ name: file.name, ext, base: baseName(file.name), buffer, filePath });
    }
    const upload = uploads[0];
    if (operation === 'image-convert') return await convertImage(upload, params);
    if (operation === 'image-compress') return await compressImage(upload, params);
    if (operation === 'image-edit') return await editImage(uploads, params, dir);
    if (operation === 'favicon') return await favicon(upload, params);
    if (operation.startsWith('pdf-')) {
      const progress = operation === 'pdf-compress' && request.headers.get('x-progress-stream') === '1';
      const response = await pdfOperation(uploads, params, operation, dir, progress);
      if (progress) dir = '';
      return response;
    }
    if (operation === 'image-to-pdf') return await imagesToPdf(uploads, params);
    if (operation === 'document-to-pdf') {
      if (upload.ext === 'pdf') return out(upload.buffer, upload.name);
      if (['jpg','jpeg','png','webp','avif','tiff','gif','heic','heif','jfif'].includes(upload.ext)) return await imagesToPdf(uploads, params);
      return out(await textPdf(await extractText(upload)), upload.base + '.pdf');
    }
    if (operation === 'document-extract-text') return out(Buffer.from(await extractText(upload), 'utf8'), upload.base + '.txt');
    if (operation === 'document-translate') {
      const translated = await translateText(await extractText(upload), pStr(params, 'source', 'ru'), pStr(params, 'target', 'en'));
      if (pStr(params, 'format', 'pdf') === 'txt') return out(Buffer.from(translated, 'utf8'), upload.base + '-translated.txt');
      return out(await textPdf(translated), upload.base + '-translated.pdf');
    }
    if (operation === 'media-convert') return await convertMedia(upload, params, dir);
    if (operation === 'media-compress') return await convertMedia(upload, params, dir, true);
    if (operation === 'audio-edit') return await editMedia(uploads, params, dir, 'audio');
    if (operation === 'video-edit') return await editMedia(uploads, params, dir, 'video');
    if (operation === 'archive-extract') return await extractArchive(upload, params, dir);
    if (operation === 'ocr-image') {
      const result: any = await Tesseract.recognize(upload.buffer as any, pStr(params, 'language', 'rus+eng'));
      return out(Buffer.from(result.data.text, 'utf8'), upload.base + '-ocr.txt');
    }
    if (operation === 'speech-to-text') {
      const key = process.env.OPENAI_API_KEY;
      if (!key) throw new Error('Для распознавания речи на сервере нужно задать OPENAI_API_KEY.');
      const body = new FormData();
      body.append('file', new Blob([new Uint8Array(upload.buffer)], { type: mimeFor(upload.ext) }), upload.name);
      body.append('model', process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1');
      if (pStr(params, 'language')) body.append('language', pStr(params, 'language'));
      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + key }, body, signal: AbortSignal.timeout(600000) });
      if (!response.ok) throw new Error('Сервис распознавания речи отклонил запрос.');
      const data = await response.json() as { text?: string };
      return out(Buffer.from(data.text || '', 'utf8'), upload.base + '-transcript.txt');
    }
    return Response.json({ error: 'Неизвестная операция.' }, { status: 400 });
  } catch (error: any) {
    const detail = String(error?.stderr || error?.message || '');
    const message = /password|encrypted/i.test(detail) ? 'Файл защищён паролем или пароль неверен.' : /Invalid data|moov atom|matches no streams/i.test(detail) ? 'Файл повреждён, не соответствует расширению или не содержит нужной дорожки.' : detail && detail.length < 220 && /[А-Яа-я]/.test(detail) ? detail : 'Не удалось обработать файл. Проверьте формат и параметры.';
    return Response.json({ error: message }, { status: 422 });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 2 }).catch(() => undefined);
  }
}
