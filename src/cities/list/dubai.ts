import * as THREE from 'three';
import {
  Animator, M, beam, box, boat, car, cone, crosswalk, createBase, cylinder, dome, floodMat, group, lamp, mat, mergeStatic, patch, person, prism, profile, rng, road, row,
  waterMat, area, lampMaterial,
  scatter, shape, tree, windowMaterial, type Place,
} from '../../kit';
import type { CityScene } from '../types';
import CAMEL from '../shapes/camel.shape';
import DHOW from '../shapes/dhow.shape';

const SILVER = mat(0xdde5ec, { roughness: 0.25, metalness: 0.55 });
const GLASS_BLUE = mat(0x86a7c2, { roughness: 0.2, metalness: 0.55 });
const SAND = mat(0xe9cf9b, { tex: 'sand' });
const SAND_LIGHT = mat(0xf0dcae, { tex: 'sand' });
const DUNE = mat(0xe3bb7c, { tex: 'sand' });
const DUNE_DARK = mat(0xd5a869, { tex: 'sand' });
const SEA = waterMat(0x2fc0cc);
const LAKE = waterMat(0x3aa6d0);
const ROAD = mat(0x585d66, { roughness: 0.95, surface: 'road', tex: 'asphalt' });
const WHITE = mat(0xf8f6f0);
const WHITE_CONCRETE = mat(0xf8f6f0, { tex: 'concrete' });
const PLAZA = mat(0xcfc7b8, { tex: 'pavers' });
const PAVING = mat(0xc9c2b4, { tex: 'pavers' });
const LAWN = mat(0x8fb86a, { tex: 'grass' });
const PALM_ROAD = mat(0x6b6f76, { tex: 'asphalt' });
const TEAL = mat(0x19a7b3, { roughness: 0.3, metalness: 0.3 });
const GOLD = floodMat(0xe3b13c, 0xffa726, 0.9, { roughness: 0.3 });
const CAR_COLORS = [0xf2f2f0, 0xd9dde2, 0x2f343b, 0xc8433a, 0xe9c545, 0x3d6fb6];

/**
 * Burj Khalifa: tri-lobed (Y) plan around a hex core; three wings spiral-step back
 * as they rise, each ending at a different height, then a long needle (~25% of height).
 */
function burjKhalifa(p: Place): THREE.Group {
  const g = group(p);
  const levels = 18;
  const step = 0.5;
  const y0 = 0.3;
  const wingEnd = [13, 16, 18]; // first level at which each wing is gone
  const hex = mat(0xcfd9e2, { roughness: 0.3, metalness: 0.5 });
  g.add(cylinder(2.0, 2.1, 0.3, PLAZA, { segments: 6 }));
  // Hex core runs up the whole shaft, tapering, so it stays the tallest mass inside the stepped wings.
  g.add(cylinder(0.4, 0.62, levels * step + 0.01, hex, { y: y0, segments: 6 }));
  for (let k = 0; k < levels; k++) {
    const y = y0 + k * step;
    const m = k % 2 === 0 ? SILVER : GLASS_BLUE;
    const len = 1.75 - k * 0.085;
    const wid = 0.72 - k * 0.025;
    for (let j = 0; j < 3; j++) {
      if (k >= wingEnd[j]) continue;
      // Each level turns a little further, so the setbacks read as a spiral.
      const a = (j * 2 * Math.PI) / 3 + Math.PI / 6 + k * 0.035;
      const place = { x: (Math.sin(a) * len) / 2, z: (Math.cos(a) * len) / 2, ry: a };
      g.add(box(wid, step + 0.01, len, m, { ...place, y }));
      // Lit window band round the wing, the glow that makes the tower read at night.
      g.add(box(wid + 0.02, step * 0.5, len + 0.02, windowMaterial, { ...place, y: y + step * 0.25 }));
    }
  }
  const top = y0 + levels * step;
  g.add(cylinder(0.3, 0.38, 0.9, SILVER, { y: top, segments: 8 }));
  g.add(cylinder(0.14, 0.28, 1.3, M.steel, { y: top + 0.9, segments: 8 }));
  g.add(cylinder(0.02, 0.1, 1.2, M.steel, { y: top + 2.2, segments: 6 }));
  return g;
}

