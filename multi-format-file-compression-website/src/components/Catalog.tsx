'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { categories, categoryFor, cleanTitle, entries } from '../tools';

export default function Catalog({ initialCategory = 'Все' }: { initialCategory?: string }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const baseEntries = useMemo(() => entries.filter((entry) => {
    if (['/', '/tools', '/blog', '/thanks'].includes(entry.path)) return false;
    return initialCategory === 'Блог' ? entry.path.startsWith('/blog/') : !entry.path.startsWith('/blog');
  }), [initialCategory]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    baseEntries.forEach((entry) => {
      const name = categoryFor(entry.path);
      map.set(name, (map.get(name) || 0) + 1);
    });
    return map;
  }, [baseEntries]);
  const categoryOptions = categories.filter((item) => counts.has(item));
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return baseEntries.filter((entry) => {
      if (category !== 'Все' && categoryFor(entry.path) !== category) return false;
      if (!needle) return true;
      return cleanTitle(entry.title).toLowerCase().includes(needle) || entry.path.toLowerCase().includes(needle);
    });
  }, [baseEntries, query, category]);
  const visible = filtered;
  return (
    <section className="catalog-shell" id="catalog">
      <aside className="catalog-sidebar" aria-label="Категории">
        <h2>Категории</h2>
        <nav>
          <button type="button" className={category === 'Все' ? 'active' : ''} onClick={() => setCategory('Все')}>
            <span>{initialCategory === 'Блог' ? 'Все статьи' : 'Все инструменты'}</span>
            <strong>{baseEntries.length}</strong>
          </button>
          {categoryOptions.map((item) => (
            <button key={item} type="button" className={item === category ? 'active' : ''} onClick={() => setCategory(item)}>
              <span>{item}</span>
              <strong>{counts.get(item)}</strong>
            </button>
          ))}
        </nav>
      </aside>
      <div className="catalog">
        <div className="catalog-head">
          <div>
            <h2>{category === 'Все' ? 'Каталог инструментов' : category}</h2>
            <p>{'Показано ' + filtered.length}</p>
          </div>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск инструмента" aria-label="Поиск инструмента" />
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
        {!filtered.length && <p className="catalog-note">Ничего не нашлось. Попробуйте другой запрос.</p>}
      </div>
    </section>
  );
}
