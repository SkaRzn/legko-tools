'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import jsQR from 'jsqr';
import FileWorkbench from './FileWorkbench';
import ServiceWorkbench from './ServiceWorkbench';

type Props = { path: string; title: string };

function download(name: string, data: Blob | string, type = 'text/plain;charset=utf-8') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copyText(value: string) { await navigator.clipboard.writeText(value); }
function beep(freq = 880, seconds = 0.7) {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx(); const osc = ctx.createOscillator(); const gain = ctx.createGain();
  osc.frequency.value = freq; gain.gain.value = 0.18; osc.connect(gain); gain.connect(ctx.destination);
  osc.start(); osc.stop(ctx.currentTime + seconds);
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className='field'><span>{label}</span>{children}</label>;
}
function Result({ value, name = 'result.txt' }: { value: string; name?: string }) {
  const [done, setDone] = useState(false);
  return <div className='result-box'><pre>{value || 'Результат появится здесь'}</pre><div className='button-row'><button type='button' className='btn secondary' onClick={async () => { await copyText(value); setDone(true); }}>{done ? 'Скопировано' : 'Копировать'}</button><button type='button' className='btn secondary' onClick={() => download(name, value)}>Скачать TXT</button></div></div>;
}
function fmt(n: number, digits = 2) {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('ru-RU', { maximumFractionDigits: digits });
}

const morseMap: Record<string, string> = { 'А':'.-','Б':'-...','В':'.--','Г':'--.','Д':'-..','Е':'.','Ж':'...-','З':'--..','И':'..','Й':'.---','К':'-.-','Л':'.-..','М':'--','Н':'-.','О':'---','П':'.--.','Р':'.-.','С':'...','Т':'-','У':'..-','Ф':'..-.','Х':'....','Ц':'-.-.','Ч':'---.','Ш':'----','Щ':'--.-','Ъ':'--.--','Ы':'-.--','Ь':'-..-','Э':'..-..','Ю':'..--','Я':'.-.-','A':'.-','B':'-...','C':'-.-.','D':'-..','E':'.','F':'..-.','G':'--.','H':'....','I':'..','J':'.---','K':'-.-','L':'.-..','M':'--','N':'-.','O':'---','P':'.--.','Q':'--.-','R':'.-.','S':'...','T':'-','U':'..-','V':'...-','W':'.--','X':'-..-','Y':'-.--','Z':'--..','1':'.----','2':'..---','3':'...--','4':'....-','5':'.....','6':'-....','7':'--...','8':'---..','9':'----.','0':'-----','.':'......',',':'.-.-.-','?':'..--..','!':'-.-.--' };
const translitMap: Record<string, string> = { 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya' };

function TextTool({ path }: Props) {
  const [input, setInput] = useState('');
  const [second, setSecond] = useState('');
  const [param, setParam] = useState('');
  const [param2, setParam2] = useState('');
  const [mode, setMode] = useState(path.endsWith('uppercase') ? 'upper' : path.endsWith('lowercase') ? 'lower' : 'sentence');
  const [reverseMode, setReverseMode] = useState(false);
  const output = useMemo(() => {
    const text = input;
    if (path.includes('case-converter')) {
      if (mode === 'upper') return text.toUpperCase();
      if (mode === 'lower') return text.toLowerCase();
      if (mode === 'title') return text.toLowerCase().replace(/(^|\s)(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase());
      if (mode === 'invert') return Array.from(text).map((c) => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join('');
      if (mode === 'alternating') return Array.from(text).map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join('');
      return text.toLowerCase().replace(/(^|[.!?]\s+)(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase());
    }
    if (path.includes('/reverse')) return Array.from(text).reverse().join('');
    if (path.includes('transliteration')) return Array.from(text).map((c) => { const low = c.toLowerCase(); const v = translitMap[low]; if (v === undefined) return c; return c === low ? v : v.charAt(0).toUpperCase() + v.slice(1); }).join('');
    if (path.includes('keyboard-layout')) {
      const en = 'qwertyuiop[]asdfghjkl;zxcvbnm,.';
      const ru = 'йцукенгшщзхъфывапролджэячсмитьбю';
      const from = reverseMode ? ru : en; const to = reverseMode ? en : ru;
      return Array.from(text).map((c) => { const i = from.indexOf(c.toLowerCase()); if (i < 0) return c; const v = to[i]; return c === c.toLowerCase() ? v : v.toUpperCase(); }).join('');
    }
    if (path.includes('url-encoder')) { try { return reverseMode ? decodeURIComponent(text) : encodeURIComponent(text); } catch { return 'Не удалось декодировать строку. Проверьте процентные коды.'; } }
    if (path.includes('json-formatter')) { try { return JSON.stringify(JSON.parse(text), null, 2); } catch (e) { return 'Ошибка JSON. ' + (e instanceof Error ? e.message : ''); } }
    if (path.includes('morse')) {
      if (!reverseMode) return text.toUpperCase().split('\n').map((line) => line.split(' ').map((word) => Array.from(word).map((c) => morseMap[c] || '').filter(Boolean).join(' ')).join(' / ')).join('\n');
      const inv: Record<string, string> = {}; Object.entries(morseMap).forEach(([k, v]) => { if (!inv[v]) inv[v] = k; });
      return text.split('/').map((word) => word.trim().split(/\s+/).map((code) => inv[code] || '').join('')).join(' ');
    }
    if (path.includes('remove-symbol')) return param ? text.split(param).join('') : text;
    if (path.includes('replace-symbol')) {
      const from = path.endsWith('space-to-comma') ? ' ' : param;
      const to = path.endsWith('space-to-comma') ? ',' : param2;
      return from ? text.split(from).join(to) : text;
    }
    if (path.includes('find-invisible')) {
      const found: string[] = [];
      Array.from(text).forEach((c, i) => { const code = c.codePointAt(0) || 0; if ([0x200b,0x200c,0x200d,0xfeff,0x00ad,0x2060].includes(code)) found.push('Позиция ' + (i + 1) + ' U+' + code.toString(16).toUpperCase()); });
      const cleaned = text.replace(/[\u200b\u200c\u200d\ufeff\u00ad\u2060]/g, '');
      return (found.length ? found.join('\n') : 'Невидимых символов не найдено') + '\n\nОчищенный текст:\n' + cleaned;
    }
    if (path.includes('check-cyrillic')) {
      const words = text.match(/[A-Za-zА-Яа-яЁё]+/g) || [];
      const mixed = words.filter((w) => /[A-Za-z]/.test(w) && /[А-Яа-яЁё]/.test(w));
      const cyr = (text.match(/[А-Яа-яЁё]/g) || []).length; const lat = (text.match(/[A-Za-z]/g) || []).length;
      return 'Кириллических букв ' + cyr + '\nЛатинских букв ' + lat + '\nСлов со смешанными алфавитами ' + mixed.length + (mixed.length ? '\n' + mixed.join(', ') : '');
    }
    if (path.includes('compare')) {
      const a = text.split('\n'); const b = second.split('\n');
      const onlyA = a.filter((x) => x && !b.includes(x)); const onlyB = b.filter((x) => x && !a.includes(x));
      const same = a.filter((x) => x && b.includes(x)).length;
      return 'Совпадающих строк ' + same + '\n\nТолько в первом тексте:\n' + onlyA.join('\n') + '\n\nТолько во втором тексте:\n' + onlyB.join('\n');
    }
    if (path.includes('remove-ai-traces')) return text.replace(/—/g, '-').replace(/[«»“”]/g, '"').replace(/\*\*/g, '').replace(/^#{1,6}\s+/gm, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (path.includes('/length')) {
      const chars = Array.from(text).length; const noSpaces = Array.from(text.replace(/\s/g, '')).length;
      const words = (text.match(/\S+/g) || []).length; const lines = text ? text.split('\n').length : 0;
      const sentences = (text.match(/[.!?]+/g) || []).length;
      const target = param ? Array.from(text).filter((c) => c === param).length : 0;
      return 'Символов ' + chars + '\nБез пробелов ' + noSpaces + '\nСлов ' + words + '\nСтрок ' + lines + '\nПредложений ' + sentences + (param ? '\nСимвол ' + param + ' встречается ' + target + ' раз' : '');
    }
    return text;
  }, [input, second, param, param2, mode, reverseMode, path]);
  if (path.includes('blank-character')) {
    const variants: [string, string][] = [['Пробел Брайля U+2800', '⠀'], ['Неразрывный пробел U+00A0', ' '], ['Узкий пробел U+2009', ' '], ['Пробел нулевой ширины U+200B', '​']];
    return <div className='wb'><div className='list'>{variants.map(([label, value]) => <div key={label} className='list-row'><span>{label}</span><button type='button' className='btn secondary' onClick={() => copyText(value)}>Копировать</button></div>)}</div></div>;
  }
  if (path.includes('fancy-text')) {
    const styles: [string, (s: string) => string][] = [
      ['Жирный математический', (s) => Array.from(s).map((c) => { const code = c.charCodeAt(0); if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D400 + code - 65); if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D41A + code - 97); if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7CE + code - 48); return c; }).join('')],
      ['Моноширинный', (s) => Array.from(s).map((c) => { const code = c.charCodeAt(0); if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D670 + code - 65); if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D68A + code - 97); if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7F6 + code - 48); return c; }).join('')],
      ['В кружках', (s) => Array.from(s).map((c) => { const code = c.charCodeAt(0); if (code >= 65 && code <= 90) return String.fromCodePoint(0x24B6 + code - 65); if (code >= 97 && code <= 122) return String.fromCodePoint(0x24D0 + code - 97); if (code === 48) return '⓪'; if (code >= 49 && code <= 57) return String.fromCodePoint(0x2460 + code - 49); return c; }).join('')],
      ['Полноширинный', (s) => Array.from(s).map((c) => { const code = c.charCodeAt(0); return code >= 33 && code <= 126 ? String.fromCodePoint(0xFF01 + code - 33) : c === ' ' ? '　' : c; }).join('')],
      ['С пробелами', (s) => Array.from(s).join(' ')],
      ['Звёзды и символы', (s) => '★ ' + s + ' ★']
    ];
    return <div className='wb'><Field label='Текст'><input value={input} onChange={(e) => setInput(e.target.value)} placeholder='Введите ник или фразу' /></Field><div className='list'>{styles.map(([label, fn]) => { const value = fn(input || 'Example 123'); return <div key={label} className='list-row'><span><small>{label}</small><strong className='fancy'>{value}</strong></span><button type='button' className='btn secondary' onClick={() => copyText(value)}>Копировать</button></div>; })}</div></div>;
  }
  return <div className='wb'>
    {path.includes('case-converter') && <div className='chip-row'>{[['sentence','Как в предложении'],['title','Каждое Слово'],['upper','ВСЁ ЗАГЛАВНЫМИ'],['lower','всё строчными'],['invert','иНВЕРСИЯ'],['alternating','ЧеРеДоВаНиЕ']].map(([value, label]) => <button key={value} type='button' className={mode === value ? 'chip active' : 'chip'} onClick={() => setMode(value)}>{label}</button>)}</div>}
    {(path.includes('keyboard-layout') || path.includes('url-encoder') || path.includes('morse')) && <div className='chip-row'><button type='button' className={!reverseMode ? 'chip active' : 'chip'} onClick={() => setReverseMode(false)}>Прямое преобразование</button><button type='button' className={reverseMode ? 'chip active' : 'chip'} onClick={() => setReverseMode(true)}>Обратное преобразование</button></div>}
    <div className={path.includes('compare') ? 'wb-grid2' : ''}>
      <Field label={path.includes('compare') ? 'Первый текст' : 'Исходный текст'}><textarea rows={10} value={input} onChange={(e) => setInput(e.target.value)} placeholder='Введите или вставьте текст' /></Field>
      {path.includes('compare') && <Field label='Второй текст'><textarea rows={10} value={second} onChange={(e) => setSecond(e.target.value)} placeholder='Введите второй текст' /></Field>}
    </div>
    {(path.includes('remove-symbol') || path.includes('/length')) && <Field label={path.includes('/length') ? 'Считать отдельный символ' : 'Удаляемый символ или строка'}><input value={param} onChange={(e) => setParam(e.target.value)} /></Field>}
    {path.includes('replace-symbol') && !path.endsWith('space-to-comma') && <div className='wb-grid2'><Field label='Найти'><input value={param} onChange={(e) => setParam(e.target.value)} /></Field><Field label='Заменить на'><input value={param2} onChange={(e) => setParam2(e.target.value)} /></Field></div>}
    <Result value={output} />
  </div>;
}

