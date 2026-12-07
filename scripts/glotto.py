import csv, collections, json
L={r['ID']:r for r in csv.DictReader(open('dl/glottolog_languages.csv'))}
V=collections.defaultdict(dict)
for r in csv.DictReader(open('dl/values.csv')):
    if r['Parameter_ID'] in ('aes','category'): V[r['Language_ID']][r['Parameter_ID']]=r['Value']
cats=collections.Counter(V[k].get('category') for k,r in L.items() if r['Level']=='language')
aes=collections.Counter(V[k].get('aes') for k,r in L.items() if r['Level']=='language')
print(cats); print(aes)
keep=[]
for k,r in L.items():
    if r['Level']!='language': continue
    if V[k].get('category') not in ('Spoken_L1_Language','Pidgin','Mixed_Language'): continue
    if V[k].get('aes')=='6': continue
    if not r['Latitude']: continue
    keep.append(dict(g=k,n=r['Name'],iso=r['ISO639P3code'],lat=float(r['Latitude']),lon=float(r['Longitude']),aes=V[k].get('aes'),area=r['Macroarea']))
print('living spoken languages with coordinates:',len(keep), 'with ISO:',sum(1 for x in keep if x['iso']))
json.dump(keep,open('build/glotto_living.json','w'))
