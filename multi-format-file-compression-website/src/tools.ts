import catalog from './catalog.json';

export type Entry = { path: string; title: string };

const rawEntries = catalog as Entry[];

function isConsolidatedDuplicate(path: string) {
  if (/^\/compress\/image\/.+/.test(path)) return true;
  if (/^\/convert\/(audio|video|image)\/.+/.test(path)) {
    return !/(ocr|to-text|extract-audio)/.test(path);
  }
  return false;
}

const titleOverrides: Record<string, string> = {
  '/compress/image': 'Сжать фото до нужного размера',
  '/compress/video': 'Сжать видео до нужного размера',
  '/convert/audio': 'Конвертировать аудио',
  '/convert/image': 'Конвертировать изображения',
  '/convert/video': 'Конвертировать видео'
};

export const entries = rawEntries
  .filter((entry) => !isConsolidatedDuplicate(entry.path))
  .map((entry) => titleOverrides[entry.path] ? { ...entry, title: titleOverrides[entry.path] } : entry);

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

const categoryOrder = ['Изображения', 'PDF и документы', 'Текст', 'Калькуляторы', 'Генераторы', 'Видео', 'Аудио', 'Время и устройство', 'Файлы', 'ИИ', 'Другие инструменты', 'Блог'];

export const categories = Array.from(new Set(entries.map((entry) => categoryFor(entry.path))))
  .sort((a, b) => categoryOrder.indexOf(a) - categoryOrder.indexOf(b));

export function entryByPath(path: string) {
  return entries.find((entry) => entry.path === path);
}

export function relatedEntries(entry: Entry, limit = 8) {
  const category = categoryFor(entry.path);
  return entries.filter((item) => item.path !== entry.path && item.path !== '/' && categoryFor(item.path) === category).slice(0, limit);
}
