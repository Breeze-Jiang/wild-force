# Wild Force Local Curated Knowledge Base Design

## Status and responsibility

This design records the approved local, zero-cloud-cost knowledge-base slice for Wild Force. The product owner selected the local controlled knowledge package, bilingual authoritative sources, a small manually controlled creator import, evidence-linked creator claims, metadata/transcript-only storage, monthly discovery, quarterly review and official-platform playback with an external-link fallback.

`PRD.md` remains authoritative for product behavior, `DESIGN.md` for visual behavior, `ARCHITECTURE.md` for implemented interfaces and dependency direction, and `PROJECT_STATUS.md` for observed delivery state. Update this document when the corpus scope, source-admission policy, creator whitelist, stored schema, publication workflow, retrieval contract or acceptance threshold changes.

## Outcome

Build and fill a real, locally executable and versioned fitness knowledge base that:

- uses authoritative fitness-science literature and official websites as the evidence foundation;
- covers healthy adult beginners' resistance training plus fat-loss, muscle-gain nutrition and protein/supplement basics;
- imports selected public knowledge works from two candidate Douyin creators for evidence-checked explanations and exercise demonstrations;
- validates, previews, approves, publishes and searches knowledge without a cloud database, paid provider, model call or external runtime request;
- exposes published knowledge through one shared retrieval contract and a local knowledge-search page;
- preserves fields that can later migrate to the approved PostgreSQL/pgvector architecture without changing product meaning.

The knowledge base is complete for this slice only when the required source records, creator candidates, evidence-linked claims, action demonstrations, published snapshot, search behavior and acceptance gates are all present and observed. A folder of links or unvalidated scraped text is not completion.

## Confirmed current evidence

- The current formal application contains no database, pgvector extension, knowledge corpus, importer, retrieval interface, model provider or external-service credential.
- `scripts/verify-no-database-yet.mjs` currently rejects database packages and `packages/db`; this local slice does not remove that guard.
- `@wild-force/contracts/demo-chat` demonstrates the existing strict-Zod, subpath-export and direct Route Handler integration-test pattern.
- The current answer contains two static source fixtures and must continue to label them `静态演示依据 · 尚未接入知识库` until a separately approved answer integration consumes this published knowledge snapshot.
- The approved future production architecture uses PostgreSQL/pgvector in Tencent Cloud Beijing, but its exact available PostgreSQL/pgvector versions, price, backups, credentials and privacy terms remain unverified No-Go items.
- Product policy already requires reviewed knowledge first, approved-site retrieval second and clearly labelled model supplementation last. Creator popularity alone is not approved evidence.

## Selected approach and alternatives

### Selected: repository-versioned local controlled knowledge package

Structured JSON content, strict schemas, deterministic publication and local retrieval live in the repository. This produces a real reviewable corpus and executable search surface with no cloud resource or embedding provider. Stable identifiers and normalized records make later migration possible.

### Rejected for this slice: local PostgreSQL/pgvector

It would be closer to production topology but introduces database installation, migrations, vector dimensions, embedding generation and new dependencies before the source and review workflow is proven.

### Rejected for this slice: production cloud knowledge service

It requires credentials, paid resources, regional capability checks, backup and recovery evidence, privacy review and production authorization that do not yet exist.

## Scope

### First publication topics

- resistance-training frequency, volume, intensity and repetition ranges;
- exercise learning, technique principles and progressive overload;
- rest intervals, warm-up, recovery, sleep and ordinary post-training soreness;
- energy balance and sustainable fat-loss pace;
- muscle-gain nutrition, protein intake and common supplement claims;
- beginner demonstrations for squat, deadlift/hinge, bench press, row, pulldown/pull-up, overhead press and split-squat/lunge patterns.

### Deferred medical-safety corpus

Pain, injury, disease and medication are a separate higher-risk publication. Until its own sources, clinical review rules and refusal tests are approved, these topics return a safety boundary and do not receive diagnosis, treatment, rehabilitation programming, medication advice or creator-video recommendations.

### Corpus thresholds

The first published snapshot must contain:

- at least 25 admitted authoritative literature or official-web source records;
- coverage of every first-publication topic; every user-facing material conclusion requires two independent Tier A/B records, or one current authoritative guideline/consensus plus a recorded review reason explaining why a second source is unnecessary;
- 20–30 public candidate works from each of the two named creator accounts;
- at least 10 published, evidence-linked works from each creator, otherwise the slice remains incomplete and replacement links or creators are required;
- action demonstrations for all listed movement patterns when an admitted public work is available; a missing demonstration is reported, not invented;
- no published creator claim without at least one explicit `supports` or `qualifies` Tier A/B evidence relationship. A claim with only conflicting evidence cannot publish as a verified creator viewpoint.

