# OfferTrust – A Transparent & Verified Recruitment Offer Portal

> PromptWars 2026 Hackathon | Vertical: **"OfferTrust – Recruitment & HR Verification"**  
> Live Deployment URL: `LIVE_URL_HERE`

---

## 1. Chosen Vertical

### Vertical Name
**"OfferTrust – Recruitment & HR Verification"**

### Problem Summary
The recruitment ecosystem faces an unprecedented surge in employment fraud, predatory compensation schemes, and identity theft:
1. **Recruiter Impersonation & Typosquatting**: Fraudulent actors deploy homoglyph lookalike domains (e.g., `g00gle-hr.com`) and free webmail addresses (`amazon.hiring.team@gmail.com`) to impersonate legitimate multinational employers, soliciting upfront "equipment security deposits" and sensitive identity documents.
2. **Offer Forgery & Document Tampering**: Post-issuance modification of salary annexures and employment terms goes undetected without cryptographic non-repudiation seals.
3. **Candidate Privacy Exposure**: Candidates seeking peer compensation validation or third-party verification are forced to expose sensitive PII (Full Legal Name, Current Employer, Exact Joining Dates, and Recruiter Contacts), risking retaliatory termination from current employers.
4. **Information Asymmetry**: Candidates lack transparent benchmark distributions to detect predatory low offers or advance-fee scam traps.

**OfferTrust** resolves these systemic vulnerabilities through client-side Web Crypto fingerprinting (SHA-256), in-memory ECDSA digital signatures (P-256), explainable heuristic verification scoring, granular zero-leak consent projections, and crowdsourced community threat intelligence.

---

## 2. Approach and Logical Decision-Making Engine

OfferTrust employs a deterministic, multi-layer decision-making pipeline designed for complete auditability and zero black-box scoring. Every deduction is accompanied by an immutable `Finding` object specifying the exact rule ID, severity level, point deduction, and human-readable explanation.

### Verification Rule Pipeline Flowchart

```mermaid
flowchart TD
    Start["Offer Ingestion (Text / PDF Raw Bytes)"] --> Normalize["Cosmetic Text Normalization"]
    Normalize --> Hash["Compute Deterministic SHA-256 Hex Digest"]
    Hash --> DupCheck{"Exact Duplicate in Repository?"}
    
    DupCheck -- Yes --> FlagDup["Verdict: 'Duplicate'<br/>Score Capped at 10 pts<br/>(-90 Penalty)"]
    DupCheck -- No --> BaseScore["Start at Initial Score: 100 pts"]
    
    BaseScore --> DomainEval["Recruiter Domain Heuristics"]
    DomainEval --> CompEval["Compensation Benchmark Outlier Check"]
    CompEval --> ClauseEval["Contractual Clause Compliance Check"]
    ClauseEval --> BlacklistEval["Blacklist & Community Intelligence Check"]
    BlacklistEval --> EcoRisk["Community Ecosystem Risk Scoring"]
    
    EcoRisk --> SumDeductions["Sum Points Deducted & Clamp (0 - 100)"]
    SumDeductions --> BandCheck{"Evaluate Score Bands"}
    
    BandCheck -- "Score >= 75" --> Genuine["Verdict: 'Likely Genuine' (Green)"]
    BandCheck -- "40 <= Score < 75" --> Caution["Verdict: 'Caution' (Amber)"]
    BandCheck -- "Score < 40" --> HighRisk["Verdict: 'High Risk' (Red)"]
    
    FlagDup --> Results["Explainable Findings Output + Consent Panel"]
    Genuine --> Results
    Caution --> Results
    HighRisk --> Results
```

### Scoring Weights and Penalties Table

