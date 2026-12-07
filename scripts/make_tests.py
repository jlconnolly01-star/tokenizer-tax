import json, sys, glob, re, xml.etree.ElementTree as ET, random
sys.path.insert(0,'build')
from enc import encoders
E,hf=encoders()
texts=[d['t'] for d in json.load(open('site/data/langs.json'))]
NS='{http://efele.net/udhr}'
for p in sorted(glob.glob('dl/udhr/data/udhr/udhr_*.xml')):
    try: root=ET.parse(p).getroot()
    except: continue
    paras=['\n'.join(' '.join(''.join(pp.itertext()).split()) for pp in a.iter(NS+'para')) for a in root.iter(NS+'article')]
    t='\n\n'.join(paras)
    if t.strip(): texts.append(t)
stress=["I'LL be there, you're SURE? We've 12345 apples & 3.14159 pies!!!\n\n\n  ","Hello   world  \n\t trailing   ","😀🇺🇸👨‍👩‍👧 emoji","Don'T 'S 'Re 'VE","ελληνικά ΚΕΦΑΛΑΙΑ Ὅμηρος","日本語のテキスト、カタカナ。","   leading","x\r\ny\r\n\r\nz","https://example.com/a/b?c=1","ﷺ ﷽ Arabic ligatures","कि का‍जल","áè combining"]
random.seed(7)
texts+=stress
out=[{'t':t,'k4':len(E['k4'].encode(t)),'k4o':len(E['k4o'].encode(t)),'ll':len(E['ll'].encode(t))} for t in texts]
for o in out: assert o['ll']==len(hf.encode(o['t'],add_special_tokens=False).ids), o['t'][:40]
json.dump(out,open('build/tests.json','w'),ensure_ascii=False)
print(len(out),'test texts; total tokens',sum(o['k4']+o['k4o']+o['ll'] for o in out))