## Explicit non-goals

This slice does not add:

- PostgreSQL, pgvector, Drizzle, pg-boss, COS, a queue, cloud resources or migrations;
- embeddings, reranking, a model, arbitrary-question generation or multi-turn chat grounding;
- production authentication, reviewer permissions or a remotely available administration console;
- automated whole-platform crawling, login automation, captcha bypass, anti-bot bypass or private-content access;
- full-video downloading, media proxying, permanent Douyin video storage or unauthorized copyrighted-document archives;
- medical diagnosis, injury rehabilitation, disease treatment or medication knowledge;
- automatic publication from a crawler, transcript extractor or text generator;
- production deployment or a claim that the future cloud knowledge architecture is release-ready.

## Source hierarchy and admission

### Evidence tiers

1. **Tier A — official/public authority:** government health agencies, recognized public-health bodies and official guideline publishers.
2. **Tier B — professional and scholarly authority:** peer-reviewed guidelines, consensus/position statements, systematic reviews and directly relevant primary literature when higher-level evidence is unavailable.
3. **Tier C — verified creator material:** public creator works whose identity and topic competence were reviewed and whose claims are mapped to Tier A or B evidence.

Tier C improves explanation and supplies exercise demonstrations; it never independently establishes a fitness conclusion. Followers, likes, platform verification and production quality are discovery signals only.

Conflicting creator material may remain in review records for audit and future conflict analysis, but it cannot appear as a verified recommendation unless a separately approved conflict-view design makes the contradiction explicit.

### Candidate authoritative institutions

Candidate discovery may include Chinese government/health bodies, the Chinese Nutrition Society, WHO, ACSM, NSCA, CDC, NIH/Office of Dietary Supplements and indexed scholarly records. Inclusion is decided per document after checking publisher identity, document type, date/version, applicability, accessible original page, license/use boundary and supported claims. This list is not automatic admission.

### Excluded evidence

- advertisements, affiliate or rebate content, store-led recommendations and undisclosed commercial claims;
- source-unknown self-media, anonymous reposts, ordinary UGC and popularity-only assertions;
- a creator's personal outcome presented as a general rule;
- content with invented or unreachable citations;
- claims whose scope, population or material conditions cannot be recovered;
- high-risk medical advice in the first publication.

## Creator candidates and whitelist gate

The user-provided screenshots identify these first candidates:

- `谭成义`, displayed Douyin id `nishitiantan`;
- `凯圣王`, displayed Douyin id `68028191395`.

The screenshots prove only the displayed account names/ids at the time captured. They do not prove professional authority, ownership continuity or admission.

Implementation must resolve each displayed id to a currently public canonical profile URL or obtain a user-supplied public share link, then record a profile fingerprint and review time. Until that identity match succeeds, the account remains `candidate` and none of its works can publish.

Before a creator becomes `admitted`, the review must record:

- a publicly verifiable identity and professional background relevant to the imported topic;
- a ten-work sample audit for scope conditions, evidence alignment, corrections and commercial separation;
- whether advertisements and knowledge works are distinguishable;
- conflicts, material unsupported claims and correction history found during review;
- reviewer, review time, decision and next review date.

Possible states are `candidate`, `admitted`, `restricted`, `rejected` and `retired`. A restricted creator may supply demonstrations for named movements but not nutritional or safety conclusions.

## Content and stored schemas

All stored objects use strict schemas and stable lowercase identifiers. Unknown fields fail validation.

### `CreatorRecord`

- stable creator id, platform, displayed name, displayed platform id and canonical public profile URL;
- profile fingerprint, identity verification method, public professional-background references and reviewed topic scope;
- admission state (`candidate | admitted | restricted | rejected | retired`), restriction reasons and commercial-separation assessment;
- sample-audit work ids, reviewer, reviewed time and next review date.

Follower and like counts are not required stored fields and never affect evidence ranking.

### `SourceRecord`

- `id`, `kind` (`official-web | guideline | position-stand | systematic-review | research`);
- institution/author, title, original URL, publication/version label and language;
- publisher domain, retrieved time, content fingerprint and last verified time;
- license/use note, full-content-storage permission and review state;
- population, geography, applicability and topic tags.

### `ContentItem`

- stable id plus a strict origin: either an authoritative source id or a creator id, never both;
- content kind (`document | web-page | creator-work`);
- title, publication time, original URL and public availability state;
- minimum necessary public caption/transcript excerpt or provenance-labelled manual transcription excerpt;
- normalized Chinese summary, content fingerprint and extraction method;
- commercial-content flag, risk classification and review state.

