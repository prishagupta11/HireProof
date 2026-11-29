# HireProof – Transparent & Verified Recruitment Offer Portal

> Vertical: **OfferTrust – Recruitment & HR Verification**  
> Live Deployment URL: `https://hireproof-2026.web.app` (Google Cloud Global CDN)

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

## 2. First-Time Experience & Editorial Design

HireProof is built with a calm, editorial, anti-AI visual system designed to help a stranger understand within 5 seconds what the product is, who it is for, what to do first, and why they can trust it.

### Editorial Landing Page (Route `"/"`, Public)
- **Top Brand & Wordmark**: Clean, typographic wordmark "HireProof" (no emojis, no shield icons). Navigation provides instant access to "How it works", "Scam reports", "Check an offer", and "Sign in".
- **Two-Column Hero (Desktop / Stacked Mobile)**:
  - **Left**: H1 *"Got a job offer? Check that it's real before you accept."* Clear copy explaining that the offer is analyzed locally in the browser, with a primary button *"Check my offer letter"* and a direct text link *"I'm an HR professional verifying an offer"*.
  - **Right**: A static *"Example result"* panel depicting a realistic case: an offer from `hr@g00gle-hr.com` claiming to be Google with a *"High risk"* verdict, score 55/100, and 3 plain-language findings (*"The sender's domain imitates google.com"*, *"Salary is within the normal range"*, *"All standard clauses are present"*).
- **"What happens when you check an offer"**: A numbered list 1, 2, 3 in plain sentences without icons or card boxes:
  1. We read the letter and pick out the company, role, salary and sender.
  2. We compare them with known company domains, salary ranges and required clauses.
  3. You get a score with every reason listed, plus options to share proof with a recruiter without exposing your name.
- **"Who uses it"**: Definition-style list for Candidates, HR teams, and Anyone researching a recruiter with direct navigation links.
- **"Recently confirmed scams"**: A live table populated from the community blacklist (`target`, `reason`, `date`, `status`).
- **"Privacy and limits"**: An honest summary explaining client-side hashing and that HireProof provides an independent risk signal rather than a legal verdict.
- **Native `<details>` FAQ**: 4 accessible questions:
  1. *How can you check an offer without reading it?*
  2. *What does the score mean?*
  3. *Can a fake offer pass?*
  4. *What if my recruiter uses a personal email?*
- **Quiet Footer**: Text wordmark, copyright notice, and links to modals (*How scoring works*, *Privacy*, *Limitations*).

### Single-Purpose Check Screen (Route `"/check"`, Public)
The check interface features clean progressive disclosure:
- **State 1 (Intake Alone)**: Prominently features the heading *"Paste your offer letter"*, the privacy guarantee (*"Your letter is checked locally in your browser. Raw text is never sent to a server."*), a large textarea, drag-and-drop or file upload (*"or drop a PDF/TXT"*), and a quiet link *"Use a sample letter"* revealing a compact menu of 6 evaluation scenarios.
- **State 2 (Metadata Review)**: Appears only after text is typed, dropped, or loaded from sample data. Displays *"Here's what we found. Correct anything that's wrong:"* with editable fields for Company, Role, Salary, and Sender Email, accompanied by the primary button *"Check this offer"*.
- **State 3 (Results)**:
  - **Leading Single Sentence**: Authoritative plain-language verdict summary (e.g. *"This offer looks genuine."*, *"Be careful: the sender's email domain imitates google.com."*, *"This offer is missing three standard legal clauses."*).
  - **Score & Verdict Badge**: Trust score (0–100) with status colors used *only* for verdicts.
  - **Reference Codes**: `HP-XXXX-XXXX` unambiguous reference code and full SHA-256 fingerprint with one-click copy buttons.
  - **Grouped Findings**: Categorized into *"What worries us"* (with point penalties and explanations) and *"What looks fine"* (verified passed rules).
  - **Practical Checklist**: Actionable *"What to do next"* steps tailored to the verdict band.
  - **Proof Sharing (`ConsentPanel`)**: Candidate-directed sharing options allowing masked candidate name, masked compensation, and expiring links.

