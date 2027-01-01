# Blockchain-Based Secure and Tamper-Proof Digital Voting System

A full-stack, privacy-preserving, and tamper-evident digital voting platform combining HTML5/CSS3/Vanilla JavaScript with a Node.js/Express backend, MongoDB (with in-memory fallback), Solidity smart contracts (**Hardhat + OpenZeppelin + Ethers.js v6**), and **MetaMask**.

> **Cryptographic Scope**: This system strictly uses **ONLY** the following standard cryptographic mechanisms (no Zero-Knowledge Proofs, no Homomorphic Encryption, no custom algorithms):
> 1. **SHA-256** hashing (with random salts and domain separation)
> 2. **AES-256-GCM** authenticated encryption
> 3. **Public-key cryptography** (RSA-OAEP with SHA-256 hybrid key wrapping)
> 4. **Digital signatures** (ECDSA secp256k1 via Ethers.js v6 & MetaMask)

---

## Architecture Overview

```text
┌────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (HTML5 / CSS3 / Vanilla JS)            │
│  hash.js • keyManagement.js • encryption.js • decryption.js        │
│  wallet.js • signatures.js • verification.js • voter.js • admin.js │
└───────────────────────────────┬────────────────────────────────────┘
                                │ REST API + MetaMask JSON-RPC
        ┌───────────────────────┴────────────────────────┐
        ▼                                                ▼
┌──────────────────────────────┐     ┌──────────────────────────────────┐
│     OFF-CHAIN BACKEND API    │     │     ON-CHAIN SMART CONTRACT      │
│     (Node.js / Express)      │     │    DigitalBallot.sol (0.8.20)    │
│ • Voter Registry (No On-Chain│     │ • OpenZeppelin AccessControl     │
│   PII; Salted SHA-256 Creds) │     │ • Salted SHA-256 Commitments     │
│ • ECDSA Challenge Nonces     │     │ • Append-Only Encrypted Ballots  │
│ • Encrypted Ballot Audit Log │     │ • SHA-256 Ballot Integrity Hash  │
│ • Keystore Protection        │     │ • Election Status & Tally Record │
└──────────────────────────────┘     └──────────────────────────────────┘
```

### Privacy Separation: Off-Chain vs. On-Chain
- **Off-Chain (MongoDB / Repository)**: Voter names, EPIC IDs, constituencies, salted SHA-256 credential hashes (no plaintext Aadhaar/mobile digits stored), random voter identifiers, and admin user accounts.
- **On-Chain (`DigitalBallot.sol`)**: Election metadata & configuration hashes, RSA-OAEP-SHA256 public key & hash, candidate registry (locked once voting starts), salted SHA-256 voter commitments (`bytes32`), append-only AES-256-GCM encrypted ballots with wrapped AES keys and SHA-256 integrity hashes, and finalized tally results. **Zero voter PII or plaintext votes are ever stored on-chain or emitted in events.**

---

## Cryptographic Implementation

### 1. SHA-256 Hashing (`frontend/js/hash.js`, `backend/services/cryptoService.js`)
Uses domain-separated prefixes and UTF-8 encoding matching byte-for-byte between browser (Web Crypto API) and backend (Node.js `crypto`):
- `VOTE_SYS_V1|VOTER_CRED|` — Salted SHA-256 hash of voter credentials (32-byte random salt). Plaintext secrets are never stored alongside hashes.
- `VOTE_SYS_V1|VOTER_COMMITMENT|` — Election-scoped `bytes32` voter commitment derived from a random voter ID + random salt for duplicate-voting prevention on-chain without exposing PII.
- `VOTE_SYS_V1|BALLOT_INTEGRITY|` — `bytes32` hash over `electionId|ciphertextBase64|ivBase64|authTagBase64|wrappedKeyBase64|clientNonce`. Verified independently in the browser, backend, and stored immutably on-chain.
- `VOTE_SYS_V1|ELECTION_RECORD|`, `VOTE_SYS_V1|PUBLIC_KEY|`, `VOTE_SYS_V1|CANDIDATE_META|`, `VOTE_SYS_V1|RESULTS_RECORD|` — Integrity commitments for election records, keys, candidates, and published tallies.

