import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_SERIAL = 101;
const ERR_INVALID_WEAPON_TYPE = 102;
const ERR_INVALID_ORIGIN = 103;
const ERR_INVALID_STATUS = 104;
const ERR_WEAPON_ALREADY_EXISTS = 105;
const ERR_WEAPON_NOT_FOUND = 106;
const ERR_INVALID_ORIGIN_COUNTRY = 114;
const ERR_INVALID_CALIBER = 115;
const ERR_INVALID_MANUFACTURER = 116;
const ERR_MAX_SERIALS_EXCEEDED = 113;
const ERR_INVALID_UPDATE_PARAM = 112;
const ERR_AUTHORITY_NOT_VERIFIED = 108;

interface WeaponMetadata {
  caliber: string;
  manufacturer: string;
  country: string;
}

interface Weapon {
  serial: number;
  owner: string;
  status: number;
  weaponType: string;
  origin: string;
  timestamp: number;
  metadata: WeaponMetadata;
}

interface OwnershipTransfer {
  fromOwner: string;
  toOwner: string;
  transferTimestamp: number;
  transferrer: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class WeaponRegistryMock {
  state: {
    nextSerialId: number;
    maxWeapons: number;
    registrationFee: number;
    authorityContract: string | null;
    weapons: Map<number, Weapon>;
    ownershipTransfers: Map<number, OwnershipTransfer>;
    weaponsBySerial: Map<number, number>;
  } = {
    nextSerialId: 0,
    maxWeapons: 10000,
    registrationFee: 500,
    authorityContract: null,
    weapons: new Map(),
    ownershipTransfers: new Map(),
    weaponsBySerial: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextSerialId: 0,
      maxWeapons: 10000,
      registrationFee: 500,
      authorityContract: null,
      weapons: new Map(),
      ownershipTransfers: new Map(),
      weaponsBySerial: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setRegistrationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.registrationFee = newFee;
    return { ok: true, value: true };
  }

  registerWeapon(
    serial: number,
    weaponType: string,
    origin: string,
    caliber: string,
    manufacturer: string,
    country: string
  ): Result<number> {
    if (this.state.nextSerialId >= this.state.maxWeapons) {
      return { ok: false, value: ERR_MAX_SERIALS_EXCEEDED };
    }
    if (serial <= 0) return { ok: false, value: ERR_INVALID_SERIAL };
    if (!["rifle", "pistol", "shotgun", "machine-gun"].includes(weaponType)) {
      return { ok: false, value: ERR_INVALID_WEAPON_TYPE };
    }
    if (!origin || origin.length > 100) {
      return { ok: false, value: ERR_INVALID_ORIGIN };
    }
    if (!caliber || caliber.length > 20) {
      return { ok: false, value: ERR_INVALID_CALIBER };
    }
    if (!manufacturer || manufacturer.length > 50) {
      return { ok: false, value: ERR_INVALID_MANUFACTURER };
    }
    if (!country || country.length > 50) {
      return { ok: false, value: ERR_INVALID_ORIGIN_COUNTRY };
    }
    if (!this.isVerifiedAuthority(this.caller).value) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (this.state.weaponsBySerial.has(serial)) {
      return { ok: false, value: ERR_WEAPON_ALREADY_EXISTS };
    }
    if (!this.state.authorityContract) {
      return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    }

    this.stxTransfers.push({
      amount: this.state.registrationFee,
      from: this.caller,
      to: this.state.authorityContract,
    });

    const id = this.state.nextSerialId;
    const weapon: Weapon = {
      serial,
      owner: this.caller,
      status: 0,
      weaponType,
      origin,
      timestamp: this.blockHeight,
      metadata: {
        caliber,
        manufacturer,
        country,
      },
    };
    this.state.weapons.set(id, weapon);
    this.state.weaponsBySerial.set(serial, id);
    this.state.nextSerialId++;
    return { ok: true, value: id };
  }

  getWeapon(id: number): Weapon | null {
    return this.state.weapons.get(id) || null;
  }

  transferOwnership(id: number, newOwner: string): Result<boolean> {
    const weapon = this.state.weapons.get(id);
    if (!weapon) return { ok: false, value: false };
    if (weapon.owner !== this.caller) {
      return { ok: false, value: false };
    }
    if (weapon.owner === newOwner) {
      return { ok: false, value: ERR_SERIAL_UPDATE_NOT_ALLOWED };
    }

    const updated: Weapon = {
      ...weapon,
      owner: newOwner,
      timestamp: this.blockHeight,
    };
    this.state.weapons.set(id, updated);
    this.state.ownershipTransfers.set(id, {
      fromOwner: this.caller,
      toOwner: newOwner,
      transferTimestamp: this.blockHeight,
      transferrer: this.caller,
    });
    return { ok: true, value: true };
  }

  updateStatus(id: number, newStatus: number): Result<boolean> {
    const weapon = this.state.weapons.get(id);
    if (!weapon) return { ok: false, value: false };
    if (weapon.owner !== this.caller) {
      return { ok: false, value: false };
    }
    if (![0, 1, 2].includes(newStatus)) {
      return { ok: false, value: ERR_INVALID_STATUS };
    }
    if (weapon.status === newStatus) {
      return { ok: false, value: ERR_SERIAL_UPDATE_NOT_ALLOWED };
    }

    const updated: Weapon = {
      ...weapon,
      status: newStatus,
      timestamp: this.blockHeight,
    };
    this.state.weapons.set(id, updated);
    return { ok: true, value: true };
  }

  getWeaponCount(): Result<number> {
    return { ok: true, value: this.state.nextSerialId };
  }

  checkWeaponExistence(serial: number): Result<boolean> {
    return { ok: true, value: this.state.weaponsBySerial.has(serial) };
  }
}

describe("WeaponRegistry", () => {
  let contract: WeaponRegistryMock;

  beforeEach(() => {
    contract = new WeaponRegistryMock();
    contract.reset();
  });

  it("registers a weapon successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerWeapon(
      12345,
      "rifle",
      "Military Depot A",
      "7.62mm",
      "ACME Arms",
      "USA"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const weapon = contract.getWeapon(0);
    expect(weapon?.serial).toBe(12345);
    expect(weapon?.owner).toBe("ST1TEST");
    expect(weapon?.status).toBe(0);
    expect(weapon?.weaponType).toBe("rifle");
    expect(weapon?.origin).toBe("Military Depot A");
    expect(weapon?.metadata.caliber).toBe("7.62mm");
    expect(weapon?.metadata.manufacturer).toBe("ACME Arms");
    expect(weapon?.metadata.country).toBe("USA");
    expect(contract.stxTransfers).toEqual([
      { amount: 500, from: "ST1TEST", to: "ST2TEST" },
    ]);
  });

  it("rejects duplicate serial numbers", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      12345,
      "pistol",
      "Armory B",
      "9mm",
      "Beta Guns",
      "Canada"
    );
    const result = contract.registerWeapon(
      12345,
      "shotgun",
      "Vault C",
      "12ga",
      "Gamma Shot",
      "Mexico"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_WEAPON_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const result = contract.registerWeapon(
      67890,
      "machine-gun",
      "Base D",
      "5.56mm",
      "Delta Corp",
      "UK"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("parses weapon type with Clarity", () => {
    const cv = stringUtf8CV("rifle");
    expect(cv.value).toBe("rifle");
  });

  it("rejects registration without authority contract", () => {
    const result = contract.registerWeapon(
      11111,
      "pistol",
      "Depot E",
      "45acp",
      "Epsilon Ltd",
      "France"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid weapon type", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerWeapon(
      22222,
      "invalid-type",
      "Site F",
      "10mm",
      "Zeta Inc",
      "Germany"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_WEAPON_TYPE);
  });

  it("transfers ownership successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      33333,
      "rifle",
      "Outpost G",
      "308win",
      "Eta Arms",
      "Australia"
    );
    const result = contract.transferOwnership(0, "ST3NEW");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const weapon = contract.getWeapon(0);
    expect(weapon?.owner).toBe("ST3NEW");
    const transfer = contract.state.ownershipTransfers.get(0);
    expect(transfer?.fromOwner).toBe("ST1TEST");
    expect(transfer?.toOwner).toBe("ST3NEW");
  });

  it("rejects transfer for non-existent weapon", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.transferOwnership(99, "ST3NEW");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects transfer by non-owner", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      44444,
      "pistol",
      "Station H",
      "40sw",
      "Theta Co",
      "Japan"
    );
    contract.caller = "ST4FAKE";
    const result = contract.transferOwnership(0, "ST3NEW");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("updates status successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      55555,
      "shotgun",
      "Facility I",
      "20ga",
      "Iota Guns",
      "Brazil"
    );
    const result = contract.updateStatus(0, 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const weapon = contract.getWeapon(0);
    expect(weapon?.status).toBe(1);
  });

