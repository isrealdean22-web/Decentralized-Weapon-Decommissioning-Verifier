(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-PROOF-HASH u101)
(define-constant ERR-INVALID-ORACLE u102)
(define-constant ERR-INVALID-WEAPON-ID u103)
(define-constant ERR-INVALID-STATUS u104)
(define-constant ERR-VERIFICATION-EXPIRED u105)
(define-constant ERR-ALREADY-VERIFIED u106)
(define-constant ERR-NO-PENDING-PROOF u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-ORACLE-NOT-SET u109)
(define-constant ERR-INVALID-EXPIRY u110)
(define-constant ERR-INVALID-VERIFIER u111)
(define-constant ERR-MAX-VERIFICATIONS-EXCEEDED u112)
(define-constant ERR-INVALID-SENSOR-DATA u113)
(define-constant ERR-INVALID-VIDEO-HASH u114)
(define-constant ERR-INVALID-LOCATION u115)
(define-constant ERR-INVALID-SIGNATURE u116)
(define-constant ERR-VERIFICATION-NOT-FOUND u117)
(define-constant ERR-INVALID-CALLBACK u118)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u119)
(define-constant ERR-INVALID-METADATA u120)

(define-data-var next-verification-id uint u0)
(define-data-var max-verifications uint u10000)
(define-data-var oracle-principal (optional principal) none)
(define-data-var authority-contract (optional principal) none)
(define-data-var verification-fee uint u500)
(define-data-var expiry-duration uint u144)

(define-map pending-verifications
  uint
  {
    weapon-id: uint,
    proof-hash: (buff 32),
    submitter: principal,
    timestamp: uint,
    expiry: uint,
    status: uint,
    verifier: principal,
    sensor-data: (buff 64),
    video-hash: (buff 32),
    location: (string-utf8 100),
    metadata: (string-utf8 256)
  }
)

(define-map verified-destructions
  uint
  {
    verification-id: uint,
    timestamp: uint,
    oracle-signature: (buff 65),
    status: bool
  }
)

(define-map verifications-by-weapon
  uint
  uint
)

(define-read-only (get-pending-verification (id uint))
  (map-get? pending-verifications id)
)

(define-read-only (get-verified-destruction (id uint))
  (map-get? verified-destructions id)
)

(define-read-only (get-verification-by-weapon (weapon-id uint))
  (map-get? verifications-by-weapon weapon-id)
)

(define-read-only (is-verification-pending (id uint))
  (match (map-get? pending-verifications id)
    v (is-eq (get status v) u0)
    false
  )
)

(define-private (validate-proof-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
    (ok true)
    (err ERR-INVALID-PROOF-HASH)
  )
)

(define-private (validate-weapon-id (id uint))
  (if (> id u0)
    (ok true)
    (err ERR-INVALID-WEAPON-ID)
  )
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
    (ok true)
    (err ERR-INVALID-TIMESTAMP)
  )
)

(define-private (validate-expiry (exp uint))
  (if (> exp block-height)
    (ok true)
    (err ERR-INVALID-EXPIRY)
  )
)

(define-private (validate-verifier (ver principal))
  (if (not (is-eq ver tx-sender))
    (ok true)
    (err ERR-INVALID-VERIFIER)
  )
)

(define-private (validate-sensor-data (data (buff 64)))
  (if (<= (len data) u64)
    (ok true)
    (err ERR-INVALID-SENSOR-DATA)
  )
)

(define-private (validate-video-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
    (ok true)
    (err ERR-INVALID-VIDEO-HASH)
  )
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (<= (len loc) u100)
    (ok true)
    (err ERR-INVALID-LOCATION)
  )
)

(define-private (validate-metadata (meta (string-utf8 256)))
  (if (<= (len meta) u256)
    (ok true)
    (err ERR-INVALID-METADATA)
  )
)

(define-private (validate-signature (sig (buff 65)))
  (if (is-eq (len sig) u65)
    (ok true)
    (err ERR-INVALID-SIGNATURE)
  )
)

(define-private (validate-oracle (caller principal))
  (match (var-get oracle-principal)
    o (if (is-eq caller o)
      (ok true)
      (err ERR-INVALID-ORACLE)
    )
    (err ERR-ORACLE-NOT-SET)
  )
)

(define-public (set-oracle-principal (oracle principal))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (var-set oracle-principal (some oracle))
    (ok true)
  )
)