function sumInWords(amount: number) {
  const ones = ['','один','два','три','четыре','пять','шесть','семь','восемь','девять'];
  const onesF = ['','одна','две','три','четыре','пять','шесть','семь','восемь','девять'];
  const teens = ['десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
  const tens = ['','','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
  const hundreds = ['','сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот'];
  const groups: [string, string, string, boolean][] = [['рубль','рубля','рублей',false],['тысяча','тысячи','тысяч',true],['миллион','миллиона','миллионов',false],['миллиард','миллиарда','миллиардов',false]];
  const plural = (n: number, forms: [string, string, string, boolean]) => { const a = n % 10; const b = n % 100; if (a === 1 && b !== 11) return forms[0]; if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return forms[1]; return forms[2]; };
  const rub = Math.floor(Math.abs(amount)); const kop = Math.round((Math.abs(amount) - rub) * 100);
  if (!rub) return 'ноль рублей ' + String(kop).padStart(2, '0') + ' копеек';
  const parts: string[] = []; let rest = rub; let gi = 0;
  while (rest > 0 && gi < groups.length) {
    const n = rest % 1000;
    if (n) {
      const words: string[] = []; const h = Math.floor(n / 100); const t = Math.floor((n % 100) / 10); const o = n % 10;
      if (h) words.push(hundreds[h]);
      if (t === 1) words.push(teens[o]); else { if (t) words.push(tens[t]); if (o) words.push(groups[gi][3] ? onesF[o] : ones[o]); }
      words.push(plural(n, groups[gi])); parts.unshift(words.join(' '));
    }
    rest = Math.floor(rest / 1000); gi++;
  }
  const text = parts.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1) + ' ' + String(kop).padStart(2, '0') + ' копеек';
}

type CalcField = [string, string, string, string?];
const calcConfigs: Record<string, CalcField[]> = {
  'percent-calculator': [['n','Число','1000'],['p','Процент','15']],
  'discount-calculator': [['price','Цена','1000'],['p','Скидка в процентах','20'],['qty','Количество','1']],
  'vat': [['amount','Сумма','12000'],['rate','Ставка НДС в процентах','20']],
  'fuel-calculator': [['distance','Расстояние в км','300'],['use','Расход на 100 км','8'],['price','Цена литра','60']],
  'days-between-dates': [['from','Первая дата','2026-01-01','date'],['to','Вторая дата','2026-12-31','date']],
  'time-between-dates': [['from','Начало','2026-01-01T09:00','datetime-local'],['to','Конец','2026-01-03T18:30','datetime-local']],
  'expiration-date': [['from','Дата производства','2026-01-01','date'],['days','Срок годности в днях','180']],
  'fraction-calculator': [['a','Числитель первой','1'],['b','Знаменатель первой','2'],['c','Числитель второй','1'],['d','Знаменатель второй','3']],
  'quadratic-equation': [['a','Коэффициент a','1'],['b','Коэффициент b','-5'],['c','Коэффициент c','6']],
  'triangle': [['a','Сторона a','3'],['b','Сторона b','4'],['c','Сторона c','5']],
  'ip-subnet': [['ip','IP-адрес','192.168.1.10','text'],['prefix','Префикс CIDR','24']],
  'brick': [['length','Длина стены в м','10'],['height','Высота стены в м','3'],['thickness','Толщина стены в см','25'],['waste','Запас в процентах','5']],
  'concrete': [['length','Длина в м','5'],['width','Ширина в м','4'],['height','Толщина в м','0.15'],['waste','Запас в процентах','5']],
  'laminate': [['length','Длина комнаты в м','5'],['width','Ширина комнаты в м','4'],['plankL','Длина доски в м','1.29'],['plankW','Ширина доски в м','0.19'],['pack','Досок в упаковке','8'],['waste','Запас в процентах','7']],
  'paint': [['area','Площадь в м²','40'],['coats','Количество слоёв','2'],['use','Расход в мл на м²','120']],
  'roof': [['length','Длина дома в м','10'],['width','Ширина дома в м','8'],['height','Высота крыши в м','2.5'],['overhang','Свес в м','0.5'],['waste','Запас в процентах','10']],
  'screed': [['area','Площадь в м²','40'],['thickness','Толщина в см','5'],['bag','Вес мешка в кг','25']],
  'tile': [['area','Площадь в м²','12'],['tileL','Длина плитки в см','60'],['tileW','Ширина плитки в см','30'],['pack','Плиток в упаковке','8'],['waste','Запас в процентах','10']],
  'wallpaper': [['perimeter','Периметр комнаты в м','16'],['height','Высота потолка в м','2.7'],['rollL','Длина рулона в м','10.05'],['rollW','Ширина рулона в м','1.06'],['rapport','Раппорт в м','0']],
  'sleep': [['wake','Время подъёма','07:00','time'],['fall','Засыпание в минутах','15']],
  'sum-in-words': [['amount','Сумма','12345.67'],['rate','Ставка НДС в процентах','20']]
};

function CalcTool({ path }: Props) {
  const slug = path.split('/').pop() || '';
  const fields = calcConfigs[slug] || [];
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(([id, _label, def]) => [id, def])));
  const [op, setOp] = useState('+');
  const [matrix, setMatrix] = useState('1 2 3\n4 5 6\n7 8 10');
  const [numbers, setNumbers] = useState('10 20.5\n30, 40');
  const [expr, setExpr] = useState('sin(x) + x / 3');
  const [range, setRange] = useState(10);
  const [bands, setBands] = useState(['коричневый','чёрный','красный','золотой','коричневый']);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const num = (id: string) => Number((vals[id] || '0').replace(',', '.')) || 0;
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (slug !== 'function-graph' || !canvasRef.current) return;
    const canvas = canvasRef.current; const ctx = canvas.getContext('2d'); if (!ctx) return;
    const w = canvas.width; const h = canvas.height; ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { ctx.beginPath(); ctx.moveTo((w / 10) * i, 0); ctx.lineTo((w / 10) * i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, (h / 10) * i); ctx.lineTo(w, (h / 10) * i); ctx.stroke(); }
    ctx.strokeStyle = '#9ca3af'; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    const safe = expr.replace(/\^/g, '**');
    if (!/^[0-9x+\-*/().,\sA-Za-z*]+$/.test(safe)) return;
    let fn: (x: number) => number;
    try { fn = new Function('x', 'with (Math) { return (' + safe + '); }') as (x: number) => number; } catch { return; }
    ctx.strokeStyle = '#d84645'; ctx.lineWidth = 2.5; ctx.beginPath(); let started = false;
    for (let px = 0; px <= w; px++) {
      const x = ((px / w) * 2 - 1) * range; let y = NaN;
      try { y = fn(x); } catch { y = NaN; }
      if (!Number.isFinite(y) || Math.abs(y) > range * 2) { started = false; continue; }
      const py = h / 2 - (y / range) * (h / 2);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }, [slug, expr, range]);
  if (slug === 'function-graph') return <div className='wb'><div className='wb-grid2'><Field label='Функция y = f(x)'><input value={expr} onChange={(e) => setExpr(e.target.value)} /></Field><Field label='Диапазон по осям'><input type='number' min='1' max='100' value={range} onChange={(e) => setRange(Number(e.target.value) || 10)} /></Field></div><canvas ref={canvasRef} width={900} height={520} className='graph-canvas' /><p>Поддерживаются sin, cos, tan, sqrt, log, abs, exp, pi и степень через знак ^.</p></div>;
  if (slug === 'matrix-determinant') {
    const rows = matrix.trim().split('\n').map((line) => line.trim().split(/[\s,;]+/).map(Number));
    let detText = 'Введите квадратную матрицу. Строки разделяйте переносом, числа пробелами.';
    if (rows.length && rows.every((r) => r.length === rows.length && r.every(Number.isFinite))) {
      const a = rows.map((r) => [...r]); let det = 1;
      for (let i = 0; i < a.length; i++) { let pivot = i; while (pivot < a.length && Math.abs(a[pivot][i]) < 1e-12) pivot++; if (pivot === a.length) { det = 0; break; } if (pivot !== i) { const tmp = a[i]; a[i] = a[pivot]; a[pivot] = tmp; det *= -1; } det *= a[i][i]; for (let r = i + 1; r < a.length; r++) { const factor = a[r][i] / a[i][i]; for (let c = i; c < a.length; c++) a[r][c] -= factor * a[i][c]; } }
      detText = 'Определитель равен ' + fmt(det, 6);
    }
    return <div className='wb'><Field label='Матрица'><textarea rows={6} value={matrix} onChange={(e) => setMatrix(e.target.value)} /></Field><Result value={detText} /></div>;
  }
  if (slug === 'sum-numbers') {
    const list = (numbers.match(/-?\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
    const sum = list.reduce((a, b) => a + b, 0);
    return <div className='wb'><Field label='Числа'><textarea rows={8} value={numbers} onChange={(e) => setNumbers(e.target.value)} /></Field><Result value={'Чисел ' + list.length + '\nСумма ' + fmt(sum, 6) + '\nСреднее ' + fmt(list.length ? sum / list.length : 0, 6) + '\nМинимум ' + fmt(list.length ? Math.min(...list) : 0, 6) + '\nМаксимум ' + fmt(list.length ? Math.max(...list) : 0, 6)} /></div>;
  }
  if (slug === 'resistor-color-code') {
    const colors: Record<string, [number, number, number]> = { 'чёрный':[0,1,0],'коричневый':[1,10,1],'красный':[2,100,2],'оранжевый':[3,1000,0],'жёлтый':[4,10000,0],'зелёный':[5,100000,0.5],'синий':[6,1000000,0.25],'фиолетовый':[7,10000000,0.1],'серый':[8,100000000,0.05],'белый':[9,1000000000,0],'золотой':[-1,0.1,5],'серебряный':[-1,0.01,10] };
    const five = bands.length === 5;
    const digits = five ? colors[bands[0]][0] * 100 + colors[bands[1]][0] * 10 + colors[bands[2]][0] : colors[bands[0]][0] * 10 + colors[bands[1]][0];
    const value = digits * colors[bands[five ? 3 : 2]][1]; const tol = colors[bands[five ? 4 : 3]][2];
    const label = value >= 1000000 ? fmt(value / 1000000) + ' МОм' : value >= 1000 ? fmt(value / 1000) + ' кОм' : fmt(value) + ' Ом';
    return <div className='wb'><div className='chip-row'><button type='button' className={!five ? 'chip active' : 'chip'} onClick={() => setBands(bands.slice(0, 4))}>4 полосы</button><button type='button' className={five ? 'chip active' : 'chip'} onClick={() => setBands([...bands.slice(0, 4), 'коричневый'])}>5 полос</button></div><div className='wb-grid2'>{bands.map((band, i) => <Field key={i} label={'Полоса ' + (i + 1)}><select value={band} onChange={(e) => setBands(bands.map((b, j) => j === i ? e.target.value : b))}>{Object.keys(colors).map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>)}</div><Result value={'Сопротивление ' + label + '\nДопуск ±' + tol + '%\nДиапазон от ' + fmt(value * (1 - tol / 100)) + ' до ' + fmt(value * (1 + tol / 100)) + ' Ом'} /></div>;
  }
  const lines: string[] = [];
  if (slug === 'percent-calculator') lines.push(fmt(num('p')) + '% от ' + fmt(num('n')) + ' равно ' + fmt(num('n') * num('p') / 100), 'После увеличения ' + fmt(num('n') * (1 + num('p') / 100)), 'После уменьшения ' + fmt(num('n') * (1 - num('p') / 100)));
  else if (slug === 'discount-calculator') { const final = num('price') * (1 - num('p') / 100); lines.push('Цена со скидкой ' + fmt(final) + ' ₽', 'Экономия на единице ' + fmt(num('price') - final) + ' ₽', 'Итого за количество ' + fmt(final * num('qty')) + ' ₽'); }
  else if (slug === 'vat') { const rate = num('rate'); lines.push('НДС сверху ' + fmt(num('amount') * rate / 100) + ' ₽', 'Сумма с НДС ' + fmt(num('amount') * (1 + rate / 100)) + ' ₽', 'НДС внутри суммы ' + fmt(num('amount') * rate / (100 + rate)) + ' ₽', 'Сумма без НДС ' + fmt(num('amount') / (1 + rate / 100)) + ' ₽'); }
  else if (slug === 'fuel-calculator') { const liters = num('distance') * num('use') / 100; lines.push('Топлива нужно ' + fmt(liters) + ' л', 'Стоимость поездки ' + fmt(liters * num('price')) + ' ₽', 'Стоимость километра ' + fmt(num('distance') ? liters * num('price') / num('distance') : 0) + ' ₽'); }
  else if (slug === 'days-between-dates' || slug === 'time-between-dates') { const diff = Math.abs(new Date(vals.to).getTime() - new Date(vals.from).getTime()); const days = diff / 86400000; lines.push('Дней ' + fmt(days, slug === 'days-between-dates' ? 0 : 2), 'Часов ' + fmt(diff / 3600000), 'Минут ' + fmt(diff / 60000, 0), 'Недель ' + fmt(days / 7)); }
  else if (slug === 'expiration-date') { const start = new Date(vals.from); const end = new Date(start.getTime() + num('days') * 86400000); const left = Math.ceil((end.getTime() - (nowMs || start.getTime())) / 86400000); lines.push('Годен до ' + end.toLocaleDateString('ru-RU'), left >= 0 ? 'Осталось дней ' + left : 'Срок истёк ' + Math.abs(left) + ' дн. назад', 'Остаток срока ' + fmt(Math.max(0, Math.min(100, left / Math.max(1, num('days')) * 100)), 1) + '%'); }
  else if (slug === 'fraction-calculator') { const a = num('a'); const b = num('b'); const c = num('c'); const d = num('d'); let n = 0; let den = 1; if (op === '+') { n = a * d + c * b; den = b * d; } if (op === '-') { n = a * d - c * b; den = b * d; } if (op === '*') { n = a * c; den = b * d; } if (op === '/') { n = a * d; den = b * c; } const gcd = (x: number, y: number): number => y ? gcd(y, x % y) : Math.abs(x); const g = gcd(n, den) || 1; lines.push('Результат ' + (n / g) + '/' + (den / g), 'Десятичное значение ' + fmt(den ? n / den : NaN, 6)); }
  else if (slug === 'quadratic-equation') { const a = num('a'); const b = num('b'); const c = num('c'); const disc = b * b - 4 * a * c; lines.push('Дискриминант ' + fmt(disc, 6)); if (!a) lines.push('Коэффициент a не должен быть нулём'); else if (disc < 0) lines.push('Действительных корней нет'); else if (disc === 0) lines.push('Корень x = ' + fmt(-b / (2 * a), 6)); else lines.push('x1 = ' + fmt((-b + Math.sqrt(disc)) / (2 * a), 6), 'x2 = ' + fmt((-b - Math.sqrt(disc)) / (2 * a), 6)); }
  else if (slug === 'triangle') { const a = num('a'); const b = num('b'); const c = num('c'); if (a + b <= c || a + c <= b || b + c <= a) lines.push('Треугольник с такими сторонами невозможен'); else { const s = (a + b + c) / 2; const area = Math.sqrt(s * (s - a) * (s - b) * (s - c)); const ang = (x: number, y: number, z: number) => Math.acos(Math.max(-1, Math.min(1, (y * y + z * z - x * x) / (2 * y * z)))) * 180 / Math.PI; lines.push('Периметр ' + fmt(a + b + c), 'Площадь ' + fmt(area), 'Углы ' + fmt(ang(a,b,c),1) + '°, ' + fmt(ang(b,a,c),1) + '°, ' + fmt(ang(c,a,b),1) + '°'); } }
  else if (slug === 'ip-subnet') { const parts = (vals.ip || '').split('.').map(Number); const prefix = Math.max(0, Math.min(32, Math.floor(num('prefix')))); if (parts.length !== 4 || parts.some((x) => x < 0 || x > 255)) lines.push('Введите корректный IPv4-адрес'); else { const ip = parts.reduce((acc, x) => acc * 256 + x, 0); const size = Math.pow(2, 32 - prefix); const network = Math.floor(ip / size) * size; const toIp = (n: number) => [24,16,8,0].map((shift) => Math.floor(n / Math.pow(2, shift)) % 256).join('.'); const mask = prefix ? Math.pow(2, 32) - size : 0; lines.push('Маска ' + toIp(mask), 'Сеть ' + toIp(network) + '/' + prefix, 'Широковещательный адрес ' + toIp(network + size - 1), 'Адресов в подсети ' + fmt(size, 0), 'Обычно доступно хостам ' + fmt(Math.max(0, size - 2), 0)); } }
  else if (slug === 'brick') { const area = num('length') * num('height'); const bricks = area * 51 * Math.max(1, num('thickness') / 12) * (1 + num('waste') / 100); lines.push('Площадь стены ' + fmt(area) + ' м²', 'Кирпичей с запасом ' + Math.ceil(bricks) + ' шт.', 'Объём кладки ' + fmt(area * num('thickness') / 100) + ' м³'); }
  else if (slug === 'concrete') { const vol = num('length') * num('width') * num('height') * (1 + num('waste') / 100); lines.push('Объём бетона ' + fmt(vol, 3) + ' м³', 'Цемента ориентировочно ' + fmt(vol * 300, 0) + ' кг', 'Мешков по 50 кг ' + Math.ceil(vol * 300 / 50), 'Песка ориентировочно ' + fmt(vol * 0.5, 2) + ' м³', 'Щебня ориентировочно ' + fmt(vol * 0.8, 2) + ' м³'); }
  else if (slug === 'laminate') { const area = num('length') * num('width'); const plankArea = num('plankL') * num('plankW'); const planks = Math.ceil(area * (1 + num('waste') / 100) / Math.max(0.001, plankArea)); lines.push('Площадь комнаты ' + fmt(area) + ' м²', 'Досок с запасом ' + planks, 'Упаковок ' + Math.ceil(planks / Math.max(1, num('pack')))); }
  else if (slug === 'paint') { const liters = num('area') * num('coats') * num('use') / 1000; lines.push('Краски нужно ' + fmt(liters) + ' л', 'Банок по 2.5 л ' + Math.ceil(liters / 2.5), 'Банок по 5 л ' + Math.ceil(liters / 5)); }
  else if (slug === 'roof') { const slope = Math.sqrt(Math.pow(num('width') / 2 + num('overhang'), 2) + Math.pow(num('height'), 2)); const area = 2 * (num('length') + num('overhang') * 2) * slope; lines.push('Длина ската ' + fmt(slope) + ' м', 'Площадь кровли ' + fmt(area) + ' м²', 'С запасом ' + fmt(area * (1 + num('waste') / 100)) + ' м²'); }
  else if (slug === 'screed') { const vol = num('area') * num('thickness') / 100; const mass = vol * 1800; lines.push('Объём стяжки ' + fmt(vol, 3) + ' м³', 'Масса сухой смеси ориентировочно ' + fmt(mass, 0) + ' кг', 'Мешков ' + Math.ceil(mass / Math.max(1, num('bag')))); }
  else if (slug === 'tile') { const tileArea = num('tileL') * num('tileW') / 10000; const tiles = Math.ceil(num('area') * (1 + num('waste') / 100) / Math.max(0.0001, tileArea)); lines.push('Плиток с запасом ' + tiles, 'Упаковок ' + Math.ceil(tiles / Math.max(1, num('pack'))), 'Площадь одной плитки ' + fmt(tileArea, 3) + ' м²'); }
  else if (slug === 'wallpaper') { const strips = Math.ceil(num('perimeter') / Math.max(0.01, num('rollW'))); const stripLen = num('height') + num('rapport'); const perRoll = Math.max(1, Math.floor(num('rollL') / Math.max(0.1, stripLen))); lines.push('Полос нужно ' + strips, 'Полос из рулона ' + perRoll, 'Рулонов ' + Math.ceil(strips / perRoll)); }
  else if (slug === 'sleep') { const [hh, mm] = (vals.wake || '07:00').split(':').map(Number); const wake = new Date(); wake.setHours(hh || 7, mm || 0, 0, 0); lines.push('Чтобы проснуться в ' + vals.wake + ', ложитесь в одно из времён'); [6,5,4,3].forEach((cycles) => { const bed = new Date(wake.getTime() - (cycles * 90 + num('fall')) * 60000); lines.push(cycles + ' циклов сна — ' + bed.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })); }); }
  else if (slug === 'sum-in-words') { const amount = num('amount'); const vat = amount * num('rate') / (100 + num('rate')); lines.push(sumInWords(amount), 'В том числе НДС ' + fmt(vat) + ' ₽', 'НДС прописью ' + sumInWords(vat)); }
  return <div className='wb'><div className='wb-grid2'>{fields.map(([id, label, _def, type]) => <Field key={id} label={label}><input type={type || 'number'} step='any' value={vals[id] || ''} onChange={(e) => setVals({ ...vals, [id]: e.target.value })} /></Field>)}{slug === 'fraction-calculator' && <Field label='Действие'><select value={op} onChange={(e) => setOp(e.target.value)}><option value='+'>Сложение</option><option value='-'>Вычитание</option><option value='*'>Умножение</option><option value='/'>Деление</option></select></Field>}</div><Result value={lines.join('\n')} /></div>;
}

