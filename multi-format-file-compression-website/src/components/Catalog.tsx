'use client';

import Link from 'next/link';
import { LayoutGrid, Newspaper, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { categories, categoryFor, cleanTitle, descriptionFor, entries, subgroupFor, subgroupOrder } from '../tools';
import { CategoryIcon, ToolIcon } from './ToolIcon';

export default function Catalog({ initialCategory = 'Все' }: { initialCategory?: string }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const baseEntries = useMemo(() => entries
    .filter((entry) => {
      if (['/', '/tools', '/blog', '/thanks'].includes(entry.path)) return false;
      return initialCategory === 'Блог' ? entry.path.startsWith('/blog/') : !entry.path.startsWith('/blog');
    })
    .sort((a, b) => categories.indexOf(categoryFor(a.path)) - categories.indexOf(categoryFor(b.path))
      || subgroupOrder.indexOf(subgroupFor(a)) - subgroupOrder.indexOf(subgroupFor(b))
      || cleanTitle(a.title).localeCompare(cleanTitle(b.title), 'ru')), [initialCategory]);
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
      return cleanTitle(entry.title).toLowerCase().includes(needle)
        || descriptionFor(entry).toLowerCase().includes(needle)
        || categoryFor(entry.path).toLowerCase().includes(needle)
        || subgroupFor(entry).toLowerCase().includes(needle);
    });
  }, [baseEntries, query, category]);
  const groups = categoryOptions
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
  const AllIcon = initialCategory === 'Блог' ? Newspaper : LayoutGrid;
  return (
    <section className="catalog-shell" id="catalog">
      <aside className="catalog-sidebar" aria-label="Категории">
        <nav>
          <button type="button" className={category === 'Все' ? 'active' : ''} onClick={() => setCategory('Все')}>
            <span className="catalog-nav-label"><AllIcon size={18} strokeWidth={1.9} aria-hidden="true" /><span>{initialCategory === 'Блог' ? 'Все статьи' : 'Все инструменты'}</span></span>
            <strong>{baseEntries.length}</strong>
          </button>
          {categoryOptions.map((item) => (
            <button key={item} type="button" className={item === category ? 'active' : ''} onClick={() => setCategory(item)}>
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
              {category === 'Все' ? <AllIcon size={24} strokeWidth={1.9} aria-hidden="true" /> : <CategoryIcon category={category} size={24} />}
              <span>{category === 'Все' ? (initialCategory === 'Блог' ? 'Все статьи' : 'Все инструменты') : category}</span>
            </h2>
            <p>{'Показано ' + filtered.length}</p>
          </div>
          <label className="catalog-search">
            <Search size={18} strokeWidth={1.9} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по инструментам" aria-label="Поиск по инструментам" />
          </label>
        </div>
        {groups.map((group) => (
          <section key={group.name} className="catalog-category">
            {category === 'Все' && (
              <div className="catalog-category-head">
                <span className="catalog-category-icon"><CategoryIcon category={group.name} size={21} /></span>
                <h3>{group.name}</h3>
              </div>
            )}
            {group.subgroups.map((subgroup) => (
              <section key={subgroup.name} className="catalog-subgroup">
                <h4>{subgroup.name}</h4>
                <div className="tool-grid">
                  {subgroup.items.map((entry) => (
                    <Link key={entry.path} className="tool-card" href={entry.path}>
                      <span className="tool-card-icon"><ToolIcon path={entry.path} category={group.name} /></span>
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
