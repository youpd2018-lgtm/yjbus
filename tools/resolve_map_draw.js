// map_draw.html 의 그리기 정보(draw)로 구간 선(segs)을 다시 계산한다. (페이지의 recomputeSeg 와 같은 계산)
// 사용: node tools/resolve_map_draw.js <입력 draw.json> → 표준출력에 segs(JSON)
const G = require('../js/draw_geom.js');
const fs = require('fs');
const draw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const stops = draw.stops, stopk = draw.stopk || [], nodes = draw.nodes, n = stops.length;
const r6 = v => Math.round(v * 1e6) / 1e6;
function jointAt(i) {
  if (i <= 0 || i >= n - 1) return null;
  const pk = stopk[i]; if (!pk || !pk.k || pk.k === 's') return null;
  const pv = nodes[i - 1].length ? nodes[i - 1][nodes[i - 1].length - 1].p : stops[i - 1];
  const nx = nodes[i].length ? nodes[i][0].p : stops[i + 1];
  return G.joint(pv, stops[i], nx, pk.k, pk.r);
}
const segs = [];
for (let i = 0; i < n - 1; i++) segs.push(G.resolve(stops[i], nodes[i], stops[i + 1], { a: jointAt(i), b: jointAt(i + 1) }).map(p => [r6(p[0]), r6(p[1])]));
process.stdout.write(JSON.stringify(segs));
