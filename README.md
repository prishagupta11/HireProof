# HireProof – Transparent & Verified Recruitment Offer Portal

> Vertical: **OfferTrust – Recruitment & HR Verification**  
> Live Deployment URL: `LIVE_URL_HERE`

---

## 1. Chosen Vertical

### Vertical Name
OfferTrust – Recruitment & HR Verification

### Problem Summary
The recruitment landscape faces an unprecedented wave of employment fraud, predatory compensation schemes, and identity theft:
1. **Recruiter Impersonation & Typosquatting**: Fraudulent actors deploy homoglyph lookalike domains (e.g. `g00gle-hr.com`) and free webmail addresses (`amazon.hiring.team@gmail.com`) to impersonate legitimate multinational employers, soliciting upfront "equipment security deposits" and sensitive identity documents.
2. **Offer Forgery & Document Tampering**: Post-issuance modification of salary annexures and employment terms goes undetected without cryptographic non-repudiation seals.
3. **Candidate Privacy Exposure**: Candidates seeking peer compensation validation or third-party verification are forced to expose sensitive personal information (legal name, current employer, exact joining dates, and recruiter contacts), risking retaliatory termination.
4. **Information Asymmetry**: Candidates lack transparent benchmark distributions to detect predatory low offers or advance-fee scam traps.

**HireProof** resolves these systemic vulnerabilities through client-side Web Crypto fingerprinting (SHA-256), in-memory ECDSA digital signatures (P-256), explainable heuristic verification scoring, granular candidate-controlled consent projections, and crowdsourced community threat intelligence.

---

## 2. Authentication Architecture (Simulated vs Production)

HireProof incorporates a complete, simulated authentication and session management layer designed for honest, privacy-first local evaluation without external server dependencies.

### Simulated In-Browser Architecture
- **PBKDF2 Password Derivation**: Passwords are never stored anywhere in plaintext. User accounts in browser storage (`hireproof_users`) store only a random 16-byte cryptographically secure salt (`crypto.getRandomValues`) and a 256-bit derived key generated via PBKDF2 with **150,000 iterations** of SHA-256 (`crypto.subtle.deriveBits`).
- **Constant-Time Verification**: Password verification uses `timingSafeEqualHex` to prevent timing side-channel attacks during hash comparison.
- **Corporate Domain Binding for HR**: Candidates may register with any valid email address. HR Verifiers are strictly required to sign up with a corporate work email from recognized organizations on the verified registry (`OFFICIAL_DOMAINS`, such as `@google.com`, `@amazon.com`, `@infosys.com`). Public webmail addresses (`@gmail.com`, `@yahoo.com`) and unverified domains are rejected with a clear explanation.
- **Brute-Force Rate Limiting**: After 5 consecutive failed login attempts, a 60-second rate-limit lockout is enforced with an active countdown timer displayed in the UI.
- **Session Lifecycle & Idle Expiry**: Sessions are maintained in `sessionStorage` with a 30-minute idle expiration. At the 25-minute mark, an accessible warning banner alerts the user with a single-click "Stay signed in" action.
- **Sample Evaluation Sessions**: For reviewers and judges, the sign-in screen provides one-click sample candidate and sample HR (Google) evaluation sessions that initialize an active session without storing real passwords.

### Production Authentication Comparison
In a production deployment, the simulated Web Crypto auth layer transitions seamlessly to enterprise identity providers:
- **Enterprise Single Sign-On (SSO)**: SAML 2.0 and OIDC integration (via Okta, Google Workspace, or Microsoft Entra ID) to authenticate HR verifiers against authoritative corporate directories with mandatory multi-factor authentication (MFA).
- **Domain Verification via DNS**: Automatic company domain validation using DNS TXT records and verified SPF/DKIM/DMARC configurations.
- **Hardware Security Modules (HSM)**: Migration of digital signing from in-browser Web Crypto keys to cloud-backed HSMs (Google Cloud KMS or AWS KMS) with hardware-enforced non-exportability.
- **Hardware Keys (FIDO2 / WebAuthn)**: Biometric authentication (TouchID, Windows Hello, YubiKey) for verifiers issuing legally binding digital signatures.

---

## 3. Roles and Permissions Matrix

HireProof enforces strict role-based access control (RBAC) and ownership boundaries across all views and mutations:

