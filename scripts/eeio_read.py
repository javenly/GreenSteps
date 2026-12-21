import zipfile, re, sys
z = zipfile.ZipFile(r'C:\Users\dylan\.gemini\antigravity\scratch\javenly-green-steps\data\eeio.xlsx')
ss = re.findall(r'<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode('utf8'), re.S)
ss = [re.sub(r'<[^>]+>', '', s) for s in ss]
def rows(name, limit=None):
    out = []
    with z.open(name) as f:
        buf = b''
        while True:
            chunk = f.read(1 << 20)
            if not chunk: break
            buf += chunk
            while True:
                m = re.search(rb'<row [^>]*>.*?</row>', buf, re.S)
                if not m: break
                row = m.group(0).decode('utf8')
                buf = buf[m.end():]
                cells = re.findall(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', row, re.S)
                r = {}
                for col, attrs, inner in cells:
                    v = re.search(r'<v>(.*?)</v>', inner or '')
                    if not v: continue
                    val = v.group(1)
                    if 't="s"' in attrs: val = ss[int(val)]
                    r[col] = val
                out.append(r)
                if limit and len(out) >= limit: return out
    return out
if __name__ == '__main__':
    for name in sys.argv[1:]:
        print('==', name)
        for r in rows(name, 14): print(r)
