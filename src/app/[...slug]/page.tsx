import Link from 'next/link';
import { notFound } from 'next/navigation';
import Catalog from '../../components/Catalog';
import { ToolIcon } from '../../components/ToolIcon';
import ToolWorkbench from '../../components/ToolWorkbench';
import { categoryFor, cleanTitle, descriptionFor, entries, entryByPath, relatedEntries } from '../../tools';

type PageProps = { params: Promise<{ slug: string[] }> };

export function generateStaticParams() {
  return entries.filter((entry) => entry.path !== '/').map((entry) => ({ slug: entry.path.slice(1).split('/') }));
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const entry = entryByPath('/' + slug.join('/'));
  return { title: entry ? cleanTitle(entry.title) + ' | Легко' : 'Легко' };
}

export default async function ToolPage({ params }: PageProps) {
  const { slug } = await params;
  const path = '/' + slug.join('/');
  const entry = entryByPath(path);
  if (!entry) notFound();
  if (path === '/tools' || path === '/blog') {
    return (
      <main className="shell-main">
        <section className="page-head">
          <p className="eyebrow">{path === '/blog' ? 'Блог' : 'Каталог'}</p>
          <h1>{path === '/blog' ? 'Блог' : 'Онлайн-инструменты'}</h1>
          <p>{path === '/blog' ? 'Краткие разборы форматов и повседневных задач.' : 'Ищите по задаче. Варианты формата, площадки и размера выбираются внутри инструмента.'}</p>
        </section>
        <Catalog initialCategory={path === '/blog' ? 'Блог' : 'Все'} />
      </main>
    );
  }
  const category = categoryFor(path);
  const related = relatedEntries(entry);
  return (
    <main className="shell-main tool-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link href="/">Главная</Link><span>/</span><Link href="/tools">{category}</Link>
      </nav>
      <section className="page-head">
        <p className="eyebrow">{category}</p>
        <h1>{cleanTitle(entry.title)}</h1>
        <p>{descriptionFor(entry)}</p>
      </section>
      <section className="workbench" data-tool-path={path} aria-label="Рабочая область инструмента">
        <ToolWorkbench path={path} title={cleanTitle(entry.title)} />
      </section>
      {!!related.length && (
        <section className="related">
          <h2>Связанные инструменты</h2>
          <div className="tool-grid">
            {related.map((item) => (
              <Link key={item.path} className="tool-card" href={item.path}>
                <span className="tool-card-icon"><ToolIcon path={item.path} category={categoryFor(item.path)} /></span>
                <span className="tool-card-copy">
                  <strong>{cleanTitle(item.title)}</strong>
                  <p>{descriptionFor(item)}</p>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