| Action / Capability | Candidate | HR Verifier | Public Visitor (Auditor) |
| :--- | :---: | :---: | :---: |
| **Upload & Verify Offer Letter** | Yes (Own offers) | No | No |
| **View Submitted Offer Records** | Yes (Own offers only) | Yes (Company offers only) | No |
| **Edit Candidate Privacy Consent** | Yes (Own offers only) | No | No |
| **Generate Expiring Verification Link** | Yes (Own offers only) | No | No |
| **Approve & Digitally Sign Offer** | No | Yes (Matching company) | No |
| **Report Offer Discrepancy** | No | Yes (Matching company) | No |
| **Confirm Fraud on Ledger** | No | Yes | No |
| **Submit Incident Fraud Report** | Yes | Yes | Yes (With evidence hash) |
| **View Anonymized Compensation Benchmarks** | Yes | Yes | Yes (Read-only) |
| **View Community Fraud Blacklist** | Yes | Yes | Yes (Read-only) |

### Ownership and Corporate Isolation
1. **Candidate Isolation**: Every offer is assigned a persistent `ownerId`. Candidates can only view, edit, or delete offers they personally submitted.
2. **HR Corporate Scoping**: When an HR user signs in, their account is permanently bound to their verified company (`session.user.company`). HR verifiers only see candidate offers submitted for their company and can only digitally sign or report discrepancies on documents matching their organization.
3. **Unauthenticated Visitor Access**: Unauthenticated visitors can freely access the Public Transparency Ledger (anonymized compensation benchmarks and community fraud blacklist). Attempting to access candidate or HR areas prompts a polite redirection to the sign-in page.

---

## 4. Verification Engine & Heuristic Logic

HireProof employs a transparent, multi-layer verification engine designed for complete auditability. Every deduction produces an immutable finding object specifying the exact rule ID, severity level, point deduction, and human-readable explanation.

### Verification Flowchart

```mermaid
flowchart TD
    Start["Offer Input (Pasted Text / Uploaded Document)"] --> Normalize["Cosmetic Text Normalization"]
    Normalize --> Hash["Compute Deterministic SHA-256 Digest"]
    Hash --> DupCheck{"Exact Duplicate on Record?<br/>(Excluding Current Draft ID)"}
    
    DupCheck -- Yes --> FlagDup["Verdict: 'Already on file'<br/>Score Capped at 10 pts"]
    DupCheck -- No --> BaseScore["Start Baseline Score: 100 pts"]
    
    BaseScore --> DomainEval["Recruiter Domain Authenticity"]
    DomainEval --> CompEval["Market Compensation Evaluation"]
    CompEval --> ClauseEval["Standard Employment Safeguards"]
    ClauseEval --> BlacklistEval["Blacklist & Community Intelligence"]
    BlacklistEval --> EcoRisk["Ecosystem Risk Deduction"]
    
    EcoRisk --> SumDeductions["Sum Points Deducted & Apply Severity Caps"]
    SumDeductions --> CapCheck{"Severity Cap Applied?"}
    CapCheck -- "Critical Finding" --> CapHighRisk["Score Capped at 39 pts<br/>High Risk Verdict"]
    CapCheck -- "Single Deduction &gt;= 20 pts" --> CapCaution["Score Capped at 74 pts<br/>Proceed with Caution Verdict"]
    CapCheck -- "No Cap" --> BandCheck{"Evaluate Score Bands"}
    CapHighRisk --> BandCheck
    CapCaution --> BandCheck
    
    BandCheck -- "Score >= 75" --> Genuine["Verdict: 'Looks genuine'"]
    BandCheck -- "40 <= Score < 75" --> Caution["Verdict: 'Proceed with caution'"]
    BandCheck -- "Score < 40" --> HighRisk["Verdict: 'High risk – do not share money or documents'"]
    
    FlagDup --> Results["Explainable Findings Output + Consent Panel"]
    Genuine --> Results
    Caution --> Results
    HighRisk --> Results
```

### Scoring Weights and Penalties Table

