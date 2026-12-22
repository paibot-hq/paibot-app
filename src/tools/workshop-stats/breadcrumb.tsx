import { Link } from '../../i18n/navigation';
import { WORKSHOPS_STATS_NAME } from '../workshop/catalog';
import { STATS_BASE } from './catalog';
import styles from '../../components/math-breadcrumb.module.css';

// 学ぶ > 作って学ぶ統計 > 課題1 … > 第2回: where a page sits. The last crumb is the page itself.
export default function StatsBreadcrumb({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  const trail = [{ label: '学ぶ', href: '/learn' }, { label: WORKSHOPS_STATS_NAME, href: STATS_BASE }, ...crumbs];
  return <nav aria-label="パンくずリスト" className={styles.nav}>
    <ol className={styles.list}>
      {trail.map(({ label, href }, index) => <li key={index} className={styles.crumb}>
        {href && index < trail.length - 1 ? <Link href={href}>{label}</Link>
          : <span aria-current={index === trail.length - 1 ? 'page' : undefined}>{label}</span>}
      </li>)}
    </ol>
  </nav>;
}
