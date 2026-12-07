from tokenizers import Tokenizer
import json
TJ='/home/claude/work/npm/node_modules/@lenml/tokenizer-llama3/models/tokenizer.json'
def load(): return Tokenizer.from_file(TJ)
def byte_decoder():
    bs=list(range(ord("!"),ord("~")+1))+list(range(ord("¡"),ord("¬")+1))+list(range(ord("®"),ord("ÿ")+1))
    cs=bs[:];n=0
    for b in range(256):
        if b not in bs: bs.append(b);cs.append(256+n);n+=1
    return {chr(c):b for b,c in zip(bs,cs)}
def ranks():
    j=json.load(open(TJ)); bd=byte_decoder()
    return {bytes(bd[ch] for ch in tok):i for tok,i in j['model']['vocab'].items()}, j
if __name__=='__main__':
    t=load()
    print(t.encode('Hello world!',add_special_tokens=False).ids)
    r,j=ranks(); print('vocab',len(r),'added',len(j['added_tokens']), j['pre_tokenizer']['pretokenizers'][0] if 'pretokenizers' in j['pre_tokenizer'] else j['pre_tokenizer'])
    import sys; sys.path.insert(0,'build'); from vocab import ranks as oai
    k4=oai('k4'); inv={v:k for k,v in k4.items()}; li={v:k for k,v in r.items()}
    same=sum(1 for i in range(100000) if inv.get(i)==li.get(i)); print('first 100000 identical to GPT-4 vocab:',same)
