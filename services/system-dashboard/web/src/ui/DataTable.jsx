import { useMemo, useState } from "react";

/**
 * Sortable table.
 *   columns: [{ key, label, num?, render?(row), sortValue?(row), className?, defaultDir? }]
 *   rows:    array of objects
 *   rowKey:  (row) => unique key
 *   sort:    initial { key, dir } (dir 1 = ascending, -1 = descending)
 *   filter:  optional (row) => boolean
 * Click a header to sort by it; click again to reverse.
 */
export default function DataTable({ columns, rows, rowKey, sort: initial, filter, empty = "Nothing to show" }) {
  const [sort, setSort] = useState(initial ?? { key: null, dir: 1 });

  const shown = useMemo(() => {
    let out = filter ? rows.filter(filter) : rows.slice();
    const col = columns.find((c) => c.key === sort.key);
    if (col) {
      const val = col.sortValue ?? ((r) => r[col.key]);
      out.sort((a, b) => {
        const x = val(a) ?? -Infinity;
        const y = val(b) ?? -Infinity;
        return (typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : x - y) * sort.dir;
      });
    }
    return out;
  }, [rows, columns, sort, filter]);

  const clickHeader = (c) =>
    setSort((s) => (s.key === c.key ? { key: c.key, dir: -s.dir } : { key: c.key, dir: c.defaultDir ?? (c.num ? -1 : 1) }));

  return (
    <div className="table-wrap"><table className="num">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} className={c.num ? "is-num" : ""} aria-sort={sort.key === c.key ? (sort.dir > 0 ? "ascending" : "descending") : undefined}>
              {c.label ? <button type="button" onClick={() => clickHeader(c)}>{c.label}{sort.key === c.key && <span aria-hidden="true">{sort.dir > 0 ? " ↑" : " ↓"}</span>}</button> : null}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.length ? (
          shown.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} className={[c.num && "is-num", c.className].filter(Boolean).join(" ")}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={columns.length} className="table__empty">{empty}</td>
          </tr>
        )}
      </tbody>
    </table></div>
  );
}
