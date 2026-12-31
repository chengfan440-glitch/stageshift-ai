// Multinomial Naive Bayes text classifier (local, no external model or API).
// Trained on data/training.json. Usable in both Node (ESM) and the browser.

export function tokenize(text) {
  const words = (text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const feats = [...words];
  for (let i = 0; i + 1 < words.length; i++) feats.push(words[i] + ' ' + words[i + 1]);
  return feats;
}

export class NaiveBayesClassifier {
  constructor() {
    this.labels = [];
    this.vocab = new Set();
    this.logPrior = {};
    this.logLikelihood = {}; // label -> token -> log prob
    this.labelTokenTotal = {};
    this.trained = false;
  }

  train(samples, labels) {
    this.labels = labels;
    const counts = {}; const docCounts = {};
    for (const l of labels) { counts[l] = new Map(); docCounts[l] = 0; }
    for (const s of samples) {
      docCounts[s.label] = (docCounts[s.label] || 0) + 1;
      for (const t of tokenize(s.text)) {
        this.vocab.add(t);
        counts[s.label].set(t, (counts[s.label].get(t) || 0) + 1);
      }
    }
    const totalDocs = samples.length;
    const V = this.vocab.size;
    for (const l of labels) {
      this.logPrior[l] = Math.log(docCounts[l] / totalDocs);
      const total = [...counts[l].values()].reduce((a, b) => a + b, 0);
      this.labelTokenTotal[l] = total;
      this.logLikelihood[l] = {};
      for (const t of this.vocab) {
        this.logLikelihood[l][t] = Math.log(((counts[l].get(t) || 0) + 1) / (total + V));
      }
      // unseen-token fallback (Laplace)
      this.logLikelihood[l]['__UNK__'] = Math.log(1 / (total + V));
    }
    this.trained = true;
    return this;
  }

  classify(text) {
    if (!this.trained) throw new Error('classifier not trained');
    const feats = tokenize(text);
    const known = feats.filter((f) => this.vocab.has(f));
    const scores = {};
    for (const l of this.labels) {
      let s = this.logPrior[l];
      for (const f of feats) s += this.logLikelihood[l][f] ?? this.logLikelihood[l]['__UNK__'];
      scores[l] = s;
    }
    const ranked = [...this.labels].sort((a, b) => scores[b] - scores[a]);
    const best = ranked[0]; const second = ranked[1];
    const margin = scores[best] - scores[second];
    // Evidence: known tokens most characteristic of the winning class.
    const evidence = known
      .map((t) => ({ token: t, score: this.logLikelihood[best][t] - this.logLikelihood[second][t] }))
      .filter((e) => e.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((e) => e.token);
    // Clarify when there is almost no evidence or the top two classes are tied.
    const needsClarification = known.length < 2 || margin < 1.0;
    return { label: best, scores, margin, knownTokenCount: known.length, evidence, needsClarification };
  }
}

export function trainFromData(data) {
  return new NaiveBayesClassifier().train(data.samples, data.labels);
}