/** Burj Al Arab: billowing sail (convex leading edge), X-braced mast truss, cantilevered helipad. */
function burjAlArab(p: Place): THREE.Group {
  const g = group(p);
  g.add(cylinder(1.65, 1.75, 0.1, SAND, { segments: 28, y: 0.04 }));
  const hotel = group({ y: 0.14, ry: Math.PI / 4 });
  const top = 5.7;
  const mastX = -0.55;
  const pts: [number, number][] = [[mastX, 0], [mastX, top]];
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    pts.push([mastX + 2.5 * t + Math.sin(t * Math.PI) * 0.55, top * (1 - t)]);
  }
  hotel.add(profile(pts, 0.9, WHITE));
  const sailPts: [number, number][] = [[mastX + 0.45, 0.5], [mastX + 0.45, top - 1.2]];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    sailPts.push([mastX + 0.45 + 2.0 * t + Math.sin(t * Math.PI) * 0.4, (top - 1.2) * (1 - t) + 0.5 * t]);
  }
  // Translucent Teflon sail: pale by day, lit blue-violet at night.
  hotel.add(profile(sailPts, 0.96, floodMat(0xeef3f5, 0x7a6bff, 1.1, { roughness: 0.35 })));
  hotel.add(box(0.55, top, 1.1, TEAL, { x: mastX }));
  for (const sz of [-1, 1]) {
    const z = sz * 0.57;
    for (let k = 0; k < 6; k++) {
      const y0 = 0.3 + k * 0.85;
      hotel.add(beam([mastX - 0.3, y0, z], [mastX + 0.3, y0 + 0.85, z], 0.05, WHITE));
      hotel.add(beam([mastX + 0.3, y0, z], [mastX - 0.3, y0 + 0.85, z], 0.05, WHITE));
    }
  }
  for (let k = 1; k < 6; k++) hotel.add(box(0.7, 0.05, 1.2, WHITE, { x: mastX, y: k * 0.85 - 0.02 }));
  // Atrium glazing between the floor plates of the mast.
  for (let k = 0; k < 6; k++) hotel.add(box(0.57, 0.3, 1.12, windowMaterial, { x: mastX, y: 0.3 + k * 0.85 }));
  hotel.add(cylinder(0.02, 0.06, 0.6, M.steel, { x: mastX, y: top, segments: 6 }));
  // Helipad cantilevered off the spine, restaurant bulb below the sail.
  hotel.add(box(0.7, 0.07, 0.12, WHITE, { x: mastX - 0.5, y: 4.55 }));
  hotel.add(cylinder(0.34, 0.34, 0.06, WHITE, { x: mastX - 0.85, y: 4.6, segments: 20 }));
  hotel.add(cylinder(0.2, 0.2, 0.02, TEAL, { x: mastX - 0.85, y: 4.67, segments: 16 }));
  hotel.add(cylinder(0.4, 0.3, 0.3, windowMaterial, { x: mastX + 0.55, y: 3.45, segments: 16 }));
  hotel.add(box(1.9, 0.45, 1.3, WHITE, { x: 0.65 }));
  hotel.add(box(1.92, 0.18, 1.32, windowMaterial, { x: 0.65, y: 0.12 }));
  hotel.add(box(1.92, 0.08, 1.32, TEAL, { x: 0.65, y: 0.45 }));
  g.add(hotel);
  // Curved causeway to the shore.
  const pathPts: [number, number][] = [];
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    pathPts.push([Math.sin(t * Math.PI * 0.9) * 0.7, -1.5 - t * 2.1]);
  }
  for (let i = 0; i < pathPts.length - 1; i++) {
    const [ax, az] = pathPts[i];
    const [bx, bz] = pathPts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    g.add(box(0.34, 0.07, len + 0.04, WHITE_CONCRETE, { x: (ax + bx) / 2, z: (az + bz) / 2, y: 0.05, ry: Math.atan2(bx - ax, bz - az) }));
  }
  return g;
}

function ovalPts(a: number, b: number, n: number, rev = false): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = ((rev ? -i : i) / n) * Math.PI * 2;
    pts.push([Math.cos(t) * a, Math.sin(t) * b]);
  }
  return pts;
}

/** Museum of the Future: upright oval ring with a hollow eye, calligraphy-window band on both faces. */
function museumOfTheFuture(p: Place): THREE.Group {
  const g = group(p);
  g.add(dome(1.6, LAWN, { squash: 0.3, segments: 20 }));
  const cy = 2.0;
  const depth = 1.0;
  const ring = profile(ovalPts(1.1, 1.6, 40), depth, SILVER, { holes: [ovalPts(0.55, 1.0, 32, true)], y: cy });
  g.add(ring);
  const band = profile(ovalPts(0.98, 1.48, 40), depth + 0.04, windowMaterial, { holes: [ovalPts(0.68, 1.13, 32, true)], y: cy });
  g.add(band);
  // Calligraphy: slanted silver slits across the band, both faces.
  const n = 18;
  const rx = (0.98 + 0.68) / 2;
  const ry = (1.48 + 1.13) / 2;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    for (const sz of [-1, 1]) {
      const s = box(0.05, 0.3, 0.02, SILVER, { x: Math.cos(t) * rx, y: cy + Math.sin(t) * ry - 0.15, z: sz * (depth / 2 + 0.025) });
      s.rotation.z = t + Math.PI / 2 + 0.5;
      g.add(s);
    }
  }
  return g;
}