Full official documents are stored only when an explicit open license or permission allows it. Otherwise the repository stores metadata, minimum necessary excerpts, project-authored summaries, fingerprints and the original link.

### `KnowledgeClaim`

- stable id, normalized Chinese statement and optional original-language statement;
- topic, population, conditions, exclusions and risk level;
- claim type (`recommendation | explanation | technique | uncertainty | safety-boundary`);
- evidence strength, publication state and reviewer decision;
- search keywords, synonyms and related movement ids.

### `EvidenceRelation`

- claim id and content-item id;
- relation (`supports | qualifies | conflicts | demonstrates`);
- exact supported scope, minimum necessary evidence excerpt and reviewer note;
- evidence tier and verification time.

### `ActionDemo`

- movement id, creator-work id, creator id and visible title;
- purpose, target area, step summary, verified technique points, common errors and safety notes;
- playback mode (`official-embed | external-original | unavailable`);
- official embed reference when separately verified, original public URL, availability and last checked time.

### `ReviewRecord` and `SnapshotManifest`

Review records are append-only and contain actor, action, time, reason and affected ids. A snapshot manifest contains an immutable version, creation time, schema version, all published ids, content fingerprints, previous version and the publication-validation summary observed before candidate-only records are projected out. That fingerprinted summary preserves authoritative-source, creator-candidate, creator-published, topic and movement counts so post-publication validation can audit every gate without exposing candidate records at runtime. Draft mutation never changes an existing published snapshot.

## Repository and module boundaries

```text
content/knowledge/
  candidates/       imported but unpublished records
  reviews/          append-only review decisions
  published/        immutable versioned snapshots
  source-notes/     project-authored notes and permitted excerpts

packages/contracts/
  knowledge schemas and on-wire search contracts

packages/knowledge/
  validation, normalization, publication, indexing and deterministic search

scripts/
  controlled discovery/import, validation, review report, publish and availability checks

apps/web/
  local knowledge search page and same-origin read-only search Route Handler
```

`packages/knowledge` may import `@wild-force/contracts` and read the versioned content package. It may not import `apps/web`, Next.js, browser code, a provider SDK or `prototypes/`. `apps/web` consumes only the published retrieval interface and presentation-safe records.

The published package is immutable at runtime. Import and publication are explicit development commands, never public Route Handlers.

### Future PostgreSQL/pgvector migration seam

The local snapshot is the source-domain record, not a provisional vector schema. `CreatorRecord`, `SourceRecord`, `ContentItem`, `KnowledgeClaim`, `EvidenceRelation`, `ActionDemo` and their stable ids migrate as normalized records.

Future text segments are derived from reviewed `ContentItem` and `KnowledgeClaim` search text. Each segment must retain its parent id, source fingerprint, locale, ordinal and a versioned segmentation-strategy id so re-segmentation never silently changes provenance. Embeddings and vector indexes are disposable derived data and must record model id/version, dimension, distance metric and creation time in the separately approved production database design. This local slice neither selects nor fabricates those values.

## Controlled acquisition workflow

```text
approved discovery target
-> access-policy and source-identity check
-> metadata/permitted-content acquisition
-> fingerprint and strict validation
-> claim/transcript extraction into candidates
-> authoritative evidence mapping
-> conflict/commercial/risk review report
-> explicit human approval
-> atomic snapshot publication
-> deterministic index build
-> regression and browser acceptance
```

### Official and scholarly sources

- Prefer original publisher pages and primary registry identifiers over reposts.
- Record the original URL, document date/version and exact supported scope.
- Do not fabricate a date when none is available.
- A live page change creates a new candidate fingerprint and review; it does not silently mutate the published record.

### Douyin creator works

- Discovery is limited to the two approved candidate accounts and 20–30 manually controlled public works per account.
- Access only pages available without account login. Stop at login, captcha, rate-limit or anti-bot boundaries.
- Do not automate following, liking, commenting, messaging, storefront access or other account actions.
- Store public metadata, minimum necessary public caption/subtitle excerpts when accessible, provenance-labelled manual transcription excerpts, project-authored summaries and original links.
- Do not download or permanently store the full video.
- If public discovery cannot reach the required works, produce an exact missing-link list. The user supplies share links or the acceptance threshold remains unmet.

### Extraction trust boundary

Automated parsing or transcription produces `candidate` data only. Missing captions are never inferred. Extracted claims remain unpublished until a human can compare the original work, normalized claim and authoritative evidence.

## Review and publication

The review surface must display, for every candidate:

