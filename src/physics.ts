// Physikalische Konstanten
export const C = 3e8;            // Lichtgeschwindigkeit m/s
export const MU0 = 4 * Math.PI * 1e-7; // magn. Feldkonstante N/A²
export const EPS0 = 8.854e-12;   // elektr. Feldkonstante As/(Vm)
export const K_E = 1 / (4 * Math.PI * EPS0); // Coulomb-Konstante
export const E_CHARGE = 1.602e-19; // Elementarladung C
export const M_CU = 1.055e-25;   // Masse Kupferatom kg
export const RHO_CU = 8.96e-6;   // Dichte Kupfer kg/mm³

// Ladungsträgerdichte Kupfer (1/mm³)
export const RHO_E = RHO_CU / M_CU; // ≈ 8.49e19

// Materialien
export type MaterialKey = 'cu' | 'al' | 'ag' | 'fe';
export interface MaterialData {
  name: string;
  rhoE: number; // Elektronendichte 1/mm³
  valence: number;
}
export const MATERIALS: Record<MaterialKey, MaterialData> = {
  cu: { name: 'Kupfer (Cu)', rhoE: 8.49e19, valence: 1 },
  al: { name: 'Aluminium (Al)', rhoE: 1.81e20, valence: 3 },
  ag: { name: 'Silber (Ag)', rhoE: 5.86e19, valence: 1 },
  fe: { name: 'Eisen (Fe)', rhoE: 1.70e20, valence: 2 },
};

/** Driftgeschwindigkeit in m/s */
export function driftVelocity(currentA: number, areaMM2: number): number {
  const electronsPerSec = currentA / E_CHARGE;
  return electronsPerSec / (RHO_E * areaMM2) * 1e-3; // mm→m
}

/** Relativistischer Kontraktionsfaktor v²/(2c²) */
export function contractionFactor(vD: number): number {
  return (vD * vD) / (2 * C * C);
}

/** Zusätzliche positive Ladungen pro mm³ (in Einheiten von e) */
export function deltaN(cf: number): number {
  return RHO_E * cf;
}

/** Ampère-Kraft (N) für l=1m */
export function ampereForce(I1: number, I2: number, d: number): number {
  return (MU0 * I1 * I2) / (2 * Math.PI * d);
}

/** Relativistische Kraft (N) für l=1m – vollständige Herleitung */
export function relativisticForce(currentA: number, areaMM2: number, dM: number): number {
  const vD = driftVelocity(currentA, areaMM2);
  const cf = contractionFactor(vD);
  const dn = deltaN(cf);

  const Q1 = RHO_E * E_CHARGE;
  const Q2 = dn * E_CHARGE;

  const F_point = K_E * Q1 * Q2;
  const integralFactor = 1000 / (dM * dM);

  return F_point * integralFactor * 1000 * 4;
}

/** Fx(z) – x-Komponente der Kraft für Plot (normiert) */
export function fxNormalized(z: number, d: number): number {
  return 1 / Math.pow(d * d + z * z, 1.5);
}
