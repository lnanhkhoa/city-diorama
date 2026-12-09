import * as THREE from 'three';
import {
  Animator, M, area, beam, box, building, bus, car, cone, createBase, crosswalk, cylinder, dome, floodMat, floorLinesGlass, gableRoof, group, lamp, lathe,
  mat, mergeStatic, patch, person, prism, profile, rng, road, row, scatter, sphere, tree, tube, waterMat, windowMaterial, type Place,
} from '../../kit';
import type { CityScene } from '../types';

type P2 = [number, number];
type V3 = THREE.Vector3;

const WATER = waterMat(0x3a96ab);
const PAVE = mat(0xd9d5cb, { roughness: 0.9, tex: 'pavers' });
const PROM = mat(0xcdc5b4, { tex: 'pavers' });
const PLAZA = mat(0xe4ded0, { tex: 'pavers' });
const DECK = mat(0xb48d62, { tex: 'plank' });
const SEAWALL = mat(0xa8a296, { tex: 'stone' });
const RD = mat(0x5b6169, { roughness: 0.95, surface: 'road', tex: 'asphalt' });
// White landmarks (Merlion, ArtScience, Flyer, SkyPark) are floodlit at night.
const WHITE = floodMat(0xf3f3ef, 0xe6efff, 0.55, { roughness: 0.45 });
const WHITE_FLAT = floodMat(0xf1f0ea, 0xfff0d8, 0.5, { roughness: 0.5, flat: true });
/** Carved recesses (mouth, eyes) on the all-white Merlion. */
const SHADE = mat(0x8f989d);
const SILVER = mat(0xcdd3d7, { roughness: 0.4, metalness: 0.35 });
const GLASSHOUSE = floodMat(0x8fb9c6, 0xcfeeff, 0.18, { roughness: 0.1 });
const CRYSTAL = mat(0xbcd3dc, { roughness: 0.15, metalness: 0.4, flat: true });
const RIB = mat(0xf2f2ee, { roughness: 0.5 });
// Supertrees: magenta steel branches over planted trunks, glowing at night.
const ST_STEEL = floodMat(0x8a5c97, 0xe070ff, 0.9, { roughness: 0.6 });
const ST_SKIN = floodMat(0x6a4a78, 0xa84dff, 0.6, { roughness: 0.7, flat: true });
const ST_TRUNK = mat(0x4f7c3b, { flat: true });
const BLOOM = mat(0xd76a9c);
const SKYWAY = floodMat(0xe6b13c, 0xffd070, 0.7, { roughness: 0.5 });
const ESPL_SHELL = floodMat(0x5f6f78, 0xffc777, 0.5, { roughness: 0.3 });
const ESPL_FIN = mat(0xaeb3b2, { roughness: 0.4, metalness: 0.4, flat: true });
const HELIX_STEEL = floodMat(0xd4dade, 0xb8f0ff, 0.6, { roughness: 0.35 });
const JET = mat(0xe3f4fb, { roughness: 0.15, transparent: true, opacity: 0.82, surface: 'none' });
const GRANITE = floodMat(0xbfbaae, 0xffc988, 0.4, { tex: 'stone' });
const GRANITE_DARK = mat(0xa7a297, { tex: 'stone' });
const TERRA = mat(0xc4673f, { roughness: 0.8, tex: 'tile' });
const SHOP_WALLS = [0xf3cfc6, 0xc3e0d2, 0xf4dfa0, 0xc4d6ea, 0xf3ebdc];
const SHUTTERS = [0x2f7a72, 0x8a4a3a, 0x2f5f95];
// Light tropical clothes.
const CLOTHES = [0xf4f4f0, 0x3d6fb6, 0xe8a33d, 0xd9534f, 0x6aa87c, 0x2f343b, 0xf2c6c2, 0x8fc7d9];
const UP = new THREE.Vector3(0, 1, 0);

/** Marina Bay: open to the front edge, quay walls on the other three sides. */
const BAY = { x0: -4.4, x1: 5.2, back: -3.3 };
/** Helix Bridge centre line: from `a` on the left quay, by the Flyer, to `b` beside the ArtScience Museum, bowing `bow` into the bay; `deck` is the slab's underside. */
const HELIX = { a: [BAY.x0, 7.6] as P2, b: [BAY.x1, -0.6] as P2, bow: 0.6, deck: 0.4 };
const HELIX_LEN = Math.hypot(HELIX.b[0] - HELIX.a[0], HELIX.b[1] - HELIX.a[1]);
/** People stand 1.4× the kit's size and vehicles 1.25×, so they read beside the landmarks. */
const FOLK = 1.4;
const WHEELS = 1.25;
const MBS_H = 7.4;
/** z of the hotel towers' bay face. */
const MBS_BAY = -7.6;
const MBS_X = [2.15, 4.75, 7.35];
/** Supertree Grove as [x, z, height]; the first is the tallest, on the round plaza. */
const GROVE: [number, number, number][] = [
  [7.85, -0.9, 3.3], [6.75, -3.3, 2.2], [8.8, -3.15, 2.6], [6.55, -1.75, 2.5], [9.1, -1.35, 2.1], [6.7, 0.45, 2.0], [8.95, 0.6, 2.7], [7.8, 1.85, 2.3],
];

// ---------------------------------------------------------------------------
// Geometry helpers

/**
 * Skin through rings of equal point count. Faces are wound outward from the mesh's centre, so ring direction does
 * not matter. Rings are closed loops unless `open`; `smooth` shares vertices for a curved skin, else faces are flat.
 */
function loft(rings: V3[][], material: THREE.Material, o: { smooth?: boolean; open?: boolean; capStart?: boolean; capEnd?: boolean } = {}): THREE.Mesh {
  const n = rings[0].length;
  const pts = rings.flat();
  const idx: number[] = [];
  const span = o.open ? n - 1 : n;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < span; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      idx.push(a, b, b + n, a, b + n, a + n);
    }
  }
  const cap = (r: number, flip: boolean) => {
    const c = pts.length;
    pts.push(rings[r].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(n));
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      idx.push(c, flip ? b : a, flip ? a : b);
    }
  };
  if (o.capStart) cap(0, true);
  if (o.capEnd) cap(rings.length - 1, false);
  // Signed volume about the centroid tells which way the faces are wound.
  const centre = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  const rel = pts.map((p) => p.clone().sub(centre));
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) volume += rel[idx[i]].dot(new THREE.Vector3().crossVectors(rel[idx[i + 1]], rel[idx[i + 2]]));
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
  geo.setIndex(idx);
  const out = o.smooth ? geo : geo.toNonIndexed();
  out.computeVertexNormals();
  const m = new THREE.Mesh(out, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Round tube through `points` whose radius runs from `r0` to `r1` (tails, water jets). */
function taperTube(points: V3[], r0: number, r1: number, material: THREE.Material, steps = 14): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(steps);
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const c = curve.getPointAt(i / steps);
    const r = r0 + ((r1 - r0) * i) / steps;
    return Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2;
      return c.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r);
    });
  });
  return loft(rings, material, { smooth: true, capStart: true, capEnd: true });
}

/** Ellipsoid centred on `c` with semi-axes `r·s`; `dir` turns its local Y axis. */
function blob(r: number, c: [number, number, number], material: THREE.Material, s: [number, number, number] = [1, 1, 1], dir?: V3, segments = 8): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, segments, Math.ceil(segments * 0.75)), material);
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.set(...c);
  m.scale.set(...s);
  if (dir) m.quaternion.setFromUnitVectors(UP, dir);
  return m;
}

/** Cylinder lying along the local X axis, centred on `c`. */
function axle(r: number, len: number, material: THREE.Material, c: [number, number, number], segments = 10): THREE.Mesh {
  const m = cylinder(r, r, len, material, { segments });
  m.geometry.translate(0, -len / 2, 0);
  m.rotation.z = Math.PI / 2;
  m.position.set(...c);
  return m;
}

/** Points on a horizontal arc as [x, z], from angle `a0` to `a1` (0 = +x, π/2 = +z). */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): P2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });
}

/** Closed horizontal circle at height `y`, as tube points. */
function circle(r: number, y: number, n: number, cx = 0, cz = 0): V3[] {
  return arc(cx, cz, r, 0, Math.PI * 2, n).map(([x, z]) => new THREE.Vector3(x, y, z));
}

function chamfer(w: number, d: number, c: number): P2[] {
  return [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]];
}

/** Radius at height `y` on a `[radius, height]` profile, as `lathe` takes it. */
function radiusOn(prof: P2[], y: number): number {
  let i = 0;
  while (i < prof.length - 2 && y > prof[i + 1][1]) i++;
  const [r0, y0] = prof[i];
  const [r1, y1] = prof[i + 1];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
}

