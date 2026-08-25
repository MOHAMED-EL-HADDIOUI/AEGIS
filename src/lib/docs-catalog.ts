export type DocSection =
  | "Foundation"
  | "System"
  | "Intelligence"
  | "Product"
  | "Build"
  | "Launch";

export type DocChapter = {
  slug: string;
  file: string;
  number: string;
  title: string;
  blurb: string;
  section: DocSection;
};

export const sections: DocSection[] = [
  "Foundation",
  "System",
  "Intelligence",
  "Product",
  "Build",
  "Launch",
];

export const chapters: DocChapter[] = [
  {
    slug: "start-here",
    file: "00-START-HERE.md",
    number: "00",
    title: "Start here",
    blurb: "How to use this bible, v0.1 scope, and the product rules.",
    section: "Foundation",
  },
  {
    slug: "vision",
    file: "01-VISION.md",
    number: "01",
    title: "Vision and mission",
    blurb: "North-star question, users, positioning, and non-goals.",
    section: "Foundation",
  },
  {
    slug: "problem",
    file: "02-PROBLEM.md",
    number: "02",
    title: "The problem",
    blurb: "Paper mills, dead retractions, model collapse — why now.",
    section: "Foundation",
  },
  {
    slug: "concepts",
    file: "03-CONCEPTS.md",
    number: "03",
    title: "Concepts and glossary",
    blurb: "Claims, dossiers, integrity states, memory layers.",
    section: "Foundation",
  },
  {
    slug: "architecture",
    file: "04-ARCHITECTURE.md",
    number: "04",
    title: "System architecture",
    blurb: "Four planes, C4 containers, case runtime, scaling path.",
    section: "System",
  },
  {
    slug: "data-model",
    file: "05-DATA-MODEL.md",
    number: "05",
    title: "Data model",
    blurb: "Lakehouse tables, OLTP, findings, scoring rule.",
    section: "System",
  },
  {
    slug: "knowledge-graph",
    file: "06-KNOWLEDGE-GRAPH.md",
    number: "06",
    title: "Knowledge graph",
    blurb: "Cypher schema, invalidation walks, GraphRAG node cards.",
    section: "System",
  },
  {
    slug: "big-data",
    file: "07-BIG-DATA.md",
    number: "07",
    title: "Big data pipeline",
    blurb: "Connectors, medallion lake, contracts, demo-data.",
    section: "System",
  },
  {
    slug: "agents",
    file: "08-AGENTS.md",
    number: "08",
    title: "Agents",
    blurb: "Roster, contracts, MCP tools, model routing.",
    section: "Intelligence",
  },
  {
    slug: "orchestration",
    file: "09-ORCHESTRATION.md",
    number: "09",
    title: "Orchestration",
    blurb: "LangGraph, budgets, debate, tracing, HITL.",
    section: "Intelligence",
  },
  {
    slug: "retrieval",
    file: "10-RETRIEVAL.md",
    number: "10",
    title: "Retrieval and GraphRAG",
    blurb: "Hybrid search, rerank, grounding, retraction recall.",
    section: "Intelligence",
  },
  {
    slug: "forensics",
    file: "11-FORENSICS.md",
    number: "11",
    title: "Forensics and ML",
    blurb: "GRIM, image hash, mill motifs, contamination.",
    section: "Intelligence",
  },
  {
    slug: "evaluation",
    file: "12-EVALUATION.md",
    number: "12",
    title: "Evaluation",
    blurb: "aegis-bench gold cases, metrics, injection tests.",
    section: "Intelligence",
  },
  {
    slug: "api",
    file: "13-API.md",
    number: "13",
    title: "API and events",
    blurb: "REST, SSE, CLI, error codes, idempotency.",
    section: "Product",
  },
  {
    slug: "cockpit",
    file: "14-COCKPIT.md",
    number: "14",
    title: "Investigation cockpit",
    blurb: "Timeline, evidence graph, dossier, empty states.",
    section: "Product",
  },
  {
    slug: "tech-stack",
    file: "15-TECH-STACK.md",
    number: "15",
    title: "Tech stack",
    blurb: "Python engine, Kuzu, Qdrant, LangGraph, why each.",
    section: "Build",
  },
  {
    slug: "repo",
    file: "16-REPO.md",
    number: "16",
    title: "Repository structure",
    blurb: "Monorepo layout, Makefile, CI, versioning.",
    section: "Build",
  },
  {
    slug: "implementation",
    file: "17-IMPLEMENTATION.md",
    number: "17",
    title: "12-week plan",
    blurb: "Week-by-week exits, hackathon compression path.",
    section: "Build",
  },
  {
    slug: "connections",
    file: "18-CONNECTIONS.md",
    number: "18",
    title: "How everything connects",
    blurb: "Data flow, id joins, events, failure blast radius.",
    section: "Build",
  },
  {
    slug: "open-source",
    file: "19-OPEN-SOURCE.md",
    number: "19",
    title: "Open source",
    blurb: "Apache-2.0, governance, launch, contribution ramps.",
    section: "Launch",
  },
  {
    slug: "ethics",
    file: "20-ETHICS.md",
    number: "20",
    title: "Ethics and safety",
    blurb: "Dual-use, defamation, licenses, injection, kill switches.",
    section: "Launch",
  },
  {
    slug: "cv",
    file: "21-CV.md",
    number: "21",
    title: "CV and interviews",
    blurb: "Resume bullets, demo script, STAR story.",
    section: "Launch",
  },
  {
    slug: "examples",
    file: "22-EXAMPLES.md",
    number: "22",
    title: "Examples",
    blurb: "JSON schemas, prompts, receipts, Makefile.",
    section: "Launch",
  },
  {
    slug: "checklist",
    file: "23-CHECKLIST.md",
    number: "23",
    title: "Checklist",
    blurb: "Definition of done for v0.1 launch.",
    section: "Launch",
  },
];

export const chaptersBySlug = Object.fromEntries(
  chapters.map((c) => [c.slug, c]),
) as Record<string, DocChapter>;

export const fileToSlug = Object.fromEntries(
  chapters.map((c) => [c.file, c.slug]),
) as Record<string, string>;

export function chapterIndex(slug: string) {
  return chapters.findIndex((c) => c.slug === slug);
}

export function adjacentChapters(slug: string) {
  const i = chapterIndex(slug);
  return {
    prev: i > 0 ? chapters[i - 1] : null,
    next: i >= 0 && i < chapters.length - 1 ? chapters[i + 1] : null,
  };
}

export const COMPLETE_BIBLE_FILE = "AEGIS-COMPLETE-BUILD-BIBLE.md";
