# MC-006 | Reference-first recovery (CKPT-483)

Owner clarification: the CONSULTFORM correct-answer files include a reference column. The CKPT-431 import preserves it under `reference`, with source workbook and row. Verified in the CKPT-482 candidate: 304/582 nonempty references (103 legislation, 201 norms, 0 electro); 8/18 missing general source records have reference routes. Original XLSX not recovered by library search in this run; do not imply direct workbook comparison.

1. For missing fields only, read reference + source row; group by named document, edition, article, subpoint. Prefer the exact edition in CONSULTFORM's bibliography: https://www.consultform.ro/anre/index.php/resurse/ then official/original copies, then alternate full-text. Retrieve once per document, map to distinct IDs. Read the cited passage and relevant neighboring text; do not force an unrelated adjacent section into context. Label paraphrases, cross-section and same-sentence continuations.
2. If exact clause is recovered but does not substantiate the imported wording, preserve key and existing explanation; record reference, edition, scope and mismatch in triage, not accepted-source credit. If cited paragraph absent, record edition/numbering discrepancy and stop repetitive retrieval. Do not adjudicate A/B/C in this phase.
3. Search wider only where reference absent, inaccessible or edition unresolved; use existing evidence before repeat access. Keep 11 diagram records locked. Count structural completion separately from technical/independent approval. No release.

Provider bibliography links recovered via Parallel full-text: Order 59/2013 annex, Orders 11/2013 and 116/2016, Order 35/2013, I7-2011. See reference-route JSON. No private workbook or lengthy passages posted to GitHub.