| Rule ID | Severity | Weight / Penalty | Evaluation Criteria |
| :--- | :--- | :--- | :--- |
| `EXACT_DUPLICATE_HASH` | `critical` | **-90 pts** (Capped at 10) | Identical SHA-256 offer hash exists in portal database. |
| `DOMAIN_LOOKALIKE` | `critical` | **-45 pts** | Homoglyph typosquatting (e.g. `g00gle`, `rn->m`, `0->o`) or Levenshtein distance &le; 2 on registrable domain label. |
| `DOMAIN_FREE_MAIL` | `critical` | **-35 pts** | Recruiter uses public free email provider (e.g., `@gmail.com`, `@yahoo.com`, `@protonmail.com`). |
| `DOMAIN_MISMATCH` | `warn` | **-30 pts** | Domain is valid corporate format but does not match authorized registry for claimed company. |
| `BLACKLIST_VERIFIED_FRAUD` | `critical` | **-60 pts** | Recruiter email or company confirmed as Verified Fraud on community transparency ledger. |
| `BLACKLIST_UNDER_REVIEW` | `warn` | **-25 pts** | Recruiter email or company under active review with community incident reports. |
| `COMPENSATION_OUTLIER_HIGH` | `warn` | **-20 pts** | Base CTC &gt; 2.5x regional median for role (classic advance-fee scam bait). |
| `COMPENSATION_OUTLIER_LOW` | `warn` | **-20 pts** | Base CTC &lt; 0.4x regional median for role (sub-standard / predatory employment). |
| `MISSING_CONTRACT_CLAUSES` | `warn` / `info`| **-5 pts per clause** (Max -25) | Evaluates 7 statutory clauses (Probation, Notice, Joining Date, Termination, Signatory, Breakup, BGV). |
| `COMMUNITY_ECOSYSTEM_RISK` | `warn` | **Up to -15 pts** | Proportional score deduction derived from crowdsourced incident reports `Math.round(risk * 0.15)`. |

### Verdict Bands

- **Likely Genuine** (`Score >= 75`): High-confidence authentic offer with verified corporate domain matching, realistic compensation, and standard statutory clauses.
- **Caution** (`40 <= Score < 74`): Moderate suspicion requiring scrutiny (e.g., free email domain, missing legal clauses, or minor compensation anomalies).
- **High Risk** (`Score < 40`): Critical threats detected (typosquatting lookalike domain, confirmed blacklist match, or compounded critical penalties).
- **Duplicate** (Cap `10`): Duplicate offer letter fingerprint detected in portal records.

### Blacklist Escalation Logic

The crowdsourced threat intelligence ledger enforces strict cryptographic standards:
1. **Evidence Hash Required**: Every submitted incident report must include a 64-character hexadecimal SHA-256 hash of supporting evidence (email headers, forged PDF, transaction logs).
2. **Duplicate Prevention**: Submissions with identical `(target, evidenceHash)` tuples are rejected.
3. **Escalation Trigger**:
   - Initial report triggers status **"Under Review"**.
   - Entry automatically escalates to **"Verified Fraud"** when &ge; 3 distinct reports with unique cryptographic evidence hashes are logged, OR when an authorized **HR Verifier** confirms fraudulent activity.
4. **Ecosystem Risk Formulation**: Calculated dynamically as `Math.min(100, 20 + distinctHashes * 25)`.

### Why Decisions are Explainable
Rather than providing an opaque numeric score, the engine generates an array of structured `Finding` objects:
```typescript
interface Finding {
  ruleId: string;
  severity: 'info' | 'warn' | 'critical';
  pointsDeducted: number;
  message: string;
}
```
Every point deduction is explicitly tied to an audible criterion (e.g., `-35 pts: Recruiter uses a free public email provider (@gmail.com) instead of an official corporate domain`).

---

## 3. How the Solution Works

### System Architecture

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (React 18 + CSS)"]
        RoleNav["RoleSwitcher (Candidate / HR / Auditor)"]
        CP["CandidatePortal (Intake, Heuristics, Consent)"]
        HV["HrVerifier (Audit, Tamper Check, ECDSA Signer)"]
        PL["PublicLedger (Benchmarks & Blacklist)"]
        Badge["TrustBadge (WCAG AA High-Contrast)"]
    end

    subgraph Store["State & Persistence Layer"]
        useStore["Reactive Store (Safe localStorage Try/Catch Boundary)"]
        Seed["Seed Registry (6 Offers, 8 Domains, 12 Benchmarks)"]
    end

    subgraph Core["Pure Functional Business Logic Engine (src/core)"]
        Hash["hash.ts (SHA-256 & Text Normalizer)"]
        Sanitize["sanitize.ts (HTML Stripping & Regex Money Parser)"]
        Extract["extractMetadata.ts (Heuristic Entity Extraction)"]
        Domain["domainRules.ts (Homoglyphs & Levenshtein &lt;= 2)"]
        Bench["benchmarks.ts (Regional Statistical Bands)"]
        Clauses["clauses.ts (Statutory Contract Protections)"]
        Detect["detection.ts (Deterministic Scoring & Verdict Engine)"]
        Consent["consent.ts (Strict Whitelist Projection & Expiring Links)"]
        Blacklist["blacklist.ts (Cryptographic Evidence Escalation)"]
        Signing["signing.ts (Web Crypto ECDSA P-256 & Tamper Check)"]
        RBAC["rbac.ts (Matrix Permissions & can() Guard)"]
    end

    UI --> Store
    Store --> Core