/** Path with every corner cut into a short curve, so vehicles turn instead of snapping round. */
function roundCorners(path: P2[], r: number): P2[] {
  const out: P2[] = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const [px, pz] = path[i - 1];
    const [cx, cz] = path[i];
    const [nx, nz] = path[i + 1];
    const li = Math.hypot(cx - px, cz - pz);
    const lo = Math.hypot(nx - cx, nz - cz);
    const ax = cx - ((cx - px) / li) * r;
    const az = cz - ((cz - pz) / li) * r;
    const bx = cx + ((nx - cx) / lo) * r;
    const bz = cz + ((nz - cz) / lo) * r;
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const u = 1 - t;
      out.push([u * u * ax + 2 * u * t * cx + t * t * bx, u * u * az + 2 * u * t * cz + t * t * bz]);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

/** Low quay wall along a shoreline polyline. */
function quay(pts: P2[]): THREE.Group {
  const g = group();
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    g.add(box(0.07, 0.12, Math.hypot(bx - ax, bz - az) + 0.05, SEAWALL, { x: (ax + bx) / 2, z: (az + bz) / 2, ry: Math.atan2(bx - ax, bz - az) }));
  }
  return g;
}

/** Tower glass with a lit floor line per storey (about 0.2 units) over a height `h`. */
function storeyGlass(color: number, h: number): THREE.MeshStandardMaterial {
  const n = Math.round(h / 0.2);
  return floorLinesGlass(color, { height: h, first: 1 / n, step: 0.985 / n, count: n - 1, width: 0.28 / n }, { roughness: 0.25, metalness: 0.4 });
}

// ---------------------------------------------------------------------------
// Marina Bay Sands

function marinaBaySands(): THREE.Group {
  // Identity: three broad slab towers, each a vertical leg on the bay side and a curved leg behind it that lean
  // together over a tall atrium, carrying one ship-shaped SkyPark that cantilevers past the last tower.
  const g = group();
  const H = MBS_H;
  const W = 1.9;
  const glass = floorLinesGlass(0xa8bcc8, { height: H, first: 0.02, step: 0.0176, count: 55, width: 0.005 }, { roughness: 0.28, metalness: 0.4 });
  // Side elevation as [depth behind the bay face, height]. The legs meet at 45% of the height.
  const outer = (y: number) => 0.85 + 1.2 * Math.pow(1 - y / H, 3);
  const join = 0.45 * H;
  const atrium: P2[] = [[0.42, 0], [0.42, join - 0.35]];
  for (let k = 0; k <= 8; k++) {
    const y = join * (1 - k / 8);
    atrium.push([0.5 + 1.1 * Math.pow(1 - y / join, 1.6), y]);
  }
  const side: P2[] = [[0, 0], ...atrium];
  for (let i = 0; i <= 16; i++) side.push([outer((H * i) / 16), (H * i) / 16]);
  side.push([0, H]);
  const endWall = mat(0xe6e9ea, { roughness: 0.6, tex: 'concrete' });
  // ry = π/2 turns the profile's x into world -z, so depth runs back from the bay.
  for (const x of MBS_X) {
    g.add(profile(side, W, glass, { x, z: MBS_BAY, ry: Math.PI / 2 }));
    for (const s of [-1, 1]) {
      const ex = x + s * (W / 2 + 0.012);
      g.add(profile(side, 0.03, endWall, { x: ex, z: MBS_BAY, ry: Math.PI / 2 }));
      g.add(profile(atrium, 0.02, windowMaterial, { x: x + s * (W / 2 - 0.14), z: MBS_BAY, ry: Math.PI / 2 }));
      g.add(box(0.014, H * 0.5, 0.09, windowMaterial, { x: ex + s * 0.016, y: H * 0.47, z: MBS_BAY - 0.42 }));
    }
    g.add(box(W * 0.6, 0.04, 0.34, WHITE, { x, y: 0.5, z: MBS_BAY + 0.15 }));
  }
  // Glazed lobby running through the three atria.
  const lobby = MBS_X[2] - MBS_X[0];
  g.add(box(lobby, 0.7, 1.0, M.glass, { x: MBS_X[1], z: MBS_BAY - 1.0 }));
  g.add(box(lobby, 0.3, 1.02, windowMaterial, { x: MBS_X[1], y: 0.15, z: MBS_BAY - 1.0 }));
  g.add(box(lobby + 0.1, 0.04, 1.1, endWall, { x: MBS_X[1], y: 0.7, z: MBS_BAY - 1.0 }));

  // SkyPark: a hull under a wider deck, blunt stern, long tapering bow hanging beyond the last tower.
  const zs = MBS_BAY - 0.425;
  const hull = (x0: number, x1: number, hw: number, bow: number): P2[] => {
    const edge: P2[] = [];
    for (let i = 0; i <= 28; i++) {
      const x = x0 + ((x1 - x0) * i) / 28;
      const k = Math.min(1, (x - x0) / 0.5, (x1 - x) / bow);
      edge.push([x, hw * (0.3 + 0.7 * Math.sqrt(1 - (1 - k) ** 2))]);
    }
    return [...edge.map(([x, w]): P2 => [x, zs + w]), ...edge.reverse().map(([x, w]): P2 => [x, zs - w])];
  };
  const top = H + 0.4;
  g.add(prism(hull(1.1, 9.45, 0.52, 1.3), 0.17, SILVER, { y: H }));
  g.add(prism(hull(0.85, 9.75, 0.72, 1.6), 0.23, WHITE, { y: H + 0.17 }));
  g.add(prism(hull(0.95, 9.65, 0.66, 1.55), 0.02, DECK, { y: top }));
  // Infinity pool along the bay edge, palms along the back, a restaurant pavilion, gardens toward the bow.
  g.add(box(4.6, 0.03, 0.26, mat(0x58c4e0, { roughness: 0.12, metalness: 0.1 }), { x: 3.9, y: top + 0.005, z: zs + 0.48 }));
  for (const x of [1.5, 2.7, 3.9, 5.1, 6.3]) g.add(tree({ x, y: top + 0.02, z: zs - 0.42, s: 0.3, kind: 'palm' }));
  for (const [x, z] of [[7.9, 0.25], [8.5, -0.2], [9.0, 0.1]] as const) g.add(tree({ x, y: top + 0.02, z: zs + z, s: 0.3 }));
  g.add(box(0.8, 0.1, 0.44, M.glassDark, { x: 7.2, y: top + 0.02, z: zs - 0.1 }));
  g.add(box(0.95, 0.025, 0.6, WHITE, { x: 7.2, y: top + 0.12, z: zs - 0.1 }));
  // Planted beds under the palms and round the bow, and a row of sunshades by the pool.
  g.add(box(5.4, 0.015, 0.2, M.grassDark, { x: 3.9, y: top + 0.02, z: zs - 0.42 }));
  g.add(box(1.5, 0.015, 0.7, M.grassDark, { x: 8.45, y: top + 0.02, z: zs + 0.03 }));
  for (let i = 0; i < 9; i++) g.add(cone(0.06, 0.035, M.white, { x: 1.9 + i * 0.5, y: top + 0.07, z: zs + 0.22, segments: 6 }));

  // The Shoppes: a long, low podium on the waterfront under four curved roofs that rise toward the bay. It stands
  // clear of Bayfront Avenue behind it, so the road shows over its low back edge from the default corner.
  const front = -4.55;
  g.add(box(8.2, 0.5, 1.4, mat(0xdad8d1, { tex: 'concrete' }), { x: 5.2, z: front - 0.7 }));
  g.add(box(7.9, 0.34, 0.03, windowMaterial, { x: 5.2, y: 0.08, z: front + 0.01 }));
  for (let i = 0; i <= 20; i++) g.add(box(0.035, 0.44, 0.07, M.white, { x: 1.25 + i * 0.395, y: 0.04, z: front + 0.03 }));
  g.add(box(8.3, 0.035, 0.34, M.white, { x: 5.2, y: 0.47, z: front + 0.16 }));
  const shell: P2[] = [[0.68, 0]];
  for (let i = 0; i <= 10; i++) shell.push([0.68 - 0.136 * i, 0.04 + 0.38 * Math.sin((i / 10) * (Math.PI / 2))]);
  shell.push([-0.68, 0]);
  for (let i = 0; i < 4; i++) {
    const x = 2.025 + i * 2.12;
    g.add(profile(shell, 1.85, SILVER, { x, y: 0.5, z: front - 0.7, ry: Math.PI / 2 }));
    g.add(box(1.7, 0.28, 0.02, windowMaterial, { x, y: 0.56, z: front - 0.009 }));
    // Standing seams across each roof.
    for (const dx of [-0.62, -0.21, 0.21, 0.62]) g.add(profile(shell.map(([u, y]): P2 => [u, y && y + 0.012]), 0.025, M.steel, { x: x + dx, y: 0.5, z: front - 0.7, ry: Math.PI / 2 }));
  }
  return g;
}

