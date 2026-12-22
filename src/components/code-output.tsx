import { useTranslations } from "use-intl";
import { type OutputItem } from "../lib/code-runner";
import styles from "./code-playground.module.css";

// What a run gave: its text, tables, counts of changed rows and errors (code-playground.tsx and the programming lessons).
export default function CodeOutput({ items }: { items: OutputItem[] }) {
  const t = useTranslations("App.codePlayground");
  return <>{merge(items).map((item, index) => {
    if (item.kind === "table") return <ResultTable key={index} item={item} />;
    if (item.kind === "changed") return <p key={index} className={styles.note}>{t("changed", { count: item.count })}</p>;
    if (item.kind === "page") return null; // drawn by whoever runs pages (src/tools/programming)
    if (item.kind === "limit") return <p key={index} className={styles.note}>{t("limit")}</p>;
    return <pre key={index} className={styles.text} data-kind={item.kind}>{item.text}</pre>;
  })}</>;
}

// Text written in many small pieces reads as one block per stream.
function merge(items: OutputItem[]) {
  const list: OutputItem[] = [];
  for (const item of items) {
    const last = list[list.length - 1];
    if (last && (item.kind === "stdout" || item.kind === "stderr") && last.kind === item.kind) list[list.length - 1] = { kind: item.kind, text: last.text + item.text };
    else list.push(item);
  }
  return list;
}

export function ResultTable({ item }: { item: { columns: string[]; rows: unknown[][]; total: number } }) {
  const t = useTranslations("App.codePlayground");
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead><tr>{item.columns.map((column, i) => <th key={i} scope="col">{column}</th>)}</tr></thead>
        <tbody>
          {item.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c} data-null={cell === null || undefined}>{cell === null ? "NULL" : String(cell)}</td>)}</tr>)}
        </tbody>
      </table>
      <p className={styles.note}>{item.total > item.rows.length ? t("rowsShown", { total: item.total, count: item.rows.length }) : t("rows", { count: item.total })}</p>
    </div>
  );
}