```

### Module Map

- **`src/types/index.ts`**: Unified TypeScript interfaces and domain types.
- **`src/core/hash.ts`**: Web Crypto SHA-256 hashing; text normalization collapsing whitespace, carriage returns, and blank lines.
- **`src/core/sanitize.ts`**: Zero-XSS text sanitizer, RFC-compliant email validator, and Indian/International currency parser (converting LPA, Lakhs, INR, and symbols to standardized LPA numbers).
- **`src/core/extractMetadata.ts`**: Regex heuristics extracting Company, Designation, Base CTC, Bonus, Recruiter Email, and Issue Date with per-field confidence scores.
- **`src/core/domainRules.ts`**: Free email domain directory, homoglyph character substitutions (`0->o`, `1->l`, `3->e`, `5->s`, `rn->m`, `vv->w`, hyphen removal), and Levenshtein distance on domain labels.
- **`src/core/benchmarks.ts`**: 12-role compensation benchmark distributions; outlier evaluator flagging compensation &gt; 2.5x or &lt; 0.4x median.
- **`src/core/clauses.ts`**: Contract clause inspection for 7 employment safeguards (probation, notice, joining date, exit terms, signatory, salary annexure, BGV).
- **`src/core/detection.ts`**: Core verification pipeline orchestrator producing deterministic trust scores and explainable findings.
- **`src/core/consent.ts`**: Strict whitelist projection logic for external sharing (`buildSharedView`) and 128-bit cryptographically secure expiring token management.
- **`src/core/blacklist.ts`**: Evidence hash validation, duplicate report prevention, and multi-report status escalation.
- **`src/core/signing.ts`**: Non-extractable Web Crypto ECDSA P-256 keypair generation, digital signature signing, public key JWK export, and tamper auditing.
- **`src/core/rbac.ts`**: Role permissions matrix (`candidate`, `hr`, `auditor`) and `can()` authorization guard.
- **`src/data/seed.ts`**: 6 realistic sample offers, corporate domain registries for 8 companies, and initial community blacklist.
- **`src/store/useStore.ts`**: Resilient client-side store wrapping localStorage in try/catch boundaries with reactive subscriber dispatch.

### User Flows

#### 1. Candidate Flow
1. Load or paste an offer letter (or select one of the 6 quick-demo scenarios).
2. Real-time deterministic SHA-256 fingerprint is calculated immediately.
3. Key fields (Company, Role, Base CTC, Recruiter Email) are auto-extracted; candidate may refine fields.
4. Click **"Run Smart Verification Engine"** to view trust score gauge, verdict badge, and findings.
5. In the **Granular Privacy Consent** card, toggle privacy settings (Mask Name, Mask Date, Benchmark-Only).
6. Generate a cryptographically signed expiring verification link (24h to 7d TTL) with a live preview showing zero PII leaks.

#### 2. HR Verifier Flow
1. Search offer by ID or SHA-256 hash.
2. Inspect offer parameters and automated document tamper check (live bit-for-bit hash verification).
3. Click **"Approve & Digitally Sign"** to generate an ECDSA P-256 cryptographic signature stored alongside public key JWK and timestamp.
4. Flag discrepancies into the immutable audit log table or confirm fraudulent recruiters directly onto the blacklist.

#### 3. Public Auditor Flow
1. Browse anonymized compensation distributions aggregated from consent-approved employment offers.
2. Inspect the Community Fraud Blacklist filterable by status (Verified Fraud vs. Under Review).
3. View truncated SHA-256 evidence hashes and real-time ecosystem risk meters.
4. Submit new recruitment fraud incidents with client-side hashed evidence files.

### The Consent Model and Shared View Projection
When an offer is shared externally, it never exposes raw document contents or recruiter emails. `buildSharedView` generates a strict whitelist projection:
- **`maskName: true`** &rarr; Name replaced with `"Candidate (hidden)"`.
- **`maskJoiningDate: true`** &rarr; Joining date redacted to `null`.
- **`benchmarkOnly: true`** &rarr; Employer identity completely withheld; displays only Role and Anonymized Compensation Band (e.g. `₹18 - ₹20 LPA`).

### Digital Signing Flow
```mermaid
sequenceDiagram
    participant HR as HR Verifier
    participant Crypto as Web Crypto API
    participant Store as Local Store / Ledger
    participant Auditor as External Auditor

    HR->>Crypto: generateSigningKeyPair() [ECDSA P-256, Non-Extractable]
    Crypto-->>HR: KeyPair (Private Key in Memory, Public Key)
    HR->>Crypto: signOfferHash(privateKey, offerHash)
    Crypto-->>HR: 64-Byte Hex Signature
    HR->>Crypto: exportPublicKeyJwk(publicKey)
    Crypto-->>HR: Public Key JWK
    HR->>Store: Save Approval (Signature + JWK + Timestamp)
    
    Auditor->>Crypto: importPublicKeyJwk(storedJwk)
    Auditor->>Crypto: verifySignature(importedKey, signature, offerHash)
    Crypto-->>Auditor: True (Verified Authentic) / False (Tampered)
