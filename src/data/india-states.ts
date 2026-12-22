/**
 * Multi-state Indian geography registry.
 * Starts with Uttar Pradesh (75 districts / 18 divisions).
 * Adding future states (e.g., DL, BR, RJ, MP, MH) only requires registering
 * their district dataset here — no rewrite of search, onboarding, or UI components.
 */

import { UP_DISTRICTS, UP_DIVISIONS, isValidUpPincode, type UpDistrict } from "./up-districts";

export interface StateDistrict extends UpDistrict {
  stateCode: string;
}

export interface IndianStateConfig {
  code: string;
  nameHi: string;
  nameEn: string;
  enabled: boolean;
  pincodePrefixes: string[];
  divisionsCount: number;
  districtsCount: number;
  divisions: Array<{ divisionHi: string; divisionEn: string }>;
  districts: StateDistrict[];
}

export const INDIA_STATES: IndianStateConfig[] = [
  {
    code: "UP",
    nameHi: "उत्तर प्रदेश",
    nameEn: "Uttar Pradesh",
    enabled: true,
    pincodePrefixes: ["20", "21", "22", "23", "24", "25", "26", "27", "28"],
    divisionsCount: UP_DIVISIONS.length,
    districtsCount: UP_DISTRICTS.length,
    divisions: UP_DIVISIONS,
    districts: UP_DISTRICTS.map((d) => ({ ...d, stateCode: "UP" })),
  },
];

export function getEnabledStates(): IndianStateConfig[] {
  return INDIA_STATES.filter((s) => s.enabled);
}

export function getStateByCode(code: string): IndianStateConfig | undefined {
  return INDIA_STATES.find((s) => s.code.toUpperCase() === code.trim().toUpperCase());
}

export function findDistrictAcrossIndia(query: string): StateDistrict | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  for (const st of getEnabledStates()) {
    const match = st.districts.find(
      (d) =>
        d.pincode === q ||
        d.slug === q ||
        d.nameEn.toLowerCase() === q ||
        d.nameHi === query.trim()
    );
    if (match) return match;
  }
  return undefined;
}

export function isValidPincodeForState(stateCode: string, pincode: string): boolean {
  const pin = pincode.trim();
  if (!/^\d{6}$/.test(pin)) return false;
  if (stateCode.toUpperCase() === "UP") return isValidUpPincode(pin);
  const st = getStateByCode(stateCode);
  if (!st) return false;
  return st.pincodePrefixes.some((p) => pin.startsWith(p));
}
