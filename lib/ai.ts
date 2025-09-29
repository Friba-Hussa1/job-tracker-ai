'use client';

/**
 * Robust model loader for @xenova/transformers with a safe fallback.
 * If the model fails to load in the browser, we fall back to a keyword
 * cosine similarity so the app still works.
 */

let extractor: any | null = null;
let loadPromise: Promise<any> | null = null;
let fallback = false;

// ----------------- Model loader -----------------
export async function loadModel() {
  if (fallback) return null;
  if (extractor) return extractor;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const tf = await import('@xenova/transformers');

      // Fetch models from the web; avoid local FS
      if ((tf as any).env) {
        (tf as any).env.allowLocalModels = false;
        const backends = (tf as any).env.backends;
        if (backends?.onnx?.wasm) {
          backends.onnx.wasm.numThreads = 1; // stability
        }
      }

      extractor = await (tf as any).pipeline(
        'feature-extraction',
        'Xenova/all-MiniLM-L6-v2'
      );
      return extractor;
    } catch (e) {
      console.error('Transformers load failed, enabling fallback:', e);
      fallback = true;
      return null;
    }
  })();

  return loadPromise;
}

// ----------------- Normal (model) path -----------------
async function embed(text: string): Promise<number[]> {
  const model = await loadModel();
  if (!model) throw new Error('model-not-available');
  const out = await model((text || '').slice(0, 4000));
  const data = Array.from(out?.data ?? []);
  const dimsArr = out?.dims ?? [];
  const dims = dimsArr[dimsArr.length - 1] ?? 384;
  const tokens = dims ? data.length / dims : 0;

  if (!dims || !tokens || !isFinite(tokens)) return new Array(384).fill(0);

  const vec = new Array(dims).fill(0);
  for (let t = 0; t < tokens; t++) {
    for (let d = 0; d < dims; d++) vec[d] += data[t * dims + d];
  }
  for (let d = 0; d < dims; d++) vec[d] /= tokens;
  return vec;
}

function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i]*b[i]; na += a[i]*a[i]; nb += b[i]*b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

function scoreToPercent(sim: number) {
  return Math.max(0, Math.min(100, Math.round(((sim + 1) / 2) * 100)));
}

// ----------------- Fallback (keyword cosine) -----------------
function tokenize(s: string) {
  return (s.toLowerCase().match(/[a-z0-9\+\#\.]{2,}/g) || []).filter(w => w.length <= 40);
}

function termFreq(tokens: string[]) {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

function cosineMaps(a: Map<string, number>, b: Map<string, number>) {
  const keys = new Set([...a.keys(), ...b.keys()]);
  let dot = 0, na = 0, nb = 0;
  for (const k of keys) {
    const va = a.get(k) ?? 0;
    const vb = b.get(k) ?? 0;
    dot += va * vb; na += va * va; nb += vb * vb;
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

// ----------------- Public API -----------------
export async function computeMatch(jd: string, resume: string) {
  if (!fallback) {
    try {
      const [e1, e2] = await Promise.all([embed(jd), embed(resume)]);
      const sim = cosine(e1, e2);
      return scoreToPercent(sim);
    } catch {
      // if model path fails at runtime, fall back
      fallback = true;
    }
  }
  // Fallback: keyword cosine
  const sim = cosineMaps(termFreq(tokenize(jd)), termFreq(tokenize(resume)));
  // Map [-1..1]~[0..100] style though cosineMaps is >=0; keep same scaling
  return Math.round(sim * 100);
}

export function simpleGapAnalysis(jd: string, resume: string) {
  const tok = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9\+\#\.]{2,}/g)) || []);
  const jdSet = tok(jd), rSet = tok(resume);
  const likely = Array.from(jdSet).filter((k) =>
    /sql|python|java|c\+\+|typescript|javascript|react|node|aws|azure|gcp|docker|kubernetes|ml|ai|nlp|pytorch|tensorflow|excel|tableau|powerbi|api|rest|graphql|git|linux|bash|spark|hadoop|snowflake|databricks/.test(k)
  );
  return likely.filter((k) => !rSet.has(k)).slice(0, 8);
}
