'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';

type Value = string | number | boolean;
type Values = Record<string, Value>;
type Field = { id: string; label: string; type?: string; options?: [string, string][]; step?: string };
type Config = { operation: string; accept: string; label: string; defaults: Values; fields: Field[]; multiple?: boolean; batch?: boolean; hint?: string };

const imageOptions: [string, string][] = [['jpg','JPG'],['png','PNG'],['webp','WebP'],['avif','AVIF'],['gif','GIF'],['tiff','TIFF'],['heic','HEIC'],['ico','ICO'],['svg','SVG']];
const editFormatOptions: [string, string][] = [['','Как исходный'], ...imageOptions];
const audioOptions: [string, string][] = [['mp3','MP3'],['wav','WAV'],['flac','FLAC'],['m4a','M4A'],['ogg','OGG'],['aac','AAC']];
const videoOptions: [string, string][] = [['mp4','MP4'],['mov','MOV'],['mkv','MKV'],['webm','WebM'],['avi','AVI']];
const levelOptions: [string, string][] = [['0','Лёгкое'],['1','Среднее'],['2','Сильное']];
const fitOptions: [string, string][] = [['inside','Вписать без обрезки'],['cover','Заполнить с обрезкой'],['contain','Вписать с фоном'],['fill','Растянуть']];
const languageOptions: [string, string][] = [['ru','Русский'],['en','English'],['de','Deutsch'],['fr','Français'],['es','Español'],['zh','中文'],['ja','日本語'],['ko','한국어'],['tr','Türkçe'],['ar','العربية']];
const ocrOptions: [string, string][] = [['rus+eng','Русский и английский'],['rus','Русский'],['eng','English']];
const imageAccept = 'image/*,.heic,.heif,.tif,.tiff,.avif,.jfif';
const audioAccept = 'audio/*,.m4a,.flac,.ogg,.aac';
const videoAccept = 'video/*,.mkv,.avi,.mov,.webm';
const pdfAccept = '.pdf,application/pdf';
const F = (id: string, label: string, type = 'number', options?: [string, string][]): Field => ({ id, label, type, options });
const formatField = (options: [string, string][] = imageOptions) => F('format', 'Формат результата', 'select', options);
const qualityField = F('quality', 'Качество от 1 до 100');
const pagesField = F('pages', 'Страницы, например 1,3-5', 'text');
const passwordField = F('password', 'Пароль PDF, если установлен', 'password');

function pair(path: string) {
  const last = path.split('/').pop() || '';
  const match = last.match(/^([a-z0-9]+)-to-([a-z0-9]+)$/);
  return match ? { source: match[1], target: match[2] } : null;
}
function acceptFor(format: string) {
  if (format === 'jpg') return '.jpg,.jpeg,.jfif';
  if (format === 'tiff') return '.tif,.tiff';
  if (format === 'heic') return '.heic,.heif';
  return '.' + format;
}

