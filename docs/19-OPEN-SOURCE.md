# 19 — Open source, community, launch

AEGIS is only credible if the **method is inspectable**. Closed “trust scores” are the opposite of the product.

## License

**Apache-2.0** for code.

Why not MIT-only: patent grant is useful when you sit near research institutions. Why not GPL: easier adoption in industry labs (your hiring audience).

Data: the demo slice must respect upstream licenses. OpenAlex is CC0 for the graph; paper abstracts/full texts vary. **Do not republish paywalled PDFs.** Ship metadata + OA subset + synthetic planted papers you wrote.

## Repo hygiene

- `LICENSE`, `NOTICE`, `CITATION.cff`
- `CONTRIBUTING.md`: how to add a tool, an agent, a gold case
- `CODE_OF_CONDUCT.md` (Contributor Covenant)
- `SECURITY.md`: how to report prompt-injection or data leaks
- Issue templates: `bug`, `gold-case`, `connector`, `false-positive`
- Discussions: Q&A vs RFCs

## Governance (lightweight)

You are BDFL until there are two regular contributors.

RFCs required for:

- new integrity_state enum values
- scoring_rule changes
- agent write access to KG
- new high-severity finding kinds (`fraud_accusation` is forbidden)

## What to open-source in v0.1

| Ship | Do not ship |
|---|---|
| Code, prompts, schemas | API keys |
| Gold cases + synthetic PDFs | Paywalled full texts |
| Eval scripts | Scraped emails of authors |
| Architecture bible | Defamatory case studies of living people as “mills” without sources |

## Launch checklist

1. Tag `v0.1.0`
2. README: thesis, demo gif, `make` path, **eval numbers**, limitations
3. Architecture diagram (from Connections)
4. Short blog: “We built an immune system for claims. Here is where agents failed.”
5. Hugging Face dataset: `aegis-demo-slice` if licenses allow
6. Show HN, r/MachineLearning, OpenAlex community, MLOps Discord
7. Email 3 researchers in the domain slice: “please break gold case X”

## Contribution on-ramps (easy → hard)

1. Add a gold case
2. Add a GRIM fixture
3. New Cypher template
4. New connector
5. New specialist agent (RFC)

## Citation

Ask users to cite the repo / a tech report. `CITATION.cff` from day one. Good for your CV and for science norms.

## Trademark

Name **AEGIS** is generic. If a conflict appears, be ready to use **AEGIS-Integrity** or **ClaimAegis**. Check GitHub names before launch.

## Dual-use note in README

One paragraph: this tool flags **integrity risks** in public scientific record; it is not a weapon for harassing authors. See `20-ETHICS.md`.