| Rule ID | Severity | Weight / Penalty | Evaluation Criteria |
| :--- | :--- | :--- | :--- |
| `EXACT_DUPLICATE_HASH` | `critical` | **-90 pts** (Cap 10) | Identical SHA-256 offer digest exists on record (excluding current draft ID). |
| `DOMAIN_LOOKALIKE` | `critical` | **-45 pts** | Homoglyph typosquatting (e.g. `g00gle`, `rn->m`, `0->o`), hyphenated tokens (`google-hr.com`), or Levenshtein distance &le; 2 on domain label. Subdomains (e.g. `careers.google.com`) and official regional domains (`google.co.in`) are recognized. |
| `DOMAIN_FREE_MAIL` | `critical` | **-35 pts** | Recruiter uses public free email provider (e.g. `@gmail.com`, `@yahoo.com`, `@protonmail.com`). |
| `DOMAIN_MISMATCH` | `warn` | **-30 pts** | Valid corporate domain format, but domain does not match verified registry for the named company. |
| `BLACKLIST_VERIFIED_FRAUD` | `critical` | **-60 pts** | Recruiter email or company confirmed as Verified Fraud on community transparency ledger (exact match). |
| `BLACKLIST_UNDER_REVIEW` | `warn` | **-25 pts** | Recruiter email or company under active review with community incident reports (exact match). |
| `COMPENSATION_OUTLIER_HIGH` | `warn` | **-20 pts** | Base CTC &gt; 2.5x regional median for role (classic advance-fee scam bait). |
| `COMPENSATION_OUTLIER_LOW` | `warn` | **-20 pts** | Base CTC &lt; 0.4x regional median for role (predatory employment). |
| `MISSING_CONTRACT_CLAUSES` | `warn` / `info`| **-5 pts per clause** (Max -25) | Evaluates 7 statutory clauses (Probation, Notice, Joining Date, Termination, Signatory, Breakup, BGV). |
| `COMMUNITY_ECOSYSTEM_RISK` | `warn` | **Up to -15 pts** | Proportional score deduction derived from crowdsourced incident reports `Math.round(risk * 0.15)`. |
| `SEVERITY_CAP` | `warn` / `critical` | Variable | Enforces calibrated score ceilings: any critical finding caps score at 39 (High Risk); any single deduction &ge; 20 caps score at 74 (Caution). Added as a finding so deduction sum equals 100 - score. |

### Verdict Calibration
- **Looks genuine** (`Score >= 75`): High-confidence authentic offer with verified corporate domain matching, realistic compensation, and standard contractual clauses.
- **Proceed with caution** (`40 <= Score <= 74`): Moderate suspicion requiring scrutiny (e.g. free email domain, missing legal clauses, or compensation anomalies).
- **High risk – do not share money or documents** (`Score < 40`): Critical threats detected (typosquatting lookalike domain, confirmed blacklist match, or advance fee demands).
- **Already on file** (Cap `10`): Exact duplicate offer letter fingerprint already submitted.

---

## 5. System Architecture & Module Map

### Architecture Flow

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (React 18 + Pure CSS)"]
        Nav["HeaderNav (Brand, Contextual Navigation, User Menu)"]
        AuthView["AuthView (PBKDF2 Sign In & Sign Up, Lockout Meter)"]
        CP["CandidatePortal (3-Step Stepper: Intake, Edit, Result)"]
        CMO["CandidateMyOffers (Offer Management, References, Delete)"]
        HV["HrVerifier (Company Scoped, Document Integrity, Digital Signer)"]
        PL["PublicLedger (Benchmarks & Community Blacklist)"]
        Badge["TrustBadge (WCAG AA High-Contrast Status Labels)"]
    end

    subgraph Store["State & Session Management"]
        useAuth["useAuth (User Storage, Session Lifecycle, Lockouts)"]
        useStore["useStore (Reactive Store, Offers, Blacklist, Links)"]
        Seed["Seed Data (Realistic Scenarios, Registries, Benchmarks)"]
    end

    subgraph Core["Pure Functional Business Logic Engine (src/core)"]
        Auth["auth.ts (PBKDF2 Key Derivation & Constant-Time Check)"]
        Ref["reference.ts (HP-XXXX-XXXX Unambiguous Reference Codes)"]
        RuleCopy["ruleCopy.ts (Human-Friendly Formal Copy Mappings)"]
        Hash["hash.ts (Web Crypto SHA-256 Digest & Text Normalization)"]
        Sanitize["sanitize.ts (HTML Stripping & Robust Currency Parser)"]
        Extract["extractMetadata.ts (Heuristic Entity Extraction)"]
        Domain["domainRules.ts (Homoglyphs & Levenshtein Edit Distance)"]
        Bench["benchmarks.ts (Regional Statistical Bands & Outliers)"]
        Clauses["clauses.ts (Statutory Contract Safeguards)"]
        Detect["detection.ts (Deterministic Scoring & Verdict Engine)"]
        Consent["consent.ts (Strict Whitelist Projection & Expiring Links)"]
        Blacklist["blacklist.ts (Cryptographic Evidence Escalation)"]
        Signing["signing.ts (Web Crypto ECDSA P-256 Non-Repudiation)"]
        RBAC["rbac.ts (Matrix Permissions & can() Guard)"]
    end

    UI --> Store
    Store --> Core
