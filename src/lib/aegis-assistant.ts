/**
 * AEGIS AI Assistant — intelligent integrity assistant & copilot.
 *
 * Provides contextual AI guidance across scientific integrity forensics,
 * paper mill detection, statistical anomalies (GRIM, p-curve), dataset/model
 * contamination, citation cartels, and AEGIS build bible architecture.
 *
 * Backed by XAI model (grok-3-mini) when XAI_API_KEY is configured, with a
 * comprehensive local domain knowledge fallback engine when offline.
 */

import type { TargetType } from "../aegis/types";

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface AiAssistantResponse {
  answer: string;
  source: "xai-grok" | "local-knowledge-engine";
  suggestedPrompts?: string[];
  relatedDocs?: Array<{ slug: string; title: string }>;
  suggestedTargets?: Array<{ type: TargetType; id: string; label: string }>;
}

const SYSTEM_PROMPT =
  "You are the AEGIS AI Integrity Assistant, an expert copilot for scientific research integrity, " +
  "academic forensics, paper mill detection, and AI training dataset/model contamination. " +
  "You assist researchers, journal editors, and evaluators in understanding statistical tests (GRIM, p-curve), " +
  "citation cartels, image duplication (dHash), and how the AEGIS eight-agent swarm investigates claims. " +
  "Provide concise, evidence-based, technically precise answers with clear markdown formatting.";

const KNOWLEDGE_BASE: Array<{
  keywords: string[];
  title: string;
  docSlug: string;
  answer: string;
  suggestedPrompts: string[];
  suggestedTargets?: Array<{ type: TargetType; id: string; label: string }>;
}> = [
  {
    keywords: ["grim", "granularity", "mean", "lattice", "brown", "heathers"],
    title: "GRIM Test & Statistical Granularity",
    docSlug: "11-FORENSICS",
    answer:
      "### GRIM (Granularity-Related Inconsistency of Means) Test\n\n" +
      "The **GRIM test** (Brown & Heathers, 2017) verifies whether reported means of integer-based items (such as Likert scales, counts, or binary answers) are mathematically possible given sample size $N$.\n\n" +
      "- **Mathematical Principle**: For integer responses, the sum $S = \\sum_{i=1}^N x_i$ is an integer. Therefore, the true mean $M = S/N$ must have fractional parts matching $k/N$ for some integer $k$.\n" +
      "- **Lattice Resolution**: For sample size $N=24$, allowable means can only occur in increments of $1/24 \\approx 0.04167$.\n" +
      "- **AEGIS Implementation**: The `forensic-statistician` agent evaluates all reported empirical claims against the legal GRIM lattice, flagging impossible combinations (e.g. $M = 4.29$ with $N = 25$ requires sum $S = 107.25$, which is impossible for whole-number data).",
    suggestedPrompts: [
      "How does p-curve analysis detect p-hacking?",
      "Test pap_a001 in the Cockpit for GRIM violations",
      "What are the limitations of the GRIM test?",
    ],
    suggestedTargets: [{ type: "paper", id: "pap_a001", label: "pap_a001 (GRIM violation demo)" }],
  },
  {
    keywords: ["p-curve", "pcurve", "p-value", "hacking", "simonsohn", "significant"],
    title: "p-Curve Analysis & Significance Clustering",
    docSlug: "11-FORENSICS",
    answer:
      "### p-Curve Analysis (Simonsohn, Nelson, & Simmons, 2014)\n\n" +
      "**p-Curve analysis** examines the distribution of statistically significant results ($p < .05$) across independent tests in a paper:\n\n" +
      "- **True Effect**: Right-skewed distribution with more $p$-values near $.01$ than near $.049$.\n" +
      "- **Null Effect (No Evidential Value)**: Uniform distribution between $.00$ and $.05$.\n" +
      "- **p-Hacking / Selective Reporting**: Left-skewed cluster piling up suspiciously in the $.041 - .049$ threshold window.\n\n" +
      "In AEGIS, the `forensic-statistician` extracts all claims with $p$-values, computes the binomial and z-score likelihood of the distribution, and raises high-severity alerts when $p$-hacking clusters are detected.",
    suggestedPrompts: [
      "How does AEGIS detect citation cartels?",
      "Test pap_b001 in the Cockpit for p-curve clustering",
      "How are claims extracted from preprints?",
    ],
    suggestedTargets: [{ type: "paper", id: "pap_b001", label: "pap_b001 (p-curve anomaly demo)" }],
  },
  {
    keywords: ["cartel", "citation", "clique", "loop", "circular", "in-degree", "closedness"],
    title: "Citation Cartels & Coordinated Rings",
    docSlug: "07-CITATION-CARTELS",
    answer:
      "### Citation Cartels & Mutual Reciprocity Rings\n\n" +
      "Citation cartels are coordinated networks where authors or editorial boards systematically cite one another's papers to artificially inflate citation counts and journal impact factors.\n\n" +
      "- **Closedness Metric**: Ratio of internal citations within a suspect cluster to total citations.\n" +
      "- **Co-authorship Gap**: Cartels often exchange citations between groups that never collaborate on papers to obscure direct association.\n" +
      "- **AEGIS `provenance-tracer`**: Analyzes the multi-hop knowledge graph (`aeg_edges`) across authors, institutions, and journals, identifying citation loops with high closedness ($> 0.65$).",
    suggestedPrompts: [
      "How does AEGIS evaluate foundation model contamination?",
      "Examine pap_g04 citation cartel hub in the Cockpit",
      "What is the Invalidation Blast Radius?",
    ],
    suggestedTargets: [{ type: "paper", id: "pap_g04", label: "pap_g04 (Citation cartel hub)" }],
  },
  {
    keywords: ["contamination", "benchmark", "leakage", "shingle", "model", "dataset"],
    title: "Dataset & Model Contamination Scout",
    docSlug: "09-CONTAMINATION",
    answer:
      "### Training Data & Benchmark Contamination\n\n" +
      "Contamination occurs when test sets or evaluation benchmarks leak into training datasets for AI models, yielding deceptively high benchmark scores.\n\n" +
      "- **Shingle Overlap**: AEGIS generates character/word $n$-grams (shingles) to compute Jaccard similarity between dataset splits.\n" +
      "- **Lineage Tracing**: Traces model weights back to source datasets through the graph (`trained_on` relations).\n" +
      "- **`contamination-scout` Agent**: Identifies contaminated models and calculates risk propagation across downstream fine-tuned checkpoints.",
    suggestedPrompts: [
      "How does the eight-agent swarm work?",
      "Inspect mdl_g01 contaminated model in Cockpit",
      "What is dHash perceptual fingerprinting?",
    ],
    suggestedTargets: [{ type: "model", id: "mdl_g01", label: "mdl_g01 (Contaminated lineage)" }],
  },
  {
    keywords: ["swarm", "agent", "orchestrator", "investigation", "roster", "debate"],
    title: "Eight-Agent Swarm & Adversarial Debate",
    docSlug: "06-INVESTIGATOR-SWARM",
    answer:
      "### AEGIS 8-Agent Swarm Architecture\n\n" +
      "AEGIS runs an asynchronous, paced pipeline of specialized investigators:\n\n" +
      "1. **Ingestor**: Resolves DOI/identifiers and fetches metadata/abstracts.\n" +
      "2. **Claim Extractor**: Identifies empirical claims, metrics, $p$-values, and sample sizes.\n" +
      "3. **Retraction Scanner**: Matches against Retraction Watch / OpenAlex retraction records.\n" +
      "4. **Provenance Tracer**: Explores author recidivism networks and citation cartel loops.\n" +
      "5. **Forensic Statistician**: Executes GRIM and p-curve consistency tests.\n" +
      "6. **Duplication Detector**: Runs perceptual image hashing (dHash) and text similarity.\n" +
      "7. **Contamination Scout**: Inspects benchmark leakage in AI models and datasets.\n" +
      "8. **Red/Blue Debate & Judge**: Formulates adversarial arguments and bounds final integrity score (0-100).",
    suggestedPrompts: [
      "How to run AEGIS-Bench evaluation?",
      "How does the LLM Judge ensure safety?",
      "Open the Integrity Cockpit",
    ],
  },
];

