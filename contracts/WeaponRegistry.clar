(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-SERIAL u101)
(define-constant ERR-INVALID-WEAPON-TYPE u102)
(define-constant ERR-INVALID-ORIGIN u103)
(define-constant ERR-INVALID-STATUS u104)
(define-constant ERR-WEAPON-ALREADY-EXISTS u105)
(define-constant ERR-WEAPON-NOT-FOUND u106)
(define-constant ERR-INVALID-TIMESTAMP u107)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u108)
(define-constant ERR-INVALID-MAX-SERIALS u109)
(define-constant ERR-INVALID-REGISTRATION-FEE u110)
(define-constant ERR-SERIAL-UPDATE-NOT-ALLOWED u111)
(define-constant ERR-INVALID-UPDATE-PARAM u112)
(define-constant ERR-MAX-SERIALS-EXCEEDED u113)
(define-constant ERR-INVALID-ORIGIN-COUNTRY u114)
(define-constant ERR-INVALID-CALIBER u115)
(define-constant ERR-INVALID-MANUFACTURER u116)

(define-data-var next-serial-id uint u0)
(define-data-var max-weapons uint u10000)
(define-data-var registration-fee uint u500)
(define-data-var authority-contract (optional principal) none)

(define-map weapons
  uint
  {
    serial: uint,
    owner: principal,
    status: uint,
    weapon-type: (string-utf8 50),
    origin: (string-utf8 100),
    timestamp: uint,
    metadata: {
      caliber: (string-utf8 20),
      manufacturer: (string-utf8 50),
      country: (string-utf8 50)
    }
  }
)

(define-map weapons-by-serial
  uint
  uint
)

(define-map ownership-transfers
  uint
  {
    from-owner: principal,
    to-owner: principal,
    transfer-timestamp: uint,
    transferrer: principal
  }
)

(define-read-only (get-weapon (id uint))
  (map-get? weapons id)
)

(define-read-only (get-ownership-transfers (id uint))
  (map-get? ownership-transfers id)
)

(define-read-only (is-weapon-registered (serial uint))
  (is-some (map-get? weapons-by-serial serial))
)

(define-private (validate-serial (serial uint))
  (if (> serial u0)
      (ok true)
      (err ERR-INVALID-SERIAL))
)

(define-private (validate-weapon-type (wtype (string-utf8 50)))
  (if (or
        (is-eq wtype "rifle")
        (is-eq wtype "pistol")
        (is-eq wtype "shotgun")
        (is-eq wtype "machine-gun"))
      (ok true)
      (err ERR-INVALID-WEAPON-TYPE))
)

(define-private (validate-origin (origin (string-utf8 100)))
  (if (and (> (len origin) u0) (<= (len origin) u100))
      (ok true)
      (err ERR-INVALID-ORIGIN))
)

(define-private (validate-status (status uint))
  (if (or (is-eq status u0) (is-eq status u1) (is-eq status u2))
      (ok true)
      (err ERR-INVALID-STATUS))
)

(define-private (validate-caliber (cal (string-utf8 20)))
  (if (and (> (len cal) u0) (<= (len cal) u20))
      (ok true)
      (err ERR-INVALID-CALIBER))
)

(define-private (validate-manufacturer (man (string-utf8 50)))
  (if (and (> (len man) u0) (<= (len man) u50))
      (ok true)
      (err ERR-INVALID-MANUFACTURER))
)

(define-private (validate-country (country (string-utf8 50)))
  (if (and (> (len country) u0) (<= (len country) u50))
      (ok true)
      (err ERR-INVALID-ORIGIN-COUNTRY))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract))
              (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-weapons (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-MAX-SERIALS))
    (asserts! (is-some (var-get authority-contract))
              (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-weapons new-max)
    (ok true)
  )
)

(define-public (set-registration-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-REGISTRATION-FEE))
    (asserts! (is-some (var-get authority-contract))
              (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set registration-fee new-fee)
    (ok true)
  )
)

(define-public (register-weapon
  (serial uint)
  (weapon-type (string-utf8 50))
  (origin (string-utf8 100))
  (caliber (string-utf8 20))
  (manufacturer (string-utf8 50))
  (country (string-utf8 50))
)
  (let (
        (next-id (var-get next-serial-id))
        (current-max (var-get max-weapons))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-SERIALS-EXCEEDED))
    (try! (validate-serial serial))
    (try! (validate-weapon-type weapon-type))
    (try! (validate-origin origin))
    (try! (validate-caliber caliber))
    (try! (validate-manufacturer manufacturer))
    (try! (validate-country country))
    (asserts! (is-none (map-get? weapons-by-serial serial))
              (err ERR-WEAPON-ALREADY-EXISTS))
    (let ((authority-recipient
            (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get registration-fee) tx-sender
                           authority-recipient))
    )
    (map-set weapons next-id
      {
        serial: serial,
        owner: tx-sender,
        status: u0,
        weapon-type: weapon-type,
        origin: origin,
        timestamp: block-height,
        metadata: {
          caliber: caliber,
          manufacturer: manufacturer,
          country: country
        }
      }
    )
    (map-set weapons-by-serial serial next-id)
    (var-set next-serial-id (+ next-id u1))
    (print { event: "weapon-registered", id: next-id })
    (ok next-id)
  )
)

(define-public (transfer-ownership (weapon-id uint) (new-owner principal))
  (let ((weapon (map-get? weapons weapon-id)))
    (match weapon
      w
        (begin
          (asserts! (is-eq (get owner w) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (not (is-eq (get owner w) new-owner)) (err ERR-SERIAL-UPDATE-NOT-ALLOWED))
          (map-set weapons weapon-id
            {
              serial: (get serial w),
              owner: new-owner,
              status: (get status w),
              weapon-type: (get weapon-type w),
              origin: (get origin w),
              timestamp: block-height,
              metadata: (get metadata w)
            }
          )
          (map-set ownership-transfers weapon-id
            {
              from-owner: tx-sender,
              to-owner: new-owner,
              transfer-timestamp: block-height,
              transferrer: tx-sender
            }
          )
          (print { event: "ownership-transferred", id: weapon-id })
          (ok true)
        )
      (err ERR-WEAPON-NOT-FOUND)
    )
  )
)

(define-public (update-status (weapon-id uint) (new-status uint))
  (let ((weapon (map-get? weapons weapon-id)))
    (match weapon
      w
        (begin
          (asserts! (is-eq (get owner w) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-status new-status))
          (asserts! (not (is-eq (get status w) new-status)) (err ERR-SERIAL-UPDATE-NOT-ALLOWED))
          (map-set weapons weapon-id
            {
              serial: (get serial w),
              owner: (get owner w),
              status: new-status,
              weapon-type: (get weapon-type w),
              origin: (get origin w),
              timestamp: block-height,
              metadata: (get metadata w)
            }
          )
          (print { event: "status-updated", id: weapon-id, status: new-status })
          (ok true)
        )
      (err ERR-WEAPON-NOT-FOUND)
    )
  )
)

(define-public (get-weapon-count)
  (ok (var-get next-serial-id))
)

(define-public (check-weapon-existence (serial uint))
  (ok (is-weapon-registered serial))
)