/** ArtScience Museum: ten fingers of unequal height opening like a lotus over a lily pond; `tall` is the azimuth of the tallest. */
function artScience(x: number, z: number, tall: number): THREE.Group {
  const g = group({ x, z });
  g.add(cylinder(1.5, 1.5, 0.1, PROM, { segments: 32 }));
  g.add(tube(circle(1.5, 0.1, 32), 0.03, SEAWALL, { segments: 32 }));
  // Lily pond round a central island; the kerbs stand clear of the water so it keeps a hard edge.
  g.add(cylinder(1.2, 1.2, 0.03, WATER, { y: 0.1, segments: 32 }));
  g.add(tube(circle(1.2, 0.13, 32), 0.035, SEAWALL, { segments: 32 }));
  g.add(cylinder(0.62, 0.62, 0.08, PROM, { y: 0.1, segments: 20 }));
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const r = 0.74 + ((i * 0.37) % 0.36);
    g.add(cylinder(0.055, 0.055, 0.008, M.grassDark, { x: Math.cos(a) * r, y: 0.13, z: Math.sin(a) * r, segments: 6 }));
    if (i % 3 === 0) g.add(cone(0.025, 0.04, BLOOM, { x: Math.cos(a) * r, y: 0.138, z: Math.sin(a) * r, segments: 5 }));
  }
  // Glazed lobby and the raking columns that carry the bowl.
  const y0 = 0.62;
  g.add(cylinder(0.26, 0.26, y0 - 0.18, windowMaterial, { y: 0.18, segments: 12 }));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.add(beam([Math.cos(a) * 0.55, 0.18, Math.sin(a) * 0.55], [Math.cos(a + 0.31) * 0.3, y0, Math.sin(a + 0.31) * 0.3], 0.03, WHITE));
  }
  g.add(lathe([[0.05, y0 - 0.14], [0.3, y0 - 0.04], [0.4, y0 + 0.12], [0.32, y0 + 0.3], [0, y0 + 0.36]], WHITE, { segments: 16 }));
  // Each finger sweeps out and up, widening to a skylight that closes its tip.
  // A flat lens section, a tenth of the circle wide at every radius, so the fingers close into one bowl.
  const section: P2[] = [[-0.5, 0], [-0.33, -0.4], [0, -0.5], [0.33, -0.4], [0.5, 0], [0.33, 0.4], [0, 0.5], [-0.33, 0.4]];
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    const f = 0.5 + 0.5 * Math.cos(a - tall);
    const reach = 0.73 + 0.5 * f;
    const rise = 0.55 + 1.15 * f;
    const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const across = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const rings: V3[][] = [];
    const slope = new THREE.Vector3();
    const tip = new THREE.Vector3();
    for (let k = 0; k <= 7; k++) {
      const s = k / 7;
      slope.copy(radial).multiplyScalar(reach).addScaledVector(UP, rise * 1.8 * Math.pow(s, 0.8)).normalize();
      const normal = new THREE.Vector3().crossVectors(across, slope);
      const rho = 0.2 + reach * s;
      tip.copy(radial).multiplyScalar(rho).setY(y0 + 0.05 + rise * Math.pow(s, 1.8));
      const w = 0.1 + 0.58 * rho;
      const th = 0.14 + 0.1 * s;
      rings.push(section.map(([u, v]) => tip.clone().addScaledVector(across, u * w).addScaledVector(normal, v * th)));
    }
    g.add(loft(rings, WHITE, { smooth: true, capStart: true, capEnd: true }));
    const plug = (d: number) => rings[7].map((p) => p.clone().sub(tip).multiplyScalar(0.8).add(tip).addScaledVector(slope, d));
    g.add(loft([plug(-0.02), plug(0.012)], M.glassDark, { capEnd: true }));
  }
  return g;
}

// ---------------------------------------------------------------------------
// Merlion

/**
 * Lion head on an upright fish body with a curled tail, on a foot of wave crests, spouting into the bay. Faces local
 * +z, `s` times life size; the water it spouts into lies `drop` below its foot.
 */
function merlion(p: Place, s: number, drop: number): THREE.Group {
  const g = group(p);
  g.scale.setScalar(s);
  g.add(cylinder(0.4, 0.44, 0.12, mat(0xb9b3a6), { segments: 16 }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.add(blob(0.12, [Math.sin(a) * 0.25, 0.14, Math.cos(a) * 0.25 - 0.03], WHITE_FLAT, [1, 0.6, 1]));
  }
  const fig = group({ y: 0.14 });
  g.add(fig);
  // Fish body: chest pushed forward, neck back over the tail.
  const lean = (y: number) => 0.09 * Math.sin((Math.PI * y) / 0.8) + 0.06 * (y / 0.8) ** 2 - 0.03;
  const girth: P2[] = [[0.13, 0], [0.21, 0.1], [0.24, 0.28], [0.225, 0.5], [0.19, 0.68], [0.17, 0.8]];
  const body = Array.from({ length: 11 }, (_, k) => {
    const y = 0.08 * k;
    const r = radiusOn(girth, y);
    return Array.from({ length: 12 }, (_, j) => {
      const a = (j / 12) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * 0.9 + lean(y));
    });
  });
  fig.add(loft(body, WHITE_FLAT, { capStart: true, capEnd: true }));
  // Scales: staggered rows of small plates, each lifted at its lower edge like a shingle.
  for (let k = 0; k < 6; k++) {
    const y = 0.1 + k * 0.105;
    const r = radiusOn(girth, y) + 0.004;
    for (let j = 0; j < 12; j++) {
      const a = ((j + (k % 2) * 0.5) / 12) * Math.PI * 2;
      const plate = cylinder(0.062, 0.062, 0.014, WHITE_FLAT, { segments: 6 });
      plate.position.set(Math.sin(a) * r, y, Math.cos(a) * r * 0.9 + lean(y));
      plate.quaternion.setFromUnitVectors(UP, new THREE.Vector3(Math.sin(a), 0.35, Math.cos(a)).normalize());
      fig.add(plate);
    }
  }
  // Tail sweeping round behind and up, ending in a forked fin.
  fig.add(taperTube([
    new THREE.Vector3(0, 0.12, -0.1), new THREE.Vector3(0.1, 0.05, -0.34), new THREE.Vector3(0.2, 0.16, -0.5),
    new THREE.Vector3(0.2, 0.4, -0.55), new THREE.Vector3(0.13, 0.6, -0.48),
  ], 0.13, 0.05, WHITE_FLAT));
  fig.add(profile([[0, 0], [0.07, 0.03], [0.2, 0.22], [0.09, 0.16], [0.02, 0.26], [-0.06, 0.14], [-0.04, 0.02]], 0.03, WHITE_FLAT, { x: 0.13, y: 0.58, z: -0.46, ry: Math.PI / 2 }));
  // Head, in smooth stone against the faceted mane: skull and cheeks, a broad nose over two whisker pads, the jaw
  // dropped round an open mouth, brow ridges over carved eyes, ears.
  const stone = floodMat(0xf1f0ea, 0xfff0d8, 0.5, { roughness: 0.5 });
  const feature = (r: number, c: [number, number, number], scale?: [number, number, number], material: THREE.Material = stone) =>
    fig.add(blob(r, c, material, scale, undefined, 14));
  feature(0.2, [0, 1.0, 0.07], [1, 0.97, 1.05]);
  feature(0.062, [0, 1.005, 0.235], [0.85, 1.15, 1.3]);
  feature(0.04, [0, 0.968, 0.325], [1.25, 0.8, 0.8]);
  feature(0.07, [0, 0.815, 0.22], [1.15, 0.6, 1.1]);
  feature(0.055, [0, 0.868, 0.275], [1.2, 0.75, 1], SHADE);
  for (const side of [-1, 1]) {
    feature(0.068, [side * 0.052, 0.928, 0.285], [1, 0.85, 1.05]);
    feature(0.1, [side * 0.125, 0.94, 0.12], [0.85, 1, 0.9]);
    feature(0.055, [side * 0.085, 1.085, 0.2], [1.35, 0.5, 1]);
    feature(0.024, [side * 0.085, 1.04, 0.238], [1.25, 0.85, 0.6], SHADE);
    feature(0.05, [side * 0.145, 1.17, 0.04], [0.8, 1.15, 0.55]);
  }
  // Mane: three collars of locks swept back from the face, each lower and wider, and a ruff on the chest.
  for (let tier = 0; tier < 3; tier++) {
    const n = 9 + tier * 2;
    const r = 0.2 + tier * 0.03;
    for (let i = 0; i < n; i++) {
      const a = -2.25 + (4.5 * i) / (n - 1);
      const flow = new THREE.Vector3(Math.sin(a) * 0.7, Math.cos(a) * 0.5 - 0.45 - tier * 0.15, -0.75).normalize();
      fig.add(blob(0.07 + tier * 0.008, [Math.sin(a) * r, 1.0 + Math.cos(a) * r * 0.95 - tier * 0.04, 0.1 - tier * 0.11], WHITE_FLAT, [0.72, 1.55, 0.72], flow));
    }
  }
  const down = new THREE.Vector3(0, -1, 0.25).normalize();
  for (const [x, y, z] of [[0, 0.76, 0.2], [-0.09, 0.79, 0.16], [0.09, 0.79, 0.16]] as const) fig.add(blob(0.07, [x, y, z], WHITE_FLAT, [0.8, 1.4, 0.7], down));
  // Jet from the mouth, arcing out to the bay.
  g.add(taperTube([
    new THREE.Vector3(0, 1.01, 0.3), new THREE.Vector3(0, 1.07, 0.62), new THREE.Vector3(0, 0.93, 1.0),
    new THREE.Vector3(0, 0.5, 1.42), new THREE.Vector3(0, -drop / s, 1.68),
  ], 0.018, 0.04, JET, 16));
  g.add(dome(0.15, JET, { y: -drop / s - 0.01, z: 1.7, squash: 0.45, segments: 10 }));
  return g;
}