```

### Module Guide
- **`src/types/index.ts`**: Unified TypeScript interfaces, user accounts, sessions, and domain types.
- **`src/core/auth.ts`**: Pure authentication module: PBKDF2-SHA-256 key derivation (150,000 iterations), constant-time comparison, lockout tracking, and session helpers.
- **`src/core/reference.ts`**: Unambiguous human-friendly reference generation (`HP-XXXX-XXXX`) excluding ambiguous characters (`0`, `O`, `1`, `I`).
- **`src/core/ruleCopy.ts`**: Plain, formal human explanations and actionable next steps for all 19 detection rule IDs and verdicts.
- **`src/core/hash.ts`**: Deterministic SHA-256 hashing; text normalization collapsing whitespace, carriage returns, and blank lines.
- **`src/core/sanitize.ts`**: Zero-XSS text sanitizer, RFC-compliant email validator, and currency parser converting LPA, Lakhs, INR, and symbols to standardized LPA figures.
- **`src/core/extractMetadata.ts`**: Regex heuristics extracting Company, Designation, Base CTC, Bonus, Recruiter Email, and Issue Date with per-field confidence scores.
- **`src/core/domainRules.ts`**: Free email domain directory, homoglyph character substitutions (`0->o`, `1->l`, `3->e`, `5->s`, `rn->m`, `vv->w`, hyphen removal), and Levenshtein distance on domain labels.
- **`src/core/benchmarks.ts`**: 12-role compensation benchmark distributions; outlier evaluator flagging compensation &gt; 2.5x or &lt; 0.4x median.
- **`src/core/clauses.ts`**: Contract clause inspection for 7 employment safeguards (probation, notice, joining date, exit terms, signatory, salary annexure, BGV).
- **`src/core/detection.ts`**: Core verification pipeline orchestrator producing deterministic trust scores and explainable findings.
- **`src/core/consent.ts`**: Strict whitelist projection logic for external sharing (`buildSharedView`) and 128-bit cryptographically secure expiring token management.
- **`src/core/blacklist.ts`**: Evidence hash validation, duplicate report prevention, and multi-report status escalation.
- **`src/core/signing.ts`**: Non-extractable Web Crypto ECDSA P-256 keypair generation, digital signature signing, public key JWK export, and tamper auditing.
- **`src/core/rbac.ts`**: Role permissions matrix (`candidate`, `hr`, `auditor`) and `can()` / `canManageOffer()` authorization guards.
- **`src/store/useAuth.ts`**: React hook and state container for authentication, lockout timers, and session warning heartbeats.
- **`src/store/useStore.ts`**: Reactive client-side store wrapping localStorage in safe try/catch boundaries.

---

## 6. Assumptions & Architectural Trade-offs

| Dimension | MVP Assumption / Trade-off | Production Implementation |
| :--- | :--- | :--- |
| **Storage Architecture** | Client-side `localStorage` with in-memory fallback. Data is sandboxed per browser session. | Distributed PostgreSQL or CockroachDB with row-level security (RLS) and Redis caching. |
| **Authentication** | Simulated in-browser PBKDF2-SHA-256 with `sessionStorage` sessions and sample evaluation shortcuts. | Multi-tenant OIDC/SAML authentication (WorkOS, Okta, Auth0) with enterprise HR domain binding. |
| **Official Domain Whitelist** | Curated in-memory registry of major tech and enterprise employers. | Automated DNS lookup, WHOIS registration date verification, and authoritative SPF/DKIM/DMARC records. |
| **PDF Extraction** | Raw byte SHA-256 hashing; text extraction out of scope to avoid heavy PDF dependencies. | Serverless OCR worker (Tesseract or Google Cloud Document AI) extracting text layers safely. |
| **Cryptographic Keys** | In-memory ECDSA P-256 private keys generated per session via Web Crypto. | Hardware Security Modules (HSM) or Cloud KMS (Google Cloud KMS / AWS KMS) with hardware-backed keys. |

---

## 7. Security & Accessibility Measures

### Security Measures
- **Zero Plaintext Password Storage**: Passwords are never stored in browser storage. Derived keys use PBKDF2-SHA-256 with 150,000 iterations and unique 16-byte random salts.
- **Zero-XSS Sanitization**: User-typed offer letters and file uploads are preserved verbatim without entity corruption, with non-printable control characters stripped and length capped at 50,000 characters. Form fields pass through `sanitizeText()` which strips HTML tags without entity-encoding (relying on React's automatic string escaping). Never uses `dangerouslySetInnerHTML`.
- **Non-Extractable Private Keys**: Web Crypto signing keys generated via `crypto.subtle.generateKey` are marked `extractable: false`, preventing key theft from the browser context.
- **Strict Content Security Policy (CSP)**: Nginx container configuration enforces `default-src 'self'`, `frame-ancestors 'none'`, and blocks external script and font sources.

### Accessibility Measures (WCAG AA Compliance)
- **Contrast Ratios &ge; 4.5:1**: Formal palette adhering to WCAG AA contrast standards (`#0f172a`, `#1e293b`, `#2563eb`, `#15803d`, `#b91c1c` on light backgrounds).
- **Semantic Landmarks & ARIA Roles**: `<header>`, `<nav>`, `<main id="main">`, `<section>`, `<footer>`, `role="dialog"`, `aria-modal="true"`, `aria-current="step"`, `role="status"`, and `role="alert"`.
- **Dialog Focus Management**: Accessible modal dialogs implement focus trap, initial focus positioning, `Escape` key dismissal, and return focus to triggering buttons.
- **Accessible Text-Inclusive Badges**: Status indicators never rely on color alone; every badge includes plain-English status text and distinct inline SVG iconography.
- **Reduced Motion Support**: `@media (prefers-reduced-motion: reduce)` disables animations and transitions for users with motion sensitivity.