function dubaiFrame(p: Place): THREE.Group {
  const g = group(p);
  for (const sx of [-1.15, 1.15]) {
    g.add(box(0.5, 4.0, 0.5, GOLD, { x: sx }));
    g.add(box(0.36, 3.9, 0.36, windowMaterial, { x: sx, z: 0.1 }));
  }
  g.add(box(2.8, 0.55, 0.5, GOLD, { y: 3.55 }));
  g.add(box(2.0, 0.2, 0.52, windowMaterial, { y: 3.72 }));
  return g;
}

/** Stack of rotating floors, like the Cayan Tower. */
function twistTower(x: number, z: number, h: number, wall = SILVER): THREE.Group {
  const g = group({ x, z });
  const n = 12;
  for (let i = 0; i < n; i++) {
    const ry = (i / n) * (Math.PI / 2);
    g.add(box(0.9, h / n + 0.01, 0.9, i % 2 ? wall : GLASS_BLUE, { y: (h / n) * i, ry }));
    // Lit glazing band per floor plate.
    g.add(box(0.92, (h / n) * 0.4, 0.92, windowMaterial, { y: (h / n) * i + (h / n) * 0.3, ry }));
  }
  g.add(cylinder(0.02, 0.07, 0.5, M.steel, { y: h, segments: 6 }));
  return g;
}

/** Emirates Towers: twin triangular-plan towers with pyramidal crowns; the taller carries a spire. */
function emiratesTower(x: number, z: number, h: number, r: number, ry: number): THREE.Group {
  const g = group({ x, z, ry });
  const wall = mat(0xd5dde4, { roughness: 0.25, metalness: 0.55, flat: true });
  g.add(cylinder(r, r, h, wall, { segments: 3 }));
  const floors = Math.floor((h - 0.4) / 0.4);
  for (let f = 0; f < floors; f++) g.add(cylinder(r * 1.04, r * 1.04, 0.17, windowMaterial, { y: 0.2 + f * 0.4, segments: 3 }));
  g.add(cylinder(0.05, r * 0.98, 0.9, mat(0xaab8c4, { roughness: 0.3, metalness: 0.5, flat: true }), { y: h, segments: 3 }));
  g.add(cylinder(0.01, 0.04, 0.8, M.steel, { y: h + 0.9, segments: 5 }));
  return g;
}

/** Elevated Dubai Metro viaduct down the road median with a shuttle train on top. */
function metroLine(anim: Animator): THREE.Group {
  const g = group();
  const concrete = mat(0xbfb9ae, { tex: 'concrete' });
  g.add(box(19.6, 0.14, 0.6, concrete, { y: 1.2, z: 0.9 }));
  g.add(box(19.6, 0.05, 0.12, M.steel, { y: 1.34, z: 0.9 }));
  for (const x of [-8.6, -6.4, -4.4, -0.7, 1.2, 5.0, 7.0, 9.0]) g.add(box(0.14, 1.2, 0.14, concrete, { x, z: 0.9 }));
  // Train built along +z (the follow heading): three cars with lit window strips.
  const train = group({ y: 1.39 });
  const body = mat(0xe8ecef, { roughness: 0.4 });
  const stripe = mat(0xc8433a);
  for (let c = 0; c < 3; c++) {
    const z = (c - 1) * 0.58;
    train.add(box(0.32, 0.28, 0.54, body, { z }));
    train.add(box(0.33, 0.1, 0.46, windowMaterial, { z, y: 0.12 }));
    train.add(box(0.33, 0.04, 0.54, stripe, { z, y: 0.04 }));
  }
  mergeStatic(train);
  g.add(anim.follow(train, [[-9.6, 0.9], [9.6, 0.9]], 1.4, 0.2, true));
  return g;
}

type Crown = 'flat' | 'spire' | 'slant' | 'prongs' | 'dome' | 'wedge';