function PasswordTool({ path }: Props) {
  const preset = path.includes('8-symbols') ? 8 : path.includes('10-symbols') ? 10 : path.includes('12-symbols') ? 12 : path.includes('16-symbols') ? 16 : 16;
  const [length, setLength] = useState(preset);
  const [lower, setLower] = useState(!path.endsWith('/digits'));
  const [upper, setUpper] = useState(!path.endsWith('/digits') && !path.endsWith('/latin-letters'));
  const [digits, setDigits] = useState(!path.endsWith('/latin-letters'));
  const [symbols, setSymbols] = useState(path.includes('for-') || path === '/password-generator');
  const [unique, setUnique] = useState(path.endsWith('without-repeats'));
  const [items, setItems] = useState<string[]>([]);
  const generate = () => {
    let alphabet = '';
    if (lower) alphabet += 'abcdefghjkmnpqrstuvwxyz';
    if (upper) alphabet += 'ABCDEFGHJKMNPQRSTUVWXYZ';
    if (digits) alphabet += '23456789';
    if (symbols) alphabet += '!@#$%^&*_-+=';
    if (!alphabet) alphabet = 'abcdefghjkmnpqrstuvwxyz';
    const make = () => { const chars = alphabet.split(''); let out = ''; const random = new Uint32Array(length); crypto.getRandomValues(random); for (let i = 0; i < length; i++) { const idx = random[i] % chars.length; out += chars[idx]; if (unique) chars.splice(idx, 1); if (!chars.length) break; } return out; };
    setItems(Array.from({ length: 10 }, make));
  };
  useEffect(() => {
    const timer = setTimeout(generate, 0);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className='wb'><div className='wb-grid2'><Field label={'Длина ' + length}><input type='range' min='4' max='64' value={length} onChange={(e) => setLength(Number(e.target.value))} /></Field><div className='check-list'>{([['Строчные буквы', lower, setLower],['Заглавные буквы', upper, setUpper],['Цифры', digits, setDigits],['Символы', symbols, setSymbols],['Без повторов', unique, setUnique]] as [string, boolean, (v: boolean) => void][]).map(([label, value, setter]) => <label key={label}><input type='checkbox' checked={value} onChange={(e) => setter(e.target.checked)} /> {label}</label>)}</div></div><button type='button' className='btn' onClick={generate}>Сгенерировать ещё</button><div className='list'>{items.map((item) => <div key={item} className='list-row'><code>{item}</code><button type='button' className='btn secondary' onClick={() => copyText(item)}>Копировать</button></div>)}</div></div>;
}

function UuidTool() {
  const [count, setCount] = useState(10); const [upper, setUpper] = useState(false); const [items, setItems] = useState<string[]>([]);
  const generate = () => setItems(Array.from({ length: Math.max(1, Math.min(1000, count)) }, () => { const id = crypto.randomUUID(); return upper ? id.toUpperCase() : id; }));
  useEffect(() => {
    const timer = setTimeout(generate, 0);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className='wb'><div className='wb-grid2'><Field label='Количество'><input type='number' min='1' max='1000' value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field><label className='check-line'><input type='checkbox' checked={upper} onChange={(e) => setUpper(e.target.checked)} /> Заглавными буквами</label></div><div className='button-row'><button type='button' className='btn' onClick={generate}>Сгенерировать</button><button type='button' className='btn secondary' onClick={() => copyText(items.join('\n'))}>Копировать все</button><button type='button' className='btn secondary' onClick={() => download('uuid.txt', items.join('\n'))}>Скачать TXT</button></div><Result value={items.join('\n')} name='uuid.txt' /></div>;
}

function UtmTool() {
  const [vals, setVals] = useState({ url: 'https://example.ru/page', source: 'yandex', medium: 'cpc', campaign: 'spring_sale', term: '', content: '' });
  const result = useMemo(() => { try { const url = new URL(vals.url); const pairs: [string, string][] = [['utm_source', vals.source],['utm_medium', vals.medium],['utm_campaign', vals.campaign],['utm_term', vals.term],['utm_content', vals.content]]; pairs.forEach(([k, v]) => { if (v.trim()) url.searchParams.set(k, v.trim()); }); return url.toString(); } catch { return 'Введите корректный адрес страницы'; } }, [vals]);
  const fields: [keyof typeof vals, string][] = [['url','Адрес страницы'],['source','utm_source'],['medium','utm_medium'],['campaign','utm_campaign'],['term','utm_term'],['content','utm_content']];
  return <div className='wb'><div className='wb-grid2'>{fields.map(([id, label]) => <Field key={id} label={label}><input value={vals[id]} onChange={(e) => setVals({ ...vals, [id]: e.target.value })} /></Field>)}</div><Result value={result} name='utm-link.txt' /></div>;
}

function QrTool({ path }: Props) {
  const [text, setText] = useState(path.endsWith('/link') ? 'https://example.ru' : 'Текст для QR-кода');
  const [ssid, setSsid] = useState('MyWiFi'); const [password, setPassword] = useState(''); const [security, setSecurity] = useState('WPA');
  const [name, setName] = useState('Иван Иванов'); const [phone, setPhone] = useState('+7 900 000-00-00'); const [email, setEmail] = useState(''); const [org, setOrg] = useState('');
  const [payName, setPayName] = useState('ООО Пример'); const [account, setAccount] = useState(''); const [bank, setBank] = useState(''); const [bic, setBic] = useState(''); const [amount, setAmount] = useState('1000'); const [purpose, setPurpose] = useState('Оплата услуг');
  const [size, setSize] = useState(512); const [dark, setDark] = useState('#111827'); const [light, setLight] = useState('#ffffff');
  const [image, setImage] = useState(''); const [logo, setLogo] = useState(''); const [error, setError] = useState('');
  const [mode, setMode] = useState('text');
  const payload = useMemo(() => {
    if (mode === 'wifi') return 'WIFI:T:' + security + ';S:' + ssid.replace(/([\;,:])/g, '\\$1') + ';P:' + password.replace(/([\;,:])/g, '\\$1') + ';;';
    if (mode === 'vcard') return ['BEGIN:VCARD','VERSION:3.0','FN:' + name,'ORG:' + org,'TEL:' + phone,'EMAIL:' + email,'END:VCARD'].join('\n');
    if (mode === 'payment') return 'ST00012|Name=' + payName + '|PersonalAcc=' + account + '|BankName=' + bank + '|BIC=' + bic + '|Sum=' + Math.round((Number(amount) || 0) * 100) + '|Purpose=' + purpose;
    return text;
  }, [mode, text, ssid, password, security, name, phone, email, org, payName, account, bank, bic, amount, purpose]);
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(payload || ' ', { width: size, margin: 2, color: { dark, light }, errorCorrectionLevel: 'H' }).then(async (url) => {
      if (cancelled) return;
      if (!logo) { setImage(url); setError(''); return; }
      const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      const qr = new Image(); const mark = new Image();
      await Promise.all([new Promise((resolve) => { qr.onload = resolve; qr.src = url; }), new Promise((resolve) => { mark.onload = resolve; mark.src = logo; })]);
      ctx.drawImage(qr, 0, 0, size, size);
      const box = size * 0.22; ctx.fillStyle = light; ctx.fillRect((size - box) / 2 - 8, (size - box) / 2 - 8, box + 16, box + 16);
      ctx.drawImage(mark, (size - box) / 2, (size - box) / 2, box, box);
      if (!cancelled) { setImage(canvas.toDataURL('image/png')); setError(''); }
    }).catch(() => { if (!cancelled) setError('Не удалось создать QR-код. Сократите текст или проверьте поля.'); });
    return () => { cancelled = true; };
  }, [payload, size, dark, light, logo]);
  const downloadSvg = async () => { const svg = await QRCode.toString(payload || ' ', { type: 'svg', width: size, margin: 2, color: { dark, light }, errorCorrectionLevel: 'H' }); download('qr-code.svg', svg, 'image/svg+xml'); };
  return <div className='wb'><div className='wb-grid2'><div className='stack'><Field label='Тип QR-кода'><select value={mode} onChange={(e) => setMode(e.target.value)}><option value='text'>Текст или ссылка</option><option value='wifi'>Wi-Fi</option><option value='vcard'>Контакт</option><option value='payment'>Платёж</option><option value='yandex-reviews'>Отзывы Яндекса</option></select></Field>
    {mode === 'wifi' ? <><Field label='Имя сети'><input value={ssid} onChange={(e) => setSsid(e.target.value)} /></Field><Field label='Пароль'><input value={password} onChange={(e) => setPassword(e.target.value)} /></Field><Field label='Защита'><select value={security} onChange={(e) => setSecurity(e.target.value)}><option>WPA</option><option>WEP</option><option value='nopass'>Без пароля</option></select></Field></> :
    mode === 'vcard' ? <><Field label='Имя'><input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label='Телефон'><input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field><Field label='Почта'><input value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Field label='Организация'><input value={org} onChange={(e) => setOrg(e.target.value)} /></Field></> :
    mode === 'payment' ? <><Field label='Получатель'><input value={payName} onChange={(e) => setPayName(e.target.value)} /></Field><Field label='Расчётный счёт'><input value={account} onChange={(e) => setAccount(e.target.value)} /></Field><Field label='Банк'><input value={bank} onChange={(e) => setBank(e.target.value)} /></Field><Field label='БИК'><input value={bic} onChange={(e) => setBic(e.target.value)} /></Field><Field label='Сумма в рублях'><input type='number' value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label='Назначение'><input value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field></> :
    <Field label={mode === 'yandex-reviews' ? 'Ссылка на карточку организации' : 'Текст или ссылка'}><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></Field>}
    <div className='wb-grid2'><Field label='Размер PNG'><select value={size} onChange={(e) => setSize(Number(e.target.value))}><option value='256'>256 px</option><option value='512'>512 px</option><option value='1024'>1024 px</option></select></Field><Field label='Логотип в центре'><input type='file' accept='image/*' onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setLogo(String(reader.result)); reader.readAsDataURL(file); }} /></Field><Field label='Цвет кода'><input type='color' value={dark} onChange={(e) => setDark(e.target.value)} /></Field><Field label='Цвет фона'><input type='color' value={light} onChange={(e) => setLight(e.target.value)} /></Field></div>
  </div><div className='preview-box'>{image && <img src={image} alt='Сгенерированный QR-код' />} {error && <p className='error-text'>{error}</p>}<div className='button-row'><a className='btn' href={image} download='qr-code.png'>Скачать PNG</a><button type='button' className='btn secondary' onClick={downloadSvg}>Скачать SVG</button></div><small>Содержимое кода</small><code className='break'>{payload}</code></div></div></div>;
}

