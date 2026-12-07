import base64, hashlib, os, sys
sys.path.insert(0,'build')
from vocab import ranks
cache='/home/claude/work/tiktoken_cache'; os.makedirs(cache,exist_ok=True)
urls={'k4':("https://openaipublic.blob.core.windows.net/encodings/cl100k_base.tiktoken","223921b76ee99bde995b7ff738513eef100fb51d18c93597a113bcffe865b2a7"),
      'k4o':("https://openaipublic.blob.core.windows.net/encodings/o200k_base.tiktoken","446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d")}
for k,(url,h) in urls.items():
    r=ranks(k)
    data=b''.join(base64.b64encode(t)+b' '+str(i).encode()+b'\n' for t,i in sorted(r.items(),key=lambda x:x[1]))
    got=hashlib.sha256(data).hexdigest()
    print(k, 'MATCHES OpenAI official file' if got==h else 'MISMATCH '+got)
    open(os.path.join(cache,hashlib.sha1(url.encode()).hexdigest()),'wb').write(data)