(define-public (set-authority-contract (contract principal))
  (begin
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract))
    (ok true)
  )
)

(define-public (set-verification-fee (new-fee uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (var-set verification-fee new-fee)
    (ok true)
  )
)

(define-public (set-expiry-duration (new-duration uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (asserts! (> new-duration u0) (err ERR-INVALID-EXPIRY))
    (var-set expiry-duration new-duration)
    (ok true)
  )
)

(define-public (set-max-verifications (new-max uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! (var-get authority-contract) (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (asserts! (> new-max u0) (err ERR-MAX-VERIFICATIONS-EXCEEDED))
    (var-set max-verifications new-max)
    (ok true)
  )
)

(define-public (submit-proof
  (weapon-id uint)
  (proof-hash (buff 32))
  (sensor-data (buff 64))
  (video-hash (buff 32))
  (location (string-utf8 100))
  (metadata (string-utf8 256))
  )
  (let (
    (next-id (var-get next-verification-id))
    (current-max (var-get max-verifications))
    (auth (var-get authority-contract))
    (exp (+ block-height (var-get expiry-duration)))
  )
    (asserts! (< next-id current-max) (err ERR-MAX-VERIFICATIONS-EXCEEDED))
    (try! (validate-weapon-id weapon-id))
    (try! (validate-proof-hash proof-hash))
    (try! (validate-sensor-data sensor-data))
    (try! (validate-video-hash video-hash))
    (try! (validate-location location))
    (try! (validate-metadata metadata))
    (asserts! (is-none (map-get? verifications-by-weapon weapon-id)) (err ERR-ALREADY-VERIFIED))
    (let ((authority-recipient (unwrap! auth (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get verification-fee) tx-sender authority-recipient))
    )
    (map-set pending-verifications next-id
      {
        weapon-id: weapon-id,
        proof-hash: proof-hash,
        submitter: tx-sender,
        timestamp: block-height,
        expiry: exp,
        status: u0,
        verifier: tx-sender,
        sensor-data: sensor-data,
        video-hash: video-hash,
        location: location,
        metadata: metadata
      }
    )
    (map-set verifications-by-weapon weapon-id next-id)
    (var-set next-verification-id (+ next-id u1))
    (print { event: "proof-submitted", id: next-id, weapon-id: weapon-id })
    (ok next-id)
  )
)

(define-public (oracle-callback
  (verification-id uint)
  (signature (buff 65))
  (success bool)
  )
  (let ((pending (map-get? pending-verifications verification-id)))
    (match pending
      p
      (begin
        (try! (validate-oracle tx-sender))
        (asserts! (is-eq (get status p) u0) (err ERR-INVALID-STATUS))
        (try! (validate-expiry (get expiry p)))
        (try! (validate-signature signature))
        (map-set verified-destructions verification-id
          {
            verification-id: verification-id,
            timestamp: block-height,
            oracle-signature: signature,
            status: success
          }
        )
        (map-set pending-verifications verification-id
          (merge p { status: (if success u1 u2) })
        )
        (print { event: "oracle-callback", id: verification-id, success: success })
        (ok success)
      )
      (err ERR-VERIFICATION-NOT-FOUND)
    )
  )
)

(define-public (verify-destruction (verification-id uint))
  (let ((verified (map-get? verified-destructions verification-id)))
    (match verified
      v
      (begin
        (asserts! (get status v) (err ERR-INVALID-STATUS))
        (ok (get status v))
      )
      (err ERR-VERIFICATION-NOT-FOUND)
    )
  )
)

(define-public (cancel-pending (verification-id uint))
  (let ((pending (map-get? pending-verifications verification-id)))
    (match pending
      p
      (begin
        (asserts! (is-eq (get submitter p) tx-sender) (err ERR-NOT-AUTHORIZED))
        (asserts! (is-eq (get status p) u0) (err ERR-INVALID-STATUS))
        (map-delete pending-verifications verification-id)
        (map-delete verifications-by-weapon (get weapon-id p))
        (print { event: "pending-cancelled", id: verification-id })
        (ok true)
      )
      (err ERR-VERIFICATION-NOT-FOUND)
    )
  )
)

(define-public (get-verification-count)
  (ok (var-get next-verification-id))
)

(define-public (check-verification-existence (weapon-id uint))
  (ok (is-some (map-get? verifications-by-weapon weapon-id)))
)