- original metadata and access link;
- acquired excerpt/transcript and extraction method;
- normalized claim and proposed topic/population/risk labels;
- supporting, qualifying and conflicting authoritative records;
- commercial-content and creator-admission warnings;
- exact proposed user-facing summary and demonstration notes;
- approve, restrict, reject and correction decisions.

The first slice may use a generated local review report plus versioned review records; it does not expose an unauthenticated public review route.

Publication validates all references, states, creator admissions, evidence relationships, topic thresholds, fingerprints and schema versions before writing a new snapshot. It stores the successful validation summary inside the fingerprinted manifest, writes a temporary snapshot, verifies it completely and then atomically selects it. Any failure leaves the previous approved snapshot active.

## Retrieval contract and ranking

The local retrieval library and same-origin read-only Route Handler share strict request and response schemas.

The request contains a bounded query plus optional topic, movement, population and result-limit filters. Unknown fields, empty/oversized input and unsupported filters fail without searching.

The response contains:

- active snapshot version and query interpretation;
- ranked published claims with applicability and evidence strength;
- presentation-safe authoritative source records and evidence relationships;
- optional published creator viewpoints and action demonstrations;
- explicit `insufficient-evidence` and `medical-safety-boundary` outcomes.

The deterministic first implementation uses normalized Chinese/English terms, controlled synonyms, topic/movement tags and weighted exact matches. The approved next seam adds an injectable hybrid interface: normalized keyword score, vector similarity and authority score are combined with explicit default weights `0.50 / 0.35 / 0.15`. Until a real vector provider is separately approved and configured, runtime search reports and uses keyword-only fallback; it does not pretend that vector semantics are active. Ranking weights authoritative claim matches above creator content. Creator demonstrations are added only for matching movements or explicit creator-viewpoint requests.

The vector seam accepts only the bounded query, active snapshot version, filters, result limit and allowed published claim ids. Unknown ids, invalid similarities and out-of-filter hits cannot enter the response. Evaluation uses a deterministic fake retriever; selecting an Embedding model, dimension, distance metric, pgvector version, credentials or paid resource remains outside this slice.

The same retrieval function powers the local search page and future answer orchestration. There is no second UI-only corpus.

### Future answer-orchestration handoff

This slice implements only reviewed-snapshot retrieval. A future orchestrator consumes the typed outcome:

- `matched` may ground an answer in the returned claim/source ids;
- `insufficient-evidence` is the explicit handoff point for the PRD's separately approved authoritative-domain live retrieval;
- `medical-safety-boundary` prevents creator or model fallback for the deferred high-risk topics.

Live retrieval and model supplementation are not hidden inside this package. They require separate adapters, labels, failure semantics and approval. Therefore the local knowledge page proves the first stage of the PRD evidence pipeline, not the complete arbitrary-question Agent loop.

## User experience and video playback

The local knowledge page follows the approved `DESIGN.md` editing-style reading column and low-noise source treatment. It provides query input, topic filters, result claims, applicability, source expansion, creator viewpoint labels and exercise demonstration cards.

A creator result is labelled `已核验的博主观点`, never `知识库依据` by itself. Its authoritative evidence is visible alongside it.

An action demonstration card shows:

- movement and purpose;
- creator and original work title;
- step summary, verified points, common errors and safety notes;
- evidence/verification date;
- official playback control only when a current official platform capability and its terms have been verified;
- otherwise a visible `在抖音观看原作品` link using a safe new tab;
- `演示暂不可用` when the original is removed or inaccessible.

Video never auto-plays and never replaces text instructions or safety information. The application does not proxy the media. A missing video cannot remove the linked authoritative text knowledge.

## Update lifecycle

- Run creator discovery monthly for admitted/restricted accounts.
- Re-review published creator works quarterly.
- Re-check original-page availability and fingerprints on every planned publication.
- An authoritative guideline update marks dependent claims for review before a new snapshot.
- Removed, private or materially changed creator works make the demonstration unavailable until re-reviewed; historical review records remain.
- A retired source remains referenced by historical snapshots but is excluded from new publication unless a documented exception applies.

This slice creates repeatable commands and records; it does not create an unattended scheduler.

## Failure semantics

