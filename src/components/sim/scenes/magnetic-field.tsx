"use client";

import { useMemo, useState } from "react";
import { SimCanvas } from "../three/canvas";
import { Arrow, Label, Path, Point } from "../three/primitives";
import { Footer, Panel, Slider, Tex } from "../three/panel";
import { add, arc, cross, fmt, mul, norm, strParam, sub, tex, unit, type V3 } from "../three/math";
import { usePalette } from "../three/theme";

const SHAPES = ["wire", "loop", "solenoid"] as const;
const MU0 = 4e-7 * Math.PI;
const UNIT = 0.03125; // metres per scene unit (loop radius 1.6 units = 5 cm)
const R_LOOP = 1.6;
const R_SOL = 1;
const L_SOL = 3; // half-length of the solenoid drawn
const WIRE = 3.2; // half-length drawn for the (infinite) wire
const BMAX = 2.2; // longest B arrow drawn

/** Magnetic field value for KaTeX, in µT or mT. */
function texB(b: number) {
  const a = Math.abs(b);
  if (a >= 1e-3) return `${tex(b * 1e3, 2)}\\ \\text{mT}`;
  return `${tex(b * 1e6, a >= 1e-5 ? 1 : 2)}\\ \\mu\\text{T}`;
}

/** Field of the loop (radius R_LOOP, axis z, current counter-clockwise seen from +z) by Biot–Savart, up to a constant. */
function loopField(p: V3): V3 {
  const n = 72;
  let b: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) * 2 * Math.PI) / n;
    const P: V3 = [R_LOOP * Math.cos(t), R_LOOP * Math.sin(t), 0];
    const dl: V3 = [-Math.sin(t) * ((2 * Math.PI * R_LOOP) / n), Math.cos(t) * ((2 * Math.PI * R_LOOP) / n), 0];
    const r = sub(p, P);
    const d = norm(r);
    b = add(b, mul(cross(dl, r), 1 / (d * d * d)));
  }
  return b;
}

/** Field line of the loop in the plane y = 0, traced from `start` in both directions (RK2). */
function traceLoopLine(start: V3): V3[] {
  const h = 0.04;
  const stepFrom = (p: V3, s: number): V3 => {
    const k1 = mul(unit(loopField(p)), h * s);
    const mid = add(p, mul(k1, 0.5));
    return add(p, mul(unit(loopField(mid)), h * s));
  };
  const run = (s: number) => {
    const pts: V3[] = [];
    let p = start;
    for (let i = 0; i < 260; i++) {
      p = stepFrom(p, s);
      p = [p[0], 0, p[2]];
      if (Math.abs(p[0]) > 3.6 || Math.abs(p[2]) > 3) break;
      if (Math.hypot(Math.abs(p[0]) - R_LOOP, p[2]) < 0.06) break;
      pts.push(p);
      if (i > 20 && norm(sub(p, start)) < h * 1.5) break; // closed
    }
    return pts;
  };
  const fwd = run(1);
  const back = run(-1).reverse();
  return [...back, start, ...fwd];
}

/**
 * Scene "magnetic-field": field created by a straight wire, a circular loop or a solenoid
 * (params.shape). Field lines in cobalt, currents in orange, B at a point M.
 */