// ---------------------------------------------------------------------------
// Helix Bridge

/**
 * Point on the bridge's centre line at `t` (0 = left quay, 1 = right quay) and the horizontal normal there, which
 * points away from the bay.
 */
function helixFrame(t: number): { c: V3; n: V3 } {
  const [ax, az] = HELIX.a;
  const [bx, bz] = HELIX.b;
  const ux = (bx - ax) / HELIX_LEN;
  const uz = (bz - az) / HELIX_LEN;
  // (uz, -ux) is the chord's normal on the bay side: the bow goes that way.
  const off = HELIX.bow * Math.sin(Math.PI * t);
  const turn = (HELIX.bow * Math.PI * Math.cos(Math.PI * t)) / HELIX_LEN;
  return {
    c: new THREE.Vector3(ax + (bx - ax) * t + uz * off, 0, az + (bz - az) * t - ux * off),
    n: new THREE.Vector3(-(uz - ux * turn), 0, ux + uz * turn).normalize(),
  };
}

/** Line along the deck, `off` to one side of the centre, as a walking path. */
function helixLine(off: number, n: number): P2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = helixFrame(0.02 + (0.96 * i) / n);
    return [f.c.x + f.n.x * off, f.c.z + f.n.z * off];
  });
}

function helixBridge(): THREE.Group {
  // Identity: a curved deck carried inside two counter-wound steel helices tied by hoops, on raking piers, with
  // round viewing pods hung over the bay.
  const g = group();
  const len = HELIX_LEN;
  const top = HELIX.deck + 0.07;
  const slab = mat(0x9a948a, { tex: 'concrete' });
  const edge = (side: number): P2[] => Array.from({ length: 25 }, (_, i) => {
    const f = helixFrame(i / 24);
    return [f.c.x + f.n.x * 0.36 * side, f.c.z + f.n.z * 0.36 * side];
  });
  g.add(prism([...edge(1), ...edge(-1).reverse()], 0.07, slab, { y: HELIX.deck }));
  // The deck is a chord of the helix: the tubes pass under it and arch over the walkers.
  const axisY = top + 0.3;
  const onHelix = (t: number, a: number, r: number): V3 => {
    const f = helixFrame(t);
    return f.c.addScaledVector(f.n, Math.cos(a) * r).setY(axisY + Math.sin(a) * r);
  };
  const turns = len / 1.7;
  const n = Math.ceil(len / 0.09);
  for (const [r, phase, wind, th] of [[0.46, 0, 1, 0.03], [0.46, Math.PI, 1, 0.03], [0.4, Math.PI / 2, -1, 0.02], [0.4, -Math.PI / 2, -1, 0.02]] as const) {
    g.add(tube(Array.from({ length: n + 1 }, (_, i) => onHelix(i / n, wind * Math.PI * 2 * turns * (i / n) + phase, r)), th, HELIX_STEEL, { segments: n * 2 }));
  }
  for (let i = 1; i < 20; i++) {
    g.add(tube(Array.from({ length: 11 }, (_, k) => onHelix(i / 20, -0.7 + (k / 10) * (Math.PI + 1.4), 0.43)), 0.012, HELIX_STEEL, { segments: 12 }));
  }
  for (const t of [0.25, 0.5, 0.75]) {
    const { c, n: across } = helixFrame(t);
    g.add(cylinder(0.13, 0.15, 0.1, M.concrete, { x: c.x, z: c.z, segments: 10 }));
    for (const s of [-1, 1]) g.add(beam([c.x, 0.1, c.z], [c.x + across.x * 0.3 * s, HELIX.deck, c.z + across.z * 0.3 * s], 0.05, HELIX_STEEL));
    // Viewing pod on the bay side.
    const pod = c.clone().addScaledVector(across, -0.62);
    g.add(cylinder(0.34, 0.3, 0.06, slab, { x: pod.x, y: HELIX.deck + 0.015, z: pod.z, segments: 16 }));
    g.add(cylinder(0.34, 0.34, 0.09, M.glass, { x: pod.x, y: top + 0.005, z: pod.z, segments: 16, open: true }));
    g.add(beam([c.x, 0.1, c.z], [pod.x, HELIX.deck + 0.015, pod.z], 0.04, HELIX_STEEL));
  }
  // Landings: a platform on each quay with steps down along the promenade.
  for (const [[x, z], s] of [[HELIX.a, -1], [HELIX.b, 1]] as const) {
    const px = x + s * 0.2;
    g.add(box(0.4, top - 0.09, 0.9, M.concrete, { x: px, y: 0.09, z }));
    for (let i = 0; i < 4; i++) g.add(box(0.4, (top - 0.09) * (1 - (i + 1) / 5), 0.15, M.concrete, { x: px, y: 0.09, z: z + 0.525 + i * 0.15 }));
  }
  return g;
}

// ---------------------------------------------------------------------------
// Singapore Flyer

function flyer(p: Place, anim: Animator): THREE.Group {
  // Identity: a slender ladder-truss rim on cable spokes from a long spindle, capsules riding outside the rim, the
  // spindle held by a raking column each side and four stay cables, over a terminal the capsules pass between.
  const g = group(p);
  const R = 2.4;
  const hubY = 3.3;
  // Blue-grey rather than white, so the wheel reads against a pale day sky.
  const steel = floodMat(0xcbd6de, 0xbfe0ff, 0.7, { roughness: 0.4 });
  const cable = mat(0xc4ccd2, { roughness: 0.5 });
  const capsule = floodMat(0xb9dcea, 0xd8f4ff, 1.0, { roughness: 0.2 });
  const wheel = group({ y: hubY });
  const pt = (a: number, r: number): [number, number, number] => [0, Math.cos(a) * r, Math.sin(a) * r];
  const N = 56;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 1) / N) * Math.PI * 2;
    wheel.add(beam(pt(a0, R), pt(a1, R), 0.06, steel));
    wheel.add(beam(pt(a0, R - 0.2), pt(a1, R - 0.2), 0.045, steel));
    wheel.add(beam(pt(a0, R - 0.2), pt(a0, R), 0.03, steel));
    wheel.add(beam([i % 2 ? 0.3 : -0.3, 0, 0], pt(a0, R - 0.2), 0.012, cable));
  }
  wheel.add(axle(0.09, 0.84, steel, [0, 0, 0]));
  for (const x of [-0.3, 0.3]) wheel.add(axle(0.2, 0.05, steel, [x, 0, 0], 14));
  // A capsule is a cylinder on the wheel's own axis, so it reads level at every angle and can turn with the rim.
  for (let i = 0; i < 28; i++) {
    const a = ((i + 0.5) / 28) * Math.PI * 2;
    const c = pt(a, R + 0.17);
    wheel.add(axle(0.085, 0.36, capsule, c));
    for (const x of [-0.11, 0.11]) wheel.add(axle(0.095, 0.03, steel, [x, c[1], c[2]]));
    wheel.add(beam(pt(a, R), pt(a, R + 0.09), 0.04, steel));
  }
  mergeStatic(wheel);
  wheel.userData.dynamic = true;
  anim.add((_t, dt) => {
    wheel.rotation.x += dt * 0.045;
  });
  g.add(wheel);
  const terminal = mat(0xd9dcdc, { tex: 'concrete' });
  for (const s of [-1, 1]) {
    g.add(beam([s * 0.85, 0, 0], [s * 0.38, hubY, 0], 0.17, steel));
    for (const f of [-1, 1]) g.add(beam([s * 0.9, 0, f * 1.9], [s * 0.4, hubY - 0.05, 0], 0.03, cable));
    g.add(box(0.7, 0.5, 2.3, terminal, { x: s * 0.85 }));
    g.add(box(0.72, 0.26, 2.2, windowMaterial, { x: s * 0.85, y: 0.12 }));
    g.add(box(0.62, 0.035, 2.2, M.grassDark, { x: s * 0.85, y: 0.5 }));
  }
  g.add(box(1.0, 0.16, 1.5, terminal));
  return g;
}

// ---------------------------------------------------------------------------
// Esplanade

/**
 * One Esplanade shell: an egg-shaped glazed dome (semi-axes `a` long, `b` across, `c` high, narrowing toward +x by
 * `egg`) under a field of small aluminium sunshades, each standing off the glass along its normal.
 */