- **Access blocked:** record `access-blocked`, stop the affected acquisition and request a public share link; never bypass the control.
- **Caption/transcript absent:** keep metadata candidate-only or accept a provenance-labelled human transcription; never invent text.
- **Source identity/licence unclear:** quarantine the record and exclude it from publication.
- **Commercial ambiguity:** reject or restrict the work; product claims cannot become evidence.
- **Creator claim lacks authority mapping:** keep it candidate-only with `insufficient-evidence`.
- **Sources conflict:** store both relationships and their population/condition differences; do not resolve by popularity.
- **Medical/high-risk content:** return the safety boundary and exclude creator recommendations.
- **Original work unavailable:** disable playback while retaining authoritative knowledge and audit history.
- **Invalid reference/schema/fingerprint:** fail publication before snapshot selection.
- **Index build or acceptance failure:** leave the previous snapshot active.
- **Runtime query invalid:** return a typed client-safe error without source or internal-path disclosure.
- **No matching evidence:** return an honest empty/insufficient result, not a model or creator guess.

## Privacy, security, copyright and external-state boundaries

- Runtime search is local and same-origin. It does not send the user's query to a model, search engine, Douyin or analytics provider.
- Import records do not collect private profiles, comments, followers, contacts or unrelated personal information.
- Profile data is limited to the public identity fields necessary for attribution and admission review.
- No crawler credentials, paid API, cloud account or environment secret are introduced without separate authorization.
- Full copyrighted documents or videos are not stored without explicit permission; project-authored summaries and minimum necessary evidence excerpts retain provenance.
- External links use `target="_blank"` and `rel="noreferrer noopener"`.
- Imported text renders as plain text and never through `dangerouslySetInnerHTML`.
- Publication commands must not overwrite or delete an approved snapshot in place.

## Observable acceptance

### Contract and content tests

- strict acceptance/rejection for every stored and on-wire object;
- unknown fields, invalid states, missing ids and dangling relations fail;
- every published creator claim has an admitted/restricted creator and at least one `supports` or `qualifies` Tier A/B evidence relation;
- every admitted authoritative source maps to at least one reviewed claim; a source with only an exclusion reason remains candidate, rejected or retired;
- every published action demo references a published creator work and movement;
- advertisements, unresolved medical content and inaccessible candidate works cannot publish;
- corpus thresholds and topic coverage are mechanically counted;
- each creator candidate resolves to a canonical public profile record with a fingerprint before any work can publish;
- snapshot fingerprints and immutable version references are reproducible.

### Import and publication integration tests

- permitted official metadata imports to candidate records;
- blocked access, missing transcript, changed fingerprint and ambiguous licence quarantine safely;
- creator content never auto-publishes;
- conflict relations survive normalization;
- invalid candidate publication leaves the previous snapshot selected;
- a valid complete candidate set produces a deterministic index and new immutable snapshot.

### Retrieval tests

- representative queries for frequency, volume, recovery, fat loss, protein and every movement find the expected claims;
- ranking places authoritative evidence before creator material;
- action queries include only matching published demonstrations;
- insufficient and medical-risk queries return distinct typed outcomes;
- candidates, rejected, retired and unpublished records never leak;
- repeated queries against the same snapshot return stable results.

### Browser acceptance

At the existing four Chromium viewports:

- the knowledge page searches and filters the published snapshot without horizontal overflow;
- source and creator labels remain distinct and understandable without color alone;
- source details expose institution/author, title, date/version, type, applicability and original link;
- action cards contain text instructions, safety notes and safe playback/fallback behavior;
- unavailable media leaves the authoritative knowledge readable;
- keyboard, focus, reduced-motion, no-persistence, no-external-auto-request and browser-error gates pass.

### Aggregate gate

The existing `corepack pnpm verify` remains critical and must expand to run knowledge validation, publication-fixture, retrieval and browser checks. A corpus-count failure, unreviewed creator publication, dangling evidence, failed search acceptance or unavailable required work leaves the slice unproved.

## Initial filling procedure

Implementation fills the first snapshot in this order:

1. admit and record authoritative documents/pages for the required topics;
2. extract and review authoritative claims and applicability;
3. verify the two creator candidates and assign admission states;
4. discover 20–30 manually controlled public works per creator or produce the exact link deficit for user supply;
5. extract candidate claims/action demonstrations and remove commercial/unrelated works;
6. map every publishable creator claim to authoritative evidence;
7. review, publish and mechanically count the first snapshot;
8. exercise representative retrieval and four-viewport browser acceptance.

The implementation must not claim the knowledge base is filled while a required creator threshold, authoritative-topic threshold, review record or published snapshot is missing.

## Delivery statement boundary

The allowed completion claim is: a versioned local fitness knowledge base has been implemented, filled to the approved thresholds, evidence-reviewed, published and regression-verified, including evidence-linked creator viewpoints and safe action-demonstration links.

That claim does not mean PostgreSQL/pgvector, automated crawling, live web retrieval, model orchestration, arbitrary Agent answers, medical knowledge, production authorization, release readiness or deployment has been implemented.