export async function askAssistant(
  prompt: string,
  _context?: { targetType?: string; targetId?: string },
): Promise<AiAssistantResponse> {
  const query = prompt.trim();
  const qLower = query.toLowerCase();

  // 1. Try XAI LLM if configured
  if (process.env.XAI_API_KEY) {
    try {
      const model = process.env.XAI_MODEL ?? "grok-3-mini";
      const res = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${process.env.XAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 800,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: query },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (res.ok) {
        const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = body.choices?.[0]?.message?.content;
        if (content && content.trim().length > 0) {
          return {
            answer: content.trim(),
            source: "xai-grok",
            suggestedPrompts: [
              "How does AEGIS detect paper mills?",
              "What is the GRIM test?",
              "Explain citation cartel closedness",
            ],
          };
        }
      }
    } catch {
      // Fall through to deterministic domain knowledge engine
    }
  }

  // 2. Intelligent Domain Knowledge Engine Fallback
  for (const entry of KNOWLEDGE_BASE) {
    if (entry.keywords.some((k) => qLower.includes(k))) {
      return {
        answer: entry.answer,
        source: "local-knowledge-engine",
        suggestedPrompts: entry.suggestedPrompts,
        relatedDocs: [{ slug: entry.docSlug.toLowerCase(), title: entry.title }],
        suggestedTargets: entry.suggestedTargets,
      };
    }
  }

  // Generic fallback with system overview
  return {
    answer:
      "### AEGIS Research Integrity Copilot\n\n" +
      `I can help you analyze scientific papers, explore forensic methods, or navigate the AEGIS platform.\n\n` +
      "**Key Areas You Can Ask About**:\n" +
      "- **Statistical Forensics**: GRIM test, Simonsohn p-curve analysis, sample-size inconsistencies.\n" +
      "- **Network Analysis**: Citation cartels, author recidivism networks, retracted paper blast radius.\n" +
      "- **AI & Benchmark Integrity**: Training dataset contamination, benchmark leakage, model provenance.\n" +
      "- **Live Investigations**: Fanning out the 8-agent swarm in the `/cockpit`.\n\n" +
      "Try asking a specific question or select one of the suggested prompts below:",
    source: "local-knowledge-engine",
    suggestedPrompts: [
      "How does the GRIM test work?",
      "How to detect citation cartels?",
      "Explain p-curve analysis for p-hacking",
      "What is the eight-agent swarm?",
    ],
    relatedDocs: [
      { slug: "00-START-HERE", title: "AEGIS Spec Overview" },
      { slug: "11-FORENSICS", title: "Forensic Statistics" },
    ],
  };
}
