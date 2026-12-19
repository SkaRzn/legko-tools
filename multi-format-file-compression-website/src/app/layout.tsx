import '@fontsource-variable/manrope';
import './globals.css';
import './tools.css';
import Link from 'next/link';

export const metadata = {
  title: 'Легко — онлайн-инструменты для файлов, текста и повседневных задач',
  description: 'Конвертеры, редакторы, калькуляторы, генераторы и другие онлайн-инструменты без регистрации.'
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link className="brand" href="/">Легко</Link>
            <nav className="site-nav" aria-label="Основная навигация">
              <Link href="/tools">Инструменты</Link>
              <Link href="/compress/image">Сжать фото</Link>
              <Link href="/convert/image">Конвертер</Link>
              <Link href="/cloud-storage">Диск</Link>
              <Link href="/ai">ИИ-чаты</Link>
              <Link href="/blog">Блог</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="site-footer-inner">
            <Link className="brand" href="/">Легко</Link>
            <nav aria-label="Ссылки в подвале">
              <Link href="/tools">Инструменты</Link>
              <Link href="/share-file">Передать файл</Link>
              <Link href="/share-photo">Поделиться фото</Link>
              <Link href="/thanks">Поддержать проект</Link>
            </nav>
            <p>Онлайн-инструменты для повседневных задач.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
