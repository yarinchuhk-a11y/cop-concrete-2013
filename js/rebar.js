// HK CoP Concrete 2013 Shared Material, Stress Block, Shear & Metric Rebar Utilities

export const BAR_DIAS = [8, 10, 12, 16, 20, 25, 32, 40];
export const CONCRETE_GRADES = [25, 30, 35, 40, 45, 50, 55, 60, 70, 80];

export function barArea(diaMm) {
  return (Math.PI * diaMm * diaMm) / 4;
}

export function barsArea(count, diaMm) {
  return count * barArea(diaMm);
}

// Area per meter width (mm2/m) for slab / wall bars at spacing s (mm)
export function areaPerMeter(diaMm, spacingMm, layers = 1) {
  if (spacingMm <= 0) return 0;
  return layers * barArea(diaMm) * (1000 / spacingMm);
}

// HK CoP Concrete 2013 Clause 6.1.2.4 & Figure 6.1 stress block parameters
export function getStressBlockParams(fcu) {
  // Design concrete stress = 0.67 * fcu / 1.5 = 0.4467 * fcu (often written 0.45 * fcu)
  const fcd = (0.67 * fcu) / 1.5;
  let lambdaS, xOverDMax, kPrime, ecu;
  if (fcu <= 45) {
    lambdaS = 0.90;
    xOverDMax = 0.50;
    kPrime = 0.156;
    ecu = 0.0035;
  } else if (fcu <= 70) {
    lambdaS = 0.80;
    xOverDMax = 0.40;
    kPrime = 0.120;
    ecu = fcu <= 60 ? 0.0035 : 0.0035 - 0.00006 * Math.sqrt(fcu - 60);
  } else {
    lambdaS = 0.72;
    xOverDMax = 0.33;
    kPrime = 0.094;
    ecu = Math.max(0.0026, 0.0035 - 0.00006 * Math.sqrt(fcu - 60));
  }
  return { fcd, lambdaS, xOverDMax, kPrime, ecu };
}

// HK CoP Concrete 2013 Table 6.3 — Design Concrete Shear Stress vc (N/mm2)
export function calcConcreteShearVc(As_mm2, bv_mm, d_mm, fcu, hasMinLinks = true) {
  const rhoPct = Math.max(0.15, Math.min(3.0, (100 * As_mm2) / Math.max(1, bv_mm * d_mm)));
  // Size factor (400/d)^0.25: >= 0.67 for members with links; >= 1.0 for slabs/no links when d<400, capped >= 1.0 for d<400
  const rawDepthFactor = Math.pow(400 / Math.max(50, d_mm), 0.25);
  const depthFactor = hasMinLinks ? Math.max(0.67, rawDepthFactor) : Math.max(1.0, rawDepthFactor);
  // Note: for members without shear reinforcement (slabs) with d > 400, HK CoP Table 6.3 allows (400/d)^0.25 >= 0.67
  const depthFactorExact = Math.max(0.67, rawDepthFactor);
  const fcuEff = Math.min(40, Math.max(25, fcu));
  const fcuFactor = Math.pow(fcuEff / 25, 1 / 3);
  const vc = (0.79 / 1.25) * Math.pow(rhoPct, 1 / 3) * (hasMinLinks ? depthFactor : depthFactorExact) * fcuFactor;
  return {
    vc: +vc.toFixed(3),
    rhoPct: +rhoPct.toFixed(3),
    depthFactor: +(hasMinLinks ? depthFactor : depthFactorExact).toFixed(3),
    fcuFactor: +fcuFactor.toFixed(3)
  };
}

// Maximum design shear stress vmax (Cl. 6.1.2.5 / Table 6.3)
export function getMaxShearStress(fcu) {
  return +Math.min(0.8 * Math.sqrt(fcu), 7.0).toFixed(2);
}

// Design yield stress for steel (gamma_m = 1.15 -> 1/1.15 = 0.87)
export function designSteelStress(fy) {
  return fy / 1.15; // ~0.87 * fy
}

// Suggest economical bar arrangement for beams (returns string like "4T25 (1963 mm²)")
export function suggestBeamBars(AsReq_mm2, b_mm, cover_mm, linkDia_mm) {
  if (AsReq_mm2 <= 0) return '2T12 (hanger)';
  const candidates = [];
  for (const dia of [12, 16, 20, 25, 32, 40]) {
    const n = Math.max(2, Math.ceil(AsReq_mm2 / barArea(dia)));
    if (n > 8) continue;
    // Check single-layer clear spacing >= max(dia, 25mm)
    const availW = b_mm - 2 * cover_mm - 2 * linkDia_mm - n * dia;
    const clearSp = n > 1 ? availW / (n - 1) : availW;
    if (clearSp >= Math.max(dia, 25) || n <= 6) {
      candidates.push({ n, dia, area: Math.round(n * barArea(dia)), singleLayer: clearSp >= Math.max(dia, 25) });
    }
  }
  candidates.sort((a, b) => (b.singleLayer - a.singleLayer) || (a.area - b.area));
  const best = candidates[0];
  return best ? `${best.n}T${best.dia} (${best.area} mm²)` : 'Check 2 layers';
}

// Suggest economical bar spacing for slabs/walls (returns string like "T12-150 (754 mm²/m)")
export function suggestSpacingBars(AsReq_mm2_m, maxSpacing = 300, layers = 1) {
  const spacings = [100, 125, 150, 175, 200, 225, 250, 300].filter(s => s <= maxSpacing);
  const candidates = [];
  for (const dia of [10, 12, 16, 20, 25]) {
    for (const sp of spacings) {
      const prov = areaPerMeter(dia, sp, layers);
      if (prov >= AsReq_mm2_m) {
        candidates.push({ dia, sp, prov: Math.round(prov) });
      }
    }
  }
  candidates.sort((a, b) => a.prov - b.prov);
  const best = candidates[0];
  return best ? `${layers > 1 ? layers + 'L-' : ''}T${best.dia}-${best.sp} (${best.prov} mm²/m)` : 'Increase thickness/bar';
}
