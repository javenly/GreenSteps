import zipfile, re, sys
z = zipfile.ZipFile(r'C:\Users\dylan\.gemini\antigravity\scratch\javenly-green-steps\data\eeio.xlsx')
for i in z.infolist():
    print(i.filename, i.file_size)
print(re.findall(r'<sheet [^>]*name="([^"]+)"', z.read('xl/workbook.xml').decode()))