const barcodeCountries: [string, string][] = [['460-469','Россия'],['481','Беларусь'],['482','Украина'],['487','Казахстан'],['400-440','Германия'],['300-379','Франция'],['690-699','Китай'],['450-459','Япония'],['490-499','Япония'],['880','Южная Корея'],['890','Индия'],['869','Турция'],['500-509','Великобритания'],['800-839','Италия'],['840-849','Испания'],['000-139','США и Канада'],['750','Мексика'],['789-790','Бразилия'],['930-939','Австралия']];
function eanValid(code: string) {
  if (!/^\d+$/.test(code) || ![8,12,13].includes(code.length)) return false;
  const digits = code.split('').map(Number); const check = digits.pop() || 0;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}
function BarcodeTool({ path }: Props) {
  const [value, setValue] = useState(path.includes('generator') ? '4601234567893' : '4601234567893');
  const [format, setFormat] = useState('EAN13');
  const [error, setError] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = svgRef.current;
    if (!path.includes('generator') || !svg) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try { JsBarcode(svg, value || '0', { format, displayValue: true, width: 2, height: 110, margin: 16 }); setError(''); }
      catch { setError('Значение не подходит для выбранного формата.'); }
    });
    return () => { cancelled = true; };
  }, [path, value, format]);
  if (path.includes('country')) return <div className='wb'><div className='table-wrap'><table><thead><tr><th>Префикс</th><th>Страна регистрации</th></tr></thead><tbody>{barcodeCountries.map(([prefix, country]) => <tr key={prefix}><td>{prefix}</td><td>{country}</td></tr>)}</tbody></table></div><p>Префикс показывает страну регистрации компании в системе GS1. Место производства товара может отличаться.</p></div>;
  if (path.includes('check')) {
    const clean = value.replace(/\D/g, ''); const prefix = clean.slice(0, 3);
    const country = barcodeCountries.find(([range]) => { if (range.includes('-')) { const [a, b] = range.split('-').map(Number); return Number(prefix) >= a && Number(prefix) <= b; } return prefix === range; });
    return <div className='wb'><Field label='Штрих-код'><input value={value} onChange={(e) => setValue(e.target.value)} /></Field><Result value={'Цифр ' + clean.length + '\nКонтрольная цифра ' + (eanValid(clean) ? 'верная' : 'неверная или формат не EAN/UPC') + '\nПрефикс ' + prefix + '\nСтрана регистрации ' + (country ? country[1] : 'не определена по краткой таблице')} /></div>;
  }
  const downloadPng = () => { if (!svgRef.current) return; const svg = new XMLSerializer().serializeToString(svgRef.current); const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); const img = new Image(); img.onload = () => { const canvas = document.createElement('canvas'); canvas.width = img.width * 2; canvas.height = img.height * 2; const ctx = canvas.getContext('2d'); if (!ctx) return; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); canvas.toBlob((blob) => { if (blob) download('barcode.png', blob); }); URL.revokeObjectURL(url); }; img.src = url; };
  return <div className='wb'><div className='wb-grid2'><Field label='Значение'><input value={value} onChange={(e) => setValue(e.target.value)} /></Field><Field label='Формат'><select value={format} onChange={(e) => { setFormat(e.target.value); setValue(e.target.value === 'EAN13' ? '4601234567893' : e.target.value === 'EAN8' ? '96385074' : 'ABC-12345'); }}><option value='EAN13'>EAN-13</option><option value='EAN8'>EAN-8</option><option value='CODE128'>Code 128</option><option value='CODE39'>Code 39</option><option value='UPC'>UPC-A</option></select></Field></div><div className='preview-box'><svg ref={svgRef} />{error && <p className='error-text'>{error}</p>}<div className='button-row'><button type='button' className='btn' onClick={downloadPng}>Скачать PNG</button><button type='button' className='btn secondary' onClick={() => { if (svgRef.current) download('barcode.svg', new XMLSerializer().serializeToString(svgRef.current), 'image/svg+xml'); }}>Скачать SVG</button></div></div></div>;
}