---

## 8. Testing & Verification

The test suite is executed using Vitest and `@testing-library/react` in a simulated `jsdom` environment with Node 20 Web Crypto support:

```bash
# Run full Vitest test suite
npm test

# Run TypeScript strict type verification (0 errors required)
npm run lint:types

# Run production build
npm run build
```

### Test Coverage Summary: 75 Tests across 12 Test Suites (100% Passing)
- **`tests/auth.test.ts` (9 tests)**: PBKDF2 salt uniqueness, password verification vs failure, plaintext password absence, constant-time comparison, password strength meter, HR domain registry enforcement, candidate email acceptance, 5-attempt rate-limit lockout, and session lifecycle warning/expiry.
- **`tests/authorization.test.ts` (7 tests)**: Matrix permissions for candidate, HR, and auditor roles; candidate ownership isolation; and HR corporate company-bound scoping.
- **`tests/ruleCopy.test.ts` (3 tests)**: Verifies every rule ID has complete title, explanation, and next step copy; verifies fallback copy; validates formal verdict labels without emojis.
- **`tests/reference.test.ts` (4 tests)**: Verifies `HP-XXXX-XXXX` format, absence of ambiguous characters (`0`, `O`, `1`, `I`), and guarantees 1,000 unique references without collisions.
- **`tests/detection.test.ts` (12 tests)**: Same draft ID duplicate immunity, whitespace normalization invariance, genuine score bands, free-mail penalties, lookalike penalties, outlier penalties, missing clause deductions, exact blacklist deductions, clamping, severity caps, and verification that `100 - sum(deductions) === trustScore`.
- **`tests/consent.test.ts` (9 tests)**: Name masking, joining date masking, benchmark-only projection, PII leak protection, token uniqueness, and TTL expiration.
- **`tests/blacklist.test.ts` (7 tests)**: Evidence hash validation, duplicate report rejection, multi-report status escalation, and exact case-insensitive matching.
- **`tests/domainRules.test.ts` (7 tests)**: Domain parsing, homoglyph normalization, Levenshtein edit distance, lookalike detection, and authentic subdomain preservation.
- **`tests/sanitize.test.ts` (6 tests)**: Preserves text verbatim, neutralizes `<script>` and `onerror` payloads without entity encoding, email validation, and currency parsing.
- **`tests/signing.test.ts` (4 tests)**: ECDSA P-256 key generation, sign/verify roundtrip, tampered hash rejection, and digital signature verification.
- **`tests/rbac.test.ts` (4 tests)**: Core role authorization matrix.
- **`tests/app.test.tsx` (3 tests)**: End-to-end integration test rendering `App`, sample candidate stepper verification workflow, HR verifier privacy masking, and public transparency ledger.