function glassTower(x: number, z: number, w: number, d: number, h: number, wall: THREE.Material, crown: Crown = 'flat', ry = 0): THREE.Group {
  const g = group({ x, z, ry });
  g.add(box(w, h, d, wall));
  const floors = Math.floor((h - 0.2) / 0.4);
  for (let f = 0; f < floors; f++) {
    g.add(box(w + 0.03, 0.17, d + 0.03, windowMaterial, { y: 0.2 + f * 0.4 }));
  }
  const steel = mat(0x9aa3ab);
  if (crown === 'spire') g.add(cylinder(0.02, 0.08, 0.7, M.steel, { y: h, segments: 6 }));
  if (crown === 'slant') g.add(box(w * 0.8, 0.25, d * 0.8, wall, { y: h }));
  if (crown === 'flat') g.add(box(w * 0.7, 0.2, d * 0.7, steel, { y: h }));
  if (crown === 'prongs') {
    // Twin blades, like a marina crown.
    g.add(box(w * 0.9, 0.12, d * 0.9, steel, { y: h }));
    for (const s of [-1, 1]) g.add(box(w * 0.22, 0.6, d * 0.8, wall, { y: h + 0.12, x: s * w * 0.3 }));
  }
  if (crown === 'dome') {
    g.add(box(w * 1.05, 0.1, d * 1.05, steel, { y: h }));
    g.add(dome(Math.min(w, d) * 0.45, SILVER, { y: h + 0.1, squash: 0.9, segments: 12 }));
    g.add(cylinder(0.015, 0.03, 0.45, M.steel, { y: h + 0.5, segments: 5 }));
  }
  if (crown === 'wedge') {
    g.add(profile([[-w / 2, 0], [w / 2, 0], [w / 2, 0.7], [-w / 2, 0]], d, wall, { y: h }));
  }
  return g;
}

// Rodin-baked camel (scripts/rodin/assets.ts), head toward +z. Parts: saddle blanket, body.
function camel(p: Place): THREE.Group {
  return shape(CAMEL, [M.red, mat(0xc08a4e)], { ...p, height: 1.0, smooth: true });
}

// Rodin-baked dhow (scripts/rodin/assets.ts), bow toward +z (the follow heading). Parts: hull and mast (tinted per boat), sail.
// The model is 1.68x as long as tall; sized to 1.25x `len` long so the lateen mast stays near the old height.
function dhow(color: number, len: number): THREE.Group {
  const g = shape(DHOW, [mat(color, { roughness: 0.8 }), mat(0xf2e8d0, { roughness: 0.9 })], { height: (len * 1.25) / DHOW.size[2], smooth: true });
  mergeStatic(g);
  return g;
}

function abra(x: number, z: number): THREE.Group {
  const g = group({ x, y: 0.05, z });
  g.add(boat({ color: 0x8a5a35, len: 0.7 }));
  g.add(box(0.34, 0.03, 0.5, mat(0x2f6fa8), { y: 0.3 }));
  for (const pz of [-0.18, 0.18]) for (const px of [-0.15, 0.15]) g.add(box(0.02, 0.2, 0.02, M.wood, { x: px, z: pz, y: 0.15 }));
  mergeStatic(g);
  return g;
}

/**
 * Palm Jumeirah: a trunk from the shore with 15 curved, tapering fronds of villas fanning from it, a crown disc, the
 * crescent breakwater around them and Atlantis at its apex. Local frame: x across, z from the shore (0) out to sea.
 * Overlapping sand slabs differ in height by more than 0.005.
 */
