# Сборка index.html из template.html: подставляет районы и справки о переименованиях
import json, subprocess, sys
subprocess.run([sys.executable, 'names_data.py'], check=True)
t = open('template.html', encoding='utf-8').read()
t = t.replace('__DISTRICTS__', open('districts.min.json', encoding='utf-8').read().strip())
t = t.replace('__RENAMES__', open('renames.full.json', encoding='utf-8').read().strip())
assert '__' + 'DISTRICTS__' not in t and '__' + 'RENAMES__' not in t
open('index.html', 'w', encoding='utf-8').write(t)
print('index.html', len(t.encode('utf-8')))
