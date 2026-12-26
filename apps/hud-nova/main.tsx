import { createStore, flush, For } from "@nova_js/core";
import { render } from "@nova_js/web";

const N = 1000;
const [state, setState] = createStore({
  rows: Array.from({ length: N }, (_, i) => ({ id: i, label: `node_${i}`, value: 0 }))
});

function App() {
  return (
    <div class="grid">
      <For each={state.rows}>
        {row => (
          <div class="r">
            <span>{row.label}</span>
            <b>{row.value}</b>
          </div>
        )}
      </For>
    </div>
  );
}

render(() => <App />, document.getElementById("app")!);

(window as any).bench = {
  name: "NovaJS",
  update(k: number, frame: number) {
    const t0 = performance.now();
    setState(s => {
      for (let j = 0; j < k; j++) s.rows[(frame * k + j) % N].value = frame;
    });
    flush();
    return performance.now() - t0;
  }
};
