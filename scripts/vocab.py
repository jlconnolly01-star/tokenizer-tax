import re, base64, gzip, json, tiktoken
from tiktoken_ext import openai_public as op
html=open('/home/claude/jlconnolly01-star/tokenizer-tax/index.html',encoding='utf-8').read()
def blob(key):
    m=re.search(r'<script[^>]*id="vocab-%s"[^>]*>(.*?)</script>'%key,html,re.S)
    return m.group(1).strip()
def ranks(key):
    buf=gzip.decompress(base64.b64decode(blob(key)))
    out={};i=0;r=0
    while i<len(buf):
        n=buf[i];i+=1;out[bytes(buf[i:i+n])]=r;r+=1;i+=n
    return out
def get():
    import inspect
    src=inspect.getsource(op)
    k4=ranks('k4'); k4o=ranks('k4o')
    c=op.cl100k_base.__code__  # pattern strings
    # pull pattern from tiktoken's own definitions without downloading files
    pat_cl=re.search(r'def cl100k_base\(\):.*?"pat_str":\s*(r?["\'].*?["\'])\s*,',src,re.S)
    return k4,k4o
if __name__=='__main__':
    k4,k4o=get(); print(len(k4),len(k4o))
    import inspect; src=inspect.getsource(op)
    i=src.find('def cl100k_base'); print(src[i:i+900])
    i=src.find('def o200k_base'); print(src[i-1200:i+900])
