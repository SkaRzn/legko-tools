'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { categories, categoryFor, cleanTitle, entries } from '../tools';

export default function Catalog({ initialCategory = 'Все' }: { initialCategory?: string }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (entry.path === '/') return false;
      if (category !== 'Все' && categoryFor(entry.path) !== category) return false;
      if (!needle) return true;
      return cleanTitle(entry.title).toLowerCase().includes(needle) || entry.path.toLowerCase().includes(needle);
    });
  }, [query, category]);
  const visible = filtered.slice(0, 240);
  return (
    <section className="catalog" id="catalog">
      <div className="catalog-head">
        <div>
          <h2>Каталог инструментов</h2>
          <p>{'Найдено ' + filtered.length}</p>
        </div>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск инструмента" aria-label="Поиск инструмента" />
      </div>
      <div className="chip-row" aria-label="Категории">
        {['Все', ...categories].map((item) => (
          <button key={item} type="button" className={item === category ? 'chip active' : 'chip'} onClick={() => setCategory(item)}>{item}</button>
        ))}
      </div>
      <div className="tool-grid">
        {visible.map((entry) => (
          <Link key={entry.path} className="tool-card" href={entry.path}>
            <span>{categoryFor(entry.path)}</span>
            <strong>{cleanTitle(entry.title)}</strong>
            <small>{entry.path}</small>
          </Link>
        ))}
      </div>
      {filtered.length > visible.length && <p className="catalog-note">Показаны первые 240 результатов. Уточните запрос в поиске.</p>}
      {!filtered.length && <p className="catalog-note">Ничего не нашлось. Попробуйте другой запрос.</p>}
    </section>
  );
}
