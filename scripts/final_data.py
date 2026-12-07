import json, re, sys
sys.path.insert(0,'build')
from enc import encoders
E,hf=encoders()
C=json.load(open('build/chosen.json'))
W=set(json.load(open('build/wiki_iso.json')))
G=json.load(open('build/glotto_living.json'))
import csv
byglot={g['g']:g for g in G}
ALL={r['ISO639P3code']:r for r in csv.DictReader(open('dl/glottolog_languages.csv')) if r['ISO639P3code']}
def living_glot(iso):
    a=ALL.get(iso)
    if not a: return None, False
    code=a['ID'] if a['Level']=='language' else a['Language_ID']
    return (byglot.get(code), a['Level']=='dialect')
SCRIPT=dict(Latn='Latin',Cyrl='Cyrillic',Arab='Arabic',Deva='Devanagari',Hans='Chinese (Han)',Hani='Chinese (Han)',Cans='Canadian Syllabics',Mymr='Myanmar',Ethi='Ethiopic',Tibt='Tibetan',Hebr='Hebrew',Syrc='Syriac',Beng='Bengali',Tavt='Tai Viet',Cakm='Chakma',Cher='Cherokee',Thaa='Thaana',Grek='Greek',Gujr='Gujarati',Armn='Armenian',Yiii='Yi',Jpan='Japanese',Knda='Kannada',Geor='Georgian',Khmr='Khmer',Lana='Tai Tham',Hang='Hangul',Laoo='Lao',Mlym='Malayalam',Guru='Gurmukhi',Sinh='Sinhala',Taml='Tamil',Telu='Telugu',Thai='Thai',Vaii='Vai',Tfng='Tifinagh')
FEAT=dict(eng='English',por='Portuguese',swh='Swahili',cmn='Mandarin',spa='Spanish',deu='German',zul='Zulu',fra='French',rus='Russian',arb='Arabic',ind='Indonesian',hye='Armenian',heb='Hebrew',kat='Georgian',kor='Korean',hin='Hindi',ben='Bengali',tha='Thai',ell='Greek',jpn='Japanese',tam='Tamil',yor='Yoruba',vie='Vietnamese',khm='Khmer',mya='Burmese',amh='Amharic')
FIXNAME={'Chinese, Mandarin (Simplified)':'Mandarin','Chinese, Yue':'Cantonese','Chinese, Min Nan':'Min Nan Chinese','Chinese, Gan':'Gan Chinese','Chinese, Hakka':'Hakka Chinese','Chinese, Jinyu':'Jinyu Chinese','Chinese, Wu':'Wu Chinese','Chinese, Xiang':'Xiang Chinese','Quechua (Unified Quichua, old Hispanic orthography)':'Quechua','Haitian Creole French (Kreyol)':'Haitian Creole','German, Standard (1996)':'German','Greek (monotonic)':'Greek','Romanian (2006)':'Romanian','Portuguese (Brazil)':'Portuguese','Hausa (Nigeria)':'Hausa','Twi (Asante)':'Twi','Serbian (Cyrillic)':'Serbian','Bosnian (Latin)':'Bosnian','Cherokee (cased)':'Cherokee','Nyanja (Chechewa)':'Chichewa','Tsonga (Mozambique)':'Tsonga','Francoprovençal (Fribourg)':'Francoprovençal','Malay (Latin)':'Malay','Uyghur (Arabic)':'Uyghur','Turkmen (Latin)':'Turkmen','Uzbek, Northern (Latin)':'Uzbek','Azerbaijani, North (Latin)':'Azerbaijani','Javanese (Latin)':'Javanese','Huastec (Veracruz)':'Huastec','Standard Morocan Tamazight':'Standard Moroccan Tamazight','Halh Mongolian (Cyrillic)':'Mongolian','Alemannisch (Elsassisch)':'Alsatian','Tzotzil (Chamula)':'Tzotzil'}
def disp(n):
    if n in FIXNAME: return FIXNAME[n]
    m=re.match(r'^([^,()]+), ([^()]+?)(\s*\(.*\))?$',n)
    if m: return (m.group(2)+' '+m.group(1)+(m.group(3) or '')).strip()
    return n
import langcodes
MACRO=dict(arb='ar',cmn='zh',swh='sw',zlm='ms',pes='fa',lvs='lv',ekk='et',uzn='uz',azj='az',npi='ne',plt='mg',kmr='ku',pbu='ps',ory='or',gaz='om',als='sq',nob='no',khk='mn',ydd='yi',ayr='ay',quz='qu')
def pop(c):
    p=c.get('pop') or 0
    if not p and c['iso'] in MACRO: p=langcodes.Language.get(MACRO[c['iso']]).speaking_population()
    return round(p/1e6,1) if p else None
out=[]; fixes=[]
for c in C:
    t=c['t']
    t2=t.replace('туганарча [туганнарча]','туганнарча').replace('เกียรติศักด[เกียรติศักดิ์]','เกียรติศักดิ์')   # editor corrections: keep the corrected word
    assert '[' not in t2, c['f']
    if t2!=t: fixes.append((c['iso'],t,t2)); t=t2
    g,isdial=living_glot(c['iso'])
    if g and not isdial: lat,lon=g['lat'],g['lon']
    else:
        lo,la=[float(x) for x in c['loc'].split(',')]; lat,lon=la,lo
    d=dict(i=c['iso'],n=FEAT.get(c['iso']) or disp(c['n']),sc=SCRIPT[c['script']],t=t,dir=c['dir'],
           k4=len(E['k4'].encode(t)),k4o=len(E['k4o'].encode(t)),ll=len(E['ll'].encode(t)),
           lat=round(lat,3),lon=round(lon,3),w=int(c['iso'] in W),p=pop(c),
           f=int(c['iso'] in FEAT),g=g['g'] if g else None,src=c['f'])
    assert d['ll']==len(hf.encode(t,add_special_tokens=False).ids)
    out.append(d)
out.sort(key=lambda d:(d['i']!='eng',d['n']))
for f in fixes: print('FIX',f[0],'|',f[1][-60:],'=>',f[2][-60:])
json.dump(out,open('site/data/langs.json','w'),ensure_ascii=False,separators=(',',':'))
meas={d['g'] for d in out if d['g']}
gray=[[g['n'],round(g['lon'],2),round(g['lat'],2),int(g['aes'] or 0)] for g in G if g['g'] not in meas]
json.dump(gray,open('site/data/gray.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),'measured;',len(gray),'gray;',len(G),'living total; living languages covered:',len(meas)); print('not in living set:',[d['n'] for d in out if not d['g']])
print([d['n'] for d in out if d['f']])
