// Map node-count sim (1000 seeds per year): MAPSIM=1 npx vitest run tests/mapcounts.sim.test.ts --silent=false
import { it } from 'vitest';
import { generateMap, pathsThrough } from '../src/game/run';
const ENV: Record<string, string | undefined> = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
it.skipIf(!ENV.MAPSIM)('map count sim', () => {
  for (const act of [1, 2, 3]) {
    const st: Record<string, [number, number]> = {};
    let routes = 0, noDen = 0, fails = 0;
    const t0 = Date.now();
    for (let s = 1; s <= 1000; s++) {
      let m;
      try { m = generateMap(s, act); } catch { fails++; continue; }
      const c: Record<string, number> = { fight: 0, elite: 0, event: 0, gather: 0, shop: 0, rest: 0, familiar: 0, total: m.length - 1 };
      for (const n of m) if (n.kind !== 'boss') c[n.kind]++;
      for (const [k, v] of Object.entries(c)) st[k] = st[k] ? [Math.min(st[k][0], v), Math.max(st[k][1], v)] : [v, v];
      for (const p of pathsThrough(m)) { routes++; if (!p.some((id) => m[id].kind === 'familiar')) noDen++; }
    }
    console.log(`Year ${act}: fails ${fails}, ${Date.now() - t0} ms, routes ${routes}, without den ${noDen}`, JSON.stringify(st));
  }
}, 600000);
