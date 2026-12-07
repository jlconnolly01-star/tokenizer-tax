import asyncio, json
from playwright.async_api import async_playwright
L={d['i']:d for d in json.load(open('site/data/langs.json'))}
EN=L['eng']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1280,'height':900})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') else None)
        await pg.goto('http://localhost:8765/index.html',wait_until='networkidle')
        await pg.wait_for_function("document.getElementById('status').classList.contains('live')",timeout=60000)
        ok=True
        for k,label in (('k4','GPT-4'),('ll','Llama 3'),('k4o','GPT-4o')):
            await pg.click(f'.seg button[data-tk="{k}"]'); await pg.wait_for_timeout(900)
            am=await pg.inner_text('#d-am-n'); en=await pg.inner_text('#d-en-n')
            cost=await pg.inner_text('#c-cost'); summ=await pg.inner_text('#summary')
            pk=await pg.inner_text('#pk-r')
            exp_cost=f"${L['amh'][k]/EN[k]:.2f}"
            good = am.split()[0]==str(L['amh'][k]) and en.split()[0]==str(EN[k]) and cost==exp_cost
            ok&=good
            print(label,'| duel',am.split()[0],en.split()[0],'| bill',cost,'expected',exp_cost,'|',summ,'| pick:',pk.replace('\n',' '),'| OK' if good else '| MISMATCH')
            # count chips in duel equals token count
            n=await pg.evaluate("[...document.querySelectorAll('#d-am .chip')].reduce((s,c)=>s+(+c.style.getPropertyValue('--n')||1),0)")
            print('   chip-sum for Amharic =',n, 'tokens', L['amh'][k], 'OK' if n==L['amh'][k] else 'MISMATCH'); ok&= n==L['amh'][k]
        # table search + open row
        await pg.fill('#q','yoruba'); await pg.wait_for_timeout(300)
        rows=await pg.query_selector_all('#tbody tr.row'); print('search yoruba rows:',len(rows))
        await rows[0].click(); await pg.wait_for_timeout(300)
        print('detail:',(await pg.inner_text('#tbody tr.detail .dmeta')))
        await pg.fill('#q',''); await pg.click('#filters button[data-f="feat"]'); await pg.wait_for_timeout(300)
        print('feat rows:',len(await pg.query_selector_all('#tbody tr.row')))
        await pg.click('#filters button[data-f="all"]'); await pg.click('#more'); await pg.wait_for_timeout(300)
        print('all rows:',len(await pg.query_selector_all('#tbody tr.row')))
        # bill: Burmese, $2.50, 8000
        await pg.select_option('#c-lang','mya'); await pg.fill('#c-rate','2.50'); await pg.dispatch_event('#c-rate','input'); await pg.select_option('#c-win','8000'); await pg.wait_for_timeout(300)
        print('bill:',await pg.inner_text('.calc-out'))
        r=L['mya']['k4o']/EN['k4o']; print('   expected cost', f"${2.5*r:.2f}", 'fit', round(8000/r))
        # type in lab
        await pg.fill('#box','Hello, Blacksburg! Go Hokies 🦃'); await pg.dispatch_event('#box','input'); await pg.wait_for_timeout(300)
        print('lab tokens:',await pg.inner_text('#st-tok'),'chars',await pg.inner_text('#st-chr'))
        # map click on Amharic dot location
        await pg.evaluate("window.scrollTo(0,0)")
        print('errors:',errs); print('ALL OK' if ok else 'SOME MISMATCH')
        await b.close()
asyncio.run(main())
