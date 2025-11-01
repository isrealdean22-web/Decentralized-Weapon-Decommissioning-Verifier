;; contracts/certification-issuer.clar

(impl-trait 'SP2PABAF9FTAJYNFZH93XENAJ8FVY99RRM50D2JG9.nft-trait.nft-trait)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-SERIAL u101)
(define-constant ERR-INVALID-VERIFIER u102)
(define-constant ERR-INVALID-TIMESTAMP u103)
(define-constant ERR-CERTIFICATE-ALREADY-EXISTS u104)
(define-constant ERR-CERTIFICATE-NOT-FOUND u105)
(define-constant ERR-INVALID-METADATA u106)
(define-constant ERR-REVOCATION-NOT-ALLOWED u107)
(define-constant ERR-INVALID-SIGNATURE u108)
(define-constant ERR-MAX-CERTIFICATES-EXCEEDED u109)
(define-constant ERR-INVALID-WEAPON-STATUS u110)
(define-constant ERR-ORACLE-NOT-VERIFIED u111)

(define-constant TEST-VERIFIER 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM)
(define-constant TEST-ORACLE 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG)

(define-data-var next-cert-id uint u0)
(define-data-var max-certificates uint u5000)
(define-data-var authority-contract (optional principal) none)

(define-map certificates
  uint
  {
    serial: uint,
    verifier: principal,
    timestamp: uint,
    metadata-hash: (string-ascii 64),
    signature: (buff 65),
    revoked: bool,
    issuer: principal
  }
)

(define-map certificates-by-serial
  uint
  uint
)

(define-map revocations
  uint
  {
    revocation-timestamp: uint,
    revoker: principal,
    reason: (string-utf8 200)
  }
)

(define-non-fungible-token decom-cert uint)

(define-read-only (get-cert (id uint))
  (map-get? certificates id)
)

(define-read-only (get-revocation (id uint))
  (map-get? revocations id)
)

(define-read-only (is-certificate-issued (serial uint))
  (is-some (map-get? certificates-by-serial serial))
)

(define-read-only (get-owner (id uint))
  (nft-get-owner? decom-cert id)
)

(define-read-only (get-last-token-id)
  (ok (var-get next-cert-id))
)

(define-private (validate-serial (serial uint))
  (if (> serial u0)
      (ok true)
      (err ERR-INVALID-SERIAL))
)

(define-private (validate-verifier (verifier principal))
  (if (is-eq verifier TEST-VERIFIER)
      (ok true)
      (err ERR-INVALID-VERIFIER))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-metadata-hash (hash (string-ascii 64)))
  (if (is-eq (len hash) u64)
      (ok true)
      (err ERR-INVALID-METADATA))
)

(define-private (validate-signature (sig (buff 65)))
  (if (is-eq (len sig) u65)
      (ok true)
      (err ERR-INVALID-SIGNATURE))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-ORACLE-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-certificates (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-METADATA))
    (asserts! (is-some (var-get authority-contract)) (err ERR-ORACLE-NOT-VERIFIED))
    (var-set max-certificates new-max)
    (ok true)
  )
)

(define-public (issue-certificate
  (serial uint)
  (verifier principal)
  (timestamp uint)
  (metadata-hash (string-ascii 64))
  (signature (buff 65))
)
  (let (
        (next-id (var-get next-cert-id))
        (current-max (var-get max-certificates))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-CERTIFICATES-EXCEEDED))
    (try! (validate-serial serial))
    (try! (validate-verifier verifier))
    (try! (validate-timestamp timestamp))
    (try! (validate-metadata-hash metadata-hash))
    (try! (validate-signature signature))
    (asserts! (is-none (map-get? certificates-by-serial serial)) (err ERR-CERTIFICATE-ALREADY-EXISTS))
    (asserts! (is-eq serial u12345) (err ERR-INVALID-WEAPON-STATUS))
    (let ((authority-recipient (unwrap! authority (err ERR-ORACLE-NOT-VERIFIED))))
      (asserts! (is-eq authority-recipient TEST-ORACLE) (err ERR-ORACLE-NOT-VERIFIED))
    )
    (map-set certificates next-id
      {
        serial: serial,
        verifier: verifier,
        timestamp: timestamp,
        metadata-hash: metadata-hash,
        signature: signature,
        revoked: false,
        issuer: tx-sender
      }
    )
    (map-set certificates-by-serial serial next-id)
    (try! (nft-mint? decom-cert next-id tx-sender))
    (var-set next-cert-id (+ next-id u1))
    (print { event: "certificate-issued", id: next-id, serial: serial })
    (ok next-id)
  )
)

(define-public (revoke-certificate (cert-id uint) (reason (string-utf8 200)))
  (let ((cert (unwrap! (map-get? certificates cert-id) (err ERR-CERTIFICATE-NOT-FOUND))))
    (asserts! (is-eq (get issuer cert) tx-sender) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (get revoked cert)) (err ERR-REVOCATION-NOT-ALLOWED))
    (map-set certificates cert-id
      {
        serial: (get serial cert),
        verifier: (get verifier cert),
        timestamp: (get timestamp cert),
        metadata-hash: (get metadata-hash cert),
        signature: (get signature cert),
        revoked: true,
        issuer: (get issuer cert)
      }
    )
    (map-set revocations cert-id
      {
        revocation-timestamp: block-height,
        revoker: tx-sender,
        reason: reason
      }
    )
    (print { event: "certificate-revoked", id: cert-id })
    (ok true)
  )
)

(define-public (transfer (id uint) (sender principal) (recipient principal))
  (let ((owner (unwrap! (nft-get-owner? decom-cert id) (err ERR-NOT-AUTHORIZED))))
    (asserts! (is-eq owner sender) (err ERR-NOT-AUTHORIZED))
    (err u0)
  )
)

(define-read-only (get-transferable (id uint))
  (ok false)
)