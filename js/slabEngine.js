// HK CoP for Structural Use of Concrete 2013 — RC Solid Slab Design Engine
// Covers One-Way & Two-Way Restrained Slabs (Table 6.6), Flexure (Cl. 6.1.2.4),
// Shear without links (Table 6.3), Deflection (Tables 7.3 & 7.4), and Crack/Min Steel (Section 9)

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

// HK CoP Concrete 2013 Table 6.6 — Bending Moment Coefficients for Two-Way Restrained Rectangular Slabs
// Columns correspond to ly/lx = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2.0]
const RATIO_COLS = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2.0];

export const TABLE_6_6_CASES = {
  case1: {
    nameEn: 'Case 1: Interior panels (4 edges continuous)',
    nameZh: '工況 1：內部板塊（四邊連續）',
    negX: [0.031, 0.037, 0.042, 0.046, 0.050, 0.053, 0.059, 0.063],
    posX: [0.024, 0.028, 0.032, 0.035, 0.037, 0.040, 0.044, 0.048],
    negY: 0.032,
    posY: 0.024,
    supportType: 'continuous'
  },
  case2: {
    nameEn: 'Case 2: One short edge discontinuous',
    nameZh: '工況 2：一條短邊不連續',
    negX: [0.039, 0.044, 0.048, 0.052, 0.055, 0.058, 0.063, 0.067],
    posX: [0.029, 0.033, 0.036, 0.039, 0.041, 0.043, 0.047, 0.050],
    negY: 0.037,
    posY: 0.028,
    supportType: 'continuous'
  },
  case3: {
    nameEn: 'Case 3: One long edge discontinuous',
    nameZh: '工況 3：一條長邊不連續',
    negX: [0.039, 0.049, 0.056, 0.062, 0.068, 0.073, 0.082, 0.089],
    posX: [0.030, 0.036, 0.042, 0.047, 0.051, 0.055, 0.062, 0.067],
    negY: 0.037,
    posY: 0.028,
    supportType: 'continuous'
  },
  case4: {
    nameEn: 'Case 4: Two adjacent edges discontinuous (Corner)',
    nameZh: '工況 4：兩相鄰邊不連續（角板）',
    negX: [0.047, 0.056, 0.063, 0.069, 0.074, 0.078, 0.087, 0.093],
    posX: [0.036, 0.042, 0.047, 0.051, 0.055, 0.059, 0.065, 0.070],
    negY: 0.045,
    posY: 0.034,
    supportType: 'continuous'
  },
  case5: {
    nameEn: 'Case 5: Two short edges discontinuous',
    nameZh: '工況 5：兩條短邊不連續',
    negX: [0.046, 0.050, 0.054, 0.057, 0.060, 0.062, 0.067, 0.070],
    posX: [0.034, 0.038, 0.040, 0.043, 0.045, 0.047, 0.050, 0.053],
    negY: 0.0,
    posY: 0.034,
    supportType: 'continuous'
  },
  case6: {
    nameEn: 'Case 6: Two long edges discontinuous',
    nameZh: '工況 6：兩條長邊不連續',
    negX: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    posX: [0.034, 0.046, 0.056, 0.065, 0.072, 0.078, 0.091, 0.100],
    negY: 0.045,
    posY: 0.034,
    supportType: 'simple'
  },
  case7: {
    nameEn: 'Case 7: Three edges discontinuous (1 long continuous)',
    nameZh: '工況 7：三邊不連續（一條長邊連續）',
    negX: [0.057, 0.065, 0.071, 0.076, 0.081, 0.084, 0.092, 0.098],
    posX: [0.043, 0.048, 0.053, 0.057, 0.060, 0.063, 0.069, 0.074],
    negY: 0.0,
    posY: 0.044,
    supportType: 'continuous'
  },
  case8: {
    nameEn: 'Case 8: Three edges discontinuous (1 short continuous)',
    nameZh: '工況 8：三邊不連續（一條短邊連續）',
    negX: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    posX: [0.042, 0.054, 0.063, 0.071, 0.078, 0.084, 0.096, 0.105],
    negY: 0.058,
    posY: 0.044,
    supportType: 'simple'
  },
  case9: {
    nameEn: 'Case 9: Four edges discontinuous (Simply supported)',
    nameZh: '工況 9：四邊簡支（無約束）',
    negX: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    posX: [0.055, 0.065, 0.074, 0.081, 0.087, 0.092, 0.103, 0.111],
    negY: 0.0,
    posY: 0.056,
    supportType: 'simple'
  }
};

