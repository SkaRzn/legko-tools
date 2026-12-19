import Link from 'next/link';
import Catalog from '../components/Catalog';
import { cleanTitle, entryByPath, type Entry } from '../tools';

const popularPaths = ['/compress/image', '/share-photo', '/compress/video', '/screen-ruler', '/convert/image', '/compass', '/compress/pdf', '/edit/image/overlay', '/share-file', '/qr-generator', '/password-generator', '/random-wheel'];
const popular = popularPaths.map(entryByPath).filter((entry): entry is Entry => Boolean(entry));

export default function Home() {
  return (
    <main className="shell-main">
      <section className="hero-tools">
        <p className="eyebrow">Файлы, текст и повседневные задачи</p>
        <h1>Онлайн-инструменты в одном месте</h1>
        <p>Сжимайте и конвертируйте файлы, редактируйте изображения и документы, считайте, генерируйте и проверяйте устройство прямо в браузере.</p>
        <div className="quick-links">
          {popular.map((entry) => <Link key={entry.path} href={entry.path}>{cleanTitle(entry.title).split(' — ')[0].split(' онлайн')[0]}</Link>)}
        </div>
      </section>
      <Catalog />
    </main>
  );
}
