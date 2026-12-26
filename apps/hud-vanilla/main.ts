const N = 1000;
const grid = document.createElement("div");
grid.className = "grid";
const cells: Text[] = [];
for (let i = 0; i < N; i++) {
  const r = document.createElement("div");
  r.className = "r";
  const s = document.createElement("span");
  s.textContent = `node_${i}`;
  const b = document.createElement("b");
  const t = document.createTextNode("0");
  b.append(t);
  r.append(s, b);
  grid.append(r);
  cells.push(t);
}
document.getElementById("app")!.append(grid);

(window as any).bench = {
  name: "Vanilla DOM",
  update(k: number, frame: number) {
    const t0 = performance.now();
    for (let j = 0; j < k; j++) cells[(frame * k + j) % N].data = String(frame);
    return performance.now() - t0;
  }
};
