import { createSignal, flush, For } from "@nova_js/core";
import { render } from "@nova_js/web";

const N = 1000;
const rows = Array.from({ length: N }, (_, i) => {
  const [value, setValue] = createSignal(0);
  return { id: i, label: `node_${i}`, value, setValue };
});

function App() {
  return (
    <div class="grid">
      <For each={rows}>
        {row => (
          <div class="r">
            <span>{row.label}</span>
            <b>{row.value()}</b>
          </div>
        )}
      </For>
    </div>
  );
}

render(() => <App />, document.getElementById("app")!);

(window as any).bench = {
  name: "NovaJS (signals)",
  update(k: number, frame: number) {
    const t0 = performance.now();
    for (let j = 0; j < k; j++) rows[(frame * k + j) % N].setValue(frame);
    flush();
    return performance.now() - t0;
  }
};