```

---

## 4. Assumptions Made & Trade-offs

| Dimension | MVP Assumption / Trade-off | Production Implementation |
| :--- | :--- | :--- |
| **Storage Architecture** | Client-side `localStorage` with in-memory fallback. Data is sandboxed per browser session. | Distributed PostgreSQL or CockroachDB with row-level security (RLS) and Redis caching. |
| **Domain Whitelist** | Seeded in-memory corporate registry (~8 tier-1 enterprises). | Automated DNS lookup, WHOIS registration date verification, and authoritative SPF/DKIM/DMARC records. |
| **PDF Extraction** | Raw byte SHA-256 hashing; text extraction out of scope to avoid heavy PDF dependencies. | Serverless OCR worker (e.g., Tesseract or Google Cloud Document AI) extracting text layers safely. |
| **Authentication & RBAC** | Role switcher with runtime permission guards (`can()`) for rapid demoing. | Multi-tenant OIDC/SAML authentication (WorkOS, Auth0) with enterprise HR domain binding. |
| **Cryptographic Keys** | In-memory ECDSA P-256 private keys generated per session. | Hardware Security Modules (HSM) or Cloud KMS (Google Cloud KMS / AWS KMS) with hardware-backed keys. |

---

## Security Measures

- **Zero-XSS Sanitization**: All user inputs and offer letters pass through `sanitizeText()` which strips HTML tags and control characters, escapes HTML entities, and enforces length boundaries. Never uses `dangerouslySetInnerHTML`.
- **Non-Extractable Private Keys**: Verification keys generated via `crypto.subtle.generateKey` are marked `extractable: false`, preventing in-browser key theft.
- **Zero Hardcoded Secrets**: Zero secrets or environment variables stored in repository; signing happens entirely at runtime via Web Crypto.
- **Strict Content Security Policy (CSP)**: The Nginx container configuration enforces `default-src 'self'`, `frame-ancestors 'none'`, and blocks inline object rendering.

---

## Accessibility Measures (WCAG AA Compliance)

- **Semantic Landmarks**: Standard `<header>`, `<nav aria-label="Role switcher">`, `<main id="main">`, `<section>`, and `<footer>`.
- **Keyboard Navigation**: Skip-to-content anchor, visible `:focus-visible` styling, full tab navigation across switches and modal dialogs.
- **Modal Dialogs**: Implements `role="dialog"`, `aria-modal="true"`, focus trap, and Escape key listeners with focus restoration.
- **Text-Inclusive Badges**: Status indicators never rely on color alone; every badge includes high-contrast text (&ge; 4.5:1 ratio) and distinct iconography.
- **Live Screen-Reader Updates**: `aria-live="polite"` regions announce verification scoring and token link generations.

---

## Testing & Verification

The suite is executed via Vitest and `@testing-library/react` in a simulated `jsdom` environment:

```bash
# Run full Vitest test suite
npm test

# Run TypeScript strict type verification
npm run lint:types

