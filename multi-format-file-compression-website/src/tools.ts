import catalog from './catalog.json';

export type Entry = { path: string; title: string };

const rawEntries = catalog as Entry[];

const removedExact = new Set([
  '/barcode-country', '/compass/qibla', '/share-photo', '/typing-speed-test', '/white-screen',
  '/convert/document/delete-pdf-pages', '/convert/document/excel-to-pdf', '/convert/document/extract-pdf-pages',
  '/convert/document/jfif-to-pdf', '/convert/document/jpg-to-pdf', '/convert/document/pdf-to-gif',
  '/convert/document/pdf-to-heic', '/convert/document/pdf-to-jpg', '/convert/document/pdf-to-png',
  '/convert/document/pdf-to-tiff', '/convert/document/pdf-to-webp', '/convert/document/png-to-pdf',
  '/convert/document/powerpoint-to-pdf', '/convert/document/reorder-pdf-pages', '/convert/document/scan-to-pdf',
  '/convert/document/split-pdf', '/convert/document/webp-to-pdf', '/convert/document/word-to-pdf',
  '/edit/image/belyy-fon-na-foto', '/edit/image/black-and-white', '/edit/image/brightness',
  '/edit/image/foto-dlya-avito', '/edit/image/foto-dlya-marketpleysov', '/edit/image/foto-dlya-ozon',
  '/edit/image/foto-dlya-wildberries', '/edit/image/foto-dlya-yandex-marketa', '/edit/image/foto-na-dokumenty',
  '/edit/image/foto-tovara-na-belom-fone', '/edit/image/kartinki-dlya-yandex-direkta', '/edit/image/make-square',
  '/edit/image/mirror', '/edit/image/oblozhka-vk', '/edit/image/prevyu-dlya-youtube',
  '/edit/image/razmer-avatarki-max', '/edit/image/razmer-avatarki-telegram', '/edit/image/razmer-avatarki-vk',
  '/edit/image/razmer-foto-dlya-posta-vk', '/edit/image/razmer-foto-dlya-storis', '/edit/image/rounded-corners',
  '/edit/image/shapka-dlya-youtube', '/edit/image/sharpen', '/edit/video/slow-down'
]);

function isConsolidatedDuplicate(path: string) {
  if (removedExact.has(path)) return true;
  if (/^\/compress\/image\/.+/.test(path)) return true;
  if (/^\/convert\/(audio|video|image)\/.+/.test(path)) return !/(ocr|to-text|extract-audio)/.test(path);
  if (/^\/convert\/document\/(merge-pdf|image-to-pdf|jpg-to-pdf)\/.+/.test(path)) return true;
  if (/^\/(password-generator|qr-generator|printable-paper|countdown)\/.+/.test(path)) return true;
  if (/^\/text\/(case-converter|compare|fancy-text|length|replace-symbol)\/.+/.test(path)) return true;
  if (/^\/edit\/image\/(blur|crop|resize)\/.+/.test(path)) return true;
  if (/^\/translate\/(word|excel|powerpoint|pdf)$/.test(path)) return true;
  return false;
}

const titleOverrides: Record<string, string> = {
  '/barcode-check': 'Проверить штрих-код и страну',
  '/compass': 'Компас и направление киблы',
  '/compress/image': 'Сжать фото до нужного размера',
  '/compress/video': 'Сжать видео до нужного размера',
  '/convert/audio': 'Конвертировать аудио',
  '/convert/document/image-to-pdf': 'Сделать PDF из фото',
  '/convert/document/pdf-to-image': 'Конвертировать PDF в изображение',
  '/convert/image': 'Конвертировать изображения',
  '/convert/video': 'Конвертировать видео',
  '/countdown': 'Обратный отсчёт до даты',
  '/dead-pixel-test': 'Проверка экрана и битых пикселей',
  '/edit/image/color-adjustments': 'Настроить цвет, яркость и резкость',
  '/edit/image/remove-background': 'Работа с фоном фото',
  '/edit/image/rotate': 'Повернуть, отразить и изменить форму',
  '/edit/video/speed-up': 'Изменить скорость видео',
  '/password-generator': 'Генератор паролей',
  '/printable-paper': 'Бумага для печати',
  '/qr-generator': 'Генератор QR-кодов',
  '/share-file': 'Передать файл или фото',
  '/translate/document': 'Перевести документ',
  '/typing-trainer': 'Тренажёр и тест скорости печати'
};

