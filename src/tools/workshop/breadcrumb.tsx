import { Link } from '../../i18n/navigation';
import { WORKSHOPS_NAME, WORKSHOP_BASE } from './catalog';
import styles from '../../components/math-breadcrumb.module.css';

// 学ぶ > AIワークショップ > 課題1 家賃を予測する > 第2回: where a workshop page sits. The last crumb is the page itself.
export default function WorkshopBreadcrumb({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  const trail = [{ label: '学ぶ', href: '/learn' }, { label: WORKSHOPS_NAME, href: WORKSHOP_BASE }, ...crumbs];
  return <nav aria-label="パンくずリスト" className={styles.nav}>
    <ol className={styles.list}>
      {trail.map(({ label, href }, index) => <li key={index} className={styles.crumb}>
        {href && index < trail.length - 1 ? <Link href={href}>{label}</Link>
          : <span aria-current={index === trail.length - 1 ? 'page' : undefined}>{label}</span>}
      </li>)}
    </ol>
  </nav>;
}