function ScannerTool({ path }: Props) {
  const [result, setResult] = useState(''); const [error, setError] = useState(''); const [camera, setCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null); const streamRef = useRef<MediaStream | null>(null); const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const decodeCanvas = async (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d'); if (!ctx) return false;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const qr = jsQR(data.data, data.width, data.height);
    if (qr) { setResult(qr.data); setError(''); return true; }
    const Detector = (window as unknown as { BarcodeDetector?: new () => { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (Detector) { try { const found = await new Detector().detect(canvas); if (found[0]) { setResult(found[0].rawValue); setError(''); return true; } } catch { /* ignore */ } }
    return false;
  };
  const onFile = (file?: File) => { if (!file) return; const img = new Image(); img.onload = async () => { const canvas = document.createElement('canvas'); const scale = Math.min(1, 1600 / Math.max(img.width, img.height)); canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale); canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height); if (!await decodeCanvas(canvas)) setError('Код на изображении не найден. Попробуйте более чёткое фото без бликов.'); URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(file); };
  const stopCamera = () => { if (timerRef.current) clearInterval(timerRef.current); streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamera(false); };
  const startCamera = async () => {
    try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); streamRef.current = stream; setCamera(true); setError(''); setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); } }, 50); timerRef.current = setInterval(async () => { const video = videoRef.current; if (!video || !video.videoWidth) return; const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext('2d')?.drawImage(video, 0, 0); if (await decodeCanvas(canvas)) stopCamera(); }, 500); }
    catch { setError('Камера недоступна или доступ к ней запрещён.'); }
  };
  useEffect(() => stopCamera, []);
  return <div className='wb'><div className='button-row'><label className='btn'>Выбрать фото<input hidden type='file' accept='image/*' onChange={(e) => onFile(e.target.files?.[0])} /></label>{camera ? <button type='button' className='btn secondary' onClick={stopCamera}>Остановить камеру</button> : <button type='button' className='btn secondary' onClick={startCamera}>Сканировать камерой</button>}</div>{camera && <video ref={videoRef} className='camera' playsInline muted />}{error && <p className='error-text'>{error}</p>}<Result value={result} name={path.includes('qr') ? 'qr-result.txt' : 'barcode-result.txt'} /></div>;
}

function RandomTool({ path }: Props) {
  const [min, setMin] = useState(1); const [max, setMax] = useState(100); const [count, setCount] = useState(1); const [unique, setUnique] = useState(false);
  const [names, setNames] = useState('Анна\nБорис\nВера\nГригорий'); const [winner, setWinner] = useState(''); const [history, setHistory] = useState<string[]>([]);
  const [diceCount, setDiceCount] = useState(2); const [sides, setSides] = useState(6); const [dice, setDice] = useState<number[]>([]);
  const [rotation, setRotation] = useState(0); const canvasRef = useRef<HTMLCanvasElement>(null);
  const [lots, setLots] = useState('Лот 1\nЛот 2\nЛот 3'); const [bid, setBid] = useState(100); const [leader, setLeader] = useState(''); const [seconds, setSeconds] = useState(30); const [auctionOn, setAuctionOn] = useState(false);
  const options = useMemo(() => names.split('\n').map((x) => x.trim()).filter(Boolean), [names]);
  useEffect(() => {
    if (!path.includes('wheel') || !canvasRef.current) return;
    const canvas = canvasRef.current; const ctx = canvas.getContext('2d'); if (!ctx) return;
    const colors = ['#ea5555','#403b87','#136660','#793466','#285785','#835218','#a82943','#2f855a'];
    const list = options.length ? options : ['Вариант']; const cx = canvas.width / 2; const cy = canvas.height / 2; const radius = Math.min(cx, cy) - 8;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    list.forEach((label, i) => { const start = rotation + (i / list.length) * Math.PI * 2; const end = rotation + ((i + 1) / list.length) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, radius, start, end); ctx.closePath(); ctx.fillStyle = colors[i % colors.length]; ctx.fill(); ctx.save(); ctx.translate(cx, cy); ctx.rotate((start + end) / 2); ctx.fillStyle = '#fff'; ctx.font = 'bold 17px Arial'; ctx.textAlign = 'right'; ctx.fillText(label.slice(0, 18), radius - 16, 6); ctx.restore(); });
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }, [path, options, rotation]);
  useEffect(() => { if (!auctionOn) return; const timer = setTimeout(() => { if (seconds <= 1) { setSeconds(0); setAuctionOn(false); beep(660, 0.9); } else setSeconds(seconds - 1); }, 1000); return () => clearTimeout(timer); }, [auctionOn, seconds]);
  const pick = () => { if (!options.length) return; const value = options[Math.floor(Math.random() * options.length)]; setWinner(value); setHistory([value, ...history].slice(0, 20)); };
  if (path.includes('random-number')) {
    const generate = () => { const lo = Math.ceil(Math.min(min, max)); const hi = Math.floor(Math.max(min, max)); const pool = Array.from({ length: hi - lo + 1 }, (_v, i) => lo + i); const result: number[] = []; for (let i = 0; i < count; i++) { if (unique && !pool.length) break; const idx = Math.floor(Math.random() * pool.length); result.push(unique ? pool.splice(idx, 1)[0] : lo + Math.floor(Math.random() * (hi - lo + 1))); } setHistory(result.map(String)); setWinner(result.join(', ')); };
    return <div className='wb'><div className='wb-grid2'><Field label='Минимум'><input type='number' value={min} onChange={(e) => setMin(Number(e.target.value))} /></Field><Field label='Максимум'><input type='number' value={max} onChange={(e) => setMax(Number(e.target.value))} /></Field><Field label='Количество'><input type='number' min='1' max='1000' value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field><label className='check-line'><input type='checkbox' checked={unique} onChange={(e) => setUnique(e.target.checked)} /> Без повторов</label></div><button type='button' className='btn' onClick={generate}>Сгенерировать</button>{winner && <div className='big-result'>{winner}</div>}</div>;
  }
  if (path.includes('dice')) return <div className='wb'><div className='wb-grid2'><Field label='Кубиков'><input type='number' min='1' max='20' value={diceCount} onChange={(e) => setDiceCount(Number(e.target.value))} /></Field><Field label='Граней'><select value={sides} onChange={(e) => setSides(Number(e.target.value))}>{[4,6,8,10,12,20,100].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field></div><button type='button' className='btn' onClick={() => { const rolled = Array.from({ length: diceCount }, () => 1 + Math.floor(Math.random() * sides)); setDice(rolled); setHistory([rolled.join(' + ') + ' = ' + rolled.reduce((a, b) => a + b, 0), ...history]); }}>Бросить</button>{!!dice.length && <><div className='dice-row'>{dice.map((d, i) => <span key={i} className='die'>{d}</span>)}</div><div className='big-result'>Сумма {dice.reduce((a, b) => a + b, 0)}</div></>}{!!history.length && <Result value={history.join('\n')} />}</div>;
  if (path.includes('auction')) {
    const lotList = lots.split('\n').map((x) => x.trim()).filter(Boolean);
    return <div className='wb'><div className='wb-grid2'><Field label='Лоты по одному в строке'><textarea rows={5} value={lots} onChange={(e) => setLots(e.target.value)} /></Field><div className='stack'><Field label='Текущий лот'><select value={winner} onChange={(e) => setWinner(e.target.value)}><option value=''>Выберите лот</option>{lotList.map((lot) => <option key={lot} value={lot}>{lot}</option>)}</select></Field><Field label='Имя участника'><input value={leader} onChange={(e) => setLeader(e.target.value)} /></Field><Field label='Ставка'><input type='number' value={bid} onChange={(e) => setBid(Number(e.target.value))} /></Field></div></div><div className='big-result'>{seconds} с</div><div className='button-row'><button type='button' className='btn' onClick={() => { setSeconds(30); setAuctionOn(true); setHistory([winner + ' — ставка ' + bid + ' от ' + (leader || 'участника'), ...history]); }}>Сделать ставку и сбросить таймер</button><button type='button' className='btn secondary' onClick={() => setAuctionOn(false)}>Пауза</button></div>{!!history.length && <Result value={history.join('\n')} />}</div>;
  }
  const spin = () => { if (!options.length) return; const extra = Math.PI * 2 * (5 + Math.random() * 3) + Math.random() * Math.PI * 2; const start = rotation; const target = start + extra; const began = performance.now(); const animate = (now: number) => { const t = Math.min(1, (now - began) / 4200); const eased = 1 - Math.pow(1 - t, 4); const current = start + (target - start) * eased; setRotation(current); if (t < 1) requestAnimationFrame(animate); else { const normalized = ((-current - Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); const idx = Math.floor(normalized / (Math.PI * 2) * options.length) % options.length; setWinner(options[idx]); setHistory([options[idx], ...history].slice(0, 20)); } }; requestAnimationFrame(animate); };
  return <div className='wb'><div className='wb-grid2'><Field label='Варианты по одному в строке'><textarea rows={9} value={names} onChange={(e) => setNames(e.target.value)} /></Field><div className='preview-box'>{path.includes('wheel') && <><div className='wheel-pointer'>▼</div><canvas ref={canvasRef} width={420} height={420} className='wheel-canvas' /></>}{winner && <div className='big-result'>{winner}</div>}<div className='button-row'><button type='button' className='btn' onClick={path.includes('wheel') ? spin : pick}>{path.includes('wheel') ? 'Крутить колесо' : 'Выбрать случайно'}</button>{winner && <button type='button' className='btn secondary' onClick={() => { setNames(options.filter((x) => x !== winner).join('\n')); setWinner(''); }}>Убрать победителя</button>}</div></div></div>{!!history.length && <Result value={'История:\n' + history.join('\n')} />}</div>;
}

function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(total / 3600); const m = Math.floor((total % 3600) / 60); const s = total % 60;
  return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
}
function TimeTool({ path }: Props) {
  const [minutes, setMinutes] = useState(5); const [left, setLeft] = useState(5 * 60000); const [running, setRunning] = useState(false); const endRef = useRef(0);
  const [elapsed, setElapsed] = useState(0); const [laps, setLaps] = useState<number[]>([]); const startRef = useRef(0); const baseRef = useRef(0);
  const [alarms, setAlarms] = useState<string[]>([]); const [alarmTime, setAlarmTime] = useState('08:00'); const [alarmLabel, setAlarmLabel] = useState(''); const [ringing, setRinging] = useState('');
  const [target, setTarget] = useState(''); const [now, setNow] = useState(0);
  useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => {
      setNow(Date.now());
      if (path === '/timer' && running) { const rest = endRef.current - Date.now(); setLeft(rest); if (rest <= 0) { setRunning(false); setLeft(0); beep(880, 1.2); } }
      if (path === '/stopwatch' && running) setElapsed(baseRef.current + Date.now() - startRef.current);
      if (path === '/alarm-clock') { const current = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); const found = alarms.find((a) => a.startsWith(current)); if (found && ringing !== found) { setRinging(found); beep(1046, 1.5); } }
    }, 200);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [path, running, alarms, ringing]);
  const preset = useMemo(() => { const d = new Date(); if (path.endsWith('new-year')) return new Date(d.getFullYear() + 1, 0, 1); if (path.endsWith('summer')) return d.getMonth() < 5 ? new Date(d.getFullYear(), 5, 1) : new Date(d.getFullYear() + 1, 5, 1); if (path.endsWith('winter')) return d.getMonth() < 11 ? new Date(d.getFullYear(), 11, 1) : new Date(d.getFullYear() + 1, 11, 1); return null; }, [path]);
  if (path === '/timer') return <div className='wb center'><div className='clock'>{formatClock(left)}</div><div className='chip-row center-row'>{[1,3,5,10,15,25,45,60].map((m) => <button key={m} type='button' className='chip' onClick={() => { setMinutes(m); setLeft(m * 60000); setRunning(false); }}>{m} мин</button>)}</div><div className='button-row center-row'><Field label='Минуты'><input type='number' min='0' step='0.1' value={minutes} onChange={(e) => { const m = Number(e.target.value); setMinutes(m); setLeft(m * 60000); }} /></Field>{running ? <button type='button' className='btn' onClick={() => setRunning(false)}>Пауза</button> : <button type='button' className='btn' onClick={() => { endRef.current = Date.now() + left; setRunning(true); }}>Старт</button>}<button type='button' className='btn secondary' onClick={() => { setRunning(false); setLeft(minutes * 60000); }}>Сброс</button></div></div>;
  if (path === '/stopwatch') { const centi = Math.floor((elapsed % 1000) / 10); return <div className='wb center'><div className='clock'>{formatClock(elapsed)}.{String(centi).padStart(2, '0')}</div><div className='button-row center-row'>{running ? <button type='button' className='btn' onClick={() => { baseRef.current = elapsed; setRunning(false); }}>Пауза</button> : <button type='button' className='btn' onClick={() => { startRef.current = Date.now(); setRunning(true); }}>Старт</button>}<button type='button' className='btn secondary' disabled={!running} onClick={() => setLaps([elapsed, ...laps])}>Круг</button><button type='button' className='btn secondary' onClick={() => { setRunning(false); setElapsed(0); baseRef.current = 0; setLaps([]); }}>Сброс</button></div>{!!laps.length && <Result value={laps.map((lap, i) => 'Круг ' + (laps.length - i) + ' — ' + formatClock(lap)).join('\n')} />}</div>; }
  if (path === '/alarm-clock') return <div className='wb'><div className='clock center'>{new Date(now).toLocaleTimeString('ru-RU')}</div>{ringing && <div className='alert-box'>Сработал будильник {ringing}<button type='button' className='btn' onClick={() => setRinging('')}>Выключить</button></div>}<div className='wb-grid2'><Field label='Время'><input type='time' value={alarmTime} onChange={(e) => setAlarmTime(e.target.value)} /></Field><Field label='Подпись'><input value={alarmLabel} onChange={(e) => setAlarmLabel(e.target.value)} /></Field></div><button type='button' className='btn' onClick={() => setAlarms([...alarms, alarmTime + (alarmLabel ? ' — ' + alarmLabel : '')].sort())}>Добавить будильник</button><div className='list'>{alarms.map((alarm) => <div key={alarm} className='list-row'><span>{alarm}</span><button type='button' className='btn secondary' onClick={() => setAlarms(alarms.filter((a) => a !== alarm))}>Удалить</button></div>)}</div><p>Вкладка должна оставаться открытой, чтобы сигнал прозвучал.</p></div>;
  const targetDate = target ? new Date(target) : preset;
  const diff = targetDate ? targetDate.getTime() - now : 0;
  const days = Math.floor(Math.abs(diff) / 86400000); const hours = Math.floor(Math.abs(diff) % 86400000 / 3600000); const mins = Math.floor(Math.abs(diff) % 3600000 / 60000); const secs = Math.floor(Math.abs(diff) % 60000 / 1000);
  return <div className='wb center'><div className='button-row center-row'><button type='button' className='btn secondary' onClick={() => setTarget((new Date().getFullYear() + 1) + '-01-01T00:00')}>Новый год</button><button type='button' className='btn secondary' onClick={() => { const d = new Date(); setTarget((d.getMonth() < 5 ? d.getFullYear() : d.getFullYear() + 1) + '-06-01T00:00'); }}>Лето</button><button type='button' className='btn secondary' onClick={() => { const d = new Date(); setTarget((d.getMonth() < 11 ? d.getFullYear() : d.getFullYear() + 1) + '-12-01T00:00'); }}>Зима</button></div><Field label='Дата и время события'><input type='datetime-local' value={target} onChange={(e) => setTarget(e.target.value)} /></Field>{targetDate ? <><div className='countdown-grid'><span><strong>{days}</strong>дней</span><span><strong>{hours}</strong>часов</span><span><strong>{mins}</strong>минут</span><span><strong>{secs}</strong>секунд</span></div><p>{diff >= 0 ? 'До события ' + targetDate.toLocaleString('ru-RU') : 'Событие уже наступило ' + targetDate.toLocaleString('ru-RU')}</p></> : <p>Выберите дату, чтобы начать обратный отсчёт.</p>}</div>;
}

