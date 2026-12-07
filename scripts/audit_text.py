import asyncio, json, statistics as st
from playwright.async_api import async_playwright
L=json.load(open('site/data/langs.json')); G=json.load(open('site/data/gray.json')); BY={d['i']:d for d in L}; EN=BY['eng']
r=lambda d,k: d[k]/EN[k]
hw=[d for d in L if d['w']]; nw=[d for d in L if not d['w']]
med=lambda g,k: st.median(r(d,k) for d in g)
exp={
 'living': len({d['g'] for d in L if d['g']})+len(G), 'meas':len(L), 'gray':len(G),
 'wiki': (len(hw),len(nw),round(med(hw,'k4'),2),round(med(nw,'k4'),2),round(med(hw,'k4o'),2),round(med(nw,'k4o'),2),
          round(st.median(1-d['k4o']/d['k4'] for d in hw)*100), round(st.median(1-d['k4o']/d['k4'] for d in nw)*100)),
 'endangered': sum(g[3]>=2 for g in G), 'known': sum(g[3]>=1 for g in G),
 'vi_yo_zh_ru': [round(r(BY[i],'k4o'),1) for i in ('vie','yor','cmn','rus')],
 'strip_meds': (round(st.median(r(d,'k4o') for d in L if d['sc']=='Latin' and d['i']!='eng'),2), round(st.median(r(d,'k4o') for d in L if d['sc']!='Latin'),2)),
 'llama_same': sorted(d['n'] for d in L if d['f'] and d['ll']==d['k4'] and r(d,'k4')>=3),
 'hye': (len(BY['hye']['t'].encode()), BY['hye']['k4'], BY['hye']['k4o']),
 'summary_o': (round(st.median(r(d,'k4o') for d in L if d['i']!='eng'),2), sum(r(d,'k4o')>=2 for d in L if d['i']!='eng')),
}
print(json.dumps(exp,ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1280,'height':900})
        await pg.goto('http://localhost:8765/index.html',wait_until='networkidle')
        await pg.wait_for_function("document.getElementById('status').classList.contains('live')",timeout=60000)
        for sel in ['#count-line','#d-note','#summary','#w-alpha','#strip-cap','#bytes','#w-wiki','#w-llama','#w-llama2','#t-1','#t-2','#wkey']:
            print(sel,'=>',(await pg.inner_text(sel)).replace('\n',' '))
        await b.close()
asyncio.run(main())
