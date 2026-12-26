import { memo, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

const N = 1000;
type RowData = { id: number; label: string; value: number };
let setRowsOutside!: (fn: (rows: RowData[]) => RowData[]) => void;

const Row = memo(function Row({ row }: { row: RowData }) {
  return (
    <div className="r">
      <span>{row.label}</span>
      <b>{row.value}</b>
    </div>
  );
});

function App() {
  const [rows, setRows] = useState(() => Array.from({ length: N }, (_, i) => ({ id: i, label: `node_${i}`, value: 0 })));
  setRowsOutside = setRows;
  return (
    <div className="grid">
      {rows.map(r => (
        <Row key={r.id} row={r} />
      ))}
    </div>
  );
}

const root = createRoot(document.getElementById("app")!);
flushSync(() => root.render(<App />));

(window as any).bench = {
  name: "React (memo)",
  update(k: number, frame: number) {
    const t0 = performance.now();
    flushSync(() =>
      setRowsOutside(rows => {
        const next = rows.slice();
        for (let j = 0; j < k; j++) {
          const i = (frame * k + j) % N;
          next[i] = { ...next[i], value: frame };
        }
        return next;
      })
    );
    return performance.now() - t0;
  }
};