---

## 9. 2-Minute Demo Script (Judges' Walkthrough)

To evaluate all core capabilities in under two minutes:

### Step 1: Candidate Verification Workflow (Sample Candidate)
1. On the initial sign-in screen, click **"Explore with a sample candidate account"**.
2. Notice the top banner indicating an active sample evaluation session for **Aarav Sharma (Candidate)**.
3. In **Step 1 (Add your offer letter)**, click **"Try a sample offer letter (sample data)"** to open the sample drawer.
4. Click **"4. Lookalike Domain (g00gle-hr.com)"**. The text is loaded and its deterministic SHA-256 fingerprint is immediately computed.
5. Click **"Next: Check details found"** to proceed to **Step 2**.
6. Review extracted fields (Company: Google, Role: Software Engineer, Recruiter: `hr@g00gle-hr.com`).
7. Click **"Run Smart Verification Engine"** to transition to **Step 3 (Your result)**.
8. Inspect the result:
   - Status headline: **High risk – do not share money or documents**.
   - Trust score gauge: **39 / 100** (calibrated critical cap applied).
   - Under **Concerns to review**, inspect the finding: **Lookalike or spoofed email domain** (`Lowered your trust score by 45`) with actionable next steps.
   - Copy the generated offer reference (e.g. `HP-XXXX-XXXX`) and full SHA-256 fingerprint using the copy buttons.

### Step 2: "My Offers" Management
1. Click **"My offers"** in the top navigation bar.
2. View the table of submitted offers displaying reference codes, companies, roles, status badges, and action buttons.
3. Click **"View details"** on any offer to return to its detailed evaluation result.

### Step 3: HR Verifier Dashboard (Sample HR Google)
1. In the header user menu, click **"Sign out"**.
2. On the sign-in screen, click **"Explore with a sample HR account (Google)"**.
3. Notice the top banner reflecting **Sarah Jenkins (HR for Google)**.
4. The dashboard automatically scopes offers strictly to **Google**—offers for other employers are completely hidden.
5. Notice the document integrity banner: **"This document has not been changed since it was added."**
6. Candidate privacy masking: Notice the candidate name displays **"Candidate (hidden per privacy settings)"** with a masked badge, respecting candidate consent.
7. Click **"Approve and sign"**. An in-browser Web Crypto ECDSA P-256 digital signature is applied instantly.
8. Scroll to the **Audit log** to inspect the verifiable record with timestamp, actor, and action.

### Step 4: Public Transparency Ledger (Visitor Access)
1. Click **"Sign out"**, then click **"Browse the Public Transparency Ledger without signing in →"** (or click **"Public ledger"** in the header).
2. Under **Anonymized compensation benchmarks**, view side-by-side columns: **Reference ranges (illustrative)** and **Contributed by consenting candidates**. Try filtering by role.
3. Switch sub-tabs to **Community fraud blacklist**. Review confirmed fraud entries, click truncated evidence fingerprints to view full SHA-256 hashes, and inspect ecosystem risk meters.
4. Click **"Report recruitment fraud"** to view the guided modal explaining that evidence files are hashed locally in your browser and never uploaded.

---

## 10. Local Development & Docker Deployment

### Local Development
```bash
# 1. Install dependencies
npm install

# 2. Start Vite development server
npm run dev

# 3. Open in browser
# http://localhost:5173
```

### Build and Run with Docker Locally
```bash
# Build production container image
docker build -t hireproof:latest .

# Run container on port 8080
docker run -d -p 8080:8080 --name hireproof-portal hireproof:latest

# Open in browser
# http://localhost:8080
```

### Deploy to Google Cloud Run
```bash
# Set your GCP project ID
export PROJECT_ID="your-gcp-project-id"

# Build and submit image to Google Artifact Registry
gcloud builds submit --tag gcr.io/${PROJECT_ID}/hireproof:latest

# Deploy container to Cloud Run
gcloud run deploy hireproof \
  --image gcr.io/${PROJECT_ID}/hireproof:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080
```