function esplanadeShell(p: Place, a: number, b: number, c: number, egg: number): THREE.Group {
  const g = group(p);
  const at = (th: number, ph: number): V3 => {
    const u = Math.sin(th) * Math.cos(ph);
    return new THREE.Vector3(a * u, 0.14 + c * Math.cos(th), b * Math.sin(th) * Math.sin(ph) * (1 - egg * u));
  };
  const rings = Array.from({ length: 11 }, (_, k) => {
    const th = 0.06 + ((Math.PI / 2 - 0.06) * k) / 10;
    return Array.from({ length: 28 }, (_, j) => at(th, (j / 28) * Math.PI * 2));
  });
  g.add(loft(rings, ESPL_SHELL, { smooth: true, capStart: true }));
  const base = cylinder(1, 1, 0.14, M.concrete, { segments: 28 });
  base.scale.set(a + 0.1, 1, b + 0.1);
  g.add(base);
  for (let k = 0; k < 13; k++) {
    const th = 0.2 + k * 0.1;
    const n = Math.max(6, Math.round(46 * Math.sin(th)));
    for (let j = 0; j < n; j++) {
      const ph = ((j + (k % 2) * 0.5) / n) * Math.PI * 2;
      const q = at(th, ph);
      const normal = at(th + 0.02, ph).sub(q).cross(at(th, ph + 0.02).sub(q)).normalize();
      if (normal.dot(q) < 0) normal.negate();
      const fin = cone(0.048, 0.045, ESPL_FIN, { segments: 3 });
      fin.position.copy(q).addScaledVector(normal, -0.008);
      fin.quaternion.setFromUnitVectors(UP, normal);
      g.add(fin);
    }
  }
  return g;
}

// ---------------------------------------------------------------------------
// Gardens by the Bay

/** Supertree: a planted trunk in a steel cage that flares into a trumpet of branches; `crown` adds the rooftop bar. */
function supertree(x: number, z: number, h: number, crown: boolean): THREE.Group {
  const g = group({ x, z });
  const y0 = 0.72 * h;
  const rc = 0.3 * h;
  const trunk: P2[] = [[0.2, 0], [0.14, 0.1 * h], [0.1, 0.4 * h], [0.1, 0.6 * h], [0.15, y0]];
  g.add(cylinder(0.3, 0.33, 0.07, SEAWALL, { segments: 12 }));
  g.add(lathe(trunk, ST_TRUNK, { segments: 10 }));
  // Flowering climbers on the trunk.
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const y = (0.08 + 0.6 * ((i * 0.618) % 1)) * h;
    const r = radiusOn(trunk, y) + 0.012;
    g.add(box(0.06, 0.07, 0.03, BLOOM, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: Math.PI / 2 - a }));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const at = (r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
    g.add(beam(at(0.21, 0), at(0.125, 0.4 * h), 0.022, ST_STEEL));
    g.add(beam(at(0.125, 0.4 * h), at(0.165, y0), 0.022, ST_STEEL));
  }
  // Canopy: branches rise steeply from the trunk, then spread to the rim; diagonals lace the outer panel.
  const B = 20;
  const r1 = 0.32 * rc + 0.1;
  const y1 = y0 + 0.6 * (h - y0);
  const node = (i: number, r: number, y: number): [number, number, number] => {
    const a = (i / B) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i < B; i++) {
    g.add(beam(node(i, 0.15, y0), node(i, r1, y1), 0.026, ST_STEEL));
    g.add(beam(node(i, r1, y1), node(i, rc, h), 0.022, ST_STEEL));
    g.add(beam(node(i, r1, y1), node(i + 1, rc, h), 0.012, ST_STEEL));
  }
  g.add(cylinder(r1, 0.15, y1 - y0, ST_SKIN, { y: y0, segments: 10, open: true }));
  g.add(tube(circle(rc, h, 20), 0.028, ST_STEEL, { segments: 40 }));
  g.add(tube(circle((r1 + rc) / 2, (y1 + h) / 2, 16), 0.014, ST_STEEL, { segments: 32 }));
  g.add(tube(circle(r1, y1, 12), 0.02, ST_STEEL, { segments: 24 }));
  if (crown) {
    g.add(cylinder(r1 * 0.95, r1 * 0.8, 0.1, windowMaterial, { y: y1 + 0.02, segments: 14 }));
    g.add(cylinder(r1, r1, 0.025, WHITE, { y: y1 + 0.12, segments: 14 }));
  }
  return g;
}

/**
 * Cooled conservatory: a glass shell over a lens-shaped plan (half-length `len` along local x, half-width `wid`),
 * `h` high and leaning toward +z by `peak`, under an arched steel rib at every station.
 */
function conservatory(p: Place, len: number, wid: number, h: number, peak: number): THREE.Group {
  const g = group(p);
  const arches = Array.from({ length: 15 }, (_, k) => {
    const u = -0.985 + (1.97 * k) / 14;
    const span = wid * Math.sqrt(1 - u * u);
    const crest = h * Math.pow(1 - u * u, 0.6);
    return Array.from({ length: 13 }, (_, j) => {
      const v = -1 + j / 6;
      return new THREE.Vector3(len * u, crest * Math.pow(1 - v * v, 0.55) * (1 + peak * v), span * v);
    });
  });
  g.add(loft(arches, GLASSHOUSE, { smooth: true, open: true, capStart: true, capEnd: true }));
  for (const arch of arches) g.add(tube(arch.map((q) => q.clone().setY(q.y + 0.008)), 0.009, RIB, { segments: 12 }));
  const foot = [...arches.map((a) => a[0]), ...arches.map((a) => a[12]).reverse(), arches[0][0]];
  g.add(tube(foot.map((q) => q.clone().setY(0.02)), 0.025, RIB, { segments: 40 }));
  return g;
}

// ---------------------------------------------------------------------------
// Downtown Core

/** UOB Plaza One: granite cubes stacked at alternating 45° turns under a flat octagonal cap. */
function uobPlaza(p: Place): THREE.Group {
  const g = group(p);
  const stone = mat(0xcfc8b9, { tex: 'stone' });
  let y = 0;
  for (const [w, top, turn] of [[1.45, 4.4, 0], [1.25, 7.0, 1], [1.05, 8.9, 0], [0.85, 10.0, 1]] as const) {
    g.add(building({ y, ry: (turn * Math.PI) / 4, w, d: w, h: top - y, wall: stone, windows: 'bands', floorH: 0.42, plain: true }));
    y = top;
  }
  g.add(cylinder(0.5, 0.5, 0.14, stone, { y, segments: 8, ry: Math.PI / 8 }));
  return g;
}

/** One Raffles Place: two aluminium-clad triangular towers of unequal height, a slot between their long faces. */
function oneRafflesPlace(p: Place): THREE.Group {
  const g = group(p);
  g.add(prism([[-0.8, -0.65], [0.7, -0.65], [-0.8, 0.75]], 10.2, storeyGlass(0xb4bcc3, 10.2)));
  g.add(prism([[0.8, 0.75], [-0.62, 0.75], [0.8, -0.5]], 8.4, storeyGlass(0x9fa9b2, 8.4)));
  return g;
}

/** Republic Plaza: a square shaft whose corners cut back in facets toward a narrower, turned top. */
function republicPlaza(p: Place): THREE.Mesh {
  const ring = (w: number, c: number, y: number): V3[] => chamfer(w, w, c).map(([x, z]) => new THREE.Vector3(x, y, z));
  const m = loft([ring(1.5, 0.04, 0), ring(1.5, 0.04, 5.6), ring(1.42, 0.36, 7.6), ring(1.3, 0.36, 9.0), ring(1.0, 0.46, 10.4)], storeyGlass(0x5d86a6, 10.4), { capEnd: true });
  m.position.set(p.x ?? 0, 0, p.z ?? 0);
  return m;
}

/** CapitaSpring: a glass shaft behind white vertical fins that part for a sky garden at mid-height and at the crown. */
function capitaSpring(p: Place): THREE.Group {
  const g = group(p);
  const h = 10.3;
  const w = 1.3;
  const d = 1.1;
  g.add(prism(chamfer(w, d, 0.12), h, storeyGlass(0x8ea9b6, h)));
  for (const [y0, y1] of [[3.5, 4.3], [9.3, 10.0]] as const) g.add(prism(chamfer(w + 0.03, d + 0.03, 0.12), y1 - y0, M.grassDark, { y: y0 }));
  for (const [y0, y1] of [[0.5, 3.5], [4.3, 9.3]] as const) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) g.add(box(0.03, y1 - y0, 0.05, M.white, { x: -w / 2 + 0.14 + (i * (w - 0.28)) / 7, y: y0, z: s * (d / 2 + 0.02) }));
      for (let i = 0; i < 7; i++) g.add(box(0.05, y1 - y0, 0.03, M.white, { x: s * (w / 2 + 0.02), y: y0, z: -d / 2 + 0.14 + (i * (d - 0.28)) / 6 }));
    }
  }
  g.add(prism(chamfer(w - 0.2, d - 0.2, 0.1), 0.25, M.white, { y: h }));
  return g;
}