export default function Scene({ params }: { params?: Record<string, unknown> }) {
  const pal = usePalette();
  const shape = strParam(params, "shape", SHAPES, "wire");
  const [I, setI] = useState(shape === "solenoid" ? 1 : 5); // A
  const [x, setX] = useState(shape === "wire" ? 1.2 : shape === "loop" ? 0.8 : 2000); // ρ or z (scene units), or n (spires/m)

  const loopLines = useMemo(() => (shape === "loop" ? [0.35, 0.8, 1.2].flatMap((s) => [traceLoopLine([s, 0, 0]), traceLoopLine([-s, 0, 0])]) : []), [shape]);

  let B: number; // tesla
  let result: string;
  if (shape === "wire") {
    B = (MU0 * I) / (2 * Math.PI * x * UNIT);
    result = `B = \\dfrac{\\mu_0 I}{2\\pi\\rho} = ${texB(B)}`;
  } else if (shape === "loop") {
    const R = R_LOOP * UNIT;
    const z = x * UNIT;
    B = (MU0 * I * R * R) / (2 * Math.pow(R * R + z * z, 1.5));
    result = `B = \\dfrac{\\mu_0 I R^2}{2(R^2+z^2)^{3/2}} = ${texB(B)}`;
  } else {
    B = MU0 * x * I;
    result = `B = \\mu_0 n I = ${texB(B)}`;
  }
  const Bref = shape === "wire" ? (MU0 * 10) / (2 * Math.PI * 0.4 * UNIT) : shape === "loop" ? (MU0 * 10) / (2 * R_LOOP * UNIT) : MU0 * 5000 * 5;
  const Blen = Math.max(0.25, Math.min(BMAX, BMAX * Math.sqrt(B / Bref)));

  return (
    <div>
      <SimCanvas camera={shape === "wire" ? [5.4, -5.6, 3.4] : shape === "loop" ? [1.2, -8.4, 2.2] : [7.2, -5.6, 2.6]} target={[0, 0, 0]}>
        {shape === "wire" && <Wire pal={pal} rho={x} len={Blen} />}
        {shape === "loop" && <Loop pal={pal} z={x} len={Blen} lines={loopLines} />}
        {shape === "solenoid" && <Solenoid pal={pal} n={x} len={Blen} />}
      </SimCanvas>

      <Panel>
        <Slider label={<>Intensité <Tex tex="I" /></>} value={I} min={shape === "solenoid" ? 0.1 : 0.5} max={shape === "solenoid" ? 5 : 10} step={0.1} onChange={setI} display={`${fmt(I, 1)} A`} />
        {shape === "wire" && (
          <Slider label={<>Distance <Tex tex="\rho" /></>} value={x} min={0.4} max={3} step={0.01} onChange={setX} display={`${fmt(x * UNIT * 100, 1)} cm`} />
        )}
        {shape === "loop" && (
          <Slider label={<>Position <Tex tex="z" /></>} value={x} min={-2.6} max={2.6} step={0.01} onChange={setX} display={`${fmt(x * UNIT * 100, 1)} cm`} />
        )}
        {shape === "solenoid" && (
          <Slider label={<>Spires par mètre <Tex tex="n" /></>} value={x} min={500} max={5000} step={50} onChange={setX} display={`${fmt(x, 0)} m⁻¹`} />
        )}
        <Footer result={result} />
      </Panel>
    </div>
  );
}

type Pal = ReturnType<typeof usePalette>;

/** Infinite wire along z (current +z), circular field lines, B tangent at M. */
function Wire({ pal, rho, len }: { pal: Pal; rho: number; len: number }) {
  const levels = [-1.6, 0, 1.6];
  const radii = [0.7, 1.4, 2.1];
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2 * WIRE, 12]} />
        <meshStandardMaterial color={pal.orange} />
      </mesh>
      <Arrow from={[0, 0, WIRE - 0.9]} vec={[0, 0, 0.9]} color={pal.orange} radius={0.05} label="I" labelOffset={[0.3, 0, -0.2]} />
      {levels.map((zl) =>
        radii.map((r) => (
          <group key={`${zl}-${r}`}>
            <Path points={arc([0, 0, zl], [1, 0, 0], [0, 1, 0], r, 0, 2 * Math.PI, 72)} color={pal.cobalt} width={1.4} opacity={0.55} />
            {[Math.PI / 2, (3 * Math.PI) / 2].map((t) => (
              <Arrow key={t} from={[r * Math.cos(t), r * Math.sin(t), zl]} vec={[-Math.sin(t) * 0.25, Math.cos(t) * 0.25, 0]} color={pal.cobalt} radius={0.02} opacity={0.7} />
            ))}
          </group>
        )),
      )}
      <Path points={[[0, 0, 0], [rho, 0, 0]]} color={pal.faint} width={1.2} dashed dash={0.07} />
      <Label position={[rho / 2, 0, -0.28]} tex="\rho" color={pal.ink} />
      <Point position={[rho, 0, 0]} color={pal.ink} r={0.09} />
      <Label position={[rho + 0.3, 0, -0.25]} tex="M" color={pal.ink} />
      <Arrow from={[rho, 0, 0]} vec={[0, len, 0]} color={pal.cobalt} radius={0.045} label="\vec B" labelOffset={[0, 0, 0.25]} />
    </>
  );
}