function AudioTool({ path }: Props) {
  const [freq, setFreq] = useState(440); const [volume, setVolume] = useState(0.25); const [wave, setWave] = useState<OscillatorType>('sine'); const [playing, setPlaying] = useState(false);
  const [noiseType, setNoiseType] = useState('white'); const [recordUrl, setRecordUrl] = useState(''); const [recordSeconds, setRecordSeconds] = useState(0); const [level, setLevel] = useState(0);
  const [note, setNote] = useState(''); const [detected, setDetected] = useState(0);
  const ctxRef = useRef<AudioContext | null>(null); const nodesRef = useRef<{ stop: () => void } | null>(null);
  const streamRef = useRef<MediaStream | null>(null); const recorderRef = useRef<MediaRecorder | null>(null); const chunksRef = useRef<Blob[]>([]); const rafRef = useRef(0); const startedRef = useRef(0);
  const getCtx = () => { if (!ctxRef.current) ctxRef.current = new AudioContext(); return ctxRef.current; };
  const stopSound = () => { nodesRef.current?.stop(); nodesRef.current = null; setPlaying(false); };
  const playTone = (frequency = freq, pan = 0, seconds = 0) => {
    stopSound(); const ctx = getCtx(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); const panner = ctx.createStereoPanner();
    osc.type = wave; osc.frequency.value = frequency; gain.gain.value = volume; panner.pan.value = pan;
    osc.connect(gain); gain.connect(panner); panner.connect(ctx.destination); osc.start();
    nodesRef.current = { stop: () => { try { osc.stop(); } catch { /* already stopped */ } } }; setPlaying(true);
    if (seconds) setTimeout(stopSound, seconds * 1000);
  };
  const playNoise = () => {
    stopSound(); const ctx = getCtx(); const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const data = buffer.getChannelData(0); let last = 0;
    for (let i = 0; i < data.length; i++) { const white = Math.random() * 2 - 1; if (noiseType === 'pink') { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.5; } else if (noiseType === 'brown') { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.5; } else data[i] = white * 0.55; }
    const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true; const gain = ctx.createGain(); gain.gain.value = volume; const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = noiseType === 'white' ? 18000 : noiseType === 'pink' ? 6000 : 900;
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination); source.start(); nodesRef.current = { stop: () => { try { source.stop(); } catch { /* already stopped */ } } }; setPlaying(true);
  };
  const cleanSpeaker = () => { stopSound(); const ctx = getCtx(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = 'sine'; gain.gain.value = Math.min(0.5, volume + 0.15); osc.frequency.setValueAtTime(120, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 4); osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 8); osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 8); nodesRef.current = { stop: () => { try { osc.stop(); } catch { /* already stopped */ } } }; setPlaying(true); setTimeout(() => setPlaying(false), 8100); };
  const startMic = async (tuner = false) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); streamRef.current = stream;
    const ctx = getCtx(); const source = ctx.createMediaStreamSource(stream); const analyser = ctx.createAnalyser(); analyser.fftSize = 4096; source.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((acc, x) => acc + x * x, 0) / data.length); setLevel(Math.min(1, rms * 4));
      if (tuner) {
        let bestOffset = -1; let best = 0;
        for (let offset = 30; offset < 1000; offset++) { let corr = 0; for (let i = 0; i < 1200; i++) corr += data[i] * data[i + offset]; if (corr > best) { best = corr; bestOffset = offset; } }
        if (bestOffset > 0 && rms > 0.02) { const f = ctx.sampleRate / bestOffset; setDetected(f); const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']; const midi = Math.round(69 + 12 * Math.log2(f / 440)); const cents = Math.round(1200 * Math.log2(f / (440 * Math.pow(2, (midi - 69) / 12)))); setNote(names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1) + ' · отклонение ' + cents + ' центов'); }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
    return stream;
  };
  const stopMic = () => { cancelAnimationFrame(rafRef.current); streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setLevel(0); };
  const startRecord = async () => { const stream = await startMic(false); chunksRef.current = []; const recorder = new MediaRecorder(stream); recorderRef.current = recorder; recorder.ondataavailable = (e) => chunksRef.current.push(e.data); recorder.onstop = () => { const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }); setRecordUrl(URL.createObjectURL(blob)); }; startedRef.current = Date.now(); recorder.start(); setPlaying(true); };
  const stopRecord = () => { recorderRef.current?.stop(); setRecordSeconds(Math.round((Date.now() - startedRef.current) / 1000)); stopMic(); setPlaying(false); };
  useEffect(() => () => { stopSound(); stopMic(); }, []);
  if (path === '/tone-generator') return <div className='wb'><div className='wb-grid2'><Field label={'Частота ' + freq + ' Гц'}><input type='range' min='20' max='20000' step='1' value={freq} onChange={(e) => setFreq(Number(e.target.value))} /></Field><Field label='Частота числом'><input type='number' min='20' max='20000' value={freq} onChange={(e) => setFreq(Number(e.target.value))} /></Field><Field label='Форма волны'><select value={wave} onChange={(e) => setWave(e.target.value as OscillatorType)}><option value='sine'>Синусоида</option><option value='square'>Меандр</option><option value='triangle'>Треугольная</option><option value='sawtooth'>Пилообразная</option></select></Field><Field label={'Громкость ' + Math.round(volume * 100) + '%'}><input type='range' min='0' max='0.8' step='0.01' value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></Field></div><div className='chip-row'>{[50,100,440,1000,5000,10000,15000].map((f) => <button key={f} type='button' className='chip' onClick={() => setFreq(f)}>{f} Гц</button>)}</div><button type='button' className='btn' onClick={() => playing ? stopSound() : playTone()}>{playing ? 'Остановить' : 'Воспроизвести'}</button><p>Начинайте с небольшой громкости, особенно на высоких частотах.</p></div>;
  if (path === '/white-noise') return <div className='wb'><div className='chip-row'>{[['white','Белый шум'],['pink','Розовый шум'],['brown','Коричневый шум']].map(([value, label]) => <button key={value} type='button' className={noiseType === value ? 'chip active' : 'chip'} onClick={() => setNoiseType(value)}>{label}</button>)}</div><Field label={'Громкость ' + Math.round(volume * 100) + '%'}><input type='range' min='0' max='0.8' step='0.01' value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></Field><button type='button' className='btn' onClick={() => playing ? stopSound() : playNoise()}>{playing ? 'Остановить' : 'Слушать'}</button></div>;
  if (path === '/speaker-cleaner') return <div className='wb center'><p>Положите телефон динамиком вниз и включите звук на максимум. Восьмисекундная волна поможет вытолкнуть капли воды.</p><button type='button' className='btn' onClick={() => playing ? stopSound() : cleanSpeaker()}>{playing ? 'Остановить' : 'Запустить очистку'}</button></div>;
  if (path === '/headphone-test') return <div className='wb center'><div className='button-row center-row'><button type='button' className='btn' onClick={() => playTone(440, -1, 2)}>Левый канал</button><button type='button' className='btn' onClick={() => playTone(440, 0, 2)}>Оба канала</button><button type='button' className='btn' onClick={() => playTone(440, 1, 2)}>Правый канал</button><button type='button' className='btn secondary' onClick={stopSound}>Стоп</button></div><Field label={'Громкость ' + Math.round(volume * 100) + '%'}><input type='range' min='0' max='0.8' step='0.01' value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></Field></div>;
  if (path === '/guitar-tuner') return <div className='wb center'><div className='big-result'>{detected ? fmt(detected, 1) + ' Гц' : 'Сыграйте открытую струну'}</div><p>{note || 'Стандартный строй E2 A2 D3 G3 B3 E4'}</p><div className='chip-row center-row'>{[['E2',82.41],['A2',110],['D3',146.83],['G3',196],['B3',246.94],['E4',329.63]].map(([label, f]) => <button key={label} type='button' className='chip' onClick={() => playTone(Number(f), 0, 2.5)}>{label}</button>)}</div><div className='button-row center-row'><button type='button' className='btn' onClick={() => startMic(true)}>Включить микрофон</button><button type='button' className='btn secondary' onClick={stopMic}>Выключить</button></div><div className='meter'><span style={{ width: Math.round(level * 100) + '%' }} /></div></div>;
  return <div className='wb center'><div className='meter'><span style={{ width: Math.round(level * 100) + '%' }} /></div><div className='button-row center-row'>{playing ? <button type='button' className='btn' onClick={stopRecord}>Остановить запись</button> : <button type='button' className='btn' onClick={startRecord}>{path === '/voice-recorder' ? 'Начать запись' : 'Проверить микрофон'}</button>}</div>{recordUrl && <><p>Записано около {recordSeconds} с</p><audio controls src={recordUrl} /><a className='btn secondary' href={recordUrl} download='recording.webm'>Скачать запись</a></>}</div>;
}

