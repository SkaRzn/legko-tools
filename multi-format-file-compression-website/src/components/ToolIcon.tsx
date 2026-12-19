import { createElement } from 'react';
import {
  Activity, AlarmClock, Archive, Barcode, Bot, Braces, Calculator, CalendarDays, Camera, Clock, Cloud,
  Compass, Crop, Dices, Droplet, Eraser, EyeOff, FileSearch, FileText, Files, Fingerprint, Fuel, Gamepad2,
  Gauge, Gavel, Globe, Hash, Headphones, Home, Hourglass, Image as ImageIcon, Keyboard, KeyRound, Languages,
  Layers, LayoutGrid, LayoutTemplate, Link2, Lock, Maximize2, Mic, Minimize2, Monitor, Moon, Mouse, Music,
  Network, Newspaper, Palette, Percent, Pipette, Printer, QrCode, Radio, RefreshCw, Repeat, RotateCw, Ruler,
  ScanLine, Scissors, Shapes, Share2, Shuffle, Sigma, SlidersHorizontal, Sparkles, Timer, Triangle, Type,
  Undo2, Video as VideoIcon, Volume2, VolumeX, type LucideIcon
} from 'lucide-react';

const categoryIcons: Record<string, LucideIcon> = {
  'Изображения': ImageIcon,
  'PDF': FileText,
  'Документы': Files,
  'Текст': Type,
  'Калькуляторы': Calculator,
  'Генераторы': Sparkles,
  'Видео': VideoIcon,
  'Аудио': Music,
  'Другое': Shapes,
  'Блог': Newspaper,
  'PDF и документы': Files,
  'Аудио и видео': VideoIcon,
  'Текст и интернет': Globe,
  'Другие темы': Shapes
};

export function CategoryIcon({ category, size = 18 }: { category: string; size?: number }) {
  const Icon = categoryIcons[category] || Shapes;
  return createElement(Icon, { size, strokeWidth: 1.9, 'aria-hidden': true });
}

function iconForTool(path: string, category: string): LucideIcon {
  if (path.startsWith('/blog/')) return Newspaper;
  if (path.includes('to-text') || path.includes('ocr')) return ScanLine;
  if (path.startsWith('/compress/')) return Minimize2;
  if (path === '/convert/image' || path === '/convert/audio' || path === '/convert/video') return Repeat;
  if (path.endsWith('/resize')) return Maximize2;
  if (path.endsWith('/crop')) return Crop;
  if (path.endsWith('/presets')) return LayoutTemplate;
  if (path.endsWith('/split')) return Scissors;
  if (path.endsWith('/collage')) return LayoutGrid;
  if (path.endsWith('/overlay') || path.endsWith('/merge')) return Layers;
  if (path.endsWith('/watermark')) return Droplet;
  if (path.endsWith('/remove-background')) return Eraser;
  if (path.endsWith('/color-picker')) return Pipette;
  if (path.endsWith('/color-adjustments')) return SlidersHorizontal;
  if (path.endsWith('/blur') || path.endsWith('/pixelate')) return EyeOff;
  if (path.endsWith('/rotate')) return RotateCw;
  if (path.endsWith('/remove-metadata')) return FileSearch;
  if (path === '/favicon-generator') return ImageIcon;
  if (path.endsWith('/merge-pdf')) return Files;
  if (path.endsWith('/pdf-pages')) return Layers;
  if (path.endsWith('/protect-pdf')) return Lock;
  if (path.endsWith('/unlock-pdf')) return KeyRound;
  if (path.endsWith('/number-pdf-pages')) return Hash;
  if (path.endsWith('/extract-pdf-images')) return ImageIcon;
  if (path.startsWith('/translate/')) return Languages;
  if (path.includes('/text/length')) return Hash;
  if (path.includes('/text/compare')) return Layers;
  if (path.includes('json')) return Braces;
  if (path.includes('morse')) return Radio;
  if (path.includes('url-encoder')) return Link2;
  if (path.includes('keyboard-layout') || path.startsWith('/typing-')) return Keyboard;
  if (path.includes('reverse')) return Undo2;
  if (path.includes('remove-') || path.includes('blank-character') || path.includes('invisible')) return Eraser;
  if (path.includes('replace-symbol')) return RefreshCw;
  if (path.includes('fancy-text')) return Sparkles;
  if (path.includes('transliteration') || path.includes('cyrillic')) return Languages;
  if (path.includes('percent') || path.includes('discount') || path.includes('vat')) return Percent;
  if (['brick','concrete','laminate','roof','screed','tile','wallpaper'].some((slug) => path.endsWith('/' + slug))) return Home;
  if (path.endsWith('/paint')) return Palette;
  if (path.endsWith('/fuel-calculator')) return Fuel;
  if (path.includes('date') || path.includes('days-between') || path.includes('time-between')) return CalendarDays;
  if (path.endsWith('/sleep')) return Moon;
  if (path.endsWith('/triangle')) return Triangle;
  if (path.endsWith('/ip-subnet')) return Network;
  if (path.includes('sum-') || path.includes('function') || path.includes('fraction')) return Sigma;
  if (path.startsWith('/qr-')) return QrCode;
  if (path.startsWith('/barcode-')) return Barcode;
  if (path.startsWith('/password-generator')) return KeyRound;
  if (path === '/uuid-generator') return Fingerprint;
  if (path === '/utm-builder') return Link2;
  if (path.startsWith('/printable-paper')) return Printer;
  if (path.endsWith('/trim')) return Scissors;
  if (path.endsWith('/mute')) return VolumeX;
  if (path.endsWith('/add-audio') || path.endsWith('/extract-audio')) return Music;
  if (path.endsWith('/extract-frame') || path === '/webcam-test') return Camera;
  if (path.includes('speed')) return Gauge;
  if (path.endsWith('/change-volume')) return Volume2;
  if (path === '/voice-recorder' || path === '/microphone-test') return Mic;
  if (path === '/headphone-test') return Headphones;
  if (['/speaker-cleaner','/tone-generator','/white-noise'].includes(path)) return Activity;
  if (path === '/guitar-tuner') return Music;
  if (path.startsWith('/archive/')) return Archive;
  if (path === '/cloud-storage') return Cloud;
  if (path === '/share-file') return Share2;
  if (path === '/ai') return Bot;
  if (path === '/alarm-clock') return AlarmClock;
  if (path.startsWith('/countdown')) return Hourglass;
  if (path === '/timer' || path === '/stopwatch') return Timer;
  if (path.startsWith('/random-')) return Shuffle;
  if (path === '/dice-roller') return Dices;
  if (path === '/auction') return Gavel;
  if (path.startsWith('/compass')) return Compass;
  if (path === '/dead-pixel-test') return Monitor;
  if (path === '/gamepad-test') return Gamepad2;
  if (path === '/keyboard-test') return Keyboard;
  if (path === '/mouse-test') return Mouse;
  if (path === '/my-ip') return Globe;
  if (path === '/screen-ruler') return Ruler;
  if (category === 'PDF' || category === 'Документы') return FileText;
  return categoryIcons[category] || Clock;
}

export function ToolIcon({ path, category, size = 20 }: { path: string; category: string; size?: number }) {
  const Icon = iconForTool(path, category);
  return createElement(Icon, { size, strokeWidth: 1.9, 'aria-hidden': true });
}
