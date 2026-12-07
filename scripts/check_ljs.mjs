import fs from 'fs';
import llama3Tokenizer from '/home/claude/work/npm/node_modules/llama3-tokenizer-js/bundle/llama3-tokenizer-with-baked-data.js';
const C=JSON.parse(fs.readFileSync('/home/claude/work/build/chosen.json','utf8'));
let bad=0;
for(const c of C){const n=llama3Tokenizer.encode(c.t,{bos:false,eos:false}).length; if(n!==c.ll){bad++; if(bad<6) console.log('diff',c.f,n,c.ll);}}
console.log(C.length,'checked with llama3-tokenizer-js, disagreements:',bad);