### 2. AES-256-GCM Encryption (`frontend/js/encryption.js`, `frontend/js/decryption.js`)
- Fresh random **256-bit AES key** and fresh random **12-byte (96-bit) IV** generated per ballot.
- **128-bit authentication tag** stored separately alongside ciphertext.
- Additional Authenticated Data (`AAD`) bound to `VOTE_SYS_V1|ELECTION:<electionId>` prevents ciphertext replay across elections.
- Decryption strictly validates the authentication tag and AAD; corrupted ciphertext, altered tags, wrong keys, or mismatched election IDs are immediately rejected.

### 3. Public-Key Cryptography (`frontend/js/keyManagement.js`, `backend/scripts/generateElectionKeys.js`)
- Hybrid construction using **RSA-OAEP (2048-bit) with SHA-256**:
  1. Generate random AES-256 key.
  2. Encrypt ballot JSON using AES-256-GCM.
  3. Wrap (encrypt) the AES-256 key with the election RSA-OAEP-SHA256 public key.
  4. Zero out the raw AES key bytes in memory immediately after wrapping.
  5. Compute SHA-256 ballot integrity hash.
  6. Submit encrypted ballot + IV + auth tag + wrapped key + integrity hash to `DigitalBallot.sol`.
- The election **public key** and its SHA-256 hash are stored on-chain and verified by clients before encryption.
- Private keys are **never** hardcoded, **never** stored on-chain, **never** saved in browser storage, and **never** returned by API endpoints. Keystores generated locally are encrypted at rest with **AES-256-GCM** using a key derived via **PBKDF2-SHA256** (100,000 iterations).
- During post-election tallying, an authorized custodian can upload the PKCS#8 `.pem` private key directly in the browser so decryption happens purely in ephemeral browser memory without transmitting the private key over the network.

### 4. Digital Signatures (`frontend/js/signatures.js`, `backend/services/signatureService.js`)
- Uses **ECDSA (EIP-191 `signMessage` / `ethers.verifyMessage`)** via Ethers.js v6 and MetaMask.
- Replay protection via single-use server-issued **nonces** (5-minute TTL) bound to `walletAddress`, `action`, `chainId`, `electionId`, `timestamp`, and optional `payloadHash`.
- Used for MetaMask wallet ownership verification, optional administrative action authentication, and ballot envelope authorization (signing **only** the SHA-256 integrity hash — never the plaintext candidate choice).
- **Important**: A wallet signature proves ownership of an Ethereum private key only; it does **not** prove real-world voter eligibility.

---

## Smart Contract (`backend/contracts/DigitalBallot.sol`)

Built with **Solidity `0.8.20`**, **OpenZeppelin `AccessControl`**, and **`ReentrancyGuard`**:
- **Roles**: `DEFAULT_ADMIN_ROLE`, `ELECTION_ADMIN_ROLE`, `REGISTRAR_ROLE`, `TALLY_ROLE`.
- **Election Lifecycle**: `Created` → `Active` → `Closed` → `Tallied` with strict `startTime` and `endTime` enforcement.
- **Candidate Locking**: `addCandidate` reverts once `status != Created` or voting has started.
- **Zero-PII Commitments**: `registerVoterCommitment(electionId, bytes32 commitment, address wallet)` binds a salted SHA-256 commitment to an authorized wallet.
- **Immutable Encrypted Ballots**: `submitEncryptedBallot(...)` enforces election window, eligibility, duplicate-voting prevention (both commitment & wallet), and unique integrity hash. There are **no** modify or delete functions for submitted ballots.
- **Authorized Tally Publication**: `publishResults(...)` is restricted to `TALLY_ROLE`, requires the election to be closed (or past `endTime`), checks `totalValid + totalRejected == totalAccepted`, checks sum of candidate votes equals `totalValid`, records immutable `resultsRecordHash`, and locks results against republication.

---

## Complete 16-Step Secure Voting Workflow