function DeviceTool({ path }: Props) {
  const [pressed, setPressed] = useState<string[]>([]); const [tested, setTested] = useState<string[]>([]); const [lastKey, setLastKey] = useState('');
  const [mouse, setMouse] = useState({ x: 0, y: 0, left: 0, right: 0, middle: 0, wheel: 0, double: 0 });
  const [color, setColor] = useState('#ffffff'); const [pxPerCm, setPxPerCm] = useState(37.8); const [unit, setUnit] = useState('cm');
  const [heading, setHeading] = useState(0); const [lat, setLat] = useState('55.7558'); const [lon, setLon] = useState('37.6173');
  const [ip, setIp] = useState(''); const [ipError, setIpError] = useState(''); const [gamepad, setGamepad] = useState('Подключите геймпад и нажмите любую кнопку');
  const [snapshot, setSnapshot] = useState(''); const videoRef = useRef<HTMLVideoElement>(null); const streamRef = useRef<MediaStream | null>(null); const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (path !== '/keyboard-test') return;
    const down = (e: KeyboardEvent) => { e.preventDefault(); setLastKey(e.code + ' · ' + e.key); setPressed((old) => old.includes(e.code) ? old : [...old, e.code]); setTested((old) => old.includes(e.code) ? old : [...old, e.code]); };
    const up = (e: KeyboardEvent) => setPressed((old) => old.filter((x) => x !== e.code));
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [path]);
  useEffect(() => {
    if (path !== '/my-ip') return;
    fetch('https://api.ipify.org?format=json').then((r) => r.json()).then((data: { ip: string }) => setIp(data.ip)).catch(() => setIpError('Не удалось определить внешний IP. Проверьте соединение.'));
  }, [path]);
  useEffect(() => {
    if (path !== '/gamepad-test') return;
    let raf = 0;
    const tick = () => { const pad = navigator.getGamepads?.().find(Boolean); if (pad) setGamepad(pad.id + '\nКнопок ' + pad.buttons.length + ' · нажато ' + pad.buttons.map((b, i) => b.pressed ? i : -1).filter((i) => i >= 0).join(', ') + '\nОси ' + pad.axes.map((a) => a.toFixed(2)).join(', ')); raf = requestAnimationFrame(tick); };
    tick(); return () => cancelAnimationFrame(raf);
  }, [path]);
  useEffect(() => {
    if (!path.startsWith('/compass')) return;
    const handler = (e: DeviceOrientationEvent) => { const anyEvent = e as DeviceOrientationEvent & { webkitCompassHeading?: number }; if (typeof anyEvent.webkitCompassHeading === 'number') setHeading(anyEvent.webkitCompassHeading); else if (e.alpha !== null) setHeading((360 - e.alpha) % 360); };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [path]);
  const fullscreen = () => { boxRef.current?.requestFullscreen?.().catch(() => undefined); };
  if (path === '/keyboard-test') { const rows = ['1234567890-=','QWERTYUIOP[]','ASDFGHJKL;','ZXCVBNM,.']; return <div className='wb'><p>Нажимайте клавиши. Проверено {tested.length}. Последняя {lastKey || 'ещё не нажата'}.</p>{rows.map((row) => <div key={row} className='key-row'>{row.split('').map((key) => { const code = /[A-Z]/.test(key) ? 'Key' + key : /[0-9]/.test(key) ? 'Digit' + key : ''; return <span key={key} className={'key' + (pressed.includes(code) ? ' pressed' : tested.includes(code) ? ' tested' : '')}>{key}</span>; })}</div>)}<div className='key-row'><span className={'key wide' + (pressed.includes('Space') ? ' pressed' : tested.includes('Space') ? ' tested' : '')}>Space</span><span className={'key' + (pressed.includes('Enter') ? ' pressed' : tested.includes('Enter') ? ' tested' : '')}>Enter</span><span className={'key' + (pressed.includes('ShiftLeft') ? ' pressed' : tested.includes('ShiftLeft') ? ' tested' : '')}>Shift</span></div><button type='button' className='btn secondary' onClick={() => { setTested([]); setLastKey(''); }}>Сбросить</button></div>; }
  if (path === '/mouse-test') return <div className='wb'><div className='mouse-area' onMouseMove={(e) => { const rect = e.currentTarget.getBoundingClientRect(); setMouse({ ...mouse, x: Math.round(e.clientX - rect.left), y: Math.round(e.clientY - rect.top) }); }} onMouseDown={(e) => setMouse({ ...mouse, left: mouse.left + (e.button === 0 ? 1 : 0), middle: mouse.middle + (e.button === 1 ? 1 : 0), right: mouse.right + (e.button === 2 ? 1 : 0) })} onWheel={() => setMouse({ ...mouse, wheel: mouse.wheel + 1 })} onDoubleClick={() => setMouse({ ...mouse, double: mouse.double + 1 })} onContextMenu={(e) => e.preventDefault()}>Двигайте мышь и нажимайте кнопки здесь</div><Result value={'Координаты ' + mouse.x + ', ' + mouse.y + '\nЛевая кнопка ' + mouse.left + '\nПравая кнопка ' + mouse.right + '\nСредняя кнопка ' + mouse.middle + '\nКолесо ' + mouse.wheel + '\nДвойные щелчки ' + mouse.double} /></div>;
  if (path === '/gamepad-test') return <div className='wb'><Result value={gamepad} /></div>;
  if (path === '/dead-pixel-test' || path === '/white-screen') { const colors = path === '/white-screen' ? ['#ffffff','#fff7e6','#f8fafc','#000000'] : ['#ffffff','#000000','#ff0000','#00ff00','#0000ff','#ffff00','#00ffff','#ff00ff','#808080']; return <div className='wb'><div ref={boxRef} className='screen-test' style={{ background: color }} onClick={fullscreen}><span>Нажмите, чтобы открыть на весь экран. Повторное нажатие в полноэкранном режиме не требуется.</span></div><div className='color-row'>{colors.map((c) => <button key={c} type='button' aria-label={'Цвет ' + c} className='swatch' style={{ background: c }} onClick={() => setColor(c)} />)}</div><div className='button-row'><button type='button' className='btn' onClick={fullscreen}>На весь экран</button><Field label='Свой цвет'><input type='color' value={color} onChange={(e) => setColor(e.target.value)} /></Field></div></div>; }
  if (path === '/screen-ruler') { const length = unit === 'cm' ? 15 : 6; const ticks = Array.from({ length: length * 10 + 1 }, (_v, i) => i); return <div className='wb'><div className='wb-grid2'><Field label={'Калибровка ' + pxPerCm.toFixed(1) + ' px в сантиметре'}><input type='range' min='20' max='80' step='0.1' value={pxPerCm} onChange={(e) => setPxPerCm(Number(e.target.value))} /></Field><Field label='Единицы'><select value={unit} onChange={(e) => setUnit(e.target.value)}><option value='cm'>Сантиметры</option><option value='in'>Дюймы</option></select></Field></div><p>Приложите банковскую карту шириной 85.6 мм к шкале и настройте калибровку так, чтобы карта заняла 8.56 см.</p><div className='ruler' style={{ width: (unit === 'cm' ? length : length * 2.54) * pxPerCm }}>{ticks.map((tick) => <span key={tick} className={tick % 10 === 0 ? 'tick major' : tick % 5 === 0 ? 'tick mid' : 'tick'} style={{ left: (unit === 'cm' ? tick / 10 : tick / 10 * 2.54) * pxPerCm }}>{tick % 10 === 0 ? tick / 10 : ''}</span>)}</div></div>; }
  if (path.startsWith('/compass')) {
    const dirs = ['Север','Северо-восток','Восток','Юго-восток','Юг','Юго-запад','Запад','Северо-запад'];
    const dir = dirs[Math.round(heading / 45) % 8];
    const phi = Number(lat) * Math.PI / 180; const lambda = Number(lon) * Math.PI / 180; const phiK = 21.4225 * Math.PI / 180; const lambdaK = 39.8262 * Math.PI / 180;
    const qibla = (Math.atan2(Math.sin(lambdaK - lambda), Math.cos(phi) * Math.tan(phiK) - Math.sin(phi) * Math.cos(lambdaK - lambda)) * 180 / Math.PI + 360) % 360;
    const request = async () => { const ctor = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }; if (ctor.requestPermission) await ctor.requestPermission(); };
    return <div className='wb center'><div className='compass'><div className='compass-needle' style={{ transform: 'rotate(' + (-heading) + 'deg)' }}>↑<span>С</span></div>{true && <div className='qibla-mark' style={{ transform: 'rotate(' + (qibla - heading) + 'deg)' }}>◆</div>}</div><div className='big-result'>{Math.round(heading)}° · {dir}</div>{true && <p>Направление киблы {Math.round(qibla)}° от севера. Повернитесь, пока ромб не окажется сверху.</p>}<Field label='Ручная настройка азимута'><input type='range' min='0' max='359' value={heading} onChange={(e) => setHeading(Number(e.target.value))} /></Field>{true && <div className='wb-grid2'><Field label='Широта'><input value={lat} onChange={(e) => setLat(e.target.value)} /></Field><Field label='Долгота'><input value={lon} onChange={(e) => setLon(e.target.value)} /></Field></div>}<div className='button-row center-row'><button type='button' className='btn' onClick={request}>Включить датчик компаса</button>{true && <button type='button' className='btn secondary' onClick={() => navigator.geolocation?.getCurrentPosition((pos) => { setLat(String(pos.coords.latitude)); setLon(String(pos.coords.longitude)); })}>Определить координаты</button>}</div></div>;
  }
  if (path === '/my-ip') { const browserInfo = typeof window === 'undefined' ? 'Данные браузера появятся после загрузки страницы' : ['Язык браузера ' + navigator.language, 'Часовой пояс ' + Intl.DateTimeFormat().resolvedOptions().timeZone, 'Экран ' + window.screen.width + '×' + window.screen.height, 'Платформа ' + navigator.platform].join('\n'); return <div className='wb center'><div className='big-result'>{ip || 'Определяем адрес'}</div>{ipError && <p className='error-text'>{ipError}</p>}{ip && <button type='button' className='btn' onClick={() => copyText(ip)}>Копировать IP</button>}<Result value={browserInfo} /></div>; }
  if (path === '/webcam-test') {
    const start = async () => { const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); streamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); } };
    const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
    const snap = () => { const video = videoRef.current; if (!video) return; const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext('2d')?.drawImage(video, 0, 0); setSnapshot(canvas.toDataURL('image/png')); };
    return <div className='wb center'><video ref={videoRef} className='camera' playsInline muted /><div className='button-row center-row'><button type='button' className='btn' onClick={start}>Включить камеру</button><button type='button' className='btn secondary' onClick={snap}>Сделать снимок</button><button type='button' className='btn secondary' onClick={stop}>Выключить</button></div>{snapshot && <><img src={snapshot} alt='Снимок с веб-камеры' className='snapshot' /><a className='btn secondary' href={snapshot} download='webcam.png'>Скачать снимок</a></>}</div>;
  }
  return <div className='wb'><p>Проверка устройства подключается следующим этапом.</p></div>;
}

