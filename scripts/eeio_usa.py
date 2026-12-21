import json, sys
sys.path.insert(0, r'C:\Users\dylan\.gemini\antigravity\scratch\javenly-green-steps\scripts')
from eeio_read import rows
out = []
for r in rows('xl/worksheets/sheet22.xml'):
    if r.get('C') == 'USA' and r.get('A') != 'Code':
        out.append({'code': r['A'], 'name': r['B'], 'kg_per_usd': round(float(r['E']), 4)})
json.dump(out, open(r'C:\Users\dylan\.gemini\antigravity\scratch\javenly-green-steps\data\eeio_usa_2026pur.json', 'w'), indent=0)
print(len(out))
kw = ['office', 'computer', 'software', 'data processing', 'legal', 'accounting', 'consulting', 'advertising', 'restaurant', 'food services', 'paper', 'freight', 'truck', 'courier', 'telecom', 'cloud', 'insurance', 'furniture', 'architect', 'management', 'air transport', 'hotels', 'waste', 'water', 'clothing', 'retail']
for o in out:
    if any(k in o['name'].lower() for k in kw):
        print(o['code'], o['name'], o['kg_per_usd'])
