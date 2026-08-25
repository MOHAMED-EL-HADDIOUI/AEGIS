# 11 — Forensics and ML

Forensics is **software that returns numbers**, wrapped for agents. The LLM is the dispatcher.

## 1. Statistical tests

### GRIM

For means of integer items: check whether `mean * N` can be an integer sum.

Tool: `grim_test(mean, n, n_decimals, scale_min, scale_max) → {possible: bool, nearest, receipt}`.

### Range / SD sanity

SD > range/2 flags; negative N; percentages that cannot be counts given N.

### Table parser

PDF tables → dataframe. This will fail often. Track `parse_ok`. Failed parse = no silent skip; Finding `table_parse_failed`.

### What v0 does not do

Full p-curve across a literature, SPRITE reconstruction, raw-data re-analysis. Document as future tools.

---

## 2. Image forensics

Pipeline per figure:

1. Extract from PDF (pdfimages / docling)
2. `phash` + `dhash` + `whash`
3. Cluster within corpus (Hamming radius threshold)
4. Optional embedding (CLIP) for near-duplicates that survive hash
5. Optional copy-move (classical CV) on high-stakes papers

Finding: `duplicate_figure` with both paper ids, distance, side-by-side URIs.

**Never** auto-call this “fraud.” Language: “near-duplicate figures detected across papers X and Y.”

---

## 3. Stylometry and mill features

Features (gold table):

- type-token ratio, template n-gram hits (maintain a small lexicon of mill phrases)
- author productivity burst
- email domain / affiliation churn (if present)
- reference overlap with known mill clusters (if you seed them)
- GROBID: abnormal author count vs field

Output a **feature vector + explanation**, not a binary “mill.”

---

## 4. Graph ML

v0.2:

Node features from `gold.author_features` / `paper_features`.
Model: GraphSAGE or simple logistic on handcrafted motifs (cheaper, explainable).

Motifs:

- unusually dense bidirectional citation among a small author set
- papers with high self-citation fraction
- component of papers sharing near-duplicate figures

Prefer **explainable motifs in v0** over a 3-layer GNN you cannot defend in interview. Add GNN when you have labels.

Labels: retracted / known mill lists / planted gold. Extremely imbalanced — use PR-AUC, not accuracy.

---

## 5. Contamination scout

Checks:

1. Document in retraction set (exact DOI / title match / hash)
2. Dataset card mentions retracted sources
3. n-gram overlap with a small **synthetic reference set** (optional)
4. Embedding nearest neighbors that are known synthetic (if you have them)
5. “Train/test leakage” for eval datasets: exact string match of benchmark items inside papers (fun, CV-relevant)

Calibrate detector scores on gold. A raw “AI detector” API is **not** enough for a verdict; it can be a feature.

---

## 6. Language of findings (legal / ethical)

Allowed: “integrity risk,” “duplicate figure,” “GRIM-inconsistent mean,” “depends on retracted DOI.”

Not allowed as system voice: “The author committed fraud.”

The Judge’s `actions` can include `refer_to_human_integrity_office` as a **suggestion**, not a notification sent to anyone in v0.

---

## Implementation map

```text
packages/forensics/
  grim.py
  sanity.py
  tables.py
  image_hash.py
  motifs.py
  contamination.py
  features.py
```

100% unit tests with known examples (GRIM has published examples). Agents should not be required to pass those tests — the library should.

---

## GPU

v0 can be CPU-only if you skip CLIP and GNN. Image hash is enough for a demo wow-moment if you plant a duplicated figure in the corpus.
