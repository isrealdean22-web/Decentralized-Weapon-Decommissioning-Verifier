import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_PROOF_HASH = 101;
const ERR_INVALID_ORACLE = 102;
const ERR_INVALID_WEAPON_ID = 103;
const ERR_INVALID_STATUS = 104;
const ERR_VERIFICATION_EXPIRED = 105;
const ERR_ALREADY_VERIFIED = 106;
const ERR_ORACLE_NOT_SET = 109;
const ERR_INVALID_EXPIRY = 110;
const ERR_MAX_VERIFICATIONS_EXCEEDED = 112;
const ERR_INVALID_SENSOR_DATA = 113;
const ERR_INVALID_VIDEO_HASH = 114;
const ERR_INVALID_LOCATION = 115;
const ERR_INVALID_SIGNATURE = 116;
const ERR_VERIFICATION_NOT_FOUND = 117;
const ERR_AUTHORITY_NOT_VERIFIED = 119;
const ERR_INVALID_METADATA = 120;

interface PendingVerification {
  weaponId: number;
  proofHash: Buffer;
  submitter: string;
  timestamp: number;
  expiry: number;
  status: number;
  verifier: string;
  sensorData: Buffer;
  videoHash: Buffer;
  location: string;
  metadata: string;
}

interface VerifiedDestruction {
  verificationId: number;
  timestamp: number;
  oracleSignature: Buffer;
  status: boolean;
}

type Ok<T> = { ok: true; value: T };
type Err = { ok: false; value: number };
type Result<T> = Ok<T> | Err;

class DestructionVerifierMock {
  state: {
    nextVerificationId: number;
    maxVerifications: number;
    oraclePrincipal: string | null;
    authorityContract: string | null;
    verificationFee: number;
    expiryDuration: number;
    pendingVerifications: Map<number, PendingVerification>;
    verifiedDestructions: Map<number, VerifiedDestruction>;
    verificationsByWeapon: Map<number, number>;
  } = {
    nextVerificationId: 0,
    maxVerifications: 10000,
    oraclePrincipal: null,
    authorityContract: null,
    verificationFee: 500,
    expiryDuration: 144,
    pendingVerifications: new Map(),
    verifiedDestructions: new Map(),
    verificationsByWeapon: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextVerificationId: 0,
      maxVerifications: 10000,
      oraclePrincipal: null,
      authorityContract: null,
      verificationFee: 500,
      expiryDuration: 144,
      pendingVerifications: new Map(),
      verifiedDestructions: new Map(),
      verificationsByWeapon: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
  }

