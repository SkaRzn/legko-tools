'use client';

import Link from 'next/link';
import { LayoutGrid, Newspaper, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { categories, categoryFor, cleanTitle, descriptionFor, entries, subgroupFor, subgroupOrder, type Entry } from '../tools';
import { CategoryIcon, ToolIcon } from './ToolIcon';

const blogGroupOrder = ['Изображения', 'PDF и документы', 'Аудио и видео', 'Текст и интернет', 'Другие темы'];

export default function Catalog({ initialCategory = 'Все' }: { initialCategory?: string }) {
  const isBlog = initialCategory === 'Блог';
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(isBlog ? 'Все' : initialCategory);
  const keyFor = (entry: Entry) => isBlog ? subgroupFor(entry) : categoryFor(entry.path);
  const baseEntries = useMemo(() => entries
    .filter((entry) => {
      if (['/', '/tools', '/blog', '/thanks'].includes(entry.path)) return false;
      return isBlog ? entry.path.startsWith('/blog/') : !entry.path.startsWith('/blog');
    })
    .sort((a, b) => isBlog
      ? blogGroupOrder.indexOf(subgroupFor(a)) - blogGroupOrder.indexOf(subgroupFor(b)) || cleanTitle(a.title).localeCompare(cleanTitle(b.title), 'ru')
      : categories.indexOf(categoryFor(a.path)) - categories.indexOf(categoryFor(b.path))
        || subgroupOrder.indexOf(subgroupFor(a)) - subgroupOrder.indexOf(subgroupFor(b))
        || cleanTitle(a.title).localeCompare(cleanTitle(b.title), 'ru')), [isBlog]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    baseEntries.forEach((entry) => {
      const name = isBlog ? subgroupFor(entry) : categoryFor(entry.path);
      map.set(name, (map.get(name) || 0) + 1);
    });
    return map;
  }, [baseEntries, isBlog]);
  const navOptions = (isBlog ? blogGroupOrder : categories).filter((item) => counts.has(item));
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return baseEntries.filter((entry) => {
      if (selected !== 'Все' && (isBlog ? subgroupFor(entry) : categoryFor(entry.path)) !== selected) return false;
      if (!needle) return true;
      return cleanTitle(entry.title).toLowerCase().includes(needle)
        || descriptionFor(entry).toLowerCase().includes(needle)
        || categoryFor(entry.path).toLowerCase().includes(needle)
        || subgroupFor(entry).toLowerCase().includes(needle);
    });
  }, [baseEntries, query, selected, isBlog]);
  const groups = isBlog
    ? navOptions
      .map((name) => ({ name, subgroups: [{ name: '', items: filtered.filter((entry) => subgroupFor(entry) === name) }] }))
      .filter((group) => group.subgroups[0].items.length)
    : navOptions
      .map((name) => ({
        name,
        subgroups: subgroupOrder
          .map((subgroup) => ({
            name: subgroup,
            items: filtered.filter((entry) => categoryFor(entry.path) === name && subgroupFor(entry) === subgroup)
          }))
          .filter((subgroup) => subgroup.items.length)
      }))
      .filter((group) => group.subgroups.length);
  const AllIcon = isBlog ? Newspaper : LayoutGrid;
  const allLabel = isBlog ? 'Все статьи' : 'Все инструменты';
  return (
    <section className="catalog-shell" id="catalog">
      <aside className="catalog-sidebar" aria-label={isBlog ? 'Темы блога' : 'Категории'}>
        <nav>
          <button type="button" className={selected === 'Все' ? 'active' : ''} onClick={() => setSelected('Все')}>
            <span className="catalog-nav-label"><AllIcon size={18} strokeWidth={1.9} aria-hidden="true" /><span>{allLabel}</span></span>
            <strong>{baseEntries.length}</strong>
          </button>
          {navOptions.map((item) => (
            <button key={item} type="button" className={item === selected ? 'active' : ''} onClick={() => setSelected(item)}>
              <span className="catalog-nav-label"><CategoryIcon category={item} /><span>{item}</span></span>
              <strong>{counts.get(item)}</strong>
            </button>
          ))}
        </nav>
      </aside>
      <div className="catalog">
        <div className="catalog-head">
          <div>
            <h2>
              {selected === 'Все' ? <AllIcon size={24} strokeWidth={1.9} aria-hidden="true" /> : <CategoryIcon category={selected} size={24} />}
              <span>{selected === 'Все' ? allLabel : selected}</span>
            </h2>
            <p>{'Показано ' + filtered.length}</p>
          </div>
          <label className="catalog-search">
            <Search size={18} strokeWidth={1.9} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isBlog ? 'Поиск по статьям' : 'Поиск по инструментам'} aria-label={isBlog ? 'Поиск по статьям' : 'Поиск по инструментам'} />
          </label>
        </div>
        {groups.map((group) => (
          <section key={group.name} className="catalog-category">
            {selected === 'Все' && (
              <div className="catalog-category-head">
                <span className="catalog-category-icon"><CategoryIcon category={group.name} size={21} /></span>
                <h3>{group.name}</h3>
              </div>
            )}
            {group.subgroups.map((subgroup) => (
              <section key={subgroup.name || group.name} className="catalog-subgroup">
                {!!subgroup.name && <h4>{subgroup.name}</h4>}
                <div className="tool-grid">
                  {subgroup.items.map((entry) => (
                    <Link key={entry.path} className="tool-card" href={entry.path}>
                      <span className="tool-card-icon"><ToolIcon path={entry.path} category={keyFor(entry)} /></span>
                      <span className="tool-card-copy">
                        <strong>{cleanTitle(entry.title)}</strong>
                        <p>{descriptionFor(entry)}</p>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </section>
        ))}
        {!filtered.length && <p className="catalog-note">Ничего не нашлось. Попробуйте другой запрос.</p>}
      </div>
    </section>
  );
}