1. Voter opens the application.
2. Voter connects MetaMask.
3. Voter authenticates with registered EPIC credentials + OTP, then signs a single-use challenge nonce with MetaMask to verify wallet ownership.
4. System verifies voter eligibility from the authorized off-chain registry and prepares the salted SHA-256 commitment (`bytes32`) on-chain.
5. System checks on-chain whether the voter's wallet or commitment has already voted.
6. Voter views live on-chain candidates.
7. Voter selects a candidate and confirms.
8. Browser generates a fresh random AES-256 key and 12-byte IV.
9. Browser encrypts the ballot JSON with AES-256-GCM (plus AAD).
10. Browser wraps the AES-256 key using the hash-verified election RSA-OAEP-SHA256 public key.
11. Browser computes the domain-separated SHA-256 ballot integrity hash and signs that hash (no candidate choice!) with MetaMask.
12. Browser submits the encrypted ballot envelope directly to `DigitalBallot.submitEncryptedBallot(...)` via MetaMask.
13. Smart contract verifies window, eligibility, duplicate-voting guards, and envelope fields.
14. Blockchain immutably appends the encrypted ballot and emits `EncryptedBallotSubmitted`.
15. Voter receives transaction hash, block number, and SHA-256 integrity hash in the Digital Receipt Unit.
16. After the election closes, authorized `TALLY_ROLE` personnel decrypt accepted ballots, verify integrity hashes & AES-GCM auth tags, tally votes, and publish immutable results on-chain.

---

## Installation & Setup

### Prerequisites
- **Node.js** v18+ (tested on Node v24)
- **MetaMask** browser extension
- **MongoDB** (optional; falls back cleanly to an in-memory store for local demos)

### 1. Install Dependencies
```bash
cd backend
npm install
```
*(On Windows PowerShell if script execution is restricted, use `npm.cmd` and `npx.cmd`.)*

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Edit `backend/.env`:
```env
PORT=5000
NODE_ENV=development
JWT_SECRET=<generate-a-64-char-random-hex-secret>
JWT_EXPIRES_IN=2h
MONGODB_URI=mongodb://127.0.0.1:27017/voting_system

# Hardhat Localhost
RPC_URL=http://127.0.0.1:8545
CONTRACT_ADDRESS=<filled-after-deploy>
RELAYER_PRIVATE_KEY=<Hardhat-Account-0-private-key-for-local-dev-only>

# Sepolia Testnet (Optional)
SEPOLIA_RPC_URL=
DEPLOYER_PRIVATE_KEY=

# Local election keystore passphrase (used by deploy script on chainId 31337)
ELECTION_KEY_PASSPHRASE=<strong-passphrase-min-8-chars>

ADMIN_USERNAME=admin
ADMIN_PASSWORD=<strong-admin-password>
```

### 3. Compile Smart Contracts
```bash
cd backend
npm run compile
```

### 4. Start Local Hardhat Blockchain & Deploy
In **Terminal 1**:
```bash
cd backend
npm run node
```
In **Terminal 2**:
```bash
cd backend
npm run deploy:local
```
This deploys `DigitalBallot.sol`, updates `backend/contracts/DigitalBallot.json` with the compiled ABI & address, generates an RSA-OAEP-SHA256 key pair for Election #1 (`backend/keys/election_1_public.pem` and AES-256-GCM encrypted `election_1_keystore.json`), seeds 4 candidates, and activates Election #1.

