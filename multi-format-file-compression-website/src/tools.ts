import catalog from './catalog.json';

export type Entry = { path: string; title: string };

export const entries = catalog as Entry[];

export function cleanTitle(title: string) {
  return title.replaceAll('Wertigo', 'Легко').trim();
}

export function categoryFor(path: string) {
  if (path.startsWith('/blog')) return 'Блог';
  if (path.includes('/image') || path.startsWith('/favicon') || path === '/share-photo') return 'Изображения';
  if (path.includes('pdf') || path.includes('/document') || path.startsWith('/translate/')) return 'PDF и документы';
  if (path.includes('/video') || path === '/webcam-test') return 'Видео';
  if (path.includes('/audio') || ['/voice-recorder', '/microphone-test', '/headphone-test', '/speaker-cleaner', '/tone-generator', '/white-noise', '/guitar-tuner'].includes(path)) return 'Аудио';
  if (path.startsWith('/text/') || path.startsWith('/typing-')) return 'Текст';
  if (path.startsWith('/calculators/')) return 'Калькуляторы';
  if (path.includes('qr-') || path.includes('barcode') || path.startsWith('/password-generator') || path === '/uuid-generator' || path === '/utm-builder' || path.startsWith('/printable-paper')) return 'Генераторы';
  if (path.startsWith('/countdown') || ['/timer', '/stopwatch', '/alarm-clock', '/compass', '/compass/qibla', '/screen-ruler', '/my-ip', '/dead-pixel-test', '/white-screen', '/keyboard-test', '/mouse-test', '/gamepad-test'].includes(path)) return 'Время и устройство';
  if (path.startsWith('/share-') || path === '/cloud-storage' || path.startsWith('/archive/')) return 'Файлы';
  if (path === '/ai') return 'ИИ';
  return 'Другие инструменты';
}

export const categories = Array.from(new Set(entries.map((entry) => categoryFor(entry.path))));

export function entryByPath(path: string) {
  return entries.find((entry) => entry.path === path);
}

export function relatedEntries(entry: Entry, limit = 8) {
  const category = categoryFor(entry.path);
  return entries.filter((item) => item.path !== entry.path && item.path !== '/' && categoryFor(item.path) === category).slice(0, limit);
}