### Visual System: Anti-AI, Editorial Aesthetic
- **Color Palette**: Paper background (`#F7F5F0`), ink text (`#1B1F24`), deep teal accent (`#0F5C5A`), and muted border rules (`#D8D5CD`). Status colors are reserved strictly for verdicts: green `#1E6B3A`, amber `#8A5A00`, and red `#A3261C`. No purple, no neon, no glow, no gradients, and no glassmorphism.
- **Typography**: System serif for headings (`Georgia, "Times New Roman", serif`), system sans for body (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`), and monospace for hashes, reference codes, and email domains.
- **Components**: Thin 1px border rules instead of card boxes. Maximum border-radius of 4px everywhere (no rounded pill badges or bubble buttons).
- **Layout**: Left-aligned, generous whitespace, max-width 72ch for prose, and 1100px for page grid. Responsive down to 360px without horizontal scroll.

---

## 3. Authentication Architecture (Simulated vs Production)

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

## 4. Roles and Permissions Matrix

HireProof enforces strict role-based access control (RBAC) and ownership boundaries across all views and mutations:

| Action / Capability | Candidate | HR Verifier | Public Visitor (Auditor) |
| :--- | :---: | :---: | :---: |
| **Check Offer Letter (Public)** | Yes | Yes | Yes |
| **Save Offer to Personal History** | Yes (Own offers) | No | No |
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
3. **Unauthenticated Visitor Access**: Unauthenticated visitors can freely access the Landing Page (`/`), Check Screen (`/check`), and Public Transparency Ledger (`/reports`). Attempting to access candidate saved offers or HR areas prompts a polite redirection to the sign-in page.

---

## 5. Verification Engine & Heuristic Logic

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

## 6. System Architecture & Module Map

### Architecture Flow

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (React 18 + Editorial CSS)"]
        Nav["HeaderNav (HireProof Wordmark, Navigation, User Menu)"]
        Landing["LandingPage (Editorial Hero, Example Panel, Blacklist, FAQ)"]
        CP["CandidatePortal (Check Screen: Progressive Disclosure)"]
        AuthView["AuthView (PBKDF2 Sign In & Sign Up, Lockout Meter)"]
        CMO["CandidateMyOffers (Offer Management, References, Delete)"]
        HV["HrVerifier (Company Scoped, Document Integrity, Digital Signer)"]
        PL["PublicLedger (Benchmarks & Community Blacklist)"]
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
- **`src/components/LandingPage.tsx`**: Editorial landing page with left-aligned hero, example panel, 1-2-3 steps, definition list, blacklist table, and native `<details>` FAQ.
- **`src/components/CandidatePortal.tsx`**: Progressive disclosure check screen: intake alone first, metadata review upon input, and comprehensive verdict view.
- **`src/components/HeaderNav.tsx`**: Editorial header with plain wordmark "HireProof" and active-route subtle underlines.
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

## 7. Assumptions & Architectural Trade-offs

| Dimension | MVP Assumption / Trade-off | Production Implementation |
| :--- | :--- | :--- |
| **Storage Architecture** | Client-side `localStorage` with in-memory fallback. Data is sandboxed per browser session. | Distributed PostgreSQL or CockroachDB with row-level security (RLS) and Redis caching. |
| **Authentication** | Simulated in-browser PBKDF2-SHA-256 with `sessionStorage` sessions and sample evaluation shortcuts. | Multi-tenant OIDC/SAML authentication (WorkOS, Okta, Auth0) with enterprise HR domain binding. |
| **Official Domain Whitelist** | Curated in-memory registry of major tech and enterprise employers. | Automated DNS lookup, WHOIS registration date verification, and authoritative SPF/DKIM/DMARC records. |
| **PDF Extraction** | Raw byte SHA-256 hashing; text extraction out of scope to avoid heavy PDF dependencies. | Serverless OCR worker (Tesseract or Google Cloud Document AI) extracting text layers safely. |
| **Cryptographic Keys** | In-memory ECDSA P-256 private keys generated per session via Web Crypto. | Hardware Security Modules (HSM) or Cloud KMS (Google Cloud KMS / AWS KMS) with hardware-backed keys. |

---

## 8. Security & Accessibility Measures

### Security Measures
- **Zero Plaintext Password Storage**: Passwords are never stored in browser storage. Derived keys use PBKDF2-SHA-256 with 150,000 iterations and unique 16-byte random salts.
- **Zero-XSS Sanitization**: User-typed offer letters and file uploads are preserved verbatim without entity corruption, with non-printable control characters stripped and length capped at 50,000 characters. Form fields pass through `sanitizeText()` which strips HTML tags without entity-encoding (relying on React's automatic string escaping). Never uses `dangerouslySetInnerHTML`.
- **Non-Extractable Private Keys**: Web Crypto signing keys generated via `crypto.subtle.generateKey` are marked `extractable: false`, preventing key theft from the browser context.
- **Strict Content Security Policy (CSP)**: Nginx container configuration enforces `default-src 'self'`, `frame-ancestors 'none'`, and blocks external script and font sources.

### Accessibility Measures (WCAG AA Compliance)
- **Contrast Ratios &ge; 4.5:1**: Formal palette adhering to WCAG AA contrast standards (`#1B1F24` ink on `#F7F5F0` paper, `#0F5C5A` deep teal, and calibrated status tones).
- **Semantic Landmarks & ARIA Roles**: `<header>`, `<nav>`, `<main id="main">`, `<section>`, `<footer>`, `role="dialog"`, `aria-modal="true"`, `role="status"`, and `role="alert"`.
- **Dialog Focus Management**: Accessible modal dialogs implement focus trap, initial focus positioning, `Escape` key dismissal, and return focus to triggering buttons.
- **Accessible Text-Inclusive Badges**: Status indicators never rely on color alone; every badge includes plain-English status text.
- **Reduced Motion Support**: `@media (prefers-reduced-motion: reduce)` disables animations and transitions for users with motion sensitivity.

---

## 9. Testing & Verification

The test suite is executed using Vitest and `@testing-library/react` in a simulated `jsdom` environment with Node 20 Web Crypto support:

```bash
# Run full Vitest test suite
npm test

# Run TypeScript strict type verification (0 errors required)
npm run lint:types

# Run production build
npm run build
```

### Test Coverage Summary: 78 Tests across 12 Test Suites (100% Passing)
- **`tests/app.test.tsx` (6 tests)**:
  - Landing page rendering: editorial hero, static example result panel, recently confirmed scams table, and native `<details>` FAQ.
  - Check screen progressive disclosure: textarea alone first, metadata inputs revealed on input, and full results on submission.
  - Sample letter menu: verified loading of all 6 pre-configured cases.
  - HR routing: verified navigation from landing hero to HR sign-in prompt.
  - Candidate verification workflow: lookalike detection, severity cap enforcement, HP-XXXX-XXXX reference code, and SHA-256 fingerprint.
  - Privacy masking: candidate identity masked according to consent preferences.
  - Public visitor ledger access: verified access without signing in.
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
- **`tests/rbac.test.ts` (4 tests)**: Role-based authorization matrix and capability validation across all system actions.

---

## 10. Quick Start & Execution Guide

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Run test suites
npm test

# 3. Check TypeScript types
npm run lint:types

# 4. Start local development server
npm run dev
```

### Docker Deployment

```bash
# 1. Build Docker image
docker build -t hireproof:latest .

# 2. Run container on port 8080
docker run -p 8080:8080 hireproof:latest
```