Copy the printed `CONTRACT_ADDRESS` (and optionally Hardhat Account #0's local-only private key as `RELAYER_PRIVATE_KEY`) into `backend/.env`.

### 5. Configure MetaMask for Hardhat Localhost
- Network Name: `Hardhat Localhost`
- RPC URL: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency Symbol: `ETH`
- Import one or more local Hardhat test accounts (printed by `npm run node`) into MetaMask.

### 6. Start the Backend Server & Open the App
In **Terminal 3**:
```bash
cd backend
npm start
```
Open `http://localhost:5000` in your browser.

### 7. Sepolia Testnet Deployment (Optional)
1. Set `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in `backend/.env` (use a funded testnet-only wallet).
2. Run:
   ```bash
   cd backend
   npm run deploy:sepolia
   ```
3. Generate election keys offline using:
   ```bash
   npm run generate-keys 1 "YourStrongPassphrase#2026"
   ```
4. Update `CONTRACT_ADDRESS` and `RPC_URL` in `backend/.env`, switch MetaMask to **Sepolia Test Network** (chainId `11155111`), and create/configure your election via the Admin Console.

---

## Automated Testing

### Smart Contract & Cryptography Tests (Hardhat + Mocha + Chai)
```bash
cd backend
npm run test:contracts
```
Covers access control, candidate locking, zero-PII commitment registration, duplicate registration/voting prevention, election time-window guards, SHA-256 integrity hashing, AES-256-GCM encryption/decryption & tamper detection, RSA-OAEP key wrapping & wrong-key rejection, Web Crypto API ↔ Node crypto interoperability, ECDSA signature verification & replay protection, AES-256-GCM encrypted keystore protection, and immutable tally publication.

### Backend API & Cryptography Integration Tests
```bash
cd backend
npm test
```

---

## Project Structure

```text
Blockchain-based-Digital-Voting-System/
├── .gitignore
├── README.md
├── backend/
│   ├── hardhat.config.js
│   ├── package.json
│   ├── server.js
│   ├── test-backend.js
│   ├── config/ (blockchain.js, db.js)
│   ├── contracts/ (DigitalBallot.sol, DigitalBallot.json)
│   ├── controllers/ (adminController.js, authController.js, candidateController.js, electionController.js, voteController.js)
│   ├── middleware/ (adminMiddleware.js, authMiddleware.js, errorHandler.js, validateMiddleware.js)
│   ├── models/ (AdminUser.js, AuditLog.js, Candidate.js, ElectionKey.js, ElectionSchedule.js, Voter.js)
│   ├── routes/ (adminRoutes.js, authRoutes.js, candidateRoutes.js, electionRoutes.js, voteRoutes.js)
│   ├── scripts/ (deploy.js, generateElectionKeys.js)
│   ├── services/ (contractService.js, cryptoService.js, otpService.js, signatureService.js)
│   └── test/ (DigitalBallot.test.js)
└── frontend/
    ├── index.html
    ├── css/ (main.css, admin.css)
    └── js/
        ├── api.js
        ├── hash.js
        ├── keyManagement.js
        ├── encryption.js
        ├── decryption.js
        ├── wallet.js
        ├── signatures.js
        ├── verification.js
        ├── i18n.js
        ├── navigation.js
        ├── voter.js
        ├── admin.js
        ├── adminElections.js
        └── app.js
```

---

## Security Limitations & Trust Assumptions

Be transparent about what this cryptography **does** and **does not** guarantee:

1. **Public Blockchain Metadata**: On Ethereum/EVM networks, every transaction reveals `msg.sender` (the wallet address), gas payment metadata, and `block.timestamp`. Even though voter names/EPICs and plaintext ballot choices are never placed on-chain, an observer can see *which* wallet address participated and *when*.
2. **Hashing Is Not Anonymity**: Salted SHA-256 commitments prevent storing raw PII on-chain, but an entity with access to the off-chain voter registry database and salts can correlate commitments with voters.
3. **Wallet Signatures ≠ Real-World Eligibility**: ECDSA signatures prove only that the caller controls an Ethereum private key. Real-world voter eligibility relies on the authorized registration process.
4. **No Homomorphic Tallying (Trust in Tally Authority)**: AES-256-GCM does **not** support homomorphic computation. Post-election tallying requires decrypting individual ballots using the election RSA private key. Therefore, voters must trust the authorized `TALLY_ROLE` key holder not to decrypt ballots early, collude, or selectively omit valid ballots. (Mitigations include SHA-256 integrity hashes, append-only on-chain storage, and enforcing `totalValid + totalRejected == totalAccepted` on-chain.)
5. **Single Key Holder & Coercion Resistance**: A single RSA private key is a single point of trust (and compromise). Additionally, because ballots are decrypted sequentially during tallying, a compromised authority holding both the registry and transaction timing logs could theoretically attempt correlation.
6. **Production Deployment Hardening**: Replace in-memory fallback repositories with authenticated MongoDB over TLS, remove any demo OTP behavior (`NODE_ENV=production`), configure strict CORS origins, use HTTPS, enforce hardware security modules (HSM) or multi-custodian procedures for election private keys, and use a strong random `JWT_SECRET`.