# Run production build
npm run build
```

### Test Coverage Summary
- **44 Test Cases across 8 Test Suites (60+ Assertions)**:
  - `tests/detection.test.ts`: Duplicate hash detection, whitespace normalization invariance, genuine score bands (&ge;75), free-mail penalties (-35), lookalike penalties (-45), compensation outlier penalties (-20), missing clause deductions, blacklist deductions, clamping (0-100), and explainable deduction summing.
  - `tests/consent.test.ts`: Name masking, joining date masking, benchmark-only privacy projection, PII leak protection, 128-bit cryptographic token uniqueness, TTL expiration denial, and invalid token rejection.
  - `tests/blacklist.test.ts`: Evidence hash validation, duplicate report rejection, Under Review to Verified Fraud escalation at 3 reports, HR confirmation escalation, and case-insensitive lookups.
  - `tests/domainRules.test.ts`: Domain parsing, homoglyph normalization (`0->o`, `1->l`, `3->e`, `5->s`, `rn->m`, `vv->w`, hyphen stripping), Levenshtein edit distance, lookalike detection, and whitelist matching.
  - `tests/sanitize.test.ts`: `<script>` and `<img onerror>` payload neutralization, HTML escaping, length boundary enforcement, email validation, and multi-format money parsing.
  - `tests/signing.test.ts`: ECDSA P-256 key generation, sign/verify roundtrip, tampered hash rejection, and digital signature tamper detection.
  - `tests/rbac.test.ts`: Role authorization matrix for candidate, hr, and auditor.
  - `tests/app.test.tsx`: End-to-end integration test rendering `App`, switching roles, loading lookalike demo scenario, executing verification, and asserting high-risk badge and lookalike finding.

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start Vite development server
npm run dev

# 3. Access local portal
# Open http://localhost:5173 in browser
```

---

## Docker & Cloud Run Deployment Commands

### Build and Run with Docker Locally
```bash
# Build production container image
docker build -t offertrust:latest .

# Run container on port 8080
docker run -d -p 8080:8080 --name offertrust-portal offertrust:latest

# Open http://localhost:8080 in browser
```

### Deploy to Google Cloud Run
```bash
# Set your GCP project ID
export PROJECT_ID="your-gcp-project-id"

# Build and submit image to Google Artifact Registry
gcloud builds submit --tag gcr.io/${PROJECT_ID}/offertrust:latest

# Deploy container to Cloud Run
gcloud run deploy offertrust \
  --image gcr.io/${PROJECT_ID}/offertrust:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080
```

---

## 2-Minute Demo Script (Judges' Walkthrough)

To demo all core features in under two minutes:

1. **Scenario 1 – Authentic MNC Offer (`Likely Genuine`)**:
   - In Candidate Portal, click **"1. Genuine Offer (Google)"**.
   - Click **"Run Smart Verification Engine"**.
   - Notice: Score is **100/100** (`Likely Genuine`), official `@google.com` domain matched, all 7 legal clauses present.
2. **Scenario 4 – Typosquatting Attack (`Caution / High Risk`)**:
   - Click **"4. Lookalike Domain (g00gle-hr.com)"**.
   - Click **"Run Smart Verification Engine"**.
   - Notice: **-45 pt deduction** flagged for homoglyph lookalike domain spoofing Google.
3. **Granular Privacy Consent & Expiring Link**:
   - Scroll down to the **Granular Privacy Consent** card.
   - Toggle **"Share Compensation Benchmark Only"**.
   - View the live preview: Company name is replaced with `[Withheld]`, candidate name is hidden, and salary is projected as an anonymized band (`₹18 - ₹22 LPA`).
   - Click **"Generate Token Link"** to create a cryptographically secure 128-bit verification URL.
4. **Scenario 6 – Duplicate Offer Letter Detection (`Duplicate`)**:
   - Click **"6. Duplicate Offer Hash"**.
   - Click **"Run Smart Verification Engine"**.
   - Notice: Score is capped at **10/100**, and verdict is immediately flagged as **Duplicate**.
5. **HR Verifier & Cryptographic Signing**:
   - Switch role to **"HR / Company Verifier"** in top navigation.
   - Click **"Approve & Digitally Sign"**.
   - Notice: Instant Web Crypto ECDSA P-256 digital signature recorded with tamper verification.
6. **Public Transparency & Blacklist Ledger**:
   - Switch role to **"Public Transparency Ledger"**.
   - Inspect regional salary distributions and the community fraud blacklist with clickable SHA-256 evidence hashes.
