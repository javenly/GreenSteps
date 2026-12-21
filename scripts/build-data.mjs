// Builds public/data/*.json from the source datasets in /data.
// Source: Natural Resources Canada "Fuel consumption ratings 2015-2024" (tailpipe CO2 g/km, combined).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const csv = fs.readFileSync(path.join(root, 'data', 'fuel.csv'), 'utf8').split(/\r?\n/).filter(Boolean);

function parseLine(line) {
  const out = []; let cur = ''; let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
const header = parseLine(csv[0]);
const ix = (name) => header.findIndex((h) => h === name || (name !== 'Model' && h.startsWith(name)));
const I = { year: ix('Model year'), make: ix('Make'), model: ix('Model'), fuel: ix('Fuel type'), co2: ix('CO2 emissions'), cls: ix('Vehicle class') };

const agg = new Map();
for (const line of csv.slice(1)) {
  const r = parseLine(line);
  const co2 = Number(r[I.co2]);
  if (!r[I.make] || !Number.isFinite(co2)) continue;
  const key = [r[I.make], r[I.model], r[I.year], r[I.fuel]].join('|');
  const e = agg.get(key) ?? { make: r[I.make], model: r[I.model], year: Number(r[I.year]), fuel: r[I.fuel], cls: r[I.cls], sum: 0, n: 0 };
  e.sum += co2; e.n += 1; agg.set(key, e);
}
const rows = [...agg.values()].map((e) => [e.make, e.model, e.year, Math.round(e.sum / e.n), e.fuel]);
rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || b[2] - a[2]);
const fuels = {};
rows.forEach((r) => (fuels[r[4]] = (fuels[r[4]] ?? 0) + 1));
fs.mkdirSync(path.join(root, 'public', 'data'), { recursive: true });
fs.writeFileSync(path.join(root, 'public', 'data', 'vehicles.json'), JSON.stringify(rows));
console.log('vehicles', rows.length, fuels, 'avg g/km', Math.round(rows.reduce((s, r) => s + r[3], 0) / rows.length));