function PaperTool({ path }: Props) {
  const initial = path.split('/').pop() || 'grid';
  const [type, setType] = useState(['grid','lined','dots','millimeter','music','slanted','zebra'].includes(initial) ? initial : 'grid');
  const [spacing, setSpacing] = useState(type === 'millimeter' ? 1 : 5);
  const [color, setColor] = useState('#9db8d9'); const [landscape, setLandscape] = useState(false);
  const width = landscape ? 297 : 210; const height = landscape ? 210 : 297;
  const svg = useMemo(() => {
    const parts: string[] = [];
    const step = Math.max(1, spacing);
    const q = '"';
    const line = (x1: number, y1: number, x2: number, y2: number, w = 0.25) => '<line x1=' + q + x1 + q + ' y1=' + q + y1 + q + ' x2=' + q + x2 + q + ' y2=' + q + y2 + q + ' stroke=' + q + color + q + ' stroke-width=' + q + w + q + '/>';
    if (type === 'grid' || type === 'millimeter') {
      for (let x = step; x < width; x += step) parts.push(line(x, 0, x, height, type === 'millimeter' && x % 10 === 0 ? 0.35 : 0.18));
      for (let y = step; y < height; y += step) parts.push(line(0, y, width, y, type === 'millimeter' && y % 10 === 0 ? 0.35 : 0.18));
    } else if (type === 'lined' || type === 'zebra') {
      for (let y = step * 2; y < height; y += step * 2) parts.push(line(0, y, width, y, type === 'zebra' ? 1.1 : 0.25));
    } else if (type === 'dots') {
      for (let x = step; x < width; x += step) for (let y = step; y < height; y += step) parts.push('<circle cx=' + q + x + q + ' cy=' + q + y + q + ' r=' + q + '0.35' + q + ' fill=' + q + color + q + '/>');
    } else if (type === 'music') {
      for (let top = 15; top < height - 20; top += 28) for (let i = 0; i < 5; i++) parts.push(line(10, top + i * 3, width - 10, top + i * 3, 0.3));
    } else if (type === 'slanted') {
      for (let y = 12; y < height; y += step * 2) parts.push(line(0, y, width, y, 0.25));
      for (let x = -height; x < width; x += step * 2) parts.push(line(x, height, x + height * 0.45, 0, 0.18));
    }
    return '<svg xmlns=' + q + 'http://www.w3.org/2000/svg' + q + ' width=' + q + width + 'mm' + q + ' height=' + q + height + 'mm' + q + ' viewBox=' + q + '0 0 ' + width + ' ' + height + q + '><rect width=' + q + '100%' + q + ' height=' + q + '100%' + q + ' fill=' + q + 'white' + q + '/>' + parts.join('') + '</svg>';
  }, [type, spacing, color, width, height]);
  return <div className='wb'><div className='wb-grid2'><Field label='Тип разлиновки'><select value={type} onChange={(e) => setType(e.target.value)}><option value='grid'>Клетка</option><option value='lined'>Линейка</option><option value='dots'>Точки</option><option value='millimeter'>Миллиметровка</option><option value='music'>Нотный стан</option><option value='slanted'>Косая линейка</option><option value='zebra'>Зебра</option></select></Field><Field label={'Шаг ' + spacing + ' мм'}><input type='range' min='1' max='15' step='0.5' value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} /></Field><Field label='Цвет линий'><input type='color' value={color} onChange={(e) => setColor(e.target.value)} /></Field><label className='check-line'><input type='checkbox' checked={landscape} onChange={(e) => setLandscape(e.target.checked)} /> Альбомная ориентация</label></div><div className='paper-preview' dangerouslySetInnerHTML={{ __html: svg }} /><div className='button-row'><button type='button' className='btn' onClick={() => download('paper-a4.svg', svg, 'image/svg+xml')}>Скачать SVG для печати</button><button type='button' className='btn secondary' onClick={() => { const win = window.open('', '_blank'); if (win) { win.document.write('<title>Лист А4</title><style>@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:0}body{margin:0}svg{width:100vw;height:100vh}</style>' + svg); win.document.close(); win.focus(); win.print(); } }}>Распечатать</button></div></div>;
}

const typingTexts = ['Быстрая коричневая лиса прыгает через ленивую собаку и бежит к реке.', 'Регулярная практика по десять минут в день заметно улучшает скорость и точность печати.', 'Хороший инструмент экономит время и помогает сосредоточиться на главной задаче.', 'В тихой гавани лодки покачивались на воде, а над городом медленно поднималось солнце.'];
function TypingTool({ path }: Props) {
  const [index, setIndex] = useState(0); const [typed, setTyped] = useState(''); const [started, setStarted] = useState(0); const [finished, setFinished] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!started || finished) return;
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [started, finished]);
  const text = typingTexts[index % typingTexts.length];
  const correct = Array.from(typed).filter((c, i) => c === text[i]).length;
  const seconds = started ? ((finished || now || started) - started) / 1000 : 0;
  const wpm = seconds > 2 ? Math.round((correct / 5) / (seconds / 60)) : 0;
  const accuracy = typed.length ? Math.round(correct / typed.length * 100) : 100;
  return <div className='wb'><p className='typing-text'>{Array.from(text).map((c, i) => <span key={i} className={i < typed.length ? (typed[i] === c ? 'char-ok' : 'char-bad') : i === typed.length ? 'char-current' : ''}>{c}</span>)}</p><Field label='Печатайте текст выше'><textarea rows={4} value={typed} onChange={(e) => { const value = e.target.value.slice(0, text.length); if (!started && value) setStarted(Date.now()); setTyped(value); if (value.length === text.length) setFinished(Date.now()); }} placeholder='Начните печатать здесь' /></Field><div className='stats-grid'><span><strong>{wpm}</strong>слов в минуту</span><span><strong>{Math.round(correct / Math.max(1, seconds) * 60)}</strong>знаков в минуту</span><span><strong>{accuracy}%</strong>точность</span><span><strong>{typed.length}/{text.length}</strong>знаков</span></div><div className='button-row'><button type='button' className='btn' onClick={() => { setTyped(''); setStarted(0); setFinished(0); }}>Начать заново</button><button type='button' className='btn secondary' onClick={() => { setIndex(index + 1); setTyped(''); setStarted(0); setFinished(0); }}>Другой текст</button></div>{path.includes('trainer') && <p>Держите указательные пальцы на клавишах А и О, остальные пальцы распределите по соседним клавишам и старайтесь не смотреть на клавиатуру.</p>}</div>;
}

function BlogTool({ title }: Props) {
  const clean = title.replace(' | Легко', '');
  return <article className='wb article'><h2>{clean}</h2><p>Эта тема часто возникает при работе с файлами, изображениями, звуком и документами. Ниже собраны главные понятия и практические выводы, которые помогут выбрать подходящий формат и настройки без лишних проб.</p><h3>Что важно знать</h3><p>Результат зависит от исходных данных, назначения файла и требований сервиса, куда он будет загружен. Для экрана обычно важнее небольшой размер и совместимость. Для печати и архива важнее разрешение, цвет и сохранение деталей.</p><h3>Как действовать на практике</h3><ul><li>Сохраните копию исходного файла.</li><li>Проверьте требования к формату, размеру и разрешению.</li><li>Сделайте пробный вариант и сравните качество.</li><li>Выберите наименьший файл, который всё ещё выглядит или звучит достаточно хорошо.</li></ul><h3>Частая ошибка</h3><p>Повторное сжатие уже сжатого файла редко даёт заметную экономию и может ухудшить качество. Лучше один раз обработать исходник с подходящими параметрами.</p></article>;
}

export default function ToolWorkbench(props: Props) {
  const { path } = props;
  if (path.startsWith('/blog/')) return <BlogTool {...props} />;
  if (path.startsWith('/text/')) return <TextTool {...props} />;
  if (path.startsWith('/typing-')) return <TypingTool {...props} />;
  if (path.startsWith('/calculators/')) return <CalcTool {...props} />;
  if (path.startsWith('/password-generator')) return <PasswordTool {...props} />;
  if (path === '/uuid-generator') return <UuidTool />;
  if (path === '/utm-builder') return <UtmTool />;
  if (path.startsWith('/qr-generator')) return <QrTool {...props} />;
  if (path.startsWith('/barcode-') && path !== '/barcode-scanner') return <BarcodeTool {...props} />;
  if (path === '/qr-scanner' || path === '/barcode-scanner') return <ScannerTool {...props} />;
  if (path.startsWith('/random-') || path === '/dice-roller' || path === '/auction') return <RandomTool {...props} />;
  if (['/timer','/stopwatch','/alarm-clock'].includes(path) || path.startsWith('/countdown')) return <TimeTool {...props} />;
  if (['/tone-generator','/white-noise','/speaker-cleaner','/headphone-test','/microphone-test','/voice-recorder','/guitar-tuner'].includes(path)) return <AudioTool {...props} />;
  if (['/keyboard-test','/mouse-test','/gamepad-test','/dead-pixel-test','/white-screen','/screen-ruler','/my-ip','/webcam-test'].includes(path) || path.startsWith('/compass')) return <DeviceTool {...props} />;
  if (path.startsWith('/printable-paper')) return <PaperTool {...props} />;
  if (['/ai','/cloud-storage','/share-file','/share-photo'].includes(path)) return <ServiceWorkbench path={path} />;
  if (path.startsWith('/convert/') || path.startsWith('/compress/') || path.startsWith('/edit/') || path.startsWith('/translate/') || path === '/archive/extractor' || path === '/favicon-generator') return <FileWorkbench path={path} />;
  if (path === '/thanks') return <div className='wb center'><h2>Спасибо за поддержку</h2><p>Поделитесь сайтом с теми, кому пригодятся онлайн-инструменты, или предложите новый инструмент через форму обратной связи на главной странице.</p><button type='button' className='btn' onClick={() => copyText(window.location.origin)}>Скопировать ссылку на сайт</button></div>;
  return <div className='wb'><h2>Рабочая область</h2><p>Обработка файлов и серверные функции этого инструмента подключаются следующим этапом сборки.</p></div>;
}