function palmJumeirah(cx: number, cz: number): THREE.Group {
  const g = group({ x: cx, z: cz });
  const TERRA = mat(0xd98c5f, { tex: 'plaster' });
  const ROOF = mat(0xb9654a, { tex: 'tile' });
  const CREAM = mat(0xefe3c8, { tex: 'plaster' });
  const VILLAS = [WHITE, TERRA, CREAM, ROOF];
  const ZC = 2.7; // crescent centre
  const A = 3.5; // crescent half-width
  const B = 2.7; // crescent depth
  const inside = (x: number, z: number) => z < 1.9 || (x / (A - 0.4)) ** 2 + ((z - ZC) / (B - 0.4)) ** 2 < 1;

  // Trunk with a median road and the crown disc.
  g.add(patch(0.36, 3.3, SAND, { h: 0.09, z: 1.5 }));
  g.add(patch(0.08, 3.0, PALM_ROAD, { z: 1.45, y: 0.09, h: 0.02 }));
  g.add(cylinder(0.34, 0.34, 0.096, SAND, { z: 3.0, segments: 16 }));
  g.add(cylinder(0.12, 0.12, 0.03, PALM_ROAD, { z: 3.0, y: 0.096, segments: 12 }));

  // Fronds: [attach z along the trunk, angle from the sea direction, side].
  const fronds: { z: number; th: number; side: number; cap: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const th = ((100 - i * 12) * Math.PI) / 180;
    const cap = 2.3 + 0.7 * Math.sin((i / 6) * Math.PI) + (i === 6 ? 0.2 : 0);
    for (const side of [-1, 1]) fronds.push({ z: 0.65 + i * 0.34, th, side, cap });
  }
  fronds.push({ z: 3.0, th: 0, side: 1, cap: 2.0 });

  fronds.forEach((f, fi) => {
    const h = 0.072 + (fi % 3) * 0.006;
    const kappa = f.th === 0 ? 0 : 0.2;
    const pts: { x: number; z: number; dx: number; dz: number }[] = [];
    let x = 0;
    let z = f.z;
    for (let s = 0; s <= f.cap; s += 0.1) {
      const phi = Math.max(f.th - kappa * s, 0.08 * (f.th === 0 ? 0 : 1));
      const dx = f.side * Math.sin(phi);
      const dz = Math.cos(phi);
      if (s > 0.35 && (!inside(x, z) || Math.abs(x) > 3.0)) break;
      pts.push({ x, z, dx, dz });
      x += dx * 0.1;
      z += dz * 0.1;
    }
    if (pts.length < 4) return;
    // Frond road from the trunk out to the tapered tip.
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    pts.forEach((p, i) => {
      const hw = 0.17 - 0.07 * (i / (pts.length - 1));
      left.push([p.x - p.dz * hw, p.z + p.dx * hw]);
      right.push([p.x + p.dz * hw, p.z - p.dx * hw]);
    });
    const e = pts[pts.length - 1];
    const tip: [number, number] = [e.x + e.dx * 0.1, e.z + e.dz * 0.1];
    g.add(area([...left, tip, ...right.reverse()], SAND, { h }));
    // Villas on both sides of the frond road.
    for (let i = 3; i < pts.length - 1; i += 2) {
      const p = pts[i];
      const ry = Math.atan2(p.dx, p.dz);
      [-1, 1].forEach((sd, k) => {
        const vx = p.x - p.dz * 0.075 * sd;
        const vz = p.z + p.dx * 0.075 * sd;
        g.add(box(0.07, 0.05, 0.1, VILLAS[(i + k + fi) % VILLAS.length], { x: vx, y: h, z: vz, ry }));
        if ((i + k + fi) % 2 === 0) g.add(box(0.074, 0.014, 0.104, windowMaterial, { x: vx, y: h + 0.016, z: vz, ry }));
      });
    }
    g.add(box(0.1, 0.07, 0.1, ROOF, { x: tip[0], y: h, z: tip[1] }));
    g.add(box(0.1, 0.02, 0.1, GOLD, { x: tip[0], y: h + 0.07, z: tip[1] }));
  });

  // Crescent breakwater: an elliptical arc, tapering to both ends.
  const arc = 106;
  const n = 30;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    const a = (t * arc * Math.PI) / 180;
    const w = 0.07 + 0.09 * Math.cos((t * Math.PI) / 2) ** 0.6;
    outer.push([Math.sin(a) * (A + w), ZC + Math.cos(a) * (B + w)]);
    inner.push([Math.sin(a) * (A - w), ZC + Math.cos(a) * (B - w)]);
  }
  g.add(area([...outer, ...inner.reverse()], SAND_LIGHT, { h: 0.07 }));
  // Crescent lights.
  for (let i = 1; i < n; i += 2) {
    const a = ((-1 + (2 * i) / n) * arc * Math.PI) / 180;
    g.add(box(0.03, 0.06, 0.03, lampMaterial, { x: Math.sin(a) * (A - 0.02), y: 0.07, z: ZC + Math.cos(a) * (B - 0.02) }));
  }

  // Atlantis at the apex: a pad, a base, two towers and the bridge between them.
  const pink = mat(0xe7a6a0, { tex: 'plaster' });
  const apex = ZC + B + 0.02;
  g.add(cylinder(0.6, 0.6, 0.085, SAND_LIGHT, { z: apex, segments: 20 }));
  g.add(box(1.0, 0.22, 0.42, pink, { z: apex, y: 0.085 }));
  for (const s of [-1, 1]) {
    g.add(box(0.3, 0.95, 0.32, pink, { x: s * 0.28, z: apex, y: 0.3 }));
    for (let k = 0; k < 6; k++) g.add(box(0.32, 0.05, 0.34, windowMaterial, { x: s * 0.28, z: apex, y: 0.42 + k * 0.14 }));
    g.add(box(0.22, 0.1, 0.24, WHITE, { x: s * 0.28, z: apex, y: 1.25 }));
  }
  g.add(box(0.5, 0.16, 0.3, WHITE, { z: apex, y: 0.95 }));
  g.add(box(0.46, 0.04, 0.32, GOLD, { z: apex, y: 1.11 }));
  g.add(box(0.7, 0.04, 0.16, windowMaterial, { z: apex + 0.27, y: 0.2 }));
  return g;
}

