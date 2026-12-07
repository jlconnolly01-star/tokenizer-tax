import gzip,sys
sys.path.insert(0,'/home/claude/work/build')
from vocab import ranks
from llama import ranks as lranks
def pack(items): 
    b=bytearray()
    for t in items: b.append(len(t)); b+=t
    return gzip.compress(bytes(b),9)
for k in ('k4','k4o'):
    r=ranks(k); items=[t for t,_ in sorted(r.items(),key=lambda x:x[1])]
    assert [i for _,i in sorted(r.items(),key=lambda x:x[1])]==list(range(len(items)))
    open(f'/home/claude/work/site/data/{k}.bin','wb').write(pack(items))
lr,_=lranks(); items=[t for t,i in sorted(lr.items(),key=lambda x:x[1]) if i>=100000]
assert len(items)==28000 and max(len(t) for t in items)<256
open('/home/claude/work/site/data/llama-extra.bin','wb').write(pack(items))
