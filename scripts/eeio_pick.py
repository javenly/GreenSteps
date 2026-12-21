import json
d = json.load(open(r'C:\Users\dylan\.gemini\antigravity\scratch\javenly-green-steps\data\eeio_usa_2026pur.json'))
want = ['Software publishers','Telecommunications','Legal services','Truck transportation','Couriers and messengers','Paper','Computer and peripheral','Wholesale trade','Retail','Furniture','Insurance','Employment services','Cable','Data processing','Custom computer programming','Full-service restaurants','Limited-service restaurants','Food and beverage stores','Printing','Advertising','Management consulting','Accounting','Air transportation','Hotels','Securities','Banking','Real estate','Educational','Facilities support','Building cleaning','Travel arrangement','Scientific research','Architectural','Insurance carriers','Monetary authorities']
for o in d:
    if any(w.lower() in o['name'].lower() for w in want):
        print(o['code'], '|', o['name'][:70], '|', o['kg_per_usd'])
