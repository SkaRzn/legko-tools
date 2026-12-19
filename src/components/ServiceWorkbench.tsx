'use client';
import { useEffect, useState } from 'react';
type Stored = { id: string; folder: string; created: number; expires: number; protected: boolean; files: { name: string; size: number; type: string }[] };
function sizeText(size: number) { return size < 1048576 ? Math.round(size / 1024) + ' КБ' : (size / 1048576).toFixed(2) + ' МБ'; }
function ownerToken() {
  let token = localStorage.getItem('legko-owner');
  if (!token) { token = crypto.randomUUID(); localStorage.setItem('legko-owner', token); }
  return token;
}
function ShareTool({ photoOnly }: { photoOnly: boolean }) {
  const [files, setFiles] = useState<File[]>([]); const [days, setDays] = useState('7'); const [password, setPassword] = useState('');
  const [link, setLink] = useState(''); const [item, setItem] = useState<Stored | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) return;
    let cancelled = false;
    fetch('/api/storage?kind=share&id=' + encodeURIComponent(id))
      .then(async (response) => ({ response, data: await response.json().catch(() => null) }))
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) { setError(data?.error || 'Не удалось открыть ссылку.'); return; }
        setItem(data as Stored); setError('');
      })
      .catch(() => { if (!cancelled) setError('Не удалось открыть ссылку.'); });
    return () => { cancelled = true; };
  }, []);
  const upload = async () => {
    if (!files.length) { setError('Выберите файлы.'); return; }
    setBusy(true); setError('');
    const form = new FormData(); form.append('kind', 'share'); form.append('expiryDays', days); form.append('password', password);
    files.forEach((file) => form.append('files', file));
    const response = await fetch('/api/storage', { method: 'POST', body: form });
    const data = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) { setError(data?.error || 'Не удалось загрузить файлы.'); return; }
    setLink(window.location.origin + window.location.pathname + '?id=' + data.id); setItem(data as Stored);
  };
  return <div className='wb'>
    <label className='dropzone'><input hidden type='file' multiple accept={photoOnly ? 'image/*' : undefined} onChange={(event) => setFiles(Array.from(event.target.files || []))} /><strong>{files.length ? 'Выбрано файлов ' + files.length : photoOnly ? 'Выберите фотографии' : 'Выберите файлы'}</strong><span>Нажмите для выбора на устройстве</span><small>До 200 МБ на файл</small></label>
    {!!files.length && <div className='list'>{files.map((file) => <div key={file.name} className='list-row'><span><strong>{file.name}</strong><small>{sizeText(file.size)}</small></span></div>)}</div>}
    <div className='wb-grid2'><label className='field'><span>Срок хранения</span><select value={days} onChange={(event) => setDays(event.target.value)}><option value='1'>1 день</option><option value='7'>7 дней</option><option value='30'>30 дней</option><option value='0'>Без срока</option></select></label><label className='field'><span>Пароль ссылки</span><input type='password' value={password} onChange={(event) => setPassword(event.target.value)} placeholder='Необязательно' /></label></div>
    <button type='button' className='btn' disabled={busy} onClick={upload}>{busy ? 'Загрузка' : 'Загрузить и получить ссылку'}</button>
    {link && <div className='result-box'><strong>Ссылка для передачи</strong><pre>{link}</pre><button type='button' className='btn secondary' onClick={() => navigator.clipboard.writeText(link)}>Копировать ссылку</button></div>}
    {error && <p className='error-text'>{error}</p>}
    {item && <div className='list'><h3>Файлы по ссылке</h3>{item.files.map((file, index) => <div key={file.name + index} className='list-row'><span><strong>{file.name}</strong><small>{sizeText(file.size)}</small></span><a className='btn secondary' href={'/api/storage?kind=share&id=' + item.id + '&download=' + index + '&password=' + encodeURIComponent(password)}>Скачать</a></div>)}</div>}
  </div>;
}
function CloudTool() {
  const [items, setItems] = useState<Stored[]>([]); const [files, setFiles] = useState<File[]>([]); const [folder, setFolder] = useState('Мои файлы');
  const [query, setQuery] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const load = async () => {
    const response = await fetch('/api/storage?kind=cloud&owner=' + encodeURIComponent(ownerToken()));
    const data = await response.json().catch(() => null);
    if (response.ok) setItems(data.items || []); else setError(data?.error || 'Не удалось загрузить хранилище.');
  };
  useEffect(() => {
    let cancelled = false;
    fetch('/api/storage?kind=cloud&owner=' + encodeURIComponent(ownerToken()))
      .then(async (response) => ({ response, data: await response.json().catch(() => null) }))
      .then(({ response, data }) => {
        if (cancelled) return;
        if (response.ok) setItems(data.items || []); else setError(data?.error || 'Не удалось загрузить хранилище.');
      })
      .catch(() => { if (!cancelled) setError('Не удалось загрузить хранилище.'); });
    return () => { cancelled = true; };
  }, []);
  const upload = async () => {
    if (!files.length) { setError('Выберите файлы.'); return; }
    setBusy(true); setError('');
    const form = new FormData(); form.append('kind', 'cloud'); form.append('owner', ownerToken()); form.append('folder', folder);
    files.forEach((file) => form.append('files', file));
    const response = await fetch('/api/storage', { method: 'POST', body: form });
    setBusy(false);
    if (!response.ok) { const data = await response.json().catch(() => null); setError(data?.error || 'Не удалось загрузить файлы.'); return; }
    setFiles([]); await load();
  };
  const remove = async (id: string) => { await fetch('/api/storage', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, owner: ownerToken() }) }); await load(); };
  const visible = items.filter((item) => !query || item.folder.toLowerCase().includes(query.toLowerCase()) || item.files.some((file) => file.name.toLowerCase().includes(query.toLowerCase())));
  const total = items.reduce((sum, item) => sum + item.files.reduce((inner, file) => inner + file.size, 0), 0);
  return <div className='wb'>
    <p>Файлы привязаны к этому браузеру. Занято {sizeText(total)}.</p>
    <div className='wb-grid2'><label className='field'><span>Папка</span><input value={folder} onChange={(event) => setFolder(event.target.value)} /></label><label className='field'><span>Поиск</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder='Имя файла или папки' /></label></div>
    <label className='dropzone'><input hidden type='file' multiple onChange={(event) => setFiles(Array.from(event.target.files || []))} /><strong>{files.length ? 'Выбрано файлов ' + files.length : 'Выберите файлы для загрузки'}</strong><span>Нажмите для выбора на устройстве</span></label>
    <button type='button' className='btn' disabled={busy} onClick={upload}>{busy ? 'Загрузка' : 'Загрузить в хранилище'}</button>
    {error && <p className='error-text'>{error}</p>}
    <div className='list'>{visible.map((item) => <div key={item.id} className='cloud-item'><div className='list-row'><span><strong>{item.folder || 'Без папки'}</strong><small>{new Date(item.created).toLocaleString('ru-RU')}</small></span><button type='button' className='btn secondary' onClick={() => remove(item.id)}>Удалить набор</button></div>{item.files.map((file, index) => <div key={file.name + index} className='list-row'><span>{file.name}<small>{sizeText(file.size)}</small></span><a className='btn secondary' href={'/api/storage?kind=cloud&id=' + item.id + '&download=' + index + '&owner=' + encodeURIComponent(ownerToken())}>Скачать</a></div>)}</div>)}{!visible.length && <p>В хранилище пока пусто.</p>}</div>
  </div>;
}
function AiTool() {
  const [model, setModel] = useState('gpt-4o-mini'); const [input, setInput] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([{ role: 'assistant', content: 'Здравствуйте. Задайте вопрос или опишите задачу.' }]);
  const send = async () => {
    if (!input.trim() || busy) return;
    const next = [...messages, { role: 'user', content: input.trim() }];
    setMessages(next); setInput(''); setBusy(true); setError('');
    try {
      const response = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: next }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Не удалось получить ответ.');
      setMessages([...next, { role: 'assistant', content: data.text }]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Ошибка чата.'); }
    finally { setBusy(false); }
  };
  return <div className='wb'>
    <label className='field'><span>Модель</span><select value={model} onChange={(event) => setModel(event.target.value)}><option value='gpt-4o-mini'>Быстрая универсальная</option><option value='gpt-4o'>Универсальная</option></select></label>
    <div className='chat-list'>{messages.map((message, index) => <div key={index} className={message.role === 'user' ? 'chat-message user' : 'chat-message'}><strong>{message.role === 'user' ? 'Вы' : 'Помощник'}</strong><p>{message.content}</p></div>)}</div>
    {error && <p className='error-text'>{error}</p>}
    <label className='field'><span>Сообщение</span><textarea rows={4} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void send(); }} placeholder='Напишите запрос' /></label>
    <div className='button-row'><button type='button' className='btn' disabled={busy} onClick={send}>{busy ? 'Ответ готовится' : 'Отправить'}</button><button type='button' className='btn secondary' onClick={() => setMessages([{ role: 'assistant', content: 'Новый чат начат.' }])}>Новый чат</button></div>
  </div>;
}
export default function ServiceWorkbench({ path }: { path: string }) {
  if (path === '/ai') return <AiTool />;
  if (path === '/cloud-storage') return <CloudTool />;
  return <ShareTool photoOnly={path === '/share-photo'} />;
}