const syntheticEntries: Entry[] = [
  { path: '/convert/document/document-to-pdf', title: 'Конвертировать документ в PDF' },
  { path: '/convert/document/pdf-pages', title: 'Работа со страницами PDF' },
  { path: '/edit/image/presets', title: 'Фото для площадок и соцсетей' }
];

export const entries = [
  ...rawEntries.filter((entry) => !isConsolidatedDuplicate(entry.path)),
  ...syntheticEntries
].map((entry) => titleOverrides[entry.path] ? { ...entry, title: titleOverrides[entry.path] } : entry);

export function cleanTitle(title: string) {
  return title.replaceAll('Wertigo', 'Легко').trim();
}

export function categoryFor(path: string) {
  if (path.startsWith('/blog')) return 'Блог';
  if (path === '/compress/pdf' || path.startsWith('/edit/document/') || (path.startsWith('/convert/document/') && path !== '/convert/document/document-to-pdf')) return 'PDF';
  if (path.startsWith('/translate/') || path === '/convert/document/document-to-pdf') return 'Документы';
  if (path.includes('/image') || path.startsWith('/favicon')) return 'Изображения';
  if (path.includes('/video') || path === '/webcam-test') return 'Видео';
  if (path.includes('/audio') || ['/voice-recorder', '/microphone-test', '/headphone-test', '/speaker-cleaner', '/tone-generator', '/white-noise', '/guitar-tuner'].includes(path)) return 'Аудио';
  if (path.startsWith('/text/') || path.startsWith('/typing-')) return 'Текст';
  if (path.startsWith('/calculators/')) return 'Калькуляторы';
  if (path.includes('qr-') || path.includes('barcode') || path.startsWith('/password-generator') || path === '/uuid-generator' || path === '/utm-builder' || path.startsWith('/printable-paper')) return 'Генераторы';
  return 'Другое';
}

export const subgroupOrder: string[] = [
  'Сжатие и конвертация', 'Размер и кадрирование', 'Фон и оформление', 'Цвет и эффекты',
  'Поворот и форма', 'Текст и распознавание', 'Форматы и служебные файлы', 'Страницы',
  'Текст и изображения', 'Защита и оформление', 'Конвертация', 'Перевод', 'Проверка и подсчёт',
  'Преобразование', 'Очистка и замена', 'Оформление и печать', 'Финансы', 'Строительство и ремонт',
  'Даты и время', 'Математика и техника', 'Транспорт', 'Коды', 'Пароли и идентификаторы',
  'Ссылки и печать', 'Монтаж', 'Размер и скорость', 'Звук и текст', 'Конвертация и распознавание',
  'Редактирование', 'Запись и проверка', 'Звук и настройка', 'Файлы и облако', 'Время',
  'Случайный выбор', 'Устройство и экран', 'ИИ', 'Изображения', 'PDF и документы',
  'Аудио и видео', 'Текст и интернет', 'Другие темы', 'Другие инструменты'
];

