import json, sys, collections
sys.path.insert(0,'/home/claude/work/build')
from enc import encoders
PICK=dict(hau='hau_NG',lvs='lav',swh='swh',oci='prv',twi='aka_asante',azj='azj_latn',bos='bos_latn',chr='chr_cased',cmn='cmn_hans',deu='deu_1996',ell='ell_monotonic',hat='hat_kreyol',hus='hus',zlm='mly_latn',nya='nya_chechewa',frp='oci_1',por='por_BR',ron='ron_2006',srp='srp_cyrl',tso='tso_MZ',tuk='tuk_latn',uig='uig_arab',uzn='uzn_latn')
R=[r for r in json.load(open('build/udhr_a1_all.json')) if r['stage']>=4 and r['iso']!='und']
g=collections.defaultdict(list)
for r in R: g[r['iso']].append(r)
chosen=[]
for iso,v in g.items():
    if iso in PICK: c=[x for x in v if x['f']==PICK[iso]][0]
    else:
        m=[x for x in v if x['f']==iso]; c=m[0] if m else min(v,key=lambda x:(len(x['n']),x['f']))
    chosen.append(c)
E,hf=encoders()
bad=0
for c in chosen:
    for k,e in E.items(): c[k]=len(e.encode(c['t']))
    h=len(hf.encode(c['t'],add_special_tokens=False).ids)
    if h!=c['ll']: bad+=1; print('LLAMA DISAGREE',c['f'],h,c['ll'])
print(len(chosen),'languages; tiktoken-vs-HF Llama disagreements:',bad)
json.dump(chosen,open('build/chosen.json','w'),ensure_ascii=False)
