import fs from 'fs';
import { loadAll } from '/home/claude/work/site/tokenizer.js';
const T=JSON.parse(fs.readFileSync('/home/claude/work/build/tests.json','utf8'));
const TK=await loadAll(async n=>fs.readFileSync('/home/claude/work/site/data/'+n));
let bad={k4:0,k4o:0,ll:0},tot=0;
for(const o of T) for(const k of ['k4','k4o','ll']){const n=TK[k].encode(o.t).length; tot+=n; if(n!==o[k]){bad[k]++; if(bad[k]<4) console.log('MISMATCH',k,n,o[k],JSON.stringify(o.t.slice(0,50)));}}
console.log(T.length,'texts,',tot,'tokens compared. mismatches:',bad, 'vocab sizes', TK.k4.size, TK.k4o.size, TK.ll.size);