export function subgroupFor(entry: Entry) {
  const path = entry.path;
  const category = categoryFor(path);
  if (category === 'Изображения') {
    if (['/compress/image', '/convert/image'].includes(path)) return 'Сжатие и конвертация';
    if (path.includes('image-to-text')) return 'Текст и распознавание';
    if (['/edit/image/resize', '/edit/image/crop', '/edit/image/presets', '/edit/image/split'].includes(path)) return 'Размер и кадрирование';
    if (['/edit/image/remove-background', '/edit/image/overlay', '/edit/image/watermark', '/edit/image/collage', '/edit/image/gif-maker'].includes(path)) return 'Фон и оформление';
    if (['/edit/image/color-adjustments', '/edit/image/color-picker', '/edit/image/blur', '/edit/image/pixelate'].includes(path)) return 'Цвет и эффекты';
    if (path === '/edit/image/rotate') return 'Поворот и форма';
    return 'Форматы и служебные файлы';
  }
  if (category === 'PDF') {
    if (['/compress/pdf', '/convert/document/image-to-pdf', '/convert/document/pdf-to-image'].includes(path)) return 'Сжатие и конвертация';
    if (['/convert/document/merge-pdf', '/convert/document/pdf-pages', '/edit/document/rotate-pdf', '/edit/document/number-pdf-pages'].includes(path)) return 'Страницы';
    if (['/convert/document/extract-pdf-images', '/convert/document/ocr-pdf', '/convert/document/pdf-to-text'].includes(path)) return 'Текст и изображения';
    return 'Защита и оформление';
  }
  if (category === 'Документы') return path.startsWith('/translate/') ? 'Перевод' : 'Конвертация';
  if (category === 'Текст') {
    if (['/text/length', '/text/check-cyrillic-latin', '/text/find-invisible-symbols', '/text/compare'].includes(path)) return 'Проверка и подсчёт';
    if (['/text/remove-ai-traces', '/text/remove-symbol', '/text/replace-symbol', '/text/blank-character'].includes(path)) return 'Очистка и замена';
    if (path === '/text/fancy-text' || path.startsWith('/typing-')) return 'Оформление и печать';
    return 'Преобразование';
  }
  if (category === 'Калькуляторы') {
    const slug = path.split('/').pop() || '';
    if (['discount-calculator', 'percent-calculator', 'vat', 'sum-in-words'].includes(slug)) return 'Финансы';
    if (['brick', 'concrete', 'laminate', 'paint', 'roof', 'screed', 'tile', 'wallpaper'].includes(slug)) return 'Строительство и ремонт';
    if (['days-between-dates', 'expiration-date', 'sleep', 'time-between-dates'].includes(slug)) return 'Даты и время';
    if (slug === 'fuel-calculator') return 'Транспорт';
    return 'Математика и техника';
  }
  if (category === 'Генераторы') {
    if (path.startsWith('/qr-') || path.startsWith('/barcode-')) return 'Коды';
    if (path.startsWith('/password-generator') || path === '/uuid-generator') return 'Пароли и идентификаторы';
    return 'Ссылки и печать';
  }
  if (category === 'Видео') {
    if (['/compress/video', '/convert/video'].includes(path)) return 'Сжатие и конвертация';
    if (path === '/webcam-test') return 'Запись и проверка';
    if (['/convert/video/extract-audio', '/convert/video/video-to-text', '/edit/video/add-audio', '/edit/video/mute'].includes(path)) return 'Звук и текст';
    if (['/edit/video/resize', '/edit/video/rotate', '/edit/video/speed-up'].includes(path)) return 'Размер и скорость';
    return 'Монтаж';
  }
  if (category === 'Аудио') {
    if (['/convert/audio', '/convert/audio/audio-to-text'].includes(path)) return 'Конвертация и распознавание';
    if (path.startsWith('/edit/audio/')) return 'Редактирование';
    if (['/voice-recorder', '/microphone-test', '/headphone-test'].includes(path)) return 'Запись и проверка';
    return 'Звук и настройка';
  }
  if (category === 'Блог') {
    const title = cleanTitle(entry.title).toLowerCase();
    if (['фото', 'изображ', 'png', 'jpg', 'jpeg', 'webp', 'tiff', 'пиксел', 'exif'].some((word) => title.includes(word))) return 'Изображения';
    if (['pdf', 'документ', 'word', 'excel'].some((word) => title.includes(word))) return 'PDF и документы';
    if (['аудио', 'видео', 'mp3', 'flac', 'битрейт', 'частота дискретизации'].some((word) => title.includes(word))) return 'Аудио и видео';
    if (['текст', 'qr', 'буфер', 'интернет', 'ссылк'].some((word) => title.includes(word))) return 'Текст и интернет';
    return 'Другие темы';
  }
  if (['/archive/extractor', '/cloud-storage', '/share-file'].includes(path)) return 'Файлы и облако';
  if (['/alarm-clock', '/countdown', '/stopwatch', '/timer'].includes(path)) return 'Время';
  if (path.startsWith('/random-') || ['/auction', '/dice-roller'].includes(path)) return 'Случайный выбор';
  if (path === '/ai') return 'ИИ';
  return 'Устройство и экран';
}