  it("rejects status update for non-existent weapon", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateStatus(99, 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects status update by non-owner", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      66666,
      "machine-gun",
      "Post J",
      "762x39",
      "Kappa Ltd",
      "Russia"
    );
    contract.caller = "ST5FAKE";
    const result = contract.updateStatus(0, 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects invalid status", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      77777,
      "rifle",
      "Camp K",
      "223rem",
      "Lambda Inc",
      "China"
    );
    const result = contract.updateStatus(0, 3);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STATUS);
  });

  it("sets registration fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.registrationFee).toBe(1000);
    contract.registerWeapon(
      88888,
      "pistol",
      "Base L",
      "380acp",
      "Mu Co",
      "India"
    );
    expect(contract.stxTransfers).toEqual([
      { amount: 1000, from: "ST1TEST", to: "ST2TEST" },
    ]);
  });

  it("rejects fee change without authority contract", () => {
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct weapon count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      99999,
      "shotgun",
      "Site M",
      "16ga",
      "Nu Arms",
      "South Africa"
    );
    contract.registerWeapon(
      100000,
      "machine-gun",
      "Outpost N",
      "50bmg",
      "Xi Ltd",
      "Israel"
    );
    const result = contract.getWeaponCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks weapon existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.registerWeapon(
      111111,
      "rifle",
      "Depot O",
      "300blk",
      "Omicron Inc",
      "Italy"
    );
    const result = contract.checkWeaponExistence(111111);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkWeaponExistence(999999);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses weapon parameters with Clarity types", () => {
    const weaponType = stringUtf8CV("rifle");
    const serial = uintCV(12345);
    expect(weaponType.value).toBe("rifle");
    expect(serial.value).toEqual(BigInt(12345));
  });

  it("rejects registration with invalid origin length", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.registerWeapon(
      122222,
      "pistol",
      "A".repeat(101),
      "22lr",
      "Pi Co",
      "Spain"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ORIGIN);
  });

  it("rejects registration with max weapons exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxWeapons = 1;
    contract.registerWeapon(
      133333,
      "shotgun",
      "Vault P",
      "28ga",
      "Rho Guns",
      "Egypt"
    );
    const result = contract.registerWeapon(
      144444,
      "machine-gun",
      "Fort Q",
      "338lap",
      "Sigma Ltd",
      "Turkey"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SERIALS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});