function interpTable66(arr, ratio) {
  const r = Math.max(1.0, Math.min(2.0, ratio));
  for (let i = 0; i < RATIO_COLS.length - 1; i++) {
    if (r >= RATIO_COLS[i] && r <= RATIO_COLS[i + 1]) {
      const t = (r - RATIO_COLS[i]) / (RATIO_COLS[i + 1] - RATIO_COLS[i]);
      return arr[i] + t * (arr[i + 1] - arr[i]);
    }
  }
  return arr[arr.length - 1];
}

function designSlabStripFlexure(M_kNm_m, d_mm, fcu, fy) {
  const b = 1000;
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const M_Nmm = Math.abs(M_kNm_m) * 1e6;
  const K = M_Nmm / (b * d_mm * d_mm * fcu);
  const tooThin = K > sb.kPrime;
  const denom = 2 * (sb.fcd / fcu);
  const inner = Math.max(0.001, 0.25 - Math.min(K, sb.kPrime) / denom);
  const z = Math.min(0.95 * d_mm, d_mm * (0.5 + Math.sqrt(inner)));
  const AsReq = M_Nmm / (fyd * z);
  return { K: +K.toFixed(4), kPrime: sb.kPrime, z: +z.toFixed(1), AsReq: Math.round(AsReq), tooThin };
}