const descriptions: Record<string, string> = {
  '/ai': 'Чат с нейросетями в браузере.',
  '/compress/image': 'Укажите нужный размер файла в килобайтах и формат результата.',
  '/compress/pdf': 'Уменьшайте вес PDF с выбором степени сжатия.',
  '/compress/video': 'Укажите нужный размер файла в мегабайтах и формат результата.',
  '/convert/audio': 'Выберите формат результата и битрейт в одном инструменте.',
  '/convert/document/document-to-pdf': 'Word, Excel, PowerPoint и другие документы в PDF.',
  '/convert/document/image-to-pdf': 'Собирайте PDF из фото и сканов в нужном порядке.',
  '/convert/document/merge-pdf': 'Склеивайте несколько PDF в один файл.',
  '/convert/document/pdf-pages': 'Удаление, извлечение, порядок и разделение страниц.',
  '/convert/document/pdf-to-image': 'Страницы PDF в JPG, PNG, WebP и другие форматы.',
  '/convert/image': 'Выберите формат, качество и размер результата.',
  '/convert/video': 'Выберите формат результата и параметры видео.',
  '/edit/image/color-adjustments': 'Цвет, яркость, контраст, резкость и чёрно-белый режим.',
  '/edit/image/presets': 'Авито, маркетплейсы, соцсети, YouTube и документы в одном месте.',
  '/edit/image/remove-background': 'Удаление фона, белый фон и фото товара на белом.',
  '/edit/image/resize': 'Ширина, высота и пропорции изображения.',
  '/edit/image/rotate': 'Поворот, отражение, квадрат и скругление углов.',
  '/password-generator': 'Длина и состав пароля настраиваются внутри.',
  '/printable-paper': 'Клетка, линейка, точки и другие виды разлиновки.',
  '/qr-generator': 'Текст, ссылка, Wi-Fi, контакт, платёж и отзывы.',
  '/translate/document': 'PDF, Word, Excel и PowerPoint в одном инструменте.'
};

export function descriptionFor(entry: Entry) {
  if (descriptions[entry.path]) return descriptions[entry.path];
  const category = categoryFor(entry.path);
  if (category === 'Изображения') return 'Обработка изображений с настройками внутри инструмента.';
  if (category === 'PDF') return 'Работа с PDF без регистрации.';
  if (category === 'Документы') return 'Работа с документами и их форматами.';
  if (category === 'Видео') return 'Обработка видео с выбором параметров.';
  if (category === 'Аудио') return 'Работа со звуком и аудиофайлами.';
  if (category === 'Текст') return 'Быстрая обработка и проверка текста.';
  if (category === 'Калькуляторы') return 'Расчёт по введённым значениям.';
  if (category === 'Генераторы') return 'Создание результата с настройками внутри.';
  if (category === 'Блог') return 'Краткий разбор темы и практические выводы.';
  return 'Инструмент для повседневной задачи.';
}

const categoryOrder = ['Изображения', 'PDF', 'Документы', 'Текст', 'Калькуляторы', 'Генераторы', 'Видео', 'Аудио', 'Другое', 'Блог'];

export const categories = Array.from(new Set(entries.map((entry) => categoryFor(entry.path))))
  .sort((a, b) => categoryOrder.indexOf(a) - categoryOrder.indexOf(b));

export function entryByPath(path: string) {
  return entries.find((entry) => entry.path === path);
}

export function relatedEntries(entry: Entry, limit = 6) {
  const category = categoryFor(entry.path);
  return entries.filter((item) => item.path !== entry.path && !['/', '/tools', '/blog', '/thanks'].includes(item.path) && !item.path.startsWith('/blog/') && categoryFor(item.path) === category).slice(0, limit);
}