/** The Sail @ Marina Bay: a slim glass tower with one straight edge and one curving in to a narrow top. */
function sailTower(p: Place, h: number, dir: 1 | -1): THREE.Mesh {
  const pts: P2[] = [[0, 0]];
  for (let i = 0; i <= 12; i++) pts.push([dir * (0.22 + 0.72 * (1 - Math.pow(i / 12, 2.2))), (h * i) / 12]);
  pts.push([0, h]);
  return profile(pts, 0.75, storeyGlass(0xa9c5d3, h), p);
}

/** Fullerton Hotel: a grey granite palazzo, a two-storey Doric colonnade over a rusticated base, attic and cornice. */
function fullerton(p: Place, w: number, d: number): THREE.Group {
  const g = group(p);
  g.add(box(w, 0.4, d, GRANITE_DARK));
  g.add(box(w - 0.24, 0.78, d - 0.24, GRANITE_DARK, { y: 0.4 }));
  g.add(box(w + 0.06, 0.12, d + 0.06, GRANITE, { y: 1.18 }));
  g.add(box(w, 0.36, d, GRANITE, { y: 1.3 }));
  g.add(box(w + 0.1, 0.05, d + 0.1, GRANITE, { y: 1.66 }));
  g.add(box(w - 0.3, 0.06, d - 0.3, mat(0x9a9a96, { tex: 'concrete' }), { y: 1.71 }));
  // Glazed atrium over the old courtyard.
  g.add(gableRoof(w * 0.5, d * 0.34, 0.14, windowMaterial, { y: 1.77 }));
  for (const [len, off, ry] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]] as const) {
    const face = group({ ry });
    const n = Math.round(len / 0.22);
    const bay = (len - 0.12) / n;
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + 0.06 + bay * i;
      face.add(cylinder(0.04, 0.045, 0.78, GRANITE, { x, y: 0.4, z: off - 0.05, segments: 8 }));
      if (i === n) break;
      face.add(box(0.09, 0.5, 0.02, windowMaterial, { x: x + bay / 2, y: 0.52, z: off - 0.115 }));
      face.add(box(0.07, 0.14, 0.02, windowMaterial, { x: x + bay / 2, y: 1.4, z: off + 0.005 }));
      face.add(box(0.08, 0.2, 0.02, M.dark, { x: x + bay / 2, y: 0.12, z: off + 0.005 }));
    }
    g.add(face);
  }
  // The old lighthouse lantern on the roof.
  g.add(cylinder(0.07, 0.09, 0.2, M.white, { x: w / 2 - 0.4, y: 1.77, z: d / 2 - 0.4, segments: 8 }));
  g.add(dome(0.08, TERRA, { x: w / 2 - 0.4, y: 1.97, z: d / 2 - 0.4, segments: 8 }));
  return g;
}

/** Boat Quay shophouse terrace of `n` units facing +z: five-foot way, louvred shutters, tiled roofs between party walls. */
function shophouses(p: Place, n: number): THREE.Group {
  const g = group(p);
  const w = 0.62;
  const d = 1.15;
  const gh = 0.42;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w;
    const wall = mat(SHOP_WALLS[i % SHOP_WALLS.length], { tex: 'plaster' });
    const shutter = mat(SHUTTERS[(i * 2 + 1) % SHUTTERS.length]);
    const top = 1.24 + (i % 3 === 1 ? 0.1 : 0);
    // Five-foot way: the ground floor sits back behind two piers, its shopfront lit.
    g.add(box(w, gh, d - 0.2, wall, { x, z: -0.1 }));
    g.add(box(w - 0.14, gh - 0.1, 0.02, windowMaterial, { x, y: 0.03, z: d / 2 - 0.19 }));
    for (const s of [-1, 1]) g.add(box(0.07, gh, 0.07, M.white, { x: x + s * (w / 2 - 0.035), z: d / 2 - 0.035 }));
    g.add(box(w, top - gh, d, wall, { x, y: gh }));
    for (let f = 0; f < 2; f++) {
      const y = gh + 0.09 + f * 0.38;
      for (const k of [-1, 0, 1]) {
        g.add(box(0.15, 0.25, 0.02, shutter, { x: x + k * 0.19, y, z: d / 2 + 0.002 }));
        g.add(box(0.07, 0.25, 0.02, windowMaterial, { x: x + k * 0.19, y, z: d / 2 + 0.008 }));
      }
      g.add(box(w, 0.035, 0.05, M.white, { x, y: y - 0.045, z: d / 2 + 0.012 }));
    }
    g.add(box(w + 0.02, 0.06, 0.07, M.white, { x, y: top - 0.06, z: d / 2 + 0.02 }));
    g.add(gableRoof(w, d + 0.1, 0.3, TERRA, { x, y: top }));
    g.add(box(0.05, 0.2, d + 0.14, M.white, { x: x - w / 2, y: top - 0.02 }));
  }
  g.add(box(0.05, 0.2, d + 0.14, M.white, { x: (n / 2) * w, y: 1.22 }));
  return g;
}

/** Lau Pa Sat: an octagonal cast-iron market hall, open sided under tiled roofs, with a clock tower at its centre. */
function lauPaSat(p: Place): THREE.Group {
  const g = group(p);
  const iron = floodMat(0xe9e4d6, 0xffd08a, 0.35);
  const roof = mat(0x8f4a36, { roughness: 0.8, flat: true, tex: 'tile' });
  g.add(cylinder(0.78, 0.78, 0.05, PLAZA, { segments: 8 }));
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    g.add(cylinder(0.02, 0.02, 0.36, iron, { x: Math.cos(a) * 0.7, y: 0.05, z: Math.sin(a) * 0.7, segments: 5 }));
  }
  g.add(cylinder(0.5, 0.5, 0.3, windowMaterial, { y: 0.05, segments: 8 }));
  g.add(cylinder(0.36, 0.82, 0.26, roof, { y: 0.41, segments: 8 }));
  g.add(cylinder(0.34, 0.34, 0.12, iron, { y: 0.67, segments: 8 }));
  g.add(cylinder(0.12, 0.42, 0.18, roof, { y: 0.79, segments: 8 }));
  g.add(box(0.17, 0.42, 0.17, iron, { y: 0.95 }));
  for (const [x, z] of [[0, 0.09], [0.09, 0], [0, -0.09], [-0.09, 0]] as const) g.add(box(x ? 0.012 : 0.1, 0.1, x ? 0.1 : 0.012, M.white, { x, y: 1.22, z }));
  g.add(cone(0.14, 0.3, roof, { y: 1.37, segments: 4, ry: Math.PI / 4 }));
  return g;
}

/** Bumboat: a low wooden hull under a canopy on posts. */
function bumboat(color: number): THREE.Group {
  const g = group({ y: 0.05 });
  const l = 0.8;
  g.add(profile([[-l / 2, 0.06], [l / 2, 0.06], [l / 2 - 0.08, -0.02], [-l / 2 + 0.12, -0.02]], 0.24, mat(color, { roughness: 0.5, surface: 'none' }), { ry: Math.PI / 2 }));
  g.add(box(0.25, 0.02, l * 0.92, M.wood, { y: 0.06 }));
  for (const sx of [-0.1, 0.1]) for (const sz of [-0.22, 0.22]) g.add(box(0.015, 0.12, 0.015, M.dark, { x: sx, y: 0.08, z: sz }));
  g.add(box(0.26, 0.02, 0.56, mat(0xc8433a, { surface: 'none' }), { y: 0.2 }));
  mergeStatic(g);
  return g;
}