function configFor(path: string): Config {
  const last = path.split('/').pop() || '';
  if (path === '/favicon-generator') return { operation: 'favicon', accept: imageAccept, label: 'Создать набор favicon', defaults: { name: 'Мой сайт', background: '#ffffff' }, fields: [F('name','Название сайта','text'), F('background','Цвет фона','color')], hint: 'Лучше всего подойдёт квадратное изображение с крупным знаком.' };
  if (path === '/archive/extractor') return { operation: 'archive-extract', accept: '.zip,.rar,.7z,.tar,.gz,.bz2,.xz', label: 'Распаковать архив', defaults: { password: '' }, fields: [F('password','Пароль архива, если установлен','password')], hint: 'Содержимое архива будет собрано в ZIP для скачивания.' };
  if (path.startsWith('/translate/')) {
    const accept = last === 'pdf' ? pdfAccept : last === 'word' ? '.docx' : last === 'excel' ? '.xlsx' : last === 'powerpoint' ? '.pptx' : '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt';
    return { operation: 'document-translate', accept, label: 'Перевести документ', defaults: { source: 'ru', target: 'en', format: 'pdf' }, fields: [F('source','Исходный язык','select',languageOptions), F('target','Язык перевода','select',languageOptions), F('format','Формат результата','select',[['pdf','PDF'],['txt','TXT']])], multiple: true, batch: true };
  }
  if (path === '/edit/image/presets') return { operation: 'image-edit', accept: imageAccept, label: 'Подготовить фото', defaults: { action: 'preset', preset: 'avito', width: 1280, height: 960, fit: 'cover', background: '#ffffff', format: 'jpg', quality: 90 }, fields: [F('preset','Площадка или назначение','select',[['avito','Авито 1280×960'],['marketplaces','Маркетплейсы 1200×1200'],['ozon','Ozon 1200×1600'],['wildberries','Wildberries 900×1200'],['yandex-market','Яндекс Маркет 1080×1080'],['vk-cover','Обложка ВК 1920×768'],['vk-avatar','Аватарка ВК 400×400'],['vk-post','Пост ВК 1080×1350'],['stories','Истории 1080×1920'],['youtube-banner','Шапка YouTube 2560×1440'],['youtube-preview','Превью YouTube 1280×720'],['telegram-avatar','Аватарка Telegram 512×512'],['max-avatar','Аватарка MAX 512×512'],['yandex-direct','Яндекс Директ 1080×607'],['documents','Фото на документы 600×800'],['custom','Свой размер']]), F('width','Ширина в px'), F('height','Высота в px'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), formatField(editFormatOptions), qualityField], multiple: true, batch: true, hint: 'Выберите назначение, затем при необходимости измените размер вручную.' };
  if (path === '/edit/image/remove-background') return { operation: 'image-edit', accept: imageAccept, label: 'Обработать фон', defaults: { action: 'remove-background', width: 1200, height: 1200, fit: 'contain', background: '#ffffff', format: '', quality: 90 }, fields: [F('action','Режим','select',[['remove-background','Удалить фон'],['white-background','Белый фон'],['product-white','Товар на белом фоне']]), F('width','Ширина в px'), F('height','Высота в px'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), formatField(editFormatOptions), qualityField], multiple: true, batch: true };
  if (path === '/edit/image/color-adjustments') return { operation: 'image-edit', accept: imageAccept, label: 'Настроить изображение', defaults: { action: 'color-adjustments', amount: 1.5, brightness: 1, saturation: 1, contrast: 1, temperature: 0, format: '', quality: 90 }, fields: [F('action','Режим','select',[['color-adjustments','Цвет и яркость'],['brightness','Только яркость'],['black-and-white','Чёрно-белое'],['sharpen','Резкость']]), F('brightness','Яркость'), F('saturation','Насыщенность'), F('contrast','Контрастность'), F('temperature','Температура цвета'), F('amount','Сила резкости'), formatField(editFormatOptions), qualityField], multiple: true, batch: true };
  if (path === '/edit/image/rotate') return { operation: 'image-edit', accept: imageAccept, label: 'Преобразовать изображение', defaults: { action: 'rotate', angle: 90, direction: 'horizontal', width: 1200, height: 1200, fit: 'contain', radius: 40, background: '#ffffff', format: '', quality: 90 }, fields: [F('action','Режим','select',[['rotate','Повернуть'],['mirror','Отзеркалить'],['make-square','Сделать квадратным'],['rounded-corners','Скруглить углы']]), F('angle','Угол поворота'), F('direction','Направление отражения','select',[['horizontal','По горизонтали'],['vertical','По вертикали']]), F('width','Ширина в px'), F('height','Высота в px'), F('fit','Способ вписывания','select',fitOptions), F('radius','Радиус углов в px'), F('background','Цвет фона','color'), formatField(editFormatOptions), qualityField], multiple: true, batch: true };
  if (path.startsWith('/compress/image')) {
    const targetMatch = last.match(/to-(\d+)(kb|mb)/);
    const targetKb = targetMatch ? Number(targetMatch[1]) * (targetMatch[2] === 'mb' ? 1024 : 1) : 0;
    const format = ['jpg','png','gif','tiff','webp'].includes(last) ? last : 'jpg';
    const level = path.includes('without-quality-loss') || path.includes('bez-poteri') ? 0 : path.includes('reduce-quality') ? 2 : 1;
    return { operation: 'image-compress', accept: imageAccept, label: 'Сжать изображения', defaults: { format, level, targetKb, maxSide: 0 }, fields: [formatField(), F('targetKb','Нужный размер файла в КБ (0 без ограничения)'), F('level','Степень сжатия','select',levelOptions), F('maxSide','Максимальная сторона в px (0 без ограничения)')], multiple: true, batch: true, hint: 'Укажите любой нужный размер файла в килобайтах. Например, 500 КБ или 10240 КБ для 10 МБ.' };
  }
  if (path === '/compress/pdf') return { operation: 'pdf-compress', accept: pdfAccept, label: 'Сжать PDF', defaults: { level: 1, flatten: false }, fields: [F('level','Степень сжатия','select',levelOptions), F('flatten','Дополнительно сжать страницы как изображения','checkbox')], multiple: true, batch: true, hint: 'При дополнительном сжатии текст и ссылки могут перестать работать.' };
  if (path === '/compress/video') return { operation: 'media-compress', accept: videoAccept, label: 'Сжать видео', defaults: { format: 'mp4', level: 1, targetMb: 0, audioBitrate: 80 }, fields: [formatField(videoOptions), F('targetMb','Нужный размер файла в МБ (0 без ограничения)'), F('level','Степень сжатия','select',levelOptions), F('audioBitrate','Битрейт звука в кбит/с')], multiple: true, batch: true, hint: 'Укажите любой нужный размер файла в мегабайтах и выберите формат результата.' };
  if (path.startsWith('/convert/document/')) {
    if (path.includes('/merge-pdf')) return { operation: 'pdf-merge', accept: pdfAccept, label: 'Объединить PDF', defaults: {}, fields: [], multiple: true, hint: 'Страницы будут добавлены в порядке выбранных файлов.' };
    if (path.includes('/image-to-pdf') || ['jpg-to-pdf','png-to-pdf','webp-to-pdf','jfif-to-pdf','scan-to-pdf'].includes(last)) return { operation: 'image-to-pdf', accept: imageAccept, label: 'Создать PDF', defaults: { pageSize: 'a4' }, fields: [F('pageSize','Размер страницы','select',[['a4','A4'],['fit','По размеру изображения']])], multiple: true };
    if (last === 'pdf-pages') return { operation: 'pdf-pages', accept: pdfAccept, label: 'Обработать страницы', defaults: { mode: 'pdf-extract-pages', pages: '' }, fields: [F('mode','Действие','select',[['pdf-extract-pages','Извлечь страницы'],['pdf-delete-pages','Удалить страницы'],['pdf-reorder','Изменить порядок'],['pdf-split','Разделить на файлы']]), F('pages','Страницы или порядок, например 1,3-5','text')] };
    if (last === 'delete-pdf-pages') return { operation: 'pdf-delete-pages', accept: pdfAccept, label: 'Удалить страницы', defaults: { pages: '' }, fields: [pagesField] };
    if (last === 'extract-pdf-pages') return { operation: 'pdf-extract-pages', accept: pdfAccept, label: 'Извлечь страницы', defaults: { pages: '' }, fields: [pagesField] };
    if (last === 'extract-pdf-images') return { operation: 'pdf-extract-images', accept: pdfAccept, label: 'Извлечь изображения', defaults: {}, fields: [] };
    if (last === 'ocr-pdf') return { operation: 'pdf-ocr', accept: pdfAccept, label: 'Распознать текст', defaults: { language: 'rus+eng', dpi: 200, pages: '', password: '' }, fields: [F('language','Язык распознавания','select',ocrOptions), F('dpi','Разрешение сканирования DPI'), pagesField, passwordField] };
    if (last === 'pdf-to-text') return { operation: 'pdf-to-text', accept: pdfAccept, label: 'Извлечь текст', defaults: { password: '' }, fields: [passwordField] };
    if (last.startsWith('pdf-to-')) return { operation: 'pdf-to-image', accept: pdfAccept, label: 'Преобразовать страницы', defaults: { format: last.slice(7) === 'image' ? 'jpg' : last.slice(7), dpi: 150, pages: '', password: '' }, fields: [formatField(), F('dpi','Разрешение DPI'), pagesField, passwordField] };
    if (last === 'protect-pdf') return { operation: 'pdf-protect', accept: pdfAccept, label: 'Защитить PDF паролем', defaults: { password: '' }, fields: [F('password','Новый пароль','password')] };
    if (last === 'unlock-pdf') return { operation: 'pdf-unlock', accept: pdfAccept, label: 'Снять пароль с PDF', defaults: { password: '' }, fields: [F('password','Текущий пароль','password')] };
    if (last === 'reorder-pdf-pages') return { operation: 'pdf-reorder', accept: pdfAccept, label: 'Изменить порядок страниц', defaults: { pages: '' }, fields: [F('pages','Новый порядок, например 3,1,2,4-6','text')] };
    if (last === 'split-pdf') return { operation: 'pdf-split', accept: pdfAccept, label: 'Разделить PDF', defaults: { pages: '' }, fields: [F('pages','Группы через точку с запятой, пусто по одной странице','text')] };
    const accept = '.docx,.doc,.odt,.xlsx,.xls,.ods,.csv,.pptx,.ppt,.odp,.txt,.md';
    return { operation: 'document-to-pdf', accept, label: 'Преобразовать в PDF', defaults: {}, fields: [], multiple: true, batch: true };
  }
  if (path.startsWith('/convert/image')) {
    if (last === 'image-to-text') return { operation: 'ocr-image', accept: imageAccept, label: 'Распознать текст', defaults: { language: 'rus+eng' }, fields: [F('language','Язык распознавания','select',ocrOptions)], multiple: true, batch: true };
    const found = pair(path);
    return { operation: 'image-convert', accept: found ? acceptFor(found.source) : imageAccept, label: 'Конвертировать изображения', defaults: { format: found ? found.target : 'jpg', quality: 90, width: 0, height: 0, fit: 'inside', background: '#ffffff', grayscale: false }, fields: [formatField(), qualityField, F('width','Ширина в px, 0 автоматически'), F('height','Высота в px, 0 автоматически'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), F('grayscale','Сделать чёрно-белым','checkbox')], multiple: true, batch: true };
  }
  if (path.startsWith('/convert/audio')) {
    if (last === 'audio-to-text') return { operation: 'speech-to-text', accept: audioAccept, label: 'Распознать речь', defaults: { language: '' }, fields: [F('language','Язык речи','select',[['','Определить автоматически'],['ru','Русский'],['en','English']])], multiple: true, batch: true };
    const found = pair(path);
    return { operation: 'media-convert', accept: found ? acceptFor(found.source) : audioAccept, label: 'Конвертировать аудио', defaults: { format: found ? found.target : 'mp3', bitrate: 192 }, fields: [formatField(audioOptions), F('bitrate','Битрейт в кбит/с')], multiple: true, batch: true };
  }
  if (path.startsWith('/convert/video')) {
    if (last === 'video-to-text') return { operation: 'speech-to-text', accept: videoAccept, label: 'Распознать речь из видео', defaults: { language: '' }, fields: [F('language','Язык речи','select',[['','Определить автоматически'],['ru','Русский'],['en','English']])], multiple: true, batch: true };
    if (last === 'extract-audio') return { operation: 'media-convert', accept: videoAccept, label: 'Извлечь аудиодорожку', defaults: { format: 'mp3', bitrate: 192 }, fields: [formatField(audioOptions), F('bitrate','Битрейт в кбит/с')], multiple: true, batch: true };
    const found = pair(path);
    const target = found ? found.target : 'mp4';
    const audioTarget = audioOptions.some(([value]) => value === target);
    return { operation: 'media-convert', accept: found ? acceptFor(found.source) : videoAccept, label: 'Конвертировать видео', defaults: { format: target, bitrate: 192, audioBitrate: 160, width: 0, height: 0, fps: 0, crf: 23 }, fields: audioTarget ? [formatField(audioOptions), F('bitrate','Битрейт в кбит/с')] : [formatField(videoOptions), F('width','Ширина в px, 0 автоматически'), F('height','Высота в px, 0 автоматически'), F('fps','Кадров в секунду, 0 как исходное'), F('crf','Качество CRF, меньше лучше'), F('audioBitrate','Битрейт звука в кбит/с')], multiple: true, batch: true };
  }
  if (path.startsWith('/edit/document/')) {
    if (last === 'number-pdf-pages') return { operation: 'pdf-number', accept: pdfAccept, label: 'Пронумеровать страницы', defaults: { start: 1 }, fields: [F('start','Номер первой страницы')] };
    if (last === 'rotate-pdf') return { operation: 'pdf-rotate', accept: pdfAccept, label: 'Повернуть страницы', defaults: { angle: 90, pages: '' }, fields: [F('angle','Угол поворота','select',[['90','90° по часовой'],['180','180°'],['270','90° против часовой']]), pagesField] };
    return { operation: 'pdf-watermark', accept: pdfAccept, label: 'Добавить водяной знак', defaults: { text: 'Легко', opacity: 0.28 }, fields: [F('text','Текст водяного знака','text'), { ...F('opacity','Непрозрачность от 0.05 до 1'), step: '0.01' }] };
  }
  if (path.startsWith('/edit/audio/')) {
    const action = last === 'change-speed' ? 'speed' : last === 'change-volume' ? 'volume' : last;
    const fields = [formatField(audioOptions)];
    if (action === 'trim') fields.push(F('start','Начало в секундах'), F('end','Конец в секундах'));
    if (action === 'speed') fields.push({ ...F('speed','Скорость, 1 обычная'), step: '0.1' });
    if (action === 'volume') fields.push({ ...F('volume','Громкость, 1 обычная'), step: '0.1' });
    return { operation: 'audio-edit', accept: audioAccept, label: 'Обработать аудио', defaults: { action, format: 'mp3', start: 0, end: 0, speed: 1, volume: 1 }, fields, multiple: true, batch: action !== 'merge', hint: action === 'merge' ? 'Файлы будут склеены в порядке выбора.' : undefined };
  }
  if (path.startsWith('/edit/video/')) {
    const action = last === 'slow-down' || last === 'speed-up' ? 'speed' : last;
    const fields = [formatField(action === 'extract-frame' ? imageOptions : videoOptions)];
    if (action === 'trim') fields.push(F('start','Начало в секундах'), F('end','Конец в секундах'));
    if (action === 'extract-frame') fields.push({ ...F('time','Момент кадра в секундах'), step: '0.1' });
    if (action === 'resize' || action === 'crop') fields.push(F('width','Ширина в px'), F('height','Высота в px'));
    if (action === 'crop') fields.push(F('left','Отступ слева в px'), F('top','Отступ сверху в px'));
    if (action === 'rotate') fields.push(F('angle','Поворот','select',[['90','90° по часовой'],['-90','90° против часовой'],['180','180°']]));
    if (action === 'speed') fields.push({ ...F('speed','Скорость, 1 обычная'), step: '0.1' });
    return { operation: 'video-edit', accept: action === 'add-audio' ? videoAccept + ',' + audioAccept : videoAccept, label: 'Обработать видео', defaults: { action, format: action === 'extract-frame' ? 'jpg' : 'mp4', start: 0, end: 0, time: 0, speed: last === 'slow-down' ? 0.5 : last === 'speed-up' ? 2 : 1, volume: 1, width: 1280, height: 720, left: 0, top: 0, angle: 90 }, fields, multiple: true, batch: action !== 'merge' && action !== 'add-audio', hint: action === 'add-audio' ? 'Первым выберите видео, вторым аудиофайл.' : action === 'merge' ? 'Файлы будут склеены в порядке выбора.' : undefined };
  }
  if (path.startsWith('/edit/image/')) {
    if (last === 'color-picker') return { operation: 'color-picker', accept: imageAccept, label: 'Определить цвет', defaults: {}, fields: [], hint: 'Загрузите изображение и нажмите на нужный пиксель.' };
    const presets: Record<string, [number, number, string]> = { 'foto-dlya-avito':[1280,960,'cover'], 'foto-dlya-marketpleysov':[1200,1200,'contain'], 'foto-dlya-ozon':[1200,1600,'contain'], 'foto-dlya-wildberries':[900,1200,'contain'], 'foto-dlya-yandex-marketa':[1200,1200,'contain'], 'foto-na-dokumenty':[600,800,'cover'], 'kartinki-dlya-yandex-direkta':[1080,607,'cover'], 'oblozhka-vk':[1590,400,'cover'], 'prevyu-dlya-youtube':[1280,720,'cover'], 'razmer-avatarki-max':[512,512,'cover'], 'razmer-avatarki-telegram':[512,512,'cover'], 'razmer-avatarki-vk':[512,512,'cover'], 'razmer-foto-dlya-posta-vk':[1080,1080,'cover'], 'razmer-foto-dlya-storis':[1080,1920,'cover'], 'shapka-dlya-youtube':[2560,1440,'cover'] };
    if (presets[last] || last === 'foto-tovara-na-belom-fone') {
      const preset = presets[last] || [1200,1200,'contain'];
      return { operation: 'image-edit', accept: imageAccept, label: 'Подготовить изображение', defaults: { action: last === 'foto-tovara-na-belom-fone' ? 'product-white' : 'preset', width: preset[0], height: preset[1], fit: preset[2], background: '#ffffff', format: 'jpg', quality: 92, threshold: 42 }, fields: [F('width','Ширина в px'), F('height','Высота в px'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), formatField(), qualityField], multiple: true, batch: true };
    }
    if (last === 'belyy-fon-na-foto') return { operation: 'image-edit', accept: imageAccept, label: 'Сделать белый фон', defaults: { action: 'white-background', threshold: 42, quality: 92 }, fields: [F('threshold','Чувствительность удаления фона'), qualityField], multiple: true, batch: true };
    const action = path.split('/')[3] || last;
    const defaults: Values = { action, format: '', quality: 90, width: 0, height: 0, percent: 0, fit: 'inside', background: '#ffffff', enlarge: false, angle: 90, amount: action === 'sharpen' ? 1.5 : action === 'pixelate' ? 12 : 8, brightness: 1.1, saturation: 1, contrast: 1, hue: 0, threshold: 42, radius: 60, rows: 2, columns: 2, duration: 0.5, scale: 35, opacity: 1, position: 'southeast', direction: 'horizontal', text: 'Легко', color: '#ffffff', fontSize: 0, aspectWidth: path.includes('/3-na-4') ? 3 : path.includes('/po-krugu') ? 1 : 0, aspectHeight: path.includes('/3-na-4') ? 4 : path.includes('/po-krugu') ? 1 : 0, circle: path.includes('/po-krugu'), region: path.includes('/blur/'), left: 25, top: 25, regionWidth: 50, regionHeight: 50 };
    let fields: Field[] = [formatField(editFormatOptions), qualityField];
    if (action === 'remove-background') fields = [F('threshold','Чувствительность удаления фона')];
    if (action === 'resize') fields = [F('percent','Масштаб в процентах, 0 не использовать'), F('width','Ширина в px, 0 автоматически'), F('height','Высота в px, 0 автоматически'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), F('enlarge','Разрешить увеличение','checkbox'), formatField(editFormatOptions), qualityField];
    if (action === 'crop') fields = [F('aspectWidth','Пропорция по ширине'), F('aspectHeight','Пропорция по высоте'), F('width','Ширина обрезки в px, 0 автоматически'), F('height','Высота обрезки в px, 0 автоматически'), F('circle','Обрезать по кругу','checkbox'), formatField(editFormatOptions), qualityField];
    if (action === 'rotate') fields = [F('angle','Угол поворота'), F('background','Цвет фона','color'), formatField(editFormatOptions), qualityField];
    if (action === 'mirror') fields = [F('direction','Направление','select',[['horizontal','По горизонтали'],['vertical','По вертикали']]), formatField(editFormatOptions), qualityField];
    if (action === 'blur' || action === 'pixelate' || action === 'sharpen') fields = [{ ...F('amount','Сила эффекта'), step: '0.1' }, F('region','Применить только к области','checkbox'), F('left','Область слева в процентах'), F('top','Область сверху в процентах'), F('regionWidth','Ширина области в процентах'), F('regionHeight','Высота области в процентах'), formatField(editFormatOptions), qualityField];
    if (action === 'brightness' || action === 'color-adjustments') fields = [{ ...F('brightness','Яркость, 1 обычная'), step: '0.05' }, { ...F('saturation','Насыщенность, 1 обычная'), step: '0.05' }, { ...F('contrast','Контраст, 1 обычный'), step: '0.05' }, F('hue','Сдвиг оттенка в градусах'), formatField(editFormatOptions), qualityField];
    if (action === 'collage') { defaults.width = 600; defaults.height = 600; fields = [F('columns','Столбцов'), F('width','Ширина ячейки в px'), F('height','Высота ячейки в px'), F('background','Цвет фона','color')]; }
    if (action === 'gif-maker') { defaults.width = 800; defaults.height = 800; fields = [F('width','Ширина GIF в px'), F('height','Высота GIF в px'), { ...F('duration','Длительность кадра в секундах'), step: '0.1' }]; }
    if (action === 'make-square') { defaults.width = 1200; defaults.height = 1200; defaults.fit = 'contain'; fields = [F('width','Размер стороны в px'), F('fit','Способ вписывания','select',fitOptions), F('background','Цвет фона','color'), formatField(editFormatOptions), qualityField]; }
    if (action === 'overlay') fields = [F('scale','Ширина верхнего фото в процентах'), { ...F('opacity','Непрозрачность верхнего фото'), step: '0.05' }, F('position','Положение','select',[['southeast','Справа снизу'],['southwest','Слева снизу'],['northeast','Справа сверху'],['northwest','Слева сверху'],['center','По центру']])];
    if (action === 'rounded-corners') fields = [F('radius','Радиус углов в px')];
    if (action === 'split') fields = [F('rows','Строк'), F('columns','Столбцов')];
    if (action === 'watermark') { defaults.opacity = 0.35; fields = [F('text','Текст водяного знака','text'), { ...F('opacity','Непрозрачность'), step: '0.05' }, F('color','Цвет текста','color'), F('fontSize','Размер шрифта, 0 автоматически'), formatField(editFormatOptions), qualityField]; }
    const inherent = ['collage','gif-maker','overlay'].includes(action);
    return { operation: 'image-edit', accept: imageAccept, label: 'Обработать изображение', defaults, fields, multiple: true, batch: !inherent && action !== 'split', hint: action === 'overlay' ? 'Первым выберите основное фото, вторым накладываемое.' : inherent ? 'Файлы будут использованы в порядке выбора.' : undefined };
  }
  return { operation: 'document-extract-text', accept: '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt', label: 'Обработать файл', defaults: {}, fields: [], multiple: true, batch: true };
}