/** Dubai Mall: a long stone podium with a lit window band, a glass atrium roof and a forecourt. */
function dubaiMall(x: number, z: number): THREE.Group {
  const g = group({ x, z });
  g.add(patch(3.8, 2.0, PLAZA, { h: 0.03 }));
  const stone = mat(0xd9ccb0, { tex: 'stone' });
  g.add(box(3.2, 0.5, 1.3, stone, { y: 0.03 }));
  g.add(box(3.24, 0.14, 1.34, windowMaterial, { y: 0.16 }));
  g.add(box(3.3, 0.06, 1.4, mat(0xb9a98a, { tex: 'concrete' }), { y: 0.53 }));
  g.add(box(1.4, 0.22, 0.9, GLASS_BLUE, { y: 0.59 }));
  g.add(box(1.42, 0.04, 0.92, windowMaterial, { y: 0.7 }));
  for (const s of [-1, 1]) {
    g.add(box(0.5, 0.3, 0.5, stone, { x: s * 1.2, y: 0.59 }));
    g.add(box(0.52, 0.05, 0.52, windowMaterial, { x: s * 1.2, y: 0.72 }));
  }
  g.add(box(1.0, 0.1, 0.05, GOLD, { y: 0.28, z: 0.68 }));
  return g;
}

/** Motor yacht, bow toward +z (the follow heading). */
function yacht(color: number): THREE.Group {
  const g = group({ y: 0.05 });
  const hull = mat(color);
  g.add(prism([[-0.1, -0.3], [0.1, -0.3], [0.13, 0.08], [0, 0.34], [-0.13, 0.08]], 0.08, hull));
  g.add(box(0.2, 0.07, 0.3, WHITE, { y: 0.08, z: -0.04 }));
  g.add(box(0.21, 0.03, 0.2, windowMaterial, { y: 0.1, z: -0.04 }));
  g.add(box(0.14, 0.06, 0.16, WHITE, { y: 0.15, z: -0.06 }));
  g.add(box(0.015, 0.1, 0.015, M.steel, { y: 0.21, z: -0.1 }));
  mergeStatic(g);
  return g;
}