/** Circular loop in the plane xOy, field lines in the plane y = 0, B on the axis at M(0, 0, z). */
function Loop({ pal, z, len, lines }: { pal: Pal; z: number; len: number; lines: V3[][] }) {
  return (
    <>
      <Path points={[[0, 0, -3], [0, 0, 3]]} color={pal.faint} width={1} dashed dash={0.08} />
      <Path points={arc([0, 0, 0], [1, 0, 0], [0, 1, 0], R_LOOP, 0, 2 * Math.PI, 96)} color={pal.orange} width={4} />
      <Arrow from={[0, -R_LOOP, 0]} vec={[0.7, 0, 0]} color={pal.orange} radius={0.04} label="I" labelOffset={[0, 0, -0.3]} />
      {lines.map((pts, i) => (
        <Path key={i} points={pts} color={pal.cobalt} width={1.5} opacity={0.6} />
      ))}
      {[0.35, 0.8, 1.2, -0.35, -0.8, -1.2].map((s) => (
        <Arrow key={s} from={[s, 0, -0.12]} vec={[0, 0, 0.25]} color={pal.cobalt} radius={0.02} opacity={0.75} />
      ))}
      <Point position={[0, 0, z]} color={pal.ink} r={0.09} />
      <Label position={[-0.35, 0, z]} tex="M" color={pal.ink} />
      <Arrow from={[0, 0, z]} vec={[0, 0, len]} color={pal.cobalt} radius={0.045} label="\vec B" labelOffset={[0.3, 0, 0]} />
    </>
  );
}

/** Solenoid of axis z: helix coil, uniform field lines inside, nothing outside. */
function Solenoid({ pal, n, len }: { pal: Pal; n: number; len: number }) {
  const turns = Math.round(6 + (n / 5000) * 22);
  const helix = useMemo(() => {
    const pts: V3[] = [];
    const N = turns * 36;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * turns * 2 * Math.PI;
      pts.push([R_SOL * Math.cos(t), R_SOL * Math.sin(t), -L_SOL + (2 * L_SOL * i) / N]);
    }
    return pts;
  }, [turns]);
  const inside: [number, number][] = [
    [0, 0],
    [0.55, 0],
    [-0.55, 0],
    [0, 0.55],
    [0, -0.55],
  ];
  return (
    <>
      <Path points={helix} color={pal.orange} width={2.5} />
      <Arrow from={[0, -R_SOL, -L_SOL]} vec={[0.6, 0, 0]} color={pal.orange} radius={0.035} label="I" labelOffset={[0, 0, -0.3]} />
      {inside.map(([a, b]) => (
        <group key={`${a}${b}`}>
          <Path points={[[a, b, -L_SOL - 0.6], [a, b, L_SOL + 0.6]]} color={pal.cobalt} width={1.5} opacity={0.6} />
          <Arrow from={[a, b, -L_SOL + 0.4]} vec={[0, 0, 0.3]} color={pal.cobalt} radius={0.02} opacity={0.75} />
        </group>
      ))}
      <Point position={[0, 0, 0]} color={pal.ink} r={0.08} />
      <Label position={[-0.3, 0, -0.2]} tex="M" color={pal.ink} />
      <Arrow from={[0, 0, 0]} vec={[0, 0, len]} color={pal.cobalt} radius={0.045} label="\vec B" labelOffset={[0.3, 0, 0]} />
      <Point position={[2.4, 0, 0]} color={pal.ink} r={0.07} />
      <Label position={[2.4, 0, 0.35]} tex="\vec B = \vec 0" color={pal.ink} size={16} />
    </>
  );
}
