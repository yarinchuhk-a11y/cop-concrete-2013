# CoP Concrete 2013 — RC Structural Member Designer

Interactive reinforced concrete structural design web application following the **Hong Kong Buildings Department Code of Practice for Structural Use of Concrete 2013 (HKBD CoP Concrete 2013)**.

- **Live Web App**: https://yarinchuhk-a11y.github.io/cop-concrete-2013/
- **團隊交接說明 / Project Handoff Guide**: [HANDOFF.md](./HANDOFF.md)
- **Antigravity / AI Agent Context**: [AGENTS.md](./AGENTS.md)

## Implemented Modules (9 Modules)
1. **RC Beam** — Rectangular & Flanged (T/L), Singly/Doubly reinforced (C25–C80, $K' = 0.156/0.120/0.094$), Shear & Links (Table 6.3), Torsion (Cl. 6.3), Deflection (Tables 7.3–7.5), Crack Spacing.
2. **RC Slab** — One-Way & Two-Way Restrained Solid Slabs (Table 6.6 all 9 edge cases), Flexure X/Y, Shear without links, Deflection, Spacing.
3. **RC Column (Rectangular)** — Braced/Unbraced Short & Slender (Cl. 6.2.1), Exact Strain-Compatibility $N\text{–}M$ Envelope, Table 6.11 Biaxial Bending, Axial-Enhanced Shear, HK Cl. 9.5 Detailing (`0.8% ≤ ρ ≤ 6.0%`).
4. **RC Circular Column** — Braced/Unbraced Short & Slender (Cl. 6.2.1), Exact Analytical Circular-Segment Strain-Compatibility $N\text{–}M$ Envelope, Vectorial Biaxial Moment, Circular Shear ($b_{v,\text{eff}}=\pi D/4$, $d_{\text{eff}}=R+2r_s/\pi$, $\pi/4$ link factor), Circular Links / Helical Spiral, HK Cl. 9.5 Detailing (min 6 bars, `0.8% ≤ ρ ≤ 6.0%`, circumferential clear spacing).
5. **RC Wall** — Braced/Unbraced Stocky & Slender (Cl. 6.2.2), Exact Distributed-Rebar In-Plane $N\text{–}M$, Out-of-Plane Axial + Bending, Horizontal Shear, HK Cl. 9.6 Detailing.
6. **Punching Shear** — Interior/Edge/Corner columns (Rect & Circular), Column Face $v_{max}$, $1.5d$ Perimeter $u_1$, Moment Magnification $\beta$, Shear Links up to $2v_c$, and Outer Perimeters at $0.75d$ (Cl. 6.1.5).
7. **Pad Footing** — SLS Bearing & Uplift, ULS Flexure X/Y at Column Face, One-Way Shear at $1.0d$, Two-Way Punching Shear at Face & $1.5d$ with Soil Deduction (Cl. 6.7).
8. **RC Staircase** — Longitudinal Waist-Slab Staircase with Landings, Sloped Dead Load on Plan, Flexure & Shear, and Cl. 6.6.2.1 `+15%` $L/d$ Bonus when Flight $\ge 60\%$ of Span.
9. **RC Water Tank** — Rectangular Liquid-Retaining Tank (HKBD CoP 2013 + BS 8007:1987): Open-Top / Roof-Propped Hydrostatic Wall Moments & Direct Ring Tension ($\gamma_f = 1.4$), ULS Wall & Base Flexure/Shear, BS 8007 Appendix B Crack Width Control (`0.20 / 0.10 mm`), and 0.35% Early Thermal & Durability Detailing.

## Run Locally
No build step required:
```bash
python3 -m http.server 8766
```
Then open `http://127.0.0.1:8766/`.
