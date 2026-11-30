# HireProof – OfferTrust: Transparent & Verified Recruitment Offer Portal

> **Vertical:** OfferTrust – Recruitment & HR Verification  
> **Live Deployment:** [https://hireproof-2026.web.app/](https://hireproof-2026.web.app/) (Google Cloud Global CDN / Firebase Hosting)

---

## 1. Chosen Vertical & Problem Statement

### Vertical: OfferTrust – A Transparent and Verified Recruitment Offer Portal
Job candidates, HR teams, and recruiting organizations face systemic trust and privacy failures across the hiring lifecycle:
1. **Fake & Impersonated Offers (Recruiter Spoofing & Tampering):** Fraudulent actors deploy homoglyph lookalike domains (e.g., `g00gle-hr.com`) and free webmail addresses (`amazon.hiring.team@gmail.com`) to impersonate legitimate employers, solicit advance fees, or tamper with offer terms after issuance.
2. **Duplicate & Recycled Offer Fraud:** Scammers recycle identical offer templates across victims. Without deterministic cryptographic fingerprinting, duplicate offers go undetected.
3. **Candidate Privacy Exposure During Verification:** Candidates seeking compensation validation or third-party verification are often forced to expose sensitive PII (legal name, joining dates, and recruiter contacts).
4. **Unverified Fraud Claims:** Without cryptographic evidence linking, community blacklists suffer from false accusations and unsubstantiated rumors.

**HireProof** directly addresses all pillars of **OfferTrust**:
- **Candidate, HR & Company Offer Verification:** Client-side Web Crypto SHA-256 fingerprinting, ECDSA P-256 non-repudiation signatures for corporate HR verifiers, and explainable 0–100 trust scoring.
- **Duplicate & Fake Offer Detection:** Exact SHA-256 duplicate hash rejection, lookalike domain detection, free-mail flagging, compensation outlier analysis, and statutory clause auditing.
- **Granular Consent-Based Compensation Sharing:** Whitelist-only `SharedOfferView` projections with name masking, joining-date redaction, benchmark-only anonymization, and expiring verification links.
- **Evidence-Backed Fraud Reporting & Community Blacklist:** Every community fraud report requires a validated 64-character SHA-256 evidence digest before entering the Community Fraud Blacklist.

---

## 2. Approach and Logical Decision-Making Engine

HireProof employs a deterministic, auditable, client-side verification pipeline (`src/core/detection.ts`) where every deduction outputs a structured `Finding` containing `ruleId`, `severity`, `pointsDeducted`, and plain-language `message`.

### Edited-Field Exploit Protection
To prevent an attacker or user from bypassing domain or salary checks by editing extracted form fields after pasting a letter, `runVerification()` re-extracts `company`, `role`, `recruiterEmail`, `baseCtcLpa`, and statutory clauses directly from `rawText` (`extractMetadata(rawText)`):
- Domain, blacklist, and compensation rules **always** evaluate the values found inside the letter text.
- If any form field differs from the letter's extracted value, a `FIELD_EDITED` (`warn`, **-15 pts**) finding is recorded naming the field, the letter's value, and the edited value, and the UI displays a plain notice (e.g., *"You changed the sender email. We still checked the one in the letter."*).
- If `rawText` is empty (such as an image-only PDF), the UI requires pasting the letter text before verification can run.

### Decision-Making Pipeline

```mermaid
flowchart TD
    Start["Offer Input (Text / PDF / TXT)"] --> Normalize["Cosmetic Whitespace Normalization"]
    Normalize --> Hash["Web Crypto SHA-256 Digest"]
    Hash --> DupCheck{"Exact Duplicate Hash?\n(EXACT_DUPLICATE_HASH)"}

    DupCheck -- Yes --> FlagDup["Verdict: Duplicate (Score Capped at 10)"]
    DupCheck -- No --> Base["Baseline Score: 100 pts"]

    Base --> Domain["Recruiter Domain Heuristics\n(DOMAIN_LOOKALIKE / FREE_MAIL / MISMATCH)"]
    Domain --> Comp["Salary Benchmark Outliers\n(COMPENSATION_OUTLIER_HIGH / LOW)"]
    Comp --> Clauses["Statutory Clause Audit\n(MISSING_CONTRACT_CLAUSES)"]
    Clauses --> Blacklist["Evidence-Backed Blacklist & Ecosystem Risk\n(BLACKLIST_VERIFIED_FRAUD / UNDER_REVIEW)"]

    Blacklist --> Caps["Apply Severity Caps\n(Critical <= 39, Heavy Warn <= 74)"]
    Caps --> Verdict["Calibrated Verdict:\nLikely Genuine (>=75) | Caution (40-74) | High Risk (<40)"]
```

### Key Heuristic Rules & Structured Reason Codes

| Pillar | Rule / Reason Code | Severity | Penalty / Behavior | Logical Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **Duplicate Detection** | `EXACT_DUPLICATE_HASH` | `critical` | **-90 pts** (Cap `10`) | Matches SHA-256 digest against stored/seed offers (excluding self `offerId`). |
| **Fake / Spoofed Domain** | `DOMAIN_LOOKALIKE` | `critical` | **-45 pts** | Detects homoglyphs (`0->o`, `rn->m`), hyphenated spoofs (`google-hr.com`), or Levenshtein edit distance <= 2. |
| **Unknown Company** | `DOMAIN_UNVERIFIABLE` | `warn` | **-15 pts** | Unregistered company; compares company tokens vs sender domain label (*"We could not verify this company's official domain."*). |
| **Scam Language** | `SCAM_PAYMENT_REQUEST` / `MESSAGING_ONLY` / `NO_INTERVIEW` / `URGENCY` | `critical` / `warn` | **-50** (crit) / **-15** (max -30 warn) | Flags upfront fees/deposits/UPI, Telegram/WhatsApp-only contact, no-interview hiring, and 24h urgency traps. |
| **Near-Duplicate** | `NEAR_DUPLICATE` | `warn` | **-25 pts** | 5-word shingle Jaccard similarity >= 0.9 against stored shingle fingerprints; lists differing fields (name, reference, amount). |
| **Company Registry** | `RECRUITER_LISTED_BY_COMPANY` / `COMPANY_DENIED_ISSUANCE` | `info` / `critical` | **0 pts** / **-65 pts** (High Risk cap) | Positive finding if recruiter email is published by the company; critical High Risk cap if the company marks *"We did not issue this"*. |
| **Multi-Currency** | `COMPENSATION_BENCHMARK_UNAVAILABLE` | `info` | **0 pts** | Detects `₹`, `$`, `£`, `€`; runs salary benchmarks for INR only. |
| **Free Webmail** | `DOMAIN_FREE_MAIL` | `critical` | **-35 pts** | Flags public webmail (`gmail.com`, `yahoo.com`, `protonmail.com`) used for corporate offers. |
| **Domain Mismatch** | `DOMAIN_MISMATCH` | `warn` | **-30 pts** | Corporate domain does not match the official domain registry for the claimed company. |
| **Salary Outlier** | `COMPENSATION_OUTLIER_HIGH` / `LOW` | `warn` | **-20 pts** | Flags base CTC > 2.5x or < 0.4x regional role median (`src/core/benchmarks.ts`). |
| **Missing Clauses** | `MISSING_CONTRACT_CLAUSES` | `warn` / `info` | **-5 pts/clause** (Max `-25`) | Audits 7 statutory clauses: probation, notice, joining date, termination, signatory, breakup, BGV. |
| **Blacklist Match** | `BLACKLIST_VERIFIED_FRAUD` / `UNDER_REVIEW` | `critical` / `warn` | **-60 pts** / **-25 pts** | Exact case-insensitive match against evidence-backed Community Fraud Blacklist. |
| **Consent Masking** | `buildSharedView` / `filterOfferForSharing` (`src/core/consent.ts`) | N/A | Whitelist Projection | Strips raw offer text & recruiter email; enforces `maskName`, `maskJoiningDate`, `benchmarkOnly`, and TTL expiry. |

---

## 3. How the Solution Works

**Live Application:** [https://hireproof-2026.web.app/](https://hireproof-2026.web.app/)

1. **Candidate Offer Verification Flow (`/check`):**
   - **Intake:** Candidates paste offer text or upload a `.txt`/`.pdf` file. HireProof reads the letter locally in your browser—raw text never leaves your device and is **never stored** in `localStorage`. Only the SHA-256 fingerprint, extracted metadata, verdict, score, findings, and consent settings are persisted.
   - **Metadata Extraction:** `extractMetadata()` parses company, role, CTC, recruiter email, dates, and `candidateName` (falling back to the logged-in user's `displayName` or `"Candidate"`).
   - **Explainable Results:** Displays the trust score (0–100), `HP-XXXX-XXXX` reference code, SHA-256 fingerprint, grouped findings (*"What worries us"* / *"What looks fine"*), and next-step guidance.
2. **Granular Consent & Privacy Sharing (`ConsentPanel`, `CandidateMyOffers` & `src/core/consent.ts`):**
   - Candidates toggle **Mask Candidate Name**, **Mask Joining Date**, or **Benchmark-Only Mode** with a live *"What others will see"* preview, and generate **opaque 128-bit expiring verification links** (`?verify_token=...`) resolved by lookup against stored link records (never decoded from URL parameters). Owners can **Revoke link** anytime from **My verified offers**.
   - Public salary benchmarks enforce **k-anonymity** (`>= 5` consenting contributors per role in **2-LPA-wide bands**) via `aggregateKAnonymousBenchmarks()`.
3. **HR Verifier & Company Registry Flow (`/hr` & `/companies`):**
   - Corporate HR verifiers authenticate with a company-bound domain (`OFFICIAL_DOMAINS`) or Google Sign-In (`emailVerified === true` required before granting HR privileges), inspect company-scoped offers, verify document integrity, and sign authentic offers using Web Crypto **ECDSA P-256** non-exportable keys (`src/core/signing.ts`). Sample HR sessions cannot produce company-verified signatures—their approvals are labeled *"Sample signature (not company-verified)"* and excluded from *"Confirmed by the company"*.
   - Verified HR users can open **Company settings** (`src/core/companyRegistry.ts`) to add/remove official recruiter emails on their company's domains, publish official careers/HR domains, and mark reference codes or hashes as *"Issued by us"* or *"We did not issue this"*. The public **Companies** page (`/companies`) displays only registered companies, their official domains, and aggregate confirmed/denied counts.
4. **Public Transparency Ledger & Fraud Blacklist (`/reports` & `src/core/blacklist.ts`):**
   - Fraud reporting requires a signed-in account, enforces **1 report per account per target** and **max 3 reports per hour per account**, requires target, category, `<= 500`-char description, incident date, and a validated non-placeholder SHA-256 evidence fingerprint.
   - **Due-Process Status Workflow (`Reported` -> `Under review` -> `Confirmed fraud` | `Dismissed`):** Confirmation requires >= 2 independent reporter accounts (with accounts < 24h old weighted at `0.5`) **and** either moderator confirmation or the named company's verified HR stating *"We did not issue this"*. Listed companies/domains can post public replies, and anyone can submit *"Dispute this listing"* to return an entry to `Under review`. Individual recruiter emails are masked (`h***@domain.com`) while full company domains remain visible.

---

## 4. Assumptions Made & Security Trade-offs

| Dimension | Current MVP Implementation | Production Evolution |
| :--- | :--- | :--- |
| **Storage & Persistence** | Client-side `localStorage` & `sessionStorage` with safe error boundaries (`src/store/useStore.ts`). | PostgreSQL / CockroachDB with Row-Level Security (RLS) and Redis session store. |
| **Authentication** | Firebase Google Sign-In (`VITE_FIREBASE_*` env vars; `emailVerified === true` required for HR) + in-browser PBKDF2-SHA-256 (150,000 iterations, 16-byte salt, constant-time comparison, 5-attempt lockout). | Enterprise OIDC/SAML SSO (Okta, Google Workspace, Entra ID) with enforced MFA. |
| **Domain Registry** | Curated in-memory `OFFICIAL_DOMAINS` whitelist (`src/data/seed.ts`). | Real-time DNS TXT, WHOIS age, and SPF/DKIM/DMARC verification. |
| **Cryptographic Signing** | In-browser non-extractable Web Crypto ECDSA P-256 session keys (`extractable: false`). | Hardware Security Modules (Google Cloud KMS / AWS KMS) with hardware-backed keys. |
| **PDF Extraction** | Bundled `pdfjs-dist` (first 10 pages, 5 MB cap, no CDN) extracts selectable text locally; scanned PDFs prompt the user to paste text. | Server-side OCR worker for scanned image PDFs. |

---

## 5. System Architecture & Module Map

- **`src/core/`**: Core cryptographic & heuristic engines (`hash.ts`, `detection.ts`, `domainRules.ts`, `benchmarks.ts`, `clauses.ts`, `consent.ts`, `blacklist.ts`, `signing.ts`, `auth.ts`, `firebaseAuth.ts`, `rbac.ts`, `sanitize.ts`, `extractMetadata.ts`, `reference.ts`, `ruleCopy.ts`).
- **`src/components/`**: Accessible React 18 editorial UI components (`HeaderNav.tsx`, `LandingPage.tsx`, `CandidatePortal.tsx`, `ConsentPanel.tsx`, `CandidateMyOffers.tsx`, `HrVerifier.tsx`, `PublicLedger.tsx`, `ReportForm.tsx`, `AuthView.tsx`).

---

## 6. Security & Accessibility (WCAG AA)

- **Zero XSS & Sanitization:** `sanitizeText()` strips HTML tags without entity corruption; zero `dangerouslySetInnerHTML` usage.
- **Cryptographic Integrity:** PBKDF2-SHA-256 (150k iterations) with `timingSafeEqualHex`, Web Crypto SHA-256 offer digests, and non-extractable ECDSA P-256 signatures.
- **WCAG AA Compliance:** >= 4.5:1 contrast (`#1B1F24` / `#1C1917` on `#F7F5F0` / `#FFFFFF`, `#115E59` / `#0F5C5A` deep teal with `#FFFFFF`), semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), modal focus traps (`role="dialog"`, `aria-modal="true"`), and keyboard `:focus-visible` outlines.

---

## 7. Testing & Verification

```bash
npm test              # Run full Vitest suite
npm run lint:types    # TypeScript strict check (tsc --noEmit)
npm run build         # Production Vite bundle
```

---

## 8. Deployment & Security Configuration

```bash
cp .env.example .env  # Fill in your VITE_FIREBASE_* values
npm install
npm run dev           # Local Vite dev server
npx firebase-tools deploy --only hosting   # Deploy to https://hireproof-2026.web.app/
```

### Deployment Notes
- **API Key Domain Restriction:** In Google Cloud Console -> APIs & Services -> Credentials, restrict your `VITE_FIREBASE_API_KEY` (HTTP referrers) strictly to your app's authorized domains (`hireproof-2026.web.app/*`, `hireproof-2026.firebaseapp.com/*`, and your Cloud Run domain).
- **Authorized Domains:** When deploying to Cloud Run or a custom domain, add the Cloud Run domain in **Firebase Console -> Authentication -> Settings -> Authorized domains** so Google Sign-In popups succeed.
- **CSP Headers:** Both `nginx/default.conf.template` and `firebase.json` enforce a strict Content-Security-Policy (`default-src 'self'`, Firebase Auth hosts only), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
