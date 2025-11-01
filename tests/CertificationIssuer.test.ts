// tests/certification-issuer.test.ts

import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV, principalCV, bufferCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_SERIAL = 101;
const ERR_INVALID_VERIFIER = 102;
const ERR_INVALID_TIMESTAMP = 103;
const ERR_CERTIFICATE_ALREADY_EXISTS = 104;
const ERR_CERTIFICATE_NOT_FOUND = 105;
const ERR_INVALID_METADATA = 106;
const ERR_REVOCATION_NOT_ALLOWED = 107;
const ERR_INVALID_SIGNATURE = 108;
const ERR_MAX_CERTIFICATES_EXCEEDED = 109;
const ERR_INVALID_WEAPON_STATUS = 110;
const ERR_ORACLE_NOT_VERIFIED = 111;

interface Certificate {
  serial: number;
  verifier: string;
  timestamp: number;
  metadataHash: string;
  signature: Buffer;
  revoked: boolean;
  issuer: string;
}

interface Revocation {
  revocationTimestamp: number;
  revoker: string;
  reason: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class CertificationIssuerMock {
  state: {
    nextCertId: number;
    maxCertificates: number;
    authorityContract: string | null;
    certificates: Map<number, Certificate>;
    certificatesBySerial: Map<number, number>;
    revocations: Map<number, Revocation>;
  } = {
    nextCertId: 0,
    maxCertificates: 5000,
    authorityContract: null,
    certificates: new Map(),
    certificatesBySerial: new Map(),
    revocations: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  verifiers: Set<string> = new Set(["ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM"]);

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextCertId: 0,
      maxCertificates: 5000,
      authorityContract: null,
      certificates: new Map(),
      certificatesBySerial: new Map(),
      revocations: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.verifiers = new Set(["ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM"]);
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxCertificates(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.maxCertificates = newMax;
    return { ok: true, value: true };
  }

  issueCertificate(
    serial: number,
    verifier: string,
    timestamp: number,
    metadataHash: string,
    signature: Buffer
  ): Result<number> {
    if (this.state.nextCertId >= this.state.maxCertificates) return { ok: false, value: ERR_MAX_CERTIFICATES_EXCEEDED };
    if (serial <= 0) return { ok: false, value: ERR_INVALID_SERIAL };
    if (!this.verifiers.has(verifier)) return { ok: false, value: ERR_INVALID_VERIFIER };
    if (timestamp < this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (metadataHash.length !== 64) return { ok: false, value: ERR_INVALID_METADATA };
    if (signature.length !== 65) return { ok: false, value: ERR_INVALID_SIGNATURE };
    if (this.state.certificatesBySerial.has(serial)) return { ok: false, value: ERR_CERTIFICATE_ALREADY_EXISTS };
    if (serial !== 12345) return { ok: false, value: ERR_INVALID_WEAPON_STATUS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_ORACLE_NOT_VERIFIED };

    const id = this.state.nextCertId;
    const cert: Certificate = {
      serial,
      verifier,
      timestamp,
      metadataHash,
      signature,
      revoked: false,
      issuer: this.caller,
    };
    this.state.certificates.set(id, cert);
    this.state.certificatesBySerial.set(serial, id);
    this.state.nextCertId++;
    return { ok: true, value: id };
  }

  getCert(id: number): Certificate | null {
    return this.state.certificates.get(id) || null;
  }

  revokeCertificate(certId: number, reason: string): Result<boolean> {
    const cert = this.state.certificates.get(certId);
    if (!cert) return { ok: false, value: false };
    if (cert.issuer !== this.caller) return { ok: false, value: false };
    if (cert.revoked) return { ok: false, value: ERR_REVOCATION_NOT_ALLOWED };

    this.state.certificates.set(certId, { ...cert, revoked: true });
    this.state.revocations.set(certId, {
      revocationTimestamp: this.blockHeight,
      revoker: this.caller,
      reason,
    });
    return { ok: true, value: true };
  }

  getRevocation(id: number): Revocation | null {
    return this.state.revocations.get(id) || null;
  }

  isCertificateIssued(serial: number): boolean {
    return this.state.certificatesBySerial.has(serial);
  }

  getLastTokenId(): Result<number> {
    return { ok: true, value: this.state.nextCertId };
  }

  getOwner(id: number): string | null {
    return this.caller;
  }
}

describe("CertificationIssuer", () => {
  let contract: CertificationIssuerMock;

  beforeEach(() => {
    contract = new CertificationIssuerMock();
    contract.reset();
  });

  it("issues a certificate successfully", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.blockHeight = 100;
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const cert = contract.getCert(0);
    expect(cert?.serial).toBe(12345);
    expect(cert?.verifier).toBe("ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM");
    expect(cert?.timestamp).toBe(100);
    expect(cert?.metadataHash).toBe("a".repeat(64));
    expect(cert?.revoked).toBe(false);
    expect(cert?.issuer).toBe("ST1TEST");
    expect(contract.isCertificateIssued(12345)).toBe(true);
  });

  it("rejects invalid verifier", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.issueCertificate(
      12345,
      "ST3FAKE",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VERIFIER);
  });

  it("rejects invalid timestamp", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.blockHeight = 101;
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TIMESTAMP);
  });

  it("rejects invalid metadata hash length", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "short",
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_METADATA);
  });

  it("rejects invalid signature length", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(64)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SIGNATURE);
  });

  it("rejects non-destroyed weapon", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.issueCertificate(
      99999,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_WEAPON_STATUS);
  });

  it("rejects issuance without authority contract", () => {
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ORACLE_NOT_VERIFIED);
  });

  it("revokes a certificate successfully", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    const result = contract.revokeCertificate(0, "Fraud detected");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);

    const cert = contract.getCert(0);
    expect(cert?.revoked).toBe(true);

    const rev = contract.getRevocation(0);
    expect(rev?.revocationTimestamp).toBe(0);
    expect(rev?.revoker).toBe("ST1TEST");
    expect(rev?.reason).toBe("Fraud detected");
  });

  it("rejects revocation for non-existent certificate", () => {
    const result = contract.revokeCertificate(99, "Test");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects revocation by non-issuer", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    contract.caller = "ST3FAKE";
    const result = contract.revokeCertificate(0, "Test");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects double revocation", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    contract.revokeCertificate(0, "First");
    const result = contract.revokeCertificate(0, "Second");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_REVOCATION_NOT_ALLOWED);
  });

  it("checks certificate issuance correctly", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(contract.isCertificateIssued(12345)).toBe(true);
    expect(contract.isCertificateIssued(99999)).toBe(false);
  });

  it("sets max certificates successfully", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.setMaxCertificates(10000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxCertificates).toBe(10000);
  });

  it("rejects max certificates change without authority", () => {
    const result = contract.setMaxCertificates(10000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects max certificates exceeded", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    contract.state.maxCertificates = 1;
    contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    const result = contract.issueCertificate(
      12345,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      101,
      "b".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_CERTIFICATES_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
  });

  it("rejects zero serial", () => {
    contract.setAuthorityContract("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG");
    const result = contract.issueCertificate(
      0,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      100,
      "a".repeat(64),
      Buffer.alloc(65)
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SERIAL);
  });
});