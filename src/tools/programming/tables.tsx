import { useState } from 'react';
import { SHOP_TABLES } from './shop';
import styles from './programming.module.css';

// The tables the SQL lessons ask questions of, every row, one table at a time.
export default function ShopTables() {
  const [shown, setShown] = useState(SHOP_TABLES[0].name);
  const table = SHOP_TABLES.find(entry => entry.name === shown)!;
  return <details className={styles.tables} open data-programming="tables">
    <summary>使う表（小さなお店のデータ）</summary>
    <div className={styles.tablesBody}>
      <div className={styles.switch} role="group" aria-label="表を選ぶ">
        {SHOP_TABLES.map(entry => <button key={entry.name} type="button" aria-pressed={entry.name === shown} onClick={() => setShown(entry.name)}>{entry.name}（{entry.about}）</button>)}
      </div>
      <div className={styles.data} tabIndex={0} role="region" aria-label={`${table.name} の中身`}>
        <table className={styles.table}>
          <thead><tr>{table.columns.map(([name, about]) => <th key={name} scope="col"><code>{name}</code><small>{about}</small></th>)}</tr></thead>
          <tbody>{table.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c} data-null={cell === null || undefined}>{cell === null ? 'NULL' : cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className={styles.small}>全{table.rows.length}行。書きかえる SQL を実行しても、次の実行では元に戻ります。</p>
    </div>
  </details>;
}
