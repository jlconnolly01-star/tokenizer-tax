import json, statistics as st
L=json.load(open('/home/claude/work/site/data/langs.json')); G=json.load(open('/home/claude/work/site/data/gray.json'))
en=L[0]; assert en['i']=='eng'
K=('k4','k4o','ll')
r=lambda d,k: d[k]/en[k]
S={}
S['n_meas']=len(L); S['n_gray']=len(G)
for k in K:
    S[f'median_{k}']=round(st.median(r(d,k) for d in L),2)
    S[f'mean_{k}']=round(st.mean(r(d,k) for d in L),2)
    F=[d for d in L if d['f']]; S[f'feat_mean_{k}']=round(st.mean(r(d,k) for d in F),2)
    hw=[d for d in L if d['w']]; nw=[d for d in L if not d['w']]
    S[f'wiki_med_{k}']=round(st.median(r(d,k) for d in hw),2); S[f'nowiki_med_{k}']=round(st.median(r(d,k) for d in nw),2)
    S[f'over2_{k}']=sum(r(d,k)>=2 for d in L); S[f'over3_{k}']=sum(r(d,k)>=3 for d in L)
S['n_wiki']=sum(d['w'] for d in L); S['n_nowiki']=len(L)-S['n_wiki']
# improvement GPT-4 -> GPT-4o (share of tokens saved), per group
def saved(g): return st.median(1-d['k4o']/d['k4'] for d in g)
S['saved_wiki']=round(saved([d for d in L if d['w']])*100,1); S['saved_nowiki']=round(saved([d for d in L if not d['w']])*100,1)
S['gray_endangered']=sum(1 for g in G if g[3]>=2); S['gray_aes_known']=sum(1 for g in G if g[3]>0)
for d in L:
    if d['f']: print(f"{d['n']:11} {d['sc']:14} k4 {r(d,'k4'):5.2f} k4o {r(d,'k4o'):5.2f} ll {r(d,'ll'):5.2f}  tok {d['k4']}/{d['k4o']}/{d['ll']} wiki={d['w']} pop={d['p']}")
print(json.dumps(S,indent=1))
