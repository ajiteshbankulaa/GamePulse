# Ask GamePulse

Run the private stack as usual. The additional profile is optional. Docker Desktop and Python 3 are required. Pulling images and model weights requires internet once. No personal data is needed to install. These commands work from the GamePulse root on Windows and Linux with Docker Compose. Use python3 if necessary.

~~~sh
python infra/stage/setup_ai.py
docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage --profile ai up -d --build
~~~

Use [the local dashboard](http://127.0.0.1:13100/) or [the isolated preview](http://127.0.0.1:13100/preview). Open Ask GamePulse or Model checks. Ask about a single build with "What is D7 retention for v18?" or ask "How is churn measured?". The preview reads fixed fixtures and includes no private release notes or browser-local edits. Model checks uses the full project history, independent of filters in other views.

After the initial install, start just the extra services with the following command. The optional models volume must exist. Avoid updating models while inference is running.

~~~sh
docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage up -d analyst
~~~

To reclaim RAM without removing saved game data or weights, use the following command.

~~~sh
docker compose -f infra/stage/compose.yaml --env-file infra/stage/.env.stage stop analyst models vectors
~~~

## Walkthrough

1. The Next.js route accepts a question up to 320 characters. It constructs fixed requests to the Java cohorts and settings endpoints. Both must authorize the requested project. Incoming credentials go only to Java. The preview branch selects its own fixed input. The browser cannot supply SQL, documents, a retrieval server or results.
2. FastAPI builds a bounded collection of passages from definitions, project release notes, precomputed metrics for the 20 newest build numbers, and recent anomalies. It does not receive account IDs, session IDs or API tokens. No game code runs. Each claim about game behavior depends on coverage of the published hooks.
3. Ollama embeds the question and passages with all-minilm:22m. A separate PostgreSQL 16 instance with pgvector 0.8.1 receives 384-dimensional vectors and English text search terms in a temporary table. Exact cosine similarity searches the small corpus. Lexical retrieval uses ts_rank_cd. Reciprocal rank fusion adds 1/(20 + rank) for each matching list. Cosine similarity below 0.32 receives no semantic vote. Up to six documents reach the next step. A build number limits eligible evidence. This is retrieval over prepared facts, not arbitrary SQL or a general code search engine.
4. Explicit D1 or D7 retention questions display computed facts. For explanations the local qwen2.5:1.5b model receives numbered evidence and a question. Citation range and numeric token checks reject some unsupported answers. They cannot verify meaning, protect against every malicious note or prove causation. Review the evidence. The model has no tools, database credentials or ability to change game state. If embedding is unavailable, search can fall back to keywords. If generation fails, matched sources remain visible.
5. The temporary table disappears on commit or connection loss. All database storage for retrieval is in tmpfs. The isolated retrieval network allows only the temporary-table role over TCP using network trust. Only analyst and vectors belong there. Do not attach other clients. No AI ports are published. Treat Docker administrator access as privileged. Keep secrets and personal data out of release notes and questions.

## Defend the decisions

**Why rebuild the index?** With tens of notes and small aggregate summaries this prevents stale documents and cross-project cache reuse. Embedding on every request costs latency. If the corpus grows, benchmark a persistent project-scoped index with content hashes, embedding version, deletion and access checks. Start with exact search before introducing approximate indexes.

**Why use retrieval?** Release notes explain context. Code calculates denominators and confidence intervals. The model explains only what was retrieved. A result can cite a real passage and still misinterpret it. During testing a model called eligible players total returns. That failure led to deterministic rendering for explicit D1 and D7 requests.

**Did vector search improve results?** The initial seven-question check over seven definitions returned the target in the first three results on 6 of 7 questions for both keyword and hybrid methods. Both had MRR 0.857. The missed question asked how long players stay. The comparison is a smoke test, not a held-out study. Hybrid search needs a larger benchmark with actual paraphrases, missing answers and confusingly similar patch notes before claiming an advantage.

**What was the ML improvement?** A day-two estimate uses the closed D1 cohort rate in five bands and the first-session attack group. The attack estimate shrinks toward overall absence with strength 30. The combined estimate shrinks toward that attack estimate with strength 50. It predicts D7 absence for groups, never a personal churn score. No additional Roblox collection is needed.

For each of up to 28 evaluation dates, fit on earlier cohorts whose D7 had closed at the start of day two. Use at least seven prior qualifying dates and 100 historical observations. Score only completed exits, with at least three evaluation dates and 100 observations. Show calibration in ten probability bins with at least 30 observations each. Historical snapshots can be revised, so this is retrospective. A stronger evaluation freezes feature values at prediction time. The new estimator is a challenger. Return risk keeps its existing earlier baseline.

Economy monitoring requires 30 measured exits and 7 to 14 prior qualifying dates. Compare earned coins, spent coins and upgrade buyer fractions to a rolling median. Scale by the largest of scaled MAD, a noise floor and a minimum scale. Flag absolute scores of 3.5 or more. EWMA uses 30% of the newest value and 70% of the previous smoothed value. These thresholds are heuristics. Missing dates, weekends and changing audiences can explain alerts.

## Reproduce

~~~sh
python -m unittest discover -s services/analyst
node apps/dashboard/statistics.test.mjs
python infra/stage/check_ask.py
cd apps/dashboard
node check-ask.mjs
~~~

The last check uses installed Edge and Playwright. For retrieval evaluation, from the root in PowerShell run the following command.

~~~powershell
Get-Content infra/stage/evaluate_search.py -Raw | docker exec -i gpstage-analyst-1 python -
~~~

Linux equivalent from the root is docker exec -i gpstage-analyst-1 python - < infra/stage/evaluate_search.py. Installed model identifiers during verification were 1b226e2802db and 65ec06548149. Tags may change. Record ollama list before comparing runs.
