import os, sys, tiktoken
os.environ['TIKTOKEN_CACHE_DIR']='/home/claude/work/tiktoken_cache'
sys.path.insert(0,'/home/claude/work/build')
LLAMA_PAT=r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
def encoders():
    from llama import ranks, load
    r,_=ranks()
    ll=tiktoken.Encoding('llama3',pat_str=LLAMA_PAT,mergeable_ranks=r,special_tokens={})
    return {'k4':tiktoken.get_encoding('cl100k_base'),'k4o':tiktoken.get_encoding('o200k_base'),'ll':ll}, load()