function formatSize(size: number) {
  if (size < 1024) return size + ' Б';
  if (size < 1048576) return (size / 1024).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' КБ';
  return (size / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' МБ';
}

export default function FileWorkbench({ path }: { path: string }) {
  const config = useMemo(() => configFor(path), [path]);
  const [values, setValues] = useState<Values>(config.defaults);
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ url: string; name: string; size: number; type: string; text: string } | null>(null);
  const [pickerUrl, setPickerUrl] = useState('');
  const [picked, setPicked] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => {
    if (!pickerUrl) return;
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const scale = Math.min(1, 1000 / img.naturalWidth);
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = pickerUrl;
  }, [pickerUrl]);
  const addFiles = (list: FileList | File[] | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    if (!incoming.length) return;
    setFiles(config.multiple ? [...files, ...incoming] : incoming.slice(0, 1));
    setError('');
    if (config.operation === 'color-picker') {
      if (pickerUrl) URL.revokeObjectURL(pickerUrl);
      setPickerUrl(URL.createObjectURL(incoming[0]));
      setPicked('');
    }
  };
  const processOne = async (selected: File[]) => {
    const form = new FormData();
    const operation = config.operation === 'pdf-pages' ? String(values.mode || 'pdf-extract-pages') : config.operation;
    form.append('operation', operation);
    form.append('params', JSON.stringify(values));
    selected.forEach((file) => form.append('files', file));
    const wantsProgress = operation === 'pdf-compress';
    const response = await fetch('/api/process', { method: 'POST', headers: wantsProgress ? { 'x-progress-stream': '1' } : undefined, body: form });
    if (!response.ok) {
      const data = await response.json().catch(() => null) as { error?: string } | null;
      throw new Error(data?.error || 'Не удалось обработать файл.');
    }
    if (wantsProgress && response.body) {
      const reader = response.body.getReader();
      let pending = new Uint8Array(0);
      const binaryChunks: BlobPart[] = [];
      let binary = false;
      let resultName = 'result';
      let resultType = 'application/pdf';
      const appendBytes = (left: Uint8Array, right: Uint8Array) => {
        const joined = new Uint8Array(left.length + right.length);
        joined.set(left);
        joined.set(right, left.length);
        return joined;
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        if (binary) { binaryChunks.push(value); continue; }
        pending = appendBytes(pending, value);
        while (!binary) {
          const newline = pending.indexOf(10);
          if (newline < 0) break;
          const line = new TextDecoder().decode(pending.slice(0, newline)).trim();
          pending = pending.slice(newline + 1);
          if (line.startsWith('PROGRESS\t')) setStatus(line.slice(9));
          else if (line.startsWith('ERROR\t')) throw new Error(decodeURIComponent(line.slice(6)));
          else if (line.startsWith('RESULT\t')) {
            const parts = line.split('\t');
            resultName = parts[1] ? decodeURIComponent(parts[1]) : 'result';
            resultType = parts[2] || resultType;
            binary = true;
            if (pending.length) binaryChunks.push(pending);
            pending = new Uint8Array(0);
          }
        }
      }
      if (!binary) throw new Error('Не удалось получить результат обработки.');
      return { blob: new Blob(binaryChunks, { type: resultType }), name: resultName };
    }
    const blob = await response.blob();
    const encoded = response.headers.get('x-filename');
    return { blob, name: encoded ? decodeURIComponent(encoded) : 'result' };
  };
  const process = async () => {
    if (!files.length) { setError('Сначала выберите файл.'); return; }
    setWorking(true); setError(''); setStatus('Обработка файла');
    try {
      let blob: Blob; let name: string;
      if (config.batch && files.length > 1) {
        const zip = new JSZip(); const used = new Set<string>();
        for (let index = 0; index < files.length; index++) {
          setStatus('Обработка ' + (index + 1) + ' из ' + files.length);
          const item = await processOne([files[index]]);
          let entry = item.name;
          if (used.has(entry)) entry = (index + 1) + '-' + entry;
          used.add(entry); zip.file(entry, item.blob);
        }
        blob = await zip.generateAsync({ type: 'blob' }); name = 'results.zip';
      } else {
        const item = await processOne(files); blob = item.blob; name = item.name;
      }
      const text = blob.type.startsWith('text/') || name.endsWith('.txt') ? (await blob.text()).slice(0, 20000) : '';
      setResult({ url: URL.createObjectURL(blob), name, size: blob.size, type: blob.type, text });
      setStatus('Готово');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось обработать файл.'); setStatus('');
    } finally { setWorking(false); }
  };
  const pickColor = (event: any) => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.width) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((event.clientX - rect.left) * canvas.width / rect.width)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - rect.top) * canvas.height / rect.height)));
    const pixel = canvas.getContext('2d')?.getImageData(x, y, 1, 1).data;
    if (!pixel) return;
    const r = pixel[0]; const g = pixel[1]; const b = pixel[2]; const a = pixel[3];
    const hex = '#' + [r,g,b].map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
    const max = Math.max(r,g,b) / 255; const min = Math.min(r,g,b) / 255; const lightness = (max + min) / 2;
    const delta = max - min;
    const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
    let hue = 0;
    if (delta !== 0) {
      if (max === r / 255) hue = 60 * (((g - b) / 255 / delta) % 6);
      else if (max === g / 255) hue = 60 * ((b - r) / 255 / delta + 2);
      else hue = 60 * ((r - g) / 255 / delta + 4);
    }
    if (hue < 0) hue += 360;
    setPicked(['HEX ' + hex, 'RGB ' + r + ', ' + g + ', ' + b, 'HSL ' + Math.round(hue) + '°, ' + Math.round(saturation * 100) + '%, ' + Math.round(lightness * 100) + '%', 'Непрозрачность ' + Math.round(a / 255 * 100) + '%'].join('\n'));
  };
  const updateValue = (id: string, value: string) => {
    if (id === 'preset') {
      const sizes: Record<string, [number, number, string]> = { avito: [1280, 960, 'cover'], marketplaces: [1200, 1200, 'contain'], ozon: [1200, 1600, 'contain'], wildberries: [900, 1200, 'contain'], 'yandex-market': [1080, 1080, 'contain'], 'vk-cover': [1920, 768, 'cover'], 'vk-avatar': [400, 400, 'cover'], 'vk-post': [1080, 1350, 'cover'], stories: [1080, 1920, 'cover'], 'youtube-banner': [2560, 1440, 'cover'], 'youtube-preview': [1280, 720, 'cover'], 'telegram-avatar': [512, 512, 'cover'], 'max-avatar': [512, 512, 'cover'], 'yandex-direct': [1080, 607, 'cover'], documents: [600, 800, 'cover'], custom: [1200, 1200, 'contain'] };
      const size = sizes[value] || sizes.custom;
      setValues({ ...values, preset: value, width: size[0], height: size[1], fit: size[2] });
      return;
    }
    setValues({ ...values, [id]: value });
  };
  return <div className='wb'>
    {config.hint && <p>{config.hint}</p>}
    <div className={drag ? 'dropzone drag' : 'dropzone'} onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(event) => { event.preventDefault(); setDrag(false); addFiles(event.dataTransfer.files); }}>
      <input hidden ref={inputRef} type='file' accept={config.accept} multiple={config.multiple} onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }} />
      <strong>{drag ? 'Отпустите файлы здесь' : files.length ? 'Добавить ещё файлы' : 'Перетащите файлы сюда'}</strong>
      <span>или нажмите для выбора на устройстве</span>
      <small>До 200 МБ на файл</small>
    </div>
    {!!files.length && <div className='list'>{files.map((file, index) => <div key={file.name + '-' + index} className='list-row'><span><strong>{file.name}</strong><small>{formatSize(file.size)}</small></span><button type='button' className='btn secondary' onClick={() => setFiles(files.filter((_item, itemIndex) => itemIndex !== index))}>Убрать</button></div>)}</div>}
    {config.operation === 'color-picker' ? <>
      {pickerUrl ? <canvas ref={canvasRef} className='picker-canvas' onClick={pickColor} /> : <p>После загрузки изображение появится здесь.</p>}
      {picked && <div className='result-box'><pre>{picked}</pre><button type='button' className='btn secondary' onClick={() => navigator.clipboard.writeText(picked)}>Копировать значения</button></div>}
    </> : <>
      {!!config.fields.length && <div className='wb-grid2'>{config.fields.map((field) => <label key={field.id} className='field'><span>{field.label}</span>{field.type === 'select' ? <select value={String(values[field.id] ?? '')} onChange={(event) => updateValue(field.id, event.target.value)}>{(field.options || []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select> : field.type === 'checkbox' ? <input type='checkbox' checked={Boolean(values[field.id])} onChange={(event) => setValues({ ...values, [field.id]: event.target.checked })} /> : <input type={field.type || 'number'} step={field.step} value={String(values[field.id] ?? '')} onChange={(event) => setValues({ ...values, [field.id]: field.type === 'text' || field.type === 'password' || field.type === 'color' ? event.target.value : event.target.value === '' ? 0 : Number(event.target.value) })} />}</label>)}</div>}
      <button type='button' className='btn' disabled={working} onClick={process}>{working ? 'Обработка…' : config.label}</button>
    </>}
    {status && <p aria-live='polite'>{status}</p>}
    {error && <p className='error-text' role='alert'>{error}</p>}
    {result && <div className='result-box'>
      <strong>{result.name} · {formatSize(result.size)}</strong>
      {result.type.startsWith('image/') && <img src={result.url} alt='Результат обработки' className='result-image' />}
      {result.text && <pre>{result.text}</pre>}
      <div className='button-row'><a className='btn' href={result.url} download={result.name}>Скачать результат</a>{result.text && <button type='button' className='btn secondary' onClick={() => navigator.clipboard.writeText(result.text)}>Копировать текст</button>}</div>
    </div>}
  </div>;
}


