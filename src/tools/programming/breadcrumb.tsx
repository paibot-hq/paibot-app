import { Link } from '../../i18n/navigation';
import { PROGRAMMING_BASE, PROGRAMMING_NAME } from './catalog';
import styles from '../../components/math-breadcrumb.module.css';

// 学ぶ > プログラミング > Python > 自分の命令を作る. The last crumb is the page itself.
export default function ProgrammingBreadcrumb({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  const trail = [{ label: '学ぶ', href: '/learn' }, { label: PROGRAMMING_NAME, href: PROGRAMMING_BASE }, ...crumbs];
  return <nav aria-label="パンくずリスト" className={styles.nav}>
    <ol className={styles.list}>
      {trail.map(({ label, href }, index) => <li key={index} className={styles.crumb}>
        {href && index < trail.length - 1 ? <Link href={href}>{label}</Link>
          : <span aria-current={index === trail.length - 1 ? 'page' : undefined}>{label}</span>}
      </li>)}
    </ol>
  </nav>;
}
