import re, json, xml.etree.ElementTree as ET, os
D='dl/udhr/data/udhr'
idx=ET.parse(f'{D}/index.xml').getroot()
NS='{http://efele.net/udhr}'
rows=[]
for u in idx:
    a=u.attrib; f=a['f']; p=f'{D}/udhr_{f}.xml'
    if not os.path.exists(p): continue
    try: root=ET.parse(p).getroot()
    except Exception as e: print('bad',f,e); continue
    art=[x for x in root.iter(NS+'article') if x.get('number')=='1']
    if not art: continue
    paras=[' '.join(''.join(pp.itertext()).split()) for pp in art[0].iter(NS+'para')]
    t=' '.join(x for x in paras if x)
    if not t: continue
    rows.append(dict(f=f,iso=a.get('iso639-3'),script=a.get('iso15924'),stage=int(a.get('stage','0')),loc=a.get('loc'),n=a.get('n'),dir=a.get('dir'),t=t,np=len(paras)))
print(len(rows),'with Article 1;', len({r['iso'] for r in rows if r['iso']!='und'}),'distinct ISO codes')
import collections; print(collections.Counter(r['stage'] for r in rows))
json.dump(rows,open('build/udhr_a1_all.json','w'),ensure_ascii=False)