  setOraclePrincipal(oracle: string): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.oraclePrincipal = oracle;
    return { ok: true, value: true };
  }

  setAuthorityContract(contract: string): Result<boolean> {
    if (this.state.authorityContract !== null) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.state.authorityContract = contract;
    return { ok: true, value: true };
  }

  setVerificationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.verificationFee = newFee;
    return { ok: true, value: true };
  }

  setExpiryDuration(newDuration: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newDuration <= 0) return { ok: false, value: ERR_INVALID_EXPIRY };
    this.state.expiryDuration = newDuration;
    return { ok: true, value: true };
  }

  setMaxVerifications(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (this.caller !== this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newMax <= 0) return { ok: false, value: ERR_MAX_VERIFICATIONS_EXCEEDED };
    this.state.maxVerifications = newMax;
    return { ok: true, value: true };
  }

  submitProof(
    weaponId: number,
    proofHash: Buffer,
    sensorData: Buffer,
    videoHash: Buffer,
    location: string,
    metadata: string
  ): Result<number> {
    if (this.state.nextVerificationId >= this.state.maxVerifications) return { ok: false, value: ERR_MAX_VERIFICATIONS_EXCEEDED };
    if (weaponId <= 0) return { ok: false, value: ERR_INVALID_WEAPON_ID };
    if (proofHash.length !== 32) return { ok: false, value: ERR_INVALID_PROOF_HASH };
    if (sensorData.length > 64) return { ok: false, value: ERR_INVALID_SENSOR_DATA };
    if (videoHash.length !== 32) return { ok: false, value: ERR_INVALID_VIDEO_HASH };
    if (location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (metadata.length > 256) return { ok: false, value: ERR_INVALID_METADATA };
    if (this.state.verificationsByWeapon.has(weaponId)) return { ok: false, value: ERR_ALREADY_VERIFIED };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.verificationFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextVerificationId;
    const expiry = this.blockHeight + this.state.expiryDuration;
    const pending: PendingVerification = {
      weaponId,
      proofHash,
      submitter: this.caller,
      timestamp: this.blockHeight,
      expiry,
      status: 0,
      verifier: this.caller,
      sensorData,
      videoHash,
      location,
      metadata,
    };
    this.state.pendingVerifications.set(id, pending);
    this.state.verificationsByWeapon.set(weaponId, id);
    this.state.nextVerificationId++;
    return { ok: true, value: id };
  }

  oracleCallback(verificationId: number, signature: Buffer, success: boolean): Result<boolean> {
    const pending = this.state.pendingVerifications.get(verificationId);
    if (!pending) return { ok: false, value: ERR_VERIFICATION_NOT_FOUND };
    if (!this.state.oraclePrincipal) return { ok: false, value: ERR_ORACLE_NOT_SET };
    if (this.caller !== this.state.oraclePrincipal) return { ok: false, value: ERR_INVALID_ORACLE };
    if (pending.status !== 0) return { ok: false, value: ERR_INVALID_STATUS };
    if (this.blockHeight >= pending.expiry) return { ok: false, value: ERR_VERIFICATION_EXPIRED };
    if (signature.length !== 65) return { ok: false, value: ERR_INVALID_SIGNATURE };

    const verified: VerifiedDestruction = {
      verificationId,
      timestamp: this.blockHeight,
      oracleSignature: signature,
      status: success,
    };
    this.state.verifiedDestructions.set(verificationId, verified);
    this.state.pendingVerifications.set(verificationId, { ...pending, status: success ? 1 : 2 });
    return { ok: true, value: success };
  }

  verifyDestruction(verificationId: number): Result<boolean> {
    const verified = this.state.verifiedDestructions.get(verificationId);
    if (!verified) return { ok: false, value: ERR_VERIFICATION_NOT_FOUND };
    if (!verified.status) return { ok: false, value: ERR_INVALID_STATUS };
    return { ok: true, value: verified.status };
  }

  cancelPending(verificationId: number): Result<boolean> {
    const pending = this.state.pendingVerifications.get(verificationId);
    if (!pending) return { ok: false, value: ERR_VERIFICATION_NOT_FOUND };
    if (pending.submitter !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (pending.status !== 0) return { ok: false, value: ERR_INVALID_STATUS };
    this.state.pendingVerifications.delete(verificationId);
    this.state.verificationsByWeapon.delete(pending.weaponId);
    return { ok: true, value: true };
  }

  getVerificationCount(): Result<number> {
    return { ok: true, value: this.state.nextVerificationId };
  }

  checkVerificationExistence(weaponId: number): Result<boolean> {
    return { ok: true, value: this.state.verificationsByWeapon.has(weaponId) };
  }

  getPendingVerification(id: number): PendingVerification | null {
    return this.state.pendingVerifications.get(id) || null;
  }

  getVerifiedDestruction(id: number): VerifiedDestruction | null {
    return this.state.verifiedDestructions.get(id) || null;
  }
}

describe("DestructionVerifier", () => {
  let contract: DestructionVerifierMock;

  beforeEach(() => {
    contract = new DestructionVerifierMock();
    contract.reset();
  });

  it("submits proof successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    const result = contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const pending = contract.getPendingVerification(0);
    expect(pending?.weaponId).toBe(1);
    expect(pending?.submitter).toBe("ST1TEST");
    expect(pending?.status).toBe(0);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission without authority", () => {
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    const result = contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid weapon id", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    const result = contract.submitProof(0, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_WEAPON_ID);
  });

  it("handles oracle callback successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.setOraclePrincipal("ST3ORACLE");
    contract.caller = "ST1TEST";
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.caller = "ST3ORACLE";
    const signature = Buffer.alloc(65);
    const result = contract.oracleCallback(0, signature, true);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const verified = contract.getVerifiedDestruction(0);
    expect(verified?.status).toBe(true);
    const pending = contract.getPendingVerification(0);
    expect(pending?.status).toBe(1);
  });

  it("rejects oracle callback without oracle set", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    const signature = Buffer.alloc(65);
    const result = contract.oracleCallback(0, signature, true);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ORACLE_NOT_SET);
  });

  it("rejects callback from invalid oracle", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.setOraclePrincipal("ST3ORACLE");
    contract.caller = "ST1TEST";
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.caller = "ST4WRONG";
    const signature = Buffer.alloc(65);
    const result = contract.oracleCallback(0, signature, true);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ORACLE);
  });

  it("rejects callback on expired verification", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.setOraclePrincipal("ST3ORACLE");
    contract.caller = "ST1TEST";
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.blockHeight += 145;
    contract.caller = "ST3ORACLE";
    const signature = Buffer.alloc(65);
    const result = contract.oracleCallback(0, signature, true);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_VERIFICATION_EXPIRED);
  });

  it("verifies destruction successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.setOraclePrincipal("ST3ORACLE");
    contract.caller = "ST1TEST";
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.caller = "ST3ORACLE";
    const signature = Buffer.alloc(65);
    contract.oracleCallback(0, signature, true);
    const result = contract.verifyDestruction(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("rejects verification on failed status", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.setOraclePrincipal("ST3ORACLE");
    contract.caller = "ST1TEST";
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.caller = "ST3ORACLE";
    const signature = Buffer.alloc(65);
    contract.oracleCallback(0, signature, false);
    const result = contract.verifyDestruction(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STATUS);
  });

  it("cancels pending successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    const result = contract.cancelPending(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getPendingVerification(0)).toBeNull();
    expect(contract.state.verificationsByWeapon.has(1)).toBe(false);
  });

  it("rejects cancel by non-submitter", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.caller = "ST4FAKE";
    const result = contract.cancelPending(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets verification fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setVerificationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.verificationFee).toBe(1000);
  });

  it("rejects fee set without authority", () => {
    const result = contract.setVerificationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("returns correct verification count", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    contract.submitProof(2, proofHash, sensorData, videoHash, "LocationZ", "MetadataW");
    const result = contract.getVerificationCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks verification existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    const result = contract.checkVerificationExistence(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkVerificationExistence(99);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses parameters with Clarity types", () => {
    const loc = stringUtf8CV("LocationX");
    const wid = uintCV(1);
    expect(loc.value).toBe("LocationX");
    expect(wid.value).toEqual(BigInt(1));
  });

  it("rejects submission with max exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxVerifications = 1;
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    const result = contract.submitProof(2, proofHash, sensorData, videoHash, "LocationZ", "MetadataW");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_VERIFICATIONS_EXCEEDED);
  });

  it("rejects duplicate weapon submission", () => {
    contract.setAuthorityContract("ST2TEST");
    const proofHash = Buffer.alloc(32);
    const sensorData = Buffer.alloc(64);
    const videoHash = Buffer.alloc(32);
    contract.submitProof(1, proofHash, sensorData, videoHash, "LocationX", "MetadataY");
    const result = contract.submitProof(1, proofHash, sensorData, videoHash, "LocationZ", "MetadataW");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_VERIFIED);
  });

  it("sets expiry duration successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setExpiryDuration(288);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.expiryDuration).toBe(288);
  });

  it("rejects invalid expiry duration", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.setExpiryDuration(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EXPIRY);
  });
});