export default function build(): CityScene {
  const rand = rng(2024);
  const anim = new Animator();
  const root = group();
  root.add(createBase({ top: SAND, side: mat(0xd9b27c) }));

  root.add(patch(19.6, 6.4, SEA, { z: 6.6, h: 0.05 }));
  root.add(patch(19.6, 0.5, SAND_LIGHT, { z: 3.15, h: 0.07 }));
  // Pavement plaza strips.
  root.add(patch(19.6, 1.2, PAVING, { z: 2.5 }));

  // Sheikh Zayed Road.
  root.add(road(-9.8, 0.9, 9.8, 0.9, 1.9, { material: ROAD }));
  root.add(patch(19.6, 0.4, PAVING, { z: -0.55 }));
  root.add(row(-9.2, -0.2, 9.2, -0.2, 11, (x, z) => lamp({ x, z })));
  root.add(row(-9.2, 2.0, 9.2, 2.0, 11, (x, z) => lamp({ x, z })));

  // Burj Khalifa with its fountain lake.
  root.add(patch(6.6, 6.6, PLAZA, { x: -6.2, z: -4.6 }));
  root.add(patch(3.0, 3.2, LAWN, { x: -8.3, z: -8.2, h: 0.05 }));
  root.add(burjKhalifa({ x: -6.5, z: -6.8 }));
  root.add(patch(5.2, 2.6, mat(0xe9e2d2, { tex: 'pavers' }), { x: -5.4, z: -2.6, h: 0.06 }));
  root.add(patch(4.8, 2.2, LAKE, { x: -5.4, z: -2.6, h: 0.09 }));
  // Fountain show: jets of the lake rise and fall out of phase; they glow at night.
  const JET = floodMat(0xe9f6fb, 0x7fd0ff, 0.8);
  const jets: [number, number, number][] = [[-6.6, -2.6, 0.9], [-5.4, -2.6, 1.3], [-4.2, -2.6, 0.9], [-5.4, -3.2, 0.6], [-5.4, -2.0, 0.6],
    [-6.3, -3.1, 0.45], [-4.5, -3.1, 0.45], [-6.3, -2.1, 0.45], [-4.5, -2.1, 0.45]];
  jets.forEach(([x, z, h], i) => {
    const jet = cone(0.1, h, JET, { x, z, y: 0.08, segments: 8 });
    jet.userData.dynamic = true;
    anim.add((t) => jet.scale.set(1, 0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.3), 1));
    root.add(jet);
  });
  root.add(patch(0.3, 2.4, WHITE, { x: -7.9, z: -2.6, h: 0.1 }));
  root.add(patch(0.3, 2.4, WHITE, { x: -2.9, z: -2.6, h: 0.1 }));

  // Dubai Frame and Museum of the Future.
  root.add(patch(3.6, 2.4, LAWN, { x: -0.3, z: -6.8 }));
  root.add(dubaiFrame({ x: -0.3, z: -6.8, ry: Math.PI / 4 }));
  root.add(museumOfTheFuture({ x: 3.8, z: -3.0, ry: Math.PI / 4 }));
  root.add(dubaiMall(-0.2, -3.6));

  // Desert dunes with a camel.
  root.add(dome(2.6, DUNE, { x: 7.0, z: -7.2, squash: 0.45, segments: 20 }));
  root.add(dome(1.9, DUNE_DARK, { x: 7.8, z: -6.5, squash: 0.4, segments: 16 }));
  root.add(dome(1.6, DUNE, { x: 5.4, z: -8.2, squash: 0.35, segments: 16 }));
  // Caravan on the open sand strip in front of the east towers, walking along the road.
  const caravan: [number, number][] = [[7.2, -1.55], [9.4, -1.55], [9.4, -1.05], [7.2, -1.05]];
  for (const off of [0, 0.1]) {
    const c = camel({ x: 0, z: 0 });
    mergeStatic(c);
    root.add(anim.follow(c, caravan, 0.25, off, true));
  }
  root.add(tree({ x: 6.0, z: -4.6, kind: 'palm', s: 0.8 }));

  // Sheikh Zayed Road skyline.
  root.add(glassTower(1.2, -1.3, 1.0, 1.0, 4.8, mat(0x6f94b3, { roughness: 0.25, metalness: 0.5 }), 'spire'));
  root.add(glassTower(-1.4, -0.8, 0.9, 0.9, 3.2, SILVER, 'prongs'));
  root.add(twistTower(7.8, -3.2, 5.2));
  root.add(glassTower(9.1, -4.0, 0.8, 0.8, 3.4, mat(0xb8c6d1, { roughness: 0.3, metalness: 0.4 }), 'flat'));
  root.add(glassTower(6.2, -0.9, 0.9, 0.9, 3.8, mat(0x7fb4bd, { roughness: 0.25, metalness: 0.5 }), 'wedge'));
  root.add(glassTower(-9.0, -1.5, 0.8, 0.9, 2.6, SILVER, 'flat'));
  root.add(glassTower(-3.0, 2.7, 0.8, 0.8, 1.9, mat(0xd9cfbf), 'dome'));
  root.add(glassTower(0.4, 2.7, 0.9, 0.8, 2.2, mat(0x7fb4bd, { roughness: 0.25, metalness: 0.5 }), 'prongs'));
  root.add(glassTower(9.0, 2.6, 0.8, 0.8, 2.0, SILVER, 'wedge'));
  // Emirates Towers (interlocked triangles) on the back sand, clear of the Frame and the dunes.
  root.add(emiratesTower(1.9, -8.4, 6.4, 0.55, 0));
  root.add(emiratesTower(3.1, -6.9, 4.7, 0.5, Math.PI));
  root.add(metroLine(anim));
  // More Sheikh Zayed Road towers, varied in height and crown.
  root.add(glassTower(-2.7, -8.6, 0.9, 0.9, 4.4, mat(0x7c9fbd, { roughness: 0.25, metalness: 0.5 }), 'slant'));
  root.add(glassTower(-2.7, -6.3, 0.8, 0.8, 3.0, SILVER, 'prongs'));
  root.add(glassTower(4.4, -0.9, 0.8, 0.8, 2.8, mat(0x86a7c2, { roughness: 0.25, metalness: 0.5 }), 'spire'));
  root.add(glassTower(-6.0, 2.7, 0.8, 0.8, 2.0, mat(0xb8c6d1, { roughness: 0.3, metalness: 0.4 }), 'flat'));
  root.add(glassTower(5.0, 2.7, 0.7, 0.7, 1.7, mat(0x7fb4bd, { roughness: 0.25, metalness: 0.5 }), 'slant'));
  root.add(glassTower(-9.0, 2.6, 0.8, 0.8, 2.4, mat(0x6f94b3, { roughness: 0.25, metalness: 0.5 }), 'dome'));
  root.add(crosswalk(-2.6, 0.9, 1.9, { ry: Math.PI / 2 }));
  root.add(crosswalk(3.2, 0.9, 1.9, { ry: Math.PI / 2 }));
  // Date palms.
  root.add(row(-9.4, -0.6, -2.2, -0.6, 5, (x, z) => tree({ x, z, kind: 'palm', s: 0.8 })));
  root.add(row(2.0, 2.45, 8.0, 2.45, 4, (x, z) => tree({ x, z, kind: 'palm', s: 0.8 })));
  // Locals in white kandura and black abaya, mixed with tourists in cream, pastel and light blue.
  const ROBES = [0xf4f1ea, 0x1d1d22, 0xf4f1ea, 0xe8d9b8, 0x9cc4e4, 0xf1c9c0, 0x1d1d22, 0xb9d8c4];
  const emirati = (x: number, z: number, i: number) => person({ x, y: 0.04, z, color: ROBES[i % ROBES.length] });
  // Sidewalk strip on the north side of the road, clear of the date-palm trunks.
  const palmX = [-9.4, -7.55, -5.7, -3.85, -2.0];
  root.add(scatter({ x: -5.5, z: -0.575, w: 5.6, d: 0.25 }, 5, rand, emirati, (x, z) => palmX.some((px) => Math.hypot(x - px, z + 0.6) < 0.3)));
  // Burj plaza, north of the fountain lake: off the tower base, the lawn and the promenade loop.
  const onBurjBase = (x: number, z: number) => Math.hypot(x + 6.5, z + 6.8) < 2.4 || z < -6.4 || z > -4.55;
  root.add(scatter({ x: -6.2, z: -5.1, w: 6.4, d: 1.8 }, 7, rand, emirati, onBurjBase));
  // Promenade walkers circling the lake's north edge on the plaza paving.
  const promenade: [number, number][] = [[-8.4, -4.35], [-3.3, -4.35], [-3.3, -4.1], [-8.4, -4.1]];
  for (let i = 0; i < 5; i++) root.add(anim.follow(emirati(0, 0, i + 1), promenade, 0.22, i / 5, true));

  // Palm Jumeirah (left/front) and Burj Al Arab (right/front).
  root.add(palmJumeirah(-5.0, 3.5));
  root.add(burjAlArab({ x: 6.6, z: 7.0 }));

  // Traffic.
  const lanes: [number, number][][] = [
    [[-9.6, 0.5], [9.6, 0.5]],
    [[9.6, 1.35], [-9.6, 1.35]],
  ];
  lanes.forEach((path, li) => {
    for (let i = 0; i < 5; i++) {
      root.add(anim.follow(car({ y: 0.05, color: CAR_COLORS[(i + li * 2) % CAR_COLORS.length], taxi: i === 2 }), path, 1.5, i / 5 + li * 0.1));
    }
  });

  // Dhows and abra on the water.
  const loop: [number, number][] = [[0.2, 4.2], [3.2, 4.2], [3.2, 9.3], [0.2, 9.3]];
  root.add(anim.follow(dhow(0x8a5a35, 0.9), loop, 0.5, 0, true));
  root.add(anim.follow(dhow(0xa8703f, 0.8), loop, 0.5, 0.5, true));
  const loop2: [number, number][] = [[8.6, 4.3], [9.4, 4.3], [9.4, 9.4], [8.6, 9.4]];
  root.add(anim.follow(dhow(0x7a4d2e, 0.7), loop2, 0.4, 0.25, true));
  for (const [x, z] of [[-9.1, 4.2], [-1.4, 9.2]] as const) {
    root.add(anim.bob(abra(x, z), 0.015, 1.4));
  }
  // Marina yachts: two cruising the lane between the dhows and the Burj Al Arab.
  const yachtLoop: [number, number][] = [[3.85, 4.4], [4.85, 4.4], [4.85, 9.2], [3.85, 9.2]];
  root.add(anim.follow(yacht(0x27466b), yachtLoop, 0.55, 0, true));
  root.add(anim.follow(yacht(0xf2f2f0), yachtLoop, 0.55, 0.5, true));

  return { root, update: anim.update };
}
