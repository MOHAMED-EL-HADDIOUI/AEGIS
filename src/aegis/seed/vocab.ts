/**
 * Static vocabulary for the seeded medical-imaging-AI corpus.
 * All institution/venue/funder names are fictional by construction — nothing
 * here maps onto a real organization or real paper.
 */

export const FIRST_NAMES = [
  "Ana", "Luis", "Mei", "Sofia", "Omar", "Nina", "Kofi", "Elena", "Ravi",
  "June", "Marc", "Tessa", "Yuki", "Paulo", "Ingrid", "Dmitri", "Leila",
  "Sam", "Chidi", "Hana",
] as const;

export const LAST_NAMES = [
  "Moretti", "Okafor", "Lindqvist", "Baptiste", "Sharma", "Novak",
  "Ferreira", "Kowalski", "Haddad", "Takahashi", "Silva", "Weber",
  "Ibrahim", "Costa", "Zhang", "Petrova", "Nguyen", "Andersen", "Osei",
  "Rossi",
] as const;

export const INSTITUTIONS = [
  { id: "ins_01", name: "Zurich Center for Medical AI", country: "CH" },
  { id: "ins_02", name: "St. Aubin University Hospital", country: "FR" },
  { id: "ins_03", name: "Kyoto Imaging Institute", country: "JP" },
  { id: "ins_04", name: "Toronto Vector Health", country: "CA" },
  { id: "ins_05", name: "Sao Paulo Bioinformatics Group", country: "BR" },
  { id: "ins_06", name: "Seoul MedVision Labs", country: "KR" },
  { id: "ins_07", name: "Uppsala Diagnostic Systems", country: "SE" },
  { id: "ins_08", name: "Cape Radiology Collective", country: "ZA" },
] as const;

export const FUNDERS = [
  { id: "fnd_01", name: "European Research Council (demo grant)", flagged: 0 },
  { id: "fnd_02", name: "National Imaging Foundation", flagged: 0 },
  { id: "fnd_03", name: "Global Health Diagnostics Trust", flagged: 0 },
  { id: "fnd_04", name: "Cancer Imaging Consortium", flagged: 0 },
  { id: "fnd_05", name: "Swiss Data Science Program", flagged: 0 },
  { id: "fnd_06", name: "Pacific Research Endowment", flagged: 0 },
  { id: "fnd_07", name: "University Internal Seed Fund", flagged: 0 },
  // Predatory — flagged publicly; funding_conflict signal source.
  {
    id: "fnd_fest",
    name: "Foundation for Emerging Science & Technology (FEST)",
    flagged: 1,
  },
] as const;

export const SOURCES = [
  { id: "src_openalex", name: "OpenAlex (snapshot)", kind: "index", reliability: 88 },
  { id: "src_pubmed", name: "PubMed/MEDLINE snapshot", kind: "index", reliability: 92 },
  { id: "src_arxiv", name: "arXiv (q-bio)", kind: "preprint", reliability: 74 },
  { id: "src_doaj", name: "DOAJ mirror", kind: "journal", reliability: 55 },
] as const;

export const VENUES_REPUTABLE = [
  "Journal of Medical Imaging Informatics",
  "Annals of Computational Diagnostics",
  "Transactions on Clinical Vision",
  "Medical Image Analysis Letters",
  "Proc. MICCAI-X (fictional)",
] as const;

export const VENUES_PREDATORY = [
  "International Journal of Advanced Multidisciplinary Research",
  "World Journal of Scientific Breakthroughs",
] as const;

export const CONDITIONS = [
  "glioblastoma",
  "diabetic retinopathy",
  "pneumothorax",
  "pulmonary fibrosis",
  "breast lesion",
  "cardiac arrhythmia",
] as const;

export const MODALITIES = ["MRI", "CT", "ultrasound", "X-ray", "histopathology"] as const;

export const METRICS = ["dice", "auroc", "sensitivity", "accuracy"] as const;

export const APPROACHES = [
  "a transformer-based segmenter",
  "an ensemble classifier",
  "a weakly supervised detector",
  "a diffusion reconstruction model",
  "a graph neural network",
  "a self-distilled convolutional network",
  "a retrieval-augmented triage system",
  "a curriculum-trained vision-language model",
] as const;

/** Shared recycled blocks — one set per paper mill. */
export const MILL_BLOCKS: readonly (readonly string[])[] = [
  [
    "In the present study, we systematically investigate the proposed framework.",
    "It is worth noting that these results play a crucial role in advancing the field.",
    "In conclusion, this study highlights the effectiveness of the method, and further research is warranted to validate these findings.",
  ],
  [
    "The present work provides a comprehensive overview of the proposed pipeline.",
    "It is worth noting that the proposed scheme underscores the importance of rigorous evaluation.",
    "In conclusion, this study highlights the superiority of the approach; further research is warranted to explore generalization.",
  ],
  [
    "In the present study, we systematically evaluate the introduced architecture.",
    "It plays a crucial role in the broader landscape and delves into the underlying mechanisms.",
    "In conclusion, this study highlights the promise of the framework, and further research is warranted to confirm these observations.",
  ],
];

export const RETRACTION_REASONS = [
  "Duplicate figures detected across unrelated manuscripts.",
  "Undisclosed conflicts of interest; authorship dispute.",
  "Statistical errors invalidate the main conclusions.",
  "Data availability could not be verified by the publisher.",
  "Image forensics revealed spliced Western-style panels.",
] as const;
