import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';
const root = path.join(process.cwd(), '.legko-data');
type StoredFile = { name: string; size: number; stored: string; type: string };
type Item = { id: string; kind: string; owner: string; folder: string; created: number; expires: number; passwordHash: string; files: StoredFile[] };
function hash(value: string) { return value ? createHash('sha256').update(value).digest('hex') : ''; }
function safeId(value: string) { return /^[a-zA-Z0-9_-]{6,80}$/.test(value); }
function itemDir(id: string) { return path.join(root, id); }
async function readItem(id: string): Promise<Item | null> {
  if (!safeId(id)) return null;
  try { return JSON.parse(await readFile(path.join(itemDir(id), 'meta.json'), 'utf8')) as Item; } catch { return null; }
}
function publicItem(item: Item) {
  return { id: item.id, kind: item.kind, folder: item.folder, created: item.created, expires: item.expires, protected: Boolean(item.passwordHash), files: item.files.map((file) => ({ name: file.name, size: file.size, type: file.type })) };
}
async function allItems() {
  await mkdir(root, { recursive: true });
  const names = await readdir(root).catch(() => [] as string[]);
  const items: Item[] = [];
  for (const name of names) { const item = await readItem(name); if (item) items.push(item); }
  return items.sort((a, b) => b.created - a.created);
}
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const kind = String(form.get('kind') || 'share');
    const files = form.getAll('files').filter((item): item is File => item instanceof File);
    if (!files.length) return Response.json({ error: 'Выберите файлы.' }, { status: 400 });
    if (files.some((file) => file.size > 200 * 1024 * 1024)) return Response.json({ error: 'Размер одного файла должен быть до 200 МБ.' }, { status: 413 });
    const id = randomUUID().replace(/-/g, '').slice(0, 16);
    const dir = itemDir(id);
    await mkdir(dir, { recursive: true });
    const stored: StoredFile[] = [];
    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      const ext = path.extname(file.name).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 16);
      const storedName = String(index) + ext;
      await writeFile(path.join(dir, storedName), Buffer.from(await file.arrayBuffer()));
      stored.push({ name: file.name, size: file.size, stored: storedName, type: file.type || 'application/octet-stream' });
    }
    const days = Math.max(0, Math.min(365, Number(form.get('expiryDays') || 0)));
    const item: Item = { id, kind, owner: String(form.get('owner') || ''), folder: String(form.get('folder') || ''), created: Date.now(), expires: days ? Date.now() + days * 86400000 : 0, passwordHash: hash(String(form.get('password') || '')), files: stored };
    await writeFile(path.join(dir, 'meta.json'), JSON.stringify(item, null, 2));
    return Response.json(publicItem(item));
  } catch { return Response.json({ error: 'Не удалось сохранить файлы.' }, { status: 500 }); }
}
export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind') || 'share';
  const id = url.searchParams.get('id') || '';
  const owner = url.searchParams.get('owner') || '';
  if (!id) {
    if (kind !== 'cloud' || !owner) return Response.json({ error: 'Укажите идентификатор.' }, { status: 400 });
    const items = (await allItems()).filter((item) => item.kind === 'cloud' && item.owner === owner);
    return Response.json({ items: items.map(publicItem) });
  }
  const item = await readItem(id);
  if (!item || item.kind !== kind) return Response.json({ error: 'Ссылка не найдена.' }, { status: 404 });
  if (item.expires && item.expires < Date.now()) { await rm(itemDir(id), { recursive: true, force: true }); return Response.json({ error: 'Срок хранения истёк.' }, { status: 410 }); }
  if (kind === 'cloud' && owner && item.owner !== owner) return Response.json({ error: 'Нет доступа.' }, { status: 403 });
  if (item.passwordHash && item.passwordHash !== hash(url.searchParams.get('password') || '')) return Response.json({ error: 'Требуется пароль.', protected: true }, { status: 401 });
  const download = url.searchParams.get('download');
  if (download !== null) {
    const file = item.files[Number(download)];
    if (!file) return Response.json({ error: 'Файл не найден.' }, { status: 404 });
    const data = await readFile(path.join(itemDir(id), file.stored));
    return new Response(new Uint8Array(data), { headers: { 'Content-Type': file.type, 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name), 'Cache-Control': 'no-store' } });
  }
  return Response.json(publicItem(item));
}
export async function DELETE(request: Request) {
  const body = await request.json().catch(() => ({})) as { id?: string; owner?: string; password?: string };
  const item = body.id ? await readItem(body.id) : null;
  if (!item) return Response.json({ error: 'Не найдено.' }, { status: 404 });
  if (item.owner && item.owner !== body.owner) return Response.json({ error: 'Нет доступа.' }, { status: 403 });
  if (item.passwordHash && item.passwordHash !== hash(body.password || '')) return Response.json({ error: 'Неверный пароль.' }, { status: 401 });
  await rm(itemDir(item.id), { recursive: true, force: true });
  return Response.json({ ok: true });
}
