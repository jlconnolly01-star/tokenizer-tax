/* ============================================================
   The three tokenizers, running inside the page.

   k4  = cl100k_base  (GPT-4, GPT-3.5)       OpenAI, ~100k tokens
   k4o = o200k_base   (GPT-4o and later)     OpenAI, ~200k tokens
   ll  = Llama 3                             Meta,   128k tokens

   The OpenAI vocabularies were rebuilt byte for byte from OpenAI's
   published files (their SHA-256 fingerprints match). Llama 3's first
   100,000 tokens are identical to cl100k's, so only its 28,000 extra
   tokens ship separately and get appended here.

   Vocabulary files are gzip(len, bytes, len, bytes, ...), one token
   per rank, in rank order.

   The "i" flag is avoided in the patterns on purpose, because under the
   "u" flag it would let \p{Lu} match lowercase letters. Case-insensitive
   contractions are spelled out instead.
   ============================================================ */

export const PATTERNS = {
  k4: /'(?:[sdmtSDMT]|[lL][lL]|[vV][eE]|[rR][eE])|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s+$|\s*[\r\n]|\s+(?!\S)|\s/gu,
  k4o: /[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]*[\p{Ll}\p{Lm}\p{Lo}\p{M}]+(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])?|[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]+[\p{Ll}\p{Lm}\p{Lo}\p{M}]*(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])?|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n/]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu,
  ll: /'(?:[sS]|[tT]|[rR][eE]|[vV][eE]|[mM]|[lL][lL]|[dD])|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu,
};

const RANK_MAX = Number.MAX_SAFE_INTEGER;

function latin1(bytes, from = 0, to = bytes.length){
  let s = "";
  for (let i = from; i < to; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

async function gunzipIfNeeded(u8){
  // GitHub Pages may or may not unzip the file on the way in. Check the magic bytes.
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return u8;
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function parseVocab(raw){
  const buf = await gunzipIfNeeded(new Uint8Array(raw));
  const dec = [];
  let i = 0;
  while (i < buf.length){
    const n = buf[i++];
    dec.push(buf.subarray(i, i + n));
    i += n;
  }
  return dec;
}

function indexVocab(dec){
  const enc = new Map();
  for (let r = 0; r < dec.length; r++) enc.set(latin1(dec[r]), r);
  return { enc, dec };
}

export function makeTokenizer(dec, pattern){
  const { enc } = indexVocab(dec);
  const te = new TextEncoder();

  function bytePairMerge(piece, key){
    const parts = [];
    let minRank = RANK_MAX, minIdx = -1;
    for (let i = 0; i < piece.length - 1; i++){
      const r = enc.get(key.slice(i, i + 2));
      const rank = r === undefined ? RANK_MAX : r;
      if (rank < minRank){ minRank = rank; minIdx = i; }
      parts.push([i, rank]);
    }
    parts.push([piece.length - 1, RANK_MAX]);
    parts.push([piece.length, RANK_MAX]);

    const getRank = i => {
      if (i + 3 < parts.length){
        const r = enc.get(key.slice(parts[i][0], parts[i + 3][0]));
        return r === undefined ? RANK_MAX : r;
      }
      return RANK_MAX;
    };

    while (minRank !== RANK_MAX){
      const i = minIdx;
      if (i > 0) parts[i - 1][1] = getRank(i - 1);
      parts[i][1] = getRank(i);
      parts.splice(i + 1, 1);
      minRank = RANK_MAX; minIdx = -1;
      for (let j = 0; j < parts.length - 1; j++){
        if (parts[j][1] < minRank){ minRank = parts[j][1]; minIdx = j; }
      }
    }

    const out = [];
    for (let j = 0; j < parts.length - 1; j++){
      out.push(enc.get(key.slice(parts[j][0], parts[j + 1][0])));
    }
    return out;
  }

  function encode(text){
    const ids = [];
    pattern.lastIndex = 0;
    for (const m of text.matchAll(pattern)){
      const piece = te.encode(m[0]);
      const key = latin1(piece);
      const whole = enc.get(key);
      if (whole !== undefined){ ids.push(whole); continue; }
      for (const id of bytePairMerge(piece, key)) ids.push(id);
    }
    return ids;
  }

  /* Chips: the shortest runs of tokens that decode to complete characters,
     as [text, tokenCount]. A count above 1 means one character had to be
     assembled from byte fragments. */
  function groups(text){
    const ids = encode(text);
    const strict = new TextDecoder("utf-8", { fatal: true });
    const out = [];
    let buf = [], n = 0;
    for (const id of ids){
      for (const b of dec[id]) buf.push(b);
      n++;
      let s;
      try { s = strict.decode(new Uint8Array(buf)); } catch { continue; }
      out.push([s, n]);
      buf = []; n = 0;
    }
    if (buf.length) out.push([new TextDecoder().decode(new Uint8Array(buf)), n]);
    return { count: ids.length, groups: out };
  }

  return { encode, groups, size: dec.length };
}

/* Load all three. `fetchBytes(name)` returns an ArrayBuffer for a file in data/. */
export async function loadAll(fetchBytes, onReady = () => {}){
  const TK = {};
  const k4o = await parseVocab(await fetchBytes("k4o.bin"));
  TK.k4o = makeTokenizer(k4o, PATTERNS.k4o); onReady("k4o", TK);
  const k4 = await parseVocab(await fetchBytes("k4.bin"));
  TK.k4 = makeTokenizer(k4, PATTERNS.k4); onReady("k4", TK);
  const extra = await parseVocab(await fetchBytes("llama-extra.bin"));
  TK.ll = makeTokenizer(k4.slice(0, 100000).concat(extra), PATTERNS.ll); onReady("ll", TK);
  return TK;
}
