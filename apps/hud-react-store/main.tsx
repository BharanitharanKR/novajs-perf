import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

const N = 1000;
const labels = Array.from({ length: N }, (_, i) => `node_${i}`);
const values = new Array<number>(N).fill(0);
const listeners = new Array<(() => void) | undefined>(N);

function Row({ id }: { id: number }) {
  const value = useSyncExternalStore(
    cb => {
      listeners[id] = cb;
      return () => (listeners[id] = undefined);
    },
    () => values[id]
  );
  return (
    <div className="r">
      <span>{labels[id]}</span>
      <b>{value}</b>
    </div>
  );
}

const ids = Array.from({ length: N }, (_, i) => i);
function App() {
  return (
    <div className="grid">
      {ids.map(id => (
        <Row key={id} id={id} />
      ))}
    </div>
  );
}

const root = createRoot(document.getElementById("app")!);
flushSync(() => root.render(<App />));

(window as any).bench = {
  name: "React (per-row store)",
  update(k: number, frame: number) {
    const t0 = performance.now();
    flushSync(() => {
      for (let j = 0; j < k; j++) {
        const i = (frame * k + j) % N;
        values[i] = frame;
        listeners[i]?.();
      }
    });
    return performance.now() - t0;
  }
};