export default function build(): CityScene {
  const rand = rng(65);
  const anim = new Animator();
  const root = group();
  root.add(createBase({ top: PAVE, side: mat(0xc7a97f) }));
  const { x0, x1, back } = BAY;

  // Marina Bay and its promenades, 0.04 above the water behind a quay wall.
  root.add(area([[x0, back], [x1, back], [x1, 9.8], [x0, 9.8]], WATER, { h: 0.05 }));
  root.add(patch(0.7, 13.6, PROM, { x: x0 - 0.35, z: 3.0, h: 0.09 }));
  root.add(patch(0.7, 13.6, PROM, { x: x1 + 0.35, z: 3.0, h: 0.09 }));
  root.add(patch(x1 - x0, 0.5, PROM, { x: (x0 + x1) / 2, z: back - 0.25, h: 0.09 }));
  const corner = arc(x0 + 0.8, back + 0.8, 0.8, Math.PI, 1.5 * Math.PI, 8);
  root.add(area([[x0, back], ...corner], PROM, { h: 0.09 }));
  root.add(quay([[x0, 9.8], [x0, HELIX.a[1] + 0.5]]));
  root.add(quay([[x0, HELIX.a[1] - 0.5], [x0, 1.21]]));
  root.add(quay([[x0, 0.79], [x0, -0.17]]));
  root.add(quay([[x0, -1.83], ...corner, [3.05, back]]));
  root.add(quay([[x1, -1.3], [x1, HELIX.b[1] - 0.45]]));
  root.add(quay([[x1, HELIX.b[1] + 0.45], [x1, 9.8]]));

  // One road through the tile: up the left bank, along the back of the bay, then behind The Shoppes.
  root.add(road(-5.6, -3.8, -5.6, 10, 1.0, { material: RD }));
  root.add(road(-6.1, -4.3, 0.95, -4.3, 1.0, { material: RD }));
  root.add(road(0.45, -4.8, 0.45, -7.45, 1.0, { material: RD }));
  root.add(road(-0.05, -6.95, 10, -6.95, 1.0, { material: RD }));
  root.add(crosswalk(-5.6, 0.3, 1.0));
  root.add(crosswalk(-5.6, 2.55, 1.0));
  root.add(crosswalk(-5.6, HELIX.a[1], 1.0));
  root.add(crosswalk(-2.0, -4.3, 1.0, { ry: Math.PI / 2 }));
  root.add(crosswalk(3.45, -6.95, 1.0, { ry: Math.PI / 2 }));

  // Downtown Core along the back-left: the tall towers behind, Boat Quay shophouses and Lau Pa Sat on the street.
  root.add(uobPlaza({ x: -8.55, z: -8.6 }));
  root.add(oneRafflesPlace({ x: -6.7, z: -8.7 }));
  root.add(republicPlaza({ x: -4.7, z: -8.6 }));
  root.add(capitaSpring({ x: -2.75, z: -8.55 }));
  // Marina Bay Financial Centre: a glass tower with a raked crown.
  root.add(profile([[-0.6, 0], [0.6, 0], [0.6, 8.0], [-0.6, 8.9]], 1.2, storeyGlass(0x86a8bd, 8.9), { x: -0.95, z: -8.7 }));
  root.add(sailTower({ x: -3.42, z: -7.15 }, 9.0, 1));
  root.add(sailTower({ x: -1.3, z: -7.25 }, 7.6, -1));
  const offices: [x: number, z: number, w: number, d: number, h: number, wall: number, windows: 'grid' | 'bands'][] = [
    [-8.95, -6.95, 1.0, 1.0, 4.6, 0xd9d3c6, 'bands'], [-7.5, -7.0, 1.2, 1.0, 6.3, 0x9fb0bb, 'bands'], [-5.9, -7.1, 1.0, 0.9, 4.9, 0xe3ddd0, 'grid'],
    [-4.45, -7.05, 1.1, 0.9, 5.7, 0x8fb4cf, 'bands'], [-8.3, -5.35, 1.7, 1.0, 5.5, 0xcfc6b4, 'bands'], [-6.9, -5.4, 0.9, 0.9, 3.2, 0xe3ddd0, 'grid'],
  ];
  for (const [x, z, w, d, h, wall, windows] of offices) {
    root.add(building({ x, z, w, d, h, wall: mat(wall, { tex: 'concrete' }), windows, floorH: 0.45, plain: true }));
    root.add(box(w * 0.5, 0.22, d * 0.5, M.concrete, { x, y: h, z }));
  }
  root.add(shophouses({ x: -4.1, z: -5.52 }, 6));
  root.add(lauPaSat({ x: -1.15, z: -5.75 }));
  root.add(patch(3.4, 1.0, M.grass, { x: -7.95, z: -4.15 }));
  for (const x of [-9.2, -8.1, -7.0]) root.add(tree({ x, z: -4.15, s: 0.85, kind: 'umbrella' }));

  // Marina Bay Sands behind its waterfront: the event plaza, the Apple sphere and the crystal pavilion afloat.
  root.add(marinaBaySands());
  root.add(patch(4.95, 0.75, PLAZA, { x: 3.425, z: -4.175, h: 0.09 }));
  for (const x of [1.5, 2.3, 3.1]) root.add(tree({ x, y: 0.09, z: -4.05, s: 0.55, kind: 'palm' }));
  for (const [x, z] of [[8.9, -8.2], [9.3, -9.2]] as const) root.add(tree({ x, z, s: 0.8 }));
  root.add(cylinder(0.42, 0.42, 0.1, PROM, { x: 1.5, z: -2.5, segments: 20 }));
  root.add(box(0.14, 0.1, 0.45, PROM, { x: 1.5, z: -3.1 }));
  root.add(sphere(0.36, GLASSHOUSE, { x: 1.5, y: -0.02, z: -2.5, segments: 16 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    root.add(tube(Array.from({ length: 7 }, (_, k) => {
      const th = 0.2 + k * 0.36;
      return new THREE.Vector3(1.5 + Math.cos(a) * Math.sin(th) * 0.365, 0.34 + Math.cos(th) * 0.365, -2.5 + Math.sin(a) * Math.sin(th) * 0.365);
    }), 0.008, RIB, { segments: 10 }));
  }
  root.add(cylinder(0.07, 0.07, 0.02, M.dark, { x: 1.5, y: 0.695, z: -2.5, segments: 10 }));
  root.add(box(0.85, 0.1, 0.55, PROM, { x: 2.65, z: -2.75 }));
  root.add(box(0.14, 0.1, 0.3, PROM, { x: 2.65, z: -3.15 }));
  root.add(cylinder(0.12, 0.3, 0.32, CRYSTAL, { x: 2.52, y: 0.1, z: -2.78, segments: 5 }));
  root.add(cone(0.2, 0.42, CRYSTAL, { x: 2.85, y: 0.1, z: -2.72, segments: 4, ry: 0.5 }));
  root.add(artScience(4.35, -2.55, 2.47));

  // Left bank from the back: the Fullerton behind the Merlion, the Esplanade, then the Flyer at the Helix Bridge.
  root.add(patch(3.5, 2.7, PLAZA, { x: -7.95, z: -2.25, h: 0.03 }));
  root.add(fullerton({ x: -8.0, z: -2.25 }, 3.0, 2.4));
  // The Merlion, well over life size, on a bastion out in the bay, with a viewing jetty facing it.
  root.add(cylinder(1.0, 1.0, 0.13, PROM, { x: -3.85, z: -1.0, segments: 28 }));
  root.add(tube(arc(-3.85, -1.0, 0.98, -2.1, 2.1, 20).map(([x, z]) => new THREE.Vector3(x, 0.13, z)), 0.02, SEAWALL, { segments: 24 }));
  root.add(merlion({ x: -3.55, y: 0.13, z: -1.0, ry: Math.PI / 2 }, 1.6, 0.08));
  root.add(box(1.8, 0.11, 0.42, DECK, { x: -3.5, z: 1.0 }));
  root.add(box(0.6, 0.11, 1.1, DECK, { x: -2.3, z: 0.65 }));
  root.add(patch(3.5, 0.9, M.grass, { x: -7.95, z: -0.45 }));
  root.add(patch(3.5, 5.0, PLAZA, { x: -7.95, z: 2.5, h: 0.03 }));
  root.add(esplanadeShell({ x: -7.95, z: 1.25 }, 1.15, 0.95, 0.95, 0.2));
  root.add(esplanadeShell({ x: -8.0, z: 3.75, ry: 0.12 }, 1.3, 0.9, 0.85, 0.25));
  root.add(box(1.3, 0.34, 0.8, M.glass, { x: -8.2, z: 2.5 }));
  root.add(box(1.4, 0.03, 0.9, M.white, { x: -8.2, y: 0.34, z: 2.5 }));
  root.add(patch(3.5, 4.4, M.grass, { x: -7.95, z: 7.5 }));
  root.add(cylinder(1.95, 1.95, 0.05, PLAZA, { x: -7.85, z: 7.75, segments: 28 }));
  root.add(flyer({ x: -7.85, z: 7.75, ry: -Math.PI / 4 }, anim));
  for (const z of [-0.45, 5.25, 9.3]) root.add(tree({ x: -6.45, z, s: 0.9, kind: 'umbrella' }));
  root.add(tree({ x: -9.3, z: -0.45, s: 0.9, kind: 'umbrella' }));
  root.add(helixBridge());
  // The Float: a floating stage with a football pitch, moored off the promenade inside the bridge.
  root.add(box(1.7, 0.1, 2.0, SEAWALL, { x: -3.45, z: 3.2 }));
  root.add(box(1.5, 0.012, 1.8, floodMat(0x6fb85a, 0xdfffc8, 0.2), { x: -3.45, y: 0.1, z: 3.2 }));
  for (const z of [2.4, 3.2, 4.0]) root.add(box(1.3, 0.004, 0.02, M.roadLine, { x: -3.45, y: 0.112, z }));
  for (const x of [-4.1, -2.8]) root.add(box(0.02, 0.004, 1.62, M.roadLine, { x, y: 0.112, z: 3.2 }));
  root.add(tube(circle(0.22, 0.112, 16, -3.45, 3.2), 0.007, M.roadLine, { segments: 16 }));
  root.add(box(0.12, 0.1, 0.3, SEAWALL, { x: -4.35, z: 3.2 }));

  // Right bank: Gardens by the Bay. The Supertree Grove beside Marina Bay Sands, then the two conservatories.
  root.add(patch(3.8, 14.3, M.grass, { x: 7.85, z: 2.6 }));
  const [gx, gz] = GROVE[0];
  root.add(cylinder(1.2, 1.2, 0.05, PLAZA, { x: gx, z: gz, segments: 28 }));
  root.add(patch(1.0, 0.3, PLAZA, { x: 6.4, z: gz, h: 0.05 }));
  root.add(patch(0.3, 2.7, PLAZA, { x: gx, z: 1.55, h: 0.05 }));
  root.add(patch(1.0, 0.3, PLAZA, { x: 6.4, z: 7.6, h: 0.05 }));
  GROVE.forEach(([x, z, h], i) => root.add(supertree(x, z, h, i === 0)));
  // OCBC Skyway: a walkway slung between two trees, round the front of the tallest.
  const way = new THREE.CatmullRomCurve3([new THREE.Vector3(6.68, 1.5, -1.7), new THREE.Vector3(6.85, 1.5, -0.35), new THREE.Vector3(7.5, 1.5, 0.5), new THREE.Vector3(8.82, 1.5, 0.62)]).getPoints(16);
  root.add(tube(way, 0.045, SKYWAY, { segments: 20 }));
  root.add(tube(way.map((q) => q.clone().setY(1.6)), 0.012, SKYWAY, { segments: 20 }));
  for (let i = 0; i <= 16; i += 2) root.add(beam([way[i].x, 1.5, way[i].z], [way[i].x, 1.6, way[i].z], 0.012, SKYWAY));
  for (const i of [5, 9]) root.add(beam([gx, 0.72 * GROVE[0][2], gz], [way[i].x, 1.55, way[i].z], 0.01, M.steel));
  root.add(conservatory({ x: 7.9, z: 4.15, ry: -Math.PI / 2 }, 1.25, 1.0, 1.75, 0.45));
  root.add(conservatory({ x: 7.85, z: 7.6, ry: -Math.PI / 2 }, 1.65, 1.05, 1.15, 0.3));
  const inGrove = (x: number, z: number, clear: number) => GROVE.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < clear);
  root.add(scatter({ x: 7.85, z: -1.0, w: 3.4, d: 6.4 }, 14, rand, (x, z) => tree({ x, z, s: 0.42 }),
    (x, z) => inGrove(x, z, 0.5) || Math.hypot(x - gx, z - gz) < 1.3 || Math.abs(z - gz) < 0.3 || Math.abs(x - gx) < 0.3));
  for (const [x, z, kind] of [[9.45, 2.6, 'round'], [9.4, 5.7, 'palm'], [9.45, 9.3, 'round'], [6.3, 2.75, 'round'], [6.3, 5.75, 'palm'], [6.3, 9.3, 'palm']] as const) {
    root.add(tree({ x, z, s: 0.8, kind }));
  }

  // Promenade palms and lamps along the quays, clear of the bastion, the jetty, the Float's gangway and the landings.
  for (const z of [-2.6, 1.9, 4.7, 5.7, 6.7, 9.3]) root.add(tree({ x: x0 - 0.2, y: 0.09, z, s: 0.65, kind: 'palm' }));
  for (const z of [1.0, 2.4, 3.8, 5.2, 6.6, 8.0, 9.4]) root.add(tree({ x: x1 + 0.2, y: 0.09, z, s: 0.65, kind: 'palm' }));
  for (const z of [-2.2, 2.6, 5.2, 9.0]) root.add(lamp({ x: x0 - 0.15, y: 0.09, z }));
  for (const z of [1.7, 4.5, 7.3, 9.0]) root.add(lamp({ x: x1 + 0.15, y: 0.09, z, ry: Math.PI }));
  root.add(row(-3.2, back - 0.15, 0.4, back - 0.15, 4, (x, z) => lamp({ x, y: 0.09, z, ry: -Math.PI / 2 })));
  root.add(row(-6.2, -3.0, -6.2, 9.0, 7, (x, z) => lamp({ x, z })));

  // People: crowds at the Merlion, on the event plaza and through the Gardens; strollers on the quays and the Helix.
  const local = (x: number, y: number, z: number, i: number) => {
    const p = person({ x, y, z, color: CLOTHES[i % CLOTHES.length] });
    p.scale.setScalar(FOLK);
    return p;
  };
  root.add(scatter({ x: -3.85, z: -1.0, w: 2.0, d: 2.0 }, 6, rand, (x, z, i) => local(x, 0.13, z, i),
    (x, z) => Math.hypot(x + 3.85, z + 1.0) > 0.88 || Math.hypot(x + 3.55, z + 1.0) < 0.85));
  root.add(scatter({ x: -2.3, z: 0.65, w: 0.4, d: 0.9 }, 5, rand, (x, z, i) => local(x, 0.11, z, i + 2)));
  root.add(scatter({ x: 2.6, z: -4.15, w: 3.0, d: 0.4 }, 10, rand, (x, z, i) => local(x, 0.09, z, i + 4)));
  for (const [i, a] of [1.3, 1.9, 2.5, 3.0, 3.6, 4.4].entries()) root.add(local(4.35 + Math.cos(a) * 1.36, 0.1, -2.55 + Math.sin(a) * 1.36, i));
  root.add(scatter({ x: gx, z: gz, w: 2.2, d: 2.2 }, 12, rand, (x, z, i) => local(x, 0.05, z, i + 3),
    (x, z) => Math.hypot(x - gx, z - gz) > 1.1 || Math.hypot(x - gx, z - gz) < 0.4));
  root.add(scatter({ x: gx, z: 1.55, w: 0.2, d: 2.4 }, 4, rand, (x, z, i) => local(x, 0.05, z, i)));
  root.add(scatter({ x: 6.55, z: 6.0, w: 0.5, d: 6.4 }, 7, rand, (x, z, i) => local(x, 0.04, z, i + 2),
    (x, z) => [2.75, 5.75, 9.3].some((tz) => Math.hypot(x - 6.3, z - tz) < 0.3)));
  root.add(scatter({ x: -1.6, z: back - 0.25, w: 4.6, d: 0.3 }, 6, rand, (x, z, i) => local(x, 0.09, z, i + 1)));
  root.add(scatter({ x: -6.4, z: 2.5, w: 0.4, d: 4.0 }, 5, rand, (x, z, i) => local(x, 0.03, z, i + 5)));
  root.add(scatter({ x: -6.4, z: -2.25, w: 0.3, d: 2.0 }, 3, rand, (x, z, i) => local(x, 0.03, z, i + 6)));
  root.add(scatter({ x: -6.75, z: 6.3, w: 0.9, d: 0.9 }, 4, rand, (x, z, i) => local(x, 0.05, z, i + 7)));
  const walk = (path: P2[], y: number, count: number, seed: number) => {
    for (let i = 0; i < count; i++) root.add(anim.follow(local(0, y, 0, seed + i), path, 0.22, i / count, true));
  };
  walk([[x0 - 0.62, -3.5], [x0 - 0.62, 9.5], [x0 - 0.5, 9.5], [x0 - 0.5, -3.5]], 0.09, 4, 0);
  walk([[x1 + 0.5, -0.8], [x1 + 0.5, 9.5], [x1 + 0.62, 9.5], [x1 + 0.62, -0.8]], 0.09, 3, 2);
  walk([...helixLine(0.15, 14), ...helixLine(-0.15, 14).reverse()], HELIX.deck + 0.07, 4, 4);

  // Traffic keeps left: blue taxis, green buses.
  const lanes: P2[][] = [
    [[-5.85, 9.5], [-5.85, -4.55], [0.2, -4.55], [0.2, -7.2], [9.5, -7.2]],
    [[9.5, -6.7], [0.7, -6.7], [0.7, -4.05], [-5.35, -4.05], [-5.35, 9.5]],
  ];
  lanes.forEach((lane, li) => {
    const path = roundCorners(lane, 0.3);
    ['car', 'taxi', 'car', 'bus', 'car', 'taxi', 'car'].forEach((kind, i) => {
      const v = kind === 'bus' ? bus({ y: 0.05, color: 0x5c9e3c }) : car({ y: 0.05, color: kind === 'taxi' ? 0x2f7fd0 : undefined });
      v.scale.setScalar(WHEELS);
      root.add(anim.follow(v, path, 1.1, i / 7 + li * 0.06));
    });
  });

  // Bumboats on three stadium-shaped loops. Two pass under the Helix Bridge between its piers, clear of the
  // Merlion's jet, the jetty and the Apple sphere; the third keeps to the channel outside the bridge.
  const loops: [xa: number, xb: number, zBack: number, hulls: number[]][] = [
    [-1.5, -0.5, 0.9, [0xb5442f, 0x2f6b8a]], [0.6, 1.9, -0.9, [0xe0b43a, 0xf4f4f0]], [3.1, 4.3, 2.6, [0x3f7d5a]],
  ];
  loops.forEach(([xa, xb, zBack, hulls], lane) => {
    const r = (xb - xa) / 2;
    const path = [...arc((xa + xb) / 2, zBack, r, 0, -Math.PI, 8), ...arc((xa + xb) / 2, 8.6, r, Math.PI, 0, 8)];
    hulls.forEach((hull, i) => {
      const boat = bumboat(hull);
      boat.scale.setScalar(WHEELS);
      root.add(anim.follow(boat, path, 0.35, i / hulls.length + lane * 0.27, true));
    });
  });

  return { root, update: anim.update };
}