export function checkSlabCoP2013(inputs) {
  const {
    slabType = 'two_way',  // 'one_way' | 'two_way'
    edgeCase = 'case1',    // Table 6.6 case1..case9 (two-way)
    oneWaySupport = 'continuous', // 'simple' | 'continuous' | 'cantilever' (one-way)
    fcu = 35,
    fy = 500,
    cover = 25,
    h = 175,               // slab thickness (mm)
    lx_m = 5.2,            // short span (m)
    ly_m = 6.4,            // long span (m)
    gk_kPa = 5.8,          // characteristic dead load incl. self-weight (kN/m2)
    qk_kPa = 3.0,          // characteristic imposed load (kN/m2)
    // Provided reinforcement
    diaX = 12,
    spacingX = 150,
    diaY = 10,
    spacingY = 200
  } = inputs;

  // Factored UDL (HK CoP 2013 Table 2.1: 1.4 Gk + 1.6 Qk)
  const n_kPa = 1.4 * gk_kPa + 1.6 * qk_kPa;
  const dx = h - cover - diaX / 2;
  const dy = h - cover - diaX - diaY / 2;

  const AsProvX = areaPerMeter(diaX, spacingX, 1);
  const AsProvY = areaPerMeter(diaY, spacingY, 1);
  const AsMin = 0.0013 * 1000 * h; // Table 9.1: 0.13% bh for fy=500

  let MsxPos = 0, MsxNeg = 0, MsyPos = 0, MsyNeg = 0, Vx_kN_m = 0;
  let betaSxPos = 0, betaSxNeg = 0, betaSyPos = 0, betaSyNeg = 0;
  let supportForDefl = 'continuous';
  let aspectRatio = ly_m / Math.max(0.2, lx_m);
  let effectiveMode = slabType;

  if (slabType === 'two_way' && aspectRatio <= 2.0) {
    const c = TABLE_6_6_CASES[edgeCase] || TABLE_6_6_CASES.case1;
    betaSxPos = +interpTable66(c.posX, aspectRatio).toFixed(4);
    betaSxNeg = +interpTable66(c.negX, aspectRatio).toFixed(4);
    betaSyPos = c.posY;
    betaSyNeg = c.negY;

    MsxPos = betaSxPos * n_kPa * lx_m * lx_m;
    MsxNeg = betaSxNeg * n_kPa * lx_m * lx_m;
    MsyPos = betaSyPos * n_kPa * lx_m * lx_m;
    MsyNeg = betaSyNeg * n_kPa * lx_m * lx_m;

    // Peak short-span edge shear (Table 6.7 approx beta_vx ~ 0.40–0.50 continuous, 0.33–0.45 simple)
    const betaVx = c.supportType === 'continuous' ? Math.min(0.55, 0.36 + 0.09 * (aspectRatio - 1)) : Math.min(0.45, 0.33 + 0.08 * (aspectRatio - 1));
    Vx_kN_m = betaVx * n_kPa * lx_m;
    supportForDefl = c.supportType;
  } else {
    effectiveMode = 'one_way';
    if (oneWaySupport === 'cantilever') {
      MsxNeg = 0.5 * n_kPa * lx_m * lx_m;
      MsxPos = 0;
      Vx_kN_m = n_kPa * lx_m;
      supportForDefl = 'cantilever';
    } else if (oneWaySupport === 'simple') {
      MsxPos = (n_kPa * lx_m * lx_m) / 8;
      MsxNeg = 0;
      Vx_kN_m = 0.5 * n_kPa * lx_m;
      supportForDefl = 'simple';
    } else {
      // Continuous one-way slab (Table 6.5: pos 0.086 nL^2, neg 0.086–0.10 nL^2)
      MsxPos = 0.086 * n_kPa * lx_m * lx_m;
      MsxNeg = 0.086 * n_kPa * lx_m * lx_m;
      Vx_kN_m = 0.60 * n_kPa * lx_m;
      supportForDefl = 'continuous';
    }
    MsyPos = 0;
    MsyNeg = 0;
  }

  // Design governing moments in X (short span) and Y (long span / distribution)
  const MgovX = Math.max(MsxPos, MsxNeg);
  const MgovY = Math.max(MsyPos, MsyNeg);

  const flexX = designSlabStripFlexure(MgovX, dx, fcu, fy);
  const flexY = MgovY > 0.01
    ? designSlabStripFlexure(MgovY, dy, fcu, fy)
    : { K: 0, kPrime: flexX.kPrime, z: +(0.95 * dy).toFixed(1), AsReq: 0, tooThin: false };

  const AsDesignX = Math.max(flexX.AsReq, AsMin);
  const AsDesignY = Math.max(flexY.AsReq, AsMin);

  const urFlexX = flexX.tooThin ? Math.max(1.05, flexX.K / flexX.kPrime) : AsDesignX / Math.max(1, AsProvX);
  const urFlexY = flexY.tooThin ? Math.max(1.05, flexY.K / flexY.kPrime) : AsDesignY / Math.max(1, AsProvY);
  const urFlex = Math.max(urFlexX, urFlexY);

  // Shear check (Cl. 6.1.3 — solid slab without shear links: v <= vc and v <= vmax)
  const v = (Vx_kN_m * 1000) / (1000 * dx);
  const vMax = getMaxShearStress(fcu);
  const vcCalc = calcConcreteShearVc(AsProvX, 1000, dx, fcu, false);
  const vc = vcCalc.vc;
  const urShear = Math.max(v / vc, v / vMax);

  // Deflection check (Tables 7.3 & 7.4 — checked on short span lx!)
  const basicRatio = supportForDefl === 'cantilever' ? 7 : supportForDefl === 'simple' ? 20 : 26;
  const M_forDefl = MsxPos > 0 ? MsxPos : MsxNeg;
  const flexForDefl = designSlabStripFlexure(M_forDefl, dx, fcu, fy);
  const fs = (2 / 3) * fy * Math.min(1.0, flexForDefl.AsReq / Math.max(1, AsProvX));
  const M_bd2 = (M_forDefl * 1e6) / (1000 * dx * dx);
  const Mft = Math.min(2.0, Math.max(0.55, 0.55 + (477 - fs) / (120 * (0.9 + M_bd2))));
  const allowSpanDepth = basicRatio * Mft;
  const actualSpanDepth = (lx_m * 1000) / dx;
  const urDeflection = actualSpanDepth / allowSpanDepth;

  // Detailing & Crack Spacing (Cl. 9.3.1.1: s <= min(3d, 750mm) and crack limit <= 300mm)
  const maxSpacingMain = Math.min(3 * dx, 300);
  const maxSpacingSec = Math.min(3 * dy, 350);
  const spacingPass = spacingX <= maxSpacingMain && spacingY <= maxSpacingSec;
  const urDetailing = Math.max(spacingX / maxSpacingMain, spacingY / maxSpacingSec);

  const formulaSheets = {
    flexureX: [
      {
        label: 'Factored UDL & Bending Moment (Table 2.1 & Table 6.6 / Cl. 6.1.3)',
        formula: effectiveMode === 'two_way'
          ? 'n = 1.4·Gk + 1.6·Qk ;  Msx = β_sx · n · lx²  (ly/lx ≤ 2.0)'
          : 'n = 1.4·Gk + 1.6·Qk ;  Msx = α · n · lx²  (One-Way Spanning)',
        sub: `n = 1.4×${gk_kPa} + 1.6×${qk_kPa} = ${n_kPa.toFixed(2)} kN/m²; ly/lx = ${aspectRatio.toFixed(2)} → Msx+ = ${MsxPos.toFixed(2)}, Msx− = ${MsxNeg.toFixed(2)} → Mgov = ${MgovX.toFixed(2)} kNm/m`
      },
      {
        label: 'Short-Span Effective Depth, K, Lever Arm z & Tension Steel (Cl. 6.1.2.4)',
        formula: 'dx = h − c − Øx/2 ;  K = Msx/(1000·dx²·fcu) ;  As,x = Msx/(0.87·fy·zx) ≥ 0.13%·bh',
        sub: `dx = ${dx.toFixed(1)} mm, K = ${flexX.K} (≤ ${flexX.kPrime}), zx = ${flexX.z} mm → As,req = ${flexX.AsReq} (min ${Math.round(AsMin)}) vs Prov T${diaX}-${spacingX} (${Math.round(AsProvX)} mm²/m)`
      }
    ],
    flexureY: [
      {
        label: 'Long-Span / Distribution Effective Depth & Flexural Steel (Table 6.6 & Cl. 9.3)',
        formula: MgovY > 0.01
          ? 'dy = h − c − Øx − Øy/2 ;  Msy = β_sy · n · lx² ;  As,y = Msy/(0.87·fy·zy) ≥ 0.13%·bh'
          : 'dy = h − c − Øx − Øy/2 ;  As,dist ≥ 0.13% · b · h  (Table 9.1)',
        sub: `dy = ${dy.toFixed(1)} mm, Msy = ${MgovY.toFixed(2)} kNm/m (K = ${flexY.K}, zy = ${flexY.z} mm) → As,design = ${Math.round(AsDesignY)} vs Prov T${diaY}-${spacingY} (${Math.round(AsProvY)} mm²/m)`
      }
    ],
    shear: [
      {
        label: 'Design Edge Shear Stress v (Cl. 6.1.3)',
        formula: 'v = Vx / (1000 · dx) ≤ v_max = min(0.8·√fcu, 7.0)',
        sub: `v = (${Vx_kN_m.toFixed(1)}×10³) / (1000×${dx.toFixed(1)}) = ${v.toFixed(3)} N/mm² (≤ v_max = ${vMax} N/mm²)`
      },
      {
        label: 'Concrete Shear Resistance vc without Links (Table 6.3)',
        formula: 'vc = (0.79/1.25)·(100As/(b·dx))^(1/3)·(400/dx)^(1/4)·(min(fcu,40)/25)^(1/3)',
        sub: `0.632 × (${vcCalc.rhoPct})^(1/3) × ${vcCalc.depthFactor} × ${vcCalc.fcuFactor} = ${vc} N/mm² (v/vc = ${(v / vc).toFixed(3)} ≤ 1.0)`
      }
    ],
    deflection: [
      {
        label: 'Service Stress fs & Tension Modification Factor Mft (Table 7.4)',
        formula: 'fs = (2/3)·fy·(As,req/As,prov) ;  Mft = 0.55 + (477 − fs)/[120·(0.9 + M/(b·dx²))] ≤ 2.0',
        sub: `fs = ${fs.toFixed(1)} MPa, M/(b·dx²) = ${M_bd2.toFixed(2)} → Mft = ${Mft.toFixed(3)}`
      },
      {
        label: 'Span/Effective Depth Check & Max Bar Spacing (Table 7.3 & Cl. 9.3.1.1)',
        formula: '(lx/dx)_allow = Basic · Mft ;  s_max ≤ min(3·d, 300 mm)',
        sub: `Allow = ${basicRatio}×${Mft.toFixed(3)} = ${allowSpanDepth.toFixed(1)} vs Actual ${(lx_m * 1000).toFixed(0)}/${dx.toFixed(1)} = ${actualSpanDepth.toFixed(1)} (UR = ${urDeflection.toFixed(3)}); Spacing X=${spacingX}/${Math.round(maxSpacingMain)}, Y=${spacingY}/${Math.round(maxSpacingSec)} mm`
      }
    ]
  };

  const checks = [
    { key: 'Short-Span Flexure Mx (Cl. 6.1.2.4)', ur: urFlexX },
    { key: 'Long-Span / Dist. Steel My (Cl. 9.3)', ur: urFlexY },
    { key: 'Slab Shear v ≤ vc (Table 6.3)', ur: urShear },
    { key: 'Deflection Lx/d (Tbl. 7.3–7.4)', ur: urDeflection },
    { key: 'Bar Spacing Limit (Cl. 9.3)', ur: spacingPass ? Math.min(0.95, urDetailing) : Math.max(1.01, urDetailing) }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'slab',
    geometry: {
      slabType: effectiveMode,
      edgeCase,
      h, cover, lx_m, ly_m,
      aspectRatio: +aspectRatio.toFixed(2),
      dx: +dx.toFixed(1),
      dy: +dy.toFixed(1)
    },
    loading: {
      gk_kPa, qk_kPa,
      n_kPa: +n_kPa.toFixed(2),
      betaSxPos, betaSxNeg, betaSyPos, betaSyNeg,
      MsxPos: +MsxPos.toFixed(2),
      MsxNeg: +MsxNeg.toFixed(2),
      MsyPos: +MsyPos.toFixed(2),
      MsyNeg: +MsyNeg.toFixed(2),
      Vx_kN_m: +Vx_kN_m.toFixed(1)
    },
    flexure: {
      x: {
        ...flexX,
        Mgov: +MgovX.toFixed(2),
        AsDesign: Math.round(AsDesignX),
        AsProv: Math.round(AsProvX),
        suggested: suggestSpacingBars(AsDesignX, maxSpacingMain, 1),
        ur: +urFlexX.toFixed(3),
        pass: urFlexX <= 1.0
      },
      y: {
        ...flexY,
        Mgov: +MgovY.toFixed(2),
        AsDesign: Math.round(AsDesignY),
        AsProv: Math.round(AsProvY),
        suggested: suggestSpacingBars(AsDesignY, maxSpacingSec, 1),
        ur: +urFlexY.toFixed(3),
        pass: urFlexY <= 1.0
      },
      AsMin: Math.round(AsMin),
      ur: +urFlex.toFixed(3),
      pass: urFlex <= 1.0
    },
    shear: {
      v: +v.toFixed(3),
      vc,
      vMax,
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    deflection: {
      basicRatio,
      fs: +fs.toFixed(1),
      M_bd2: +M_bd2.toFixed(2),
      Mft: +Mft.toFixed(3),
      allowSpanDepth: +allowSpanDepth.toFixed(1),
      actualSpanDepth: +actualSpanDepth.toFixed(1),
      ur: +urDeflection.toFixed(3),
      pass: urDeflection <= 1.0
    },
    detailing: {
      spacingX, spacingY,
      maxSpacingMain: Math.round(maxSpacingMain),
      maxSpacingSec: Math.round(maxSpacingSec),
      pass: spacingPass
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
