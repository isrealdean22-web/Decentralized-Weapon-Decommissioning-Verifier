# DecomVerify: Decentralized Weapon Decommissioning Verifier

## Overview

**DecomVerify** is a Web3 platform built on the Stacks blockchain using Clarity smart contracts. It automates and transparently certifies the destruction of weapons, addressing critical challenges in global arms control and disarmament. By leveraging blockchain immutability, oracle integrations for real-world verification (e.g., via IoT sensors or satellite imagery), and tokenized incentives, DecomVerify ensures tamper-proof records, reduces fraud in certification processes, and fosters trust among governments, NGOs, and international bodies.

The platform uses non-fungible tokens (NFTs) to represent weapon serial numbers and destruction certificates, while fungible tokens reward verifiers (e.g., inspectors or auditors). All processes are on-chain, enabling auditable trails for compliance with treaties like the UN Arms Trade Treaty or bilateral disarmament agreements.

## Real-World Problems Solved

- **Lack of Trust in Verification**: Traditional decommissioning relies on manual inspections and paperwork, prone to corruption or falsification. DecomVerify uses decentralized oracles to automate proof-of-destruction, verifiable by anyone.
- **Proliferation Risks**: Incomplete or unverified destruction can lead to black-market resurgence. Immutable on-chain certificates provide global, real-time proof of compliance.
- **Inefficient Audits**: International oversight bodies spend billions on audits; DecomVerify streamlines this with smart contract automation and public ledgers.
- **Incentive Gaps**: Verifiers and participants lack motivation. Tokenized rewards encourage participation from independent auditors.
- **Scalability for Global Use**: Handles cross-border decommissioning without centralized intermediaries, reducing costs by up to 70% (based on blockchain efficiency models).

By 2030, with rising geopolitical tensions, DecomVerify could certify millions of small arms annually, supporting UN Sustainable Development Goal 16 (Peace, Justice, and Strong Institutions).

## Solution Architecture

DecomVerify consists of 7 interconnected Clarity smart contracts deployed on the Stacks mainnet. These contracts handle registration, verification, certification, incentives, access, audits, and disputes. Integration with Chainlink oracles provides off-chain data (e.g., video feeds from destruction sites). Users interact via a dApp frontend (e.g., built with React and Stacks.js).

### Key Smart Contracts

1. **WeaponRegistry**  
   Registers weapons with unique serial numbers as NFTs. Tracks ownership, status (active/decommissioning/destroyed), and metadata (type, origin). Functions: `register-weapon`, `transfer-ownership`, `update-status`. Ensures no double-registrations via principal-based access.

2. **DestructionVerifier**  
   Automates verification via oracle callbacks. Accepts proof data (e.g., hashed video timestamps) and marks weapons as "pending destruction." Functions: `submit-proof`, `verify-destruction`, `oracle-callback`. Integrates with external IoT for real-time sensor data.

3. **CertificationIssuer**  
   Mints destruction certificates as soulbound NFTs upon successful verification. Includes embedded metadata like verifier signatures and timestamps. Functions: `issue-certificate`, `revoke-certificate` (for disputes), `query-certificate`. Ensures certificates are non-transferable post-mint.

4. **IncentiveVault**  
   Manages a fungible token (DECOM token) for rewarding verifiers and participants. Distributes rewards based on verification complexity. Functions: `stake-tokens`, `claim-reward`, `distribute-incentives`. Uses a simple bonding curve for token economics.

5. **AccessControl**  
   Role-based access management using Clarity's principal traits. Defines roles (e.g., registrar, verifier, auditor) with granular permissions. Functions: `grant-role`, `revoke-role`, `check-access`. Prevents unauthorized actions, e.g., only certified NGOs can verify.

6. **ComplianceAuditor**  
   Enables on-chain audits for regulators. Queries historical data and generates compliance reports. Functions: `initiate-audit`, `submit-audit-report`, `validate-compliance`. Supports batch queries for large-scale treaty verifications.

7. **DisputeResolver**  
   Handles challenges to verifications via a simple arbitration mechanism (e.g., multi-sig voting by stakeholders). Functions: `raise-dispute`, `resolve-dispute`, `escrow-funds`. Locks incentives during disputes to ensure fair resolution.

### Data Flow
1. Weapon owner registers via `WeaponRegistry`.
2. Submits for decommissioning; oracle feeds proof to `DestructionVerifier`.
3. Upon success, `CertificationIssuer` mints NFT.
4. Verifiers claim rewards from `IncentiveVault`.
5. Auditors use `ComplianceAuditor` for reports; disputes go to `DisputeResolver`.
6. All enforced by `AccessControl`.

## Technical Stack
- **Blockchain**: Stacks (L2 on Bitcoin for enhanced security).
- **Smart Contracts**: Clarity (secure, decidable language).
- **Oracles**: Chainlink for off-chain data.
- **Tokens**: SIP-009 NFTs for weapons/certificates; SIP-010 fungible for incentives.
- **Frontend**: React + Stacks.js (not included in this repo).
- **Testing**: Clarinet for local testing and deployment.

## Getting Started

### Prerequisites
- Install Clarinet: `cargo install clarinet`.
- Node.js v18+ for frontend (if extending).
- Stacks wallet (e.g., Leather) for deployment.

### Installation
1. Clone the repo:
   ```
   git clone this repo
   cd decomverify
   ```
2. Install dependencies (if any npm scripts):
   ```
   npm install
   ```

### Local Development
1. Start Clarinet REPL:
   ```
   clarinet develop
   ```
2. Deploy contracts:
   ```
   clarinet deploy
   ```
3. Run tests:
   ```
   clarinet test
   ```

### Deployment
1. Configure `Clarity.toml` with your Stacks API keys.
2. Deploy to testnet:
   ```
   clarinet deploy --network testnet
   ```
3. For mainnet, update network config and run:
   ```
   clarinet deploy --network mainnet
   ```

### Contract Files
- `contracts/weapon-registry.clar`
- `contracts/destruction-verifier.clar`
- `contracts/certification-issuer.clar`
- `contracts/incentive-vault.clar`
- `contracts/access-control.clar`
- `contracts/compliance-auditor.clar`
- `contracts/dispute-resolver.clar`

(Full contract code available in `/contracts` directory. Example snippet for `WeaponRegistry` minting:)

```clarity
(define-constant ERR-UNAUTHORIZED (err u1000))
(define-map weapons { serial: uint } { owner: principal, status: uint })

(define-public (register-weapon (serial uint) (weapon-type uint))
  (let ((caller tx-sender))
    (asserts! (is-eq (get-access-role? caller 'registrar) true) ERR-UNAUTHORIZED)
    (map-insert weapons { serial: serial } { owner: caller, status: 0 })  ;; 0 = active
    (ok { serial: serial })
  )
)
```

## Contributing
Fork the repo, create a feature branch, and submit a PR. Focus on security audits for Clarity contracts.

## License
MIT License. See [LICENSE](LICENSE) for details.

## Roadmap
-  Testnet launch with pilot NGO partnerships.
-  Mainnet + oracle integrations.
-  dApp frontend and mobile verifier app.

---

*Built with ❤️ for a safer world. Powered by Stacks & Clarity.*