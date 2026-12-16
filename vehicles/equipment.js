import * as T from "../characters/three.module.min.js";

// Procedural equipment models. Each item is keyed by its OpenApoc
// VEQUIPMENTTYPE_* id (canon of the CD name) and drawn at the size of its
// Equip Craft footprint. Weapons expose muzzle-N nodes at their barrel tips
// in vehicle axes: +X starboard, +Y nose, +Z up.

export const canon = (name) =>
  "VEQUIPMENTTYPE_" + name.toUpperCase().replace(/[^A-Z0-9-]+/g, "_");

const mat = (color, extra = {}) =>
  new T.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.38, ...extra });
const glow = (color) => new T.MeshBasicMaterial({ color });
const M = {
  steel: mat(0x8d97a6),
  dark: mat(0x2a2e36, { metalness: 0.3, roughness: 0.6 }),
  silver: mat(0xd8dde6, { metalness: 0.8, roughness: 0.2 }),
  brass: mat(0xc8962e, { metalness: 0.8, roughness: 0.3 }),
  olive: mat(0x56603c, { metalness: 0.2, roughness: 0.7 }),
  flesh: mat(0x9b3b52, { metalness: 0.1, roughness: 0.55 }),
  chitin: mat(0x6c2a70, { metalness: 0.2, roughness: 0.4 }),
  blue: glow(0x6fd0ff),
  green: glow(0x8bff5a),
  lime: glow(0xc8ff3a),
  red: glow(0xff4a3a),
  amber: glow(0xffb43a),
  plate: mat(0x3d6f9c, { metalness: 0.2, roughness: 0.5, transparent: true, opacity: 0.85 }),
  empty: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }),
};

// Cylinder along +Y from y0 to y1.
function tube(group, m, r, y0, y1, x = 0, z = 0, sides = 14, r1 = r) {
  const g = new T.CylinderGeometry(r1, r, y1 - y0, sides);
  const mesh = new T.Mesh(g, m);
  mesh.position.set(x, (y0 + y1) / 2, z);
  group.add(mesh);
  return mesh;
}
function box(group, m, w, l, h, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, l, h), m);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}
function ball(group, m, r, x = 0, y = 0, z = 0, sy = 1) {
  const mesh = new T.Mesh(new T.SphereGeometry(r, 16, 12), m);
  mesh.position.set(x, y, z);
  mesh.scale.set(1, sy, 1);
  group.add(mesh);
  return mesh;
}
function muzzle(group, i, x, y, z) {
  const node = new T.Object3D();
  node.name = `muzzle-${i}`;
  node.position.set(x, y, z);
  group.add(node);
}

// Barrel clusters: [x, z] offsets as fractions of the item width.
function barrels(group, layout, w, l, r, body, tip, glowTip) {
  layout.forEach(([fx, fz], i) => {
    const x = fx * w, z = fz * w;
    tube(group, body, r, -l / 2, l / 2 - r, x, z);
    tube(group, tip, r * 0.8, l / 2 - r, l / 2, x, z);
    if (glowTip) tube(group, glowTip, r * 0.45, l / 2, l / 2 + r * 0.3, x, z, 10);
    muzzle(group, i, x, l / 2 + r * 0.3, z);
  });
}

const families = [
  // [test, builder(group, w, l, name)]
  [/laser defense|plasma defense/i, (g, w, l, n) => {
    const glowM = /plasma/i.test(n) ? M.green : M.blue;
    ball(g, M.steel, w * 0.42, 0, 0, 0, 0.6);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const x = Math.cos(a) * w * 0.25, z = Math.sin(a) * w * 0.12 + w * 0.12;
      tube(g, M.dark, w * 0.06, 0, l * 0.45, x, z);
      tube(g, glowM, w * 0.04, l * 0.45, l * 0.5, x, z, 8);
      muzzle(g, i, x, l * 0.5, z);
    }
  }],
  [/laser/i, (g, w, l) => {
    tube(g, M.silver, w * 0.32, -l / 2, -l * 0.1);
    for (let k = 0; k < 4; k++) tube(g, M.dark, w * 0.4, -l * 0.42 + k * l * 0.08, -l * 0.38 + k * l * 0.08);
    barrels(g, [[0, 0]], w, l, w * 0.16, M.steel, M.silver, M.blue);
  }],
  [/plasma multi/i, (g, w, l) => {
    box(g, M.steel, w * 0.8, l * 0.5, w * 0.35, 0, -l * 0.2);
    barrels(g, [[-0.22, 0.05], [0.22, 0.05], [-0.22, -0.18], [0.22, -0.18]], w, l, w * 0.09, M.dark, M.steel, M.green);
  }],
  [/plasma|rendor|lineage/i, (g, w, l, n) => {
    const big = /turret|lineage/i.test(n);
    tube(g, M.steel, w * 0.34, -l / 2, -l * 0.05);
    for (let k = 0; k < 3; k++) tube(g, M.green, w * (big ? 0.24 : 0.2), -l * 0.02 + k * l * 0.12, l * 0.03 + k * l * 0.12, 0, 0, 12);
    barrels(g, [[0, 0]], w, l, w * (big ? 0.2 : 0.15), M.dark, M.steel, M.green);
  }],
  [/janitor|prophet|justice|retribution|glm/i, (g, w, l, n) => {
    const layouts = {
      janitor: [[-0.3, 0], [0, 0], [0.3, 0]],
      prophet: [[-0.22, 0.12], [0.22, 0.12], [-0.22, -0.18], [0.22, -0.18]],
      justice: [[0, 0]],
      retribution: [[-0.2, 0], [0.2, 0]],
      glm: [[-0.28, 0.1], [0, 0.1], [0.28, 0.1], [-0.28, -0.16], [0, -0.16], [0.28, -0.16]],
    };
    const key = Object.keys(layouts).find((k) => n.toLowerCase().includes(k));
    const layout = layouts[key];
    const r = w * (layout.length === 1 ? 0.3 : layout.length === 2 ? 0.2 : 0.13);
    box(g, M.dark, w * 0.9, l * 0.35, w * 0.45, 0, -l * 0.3, -w * 0.02);
    layout.forEach(([fx, fz], i) => {
      const x = fx * w, z = fz * w;
      tube(g, M.steel, r, -l / 2, l * 0.4, x, z);
      tube(g, M.dark, r * 0.7, l * 0.4, l * 0.42, x, z);
      // Warheads visible in the tube mouths.
      tube(g, M.red, r * 0.01, l * 0.42, l / 2, x, z, 10, r * 0.6);
      muzzle(g, i, x, l / 2, z);
    });
  }],
  [/auto cannon|airguard/i, (g, w, l, n) => {
    ball(g, M.olive, w * 0.3, 0, -l * 0.25, 0);
    const pair = /airguard/i.test(n) ? [[-0.18, 0.08], [0.18, 0.08]] : [[-0.1, 0], [0.1, 0]];
    barrels(g, pair, w, l, w * 0.08, M.dark, M.steel, M.amber);
  }],
  [/rumble/i, (g, w, l) => {
    box(g, M.olive, w * 0.6, l * 0.45, w * 0.28, 0, -l * 0.15);
    barrels(g, [[0, 0.02]], w, l, w * 0.09, M.olive, M.dark, null);
    tube(g, M.dark, w * 0.13, l * 0.32, l * 0.4);
  }],
  [/disruptor beam/i, (g, w, l) => {
    ball(g, M.flesh, w * 0.4, 0, -l * 0.1, 0, l / w * 0.8);
    ball(g, M.chitin, w * 0.22, 0, l * 0.28, 0);
    ball(g, M.lime, w * 0.1, 0, l * 0.45, 0);
    muzzle(g, 0, 0, l * 0.5, 0);
  }],
  [/bomb/i, (g, w, l, n) => {
    ball(g, M.chitin, w * 0.45, 0, 0, 0, l / w * 0.8);
    const tint = /stasis/i.test(n) ? M.blue : M.lime;
    const n2 = /multi/i.test(n) ? 3 : 1;
    for (let i = 0; i < n2; i++) {
      const x = (i - (n2 - 1) / 2) * w * 0.25;
      ball(g, tint, w * 0.1, x, 0, -w * 0.35);
      muzzle(g, i, x, 0, -w * 0.45);
    }
  }],
];

// Engines: thrust nozzles that glow downward and aft. Ground engines are
// shown as a cowl with exhaust stacks; the Equip Craft art paints both.
function engine(g, w, l, item) {
  if (item.usable === "ground") {
    box(g, M.dark, w * 0.8, l * 0.8, w * 0.25);
    for (const x of [-0.25, 0.25]) tube(g, M.steel, w * 0.08, -l * 0.5, -l * 0.35, x * w, w * 0.12);
    return;
  }
  const n = w >= 4 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w * 0.48;
    const r = Math.min(w / n, l) * 0.38;
    tube(g, M.silver, r * 0.9, -l * 0.3, l * 0.4, x, 0, 18, r * 0.7);
    tube(g, M.dark, r, -l * 0.5, -l * 0.3, x, 0, 18);
    tube(g, M.amber, r * 0.8, -l * 0.52, -l * 0.5, x, 0, 18);
  }
}

function general(g, w, l, item) {
  const m = /shield|cloak|teleport|shifter/i.test(item.name) ? M.blue : M.plate;
  box(g, m, w * 0.92, l * 0.92, Math.min(w, l) * 0.06);
}

// size: [cells wide, cells long]; cell: local units per Equip Craft cell.
export function itemModel(item, cell) {
  const g = new T.Group();
  g.name = canon(item.name);
  const w = item.size[0] * cell, l = item.size[1] * cell;
  if (item.type === "weapon") {
    const family = families.find(([re]) => re.test(item.name));
    (family ? family[1] : families[1][1])(g, w, l, item.name);
    // Ground weapons ride a rotating turret ring.
    if (item.usable === "ground") {
      const ring = new T.Group();
      tube(ring, M.dark, w * 0.42, -w * 0.08, 0, 0, 0, 20).rotation.x = Math.PI / 2;
      g.position.z += w * 0.12;
      ring.add(g);
      ring.name = g.name;
      return ring;
    }
  } else if (item.type === "engine") engine(g, w, l, item);
  else general(g, w, l, item);
  return g;
}

export function emptyModel(slot, cell) {
  const [, , w, h] = slot.rect;
  const g = new T.Group();
  g.name = "empty";
  const box3 = new T.BoxGeometry(w * cell * 0.9, h * cell * 0.9, Math.min(w, h) * cell * 0.25);
  g.add(new T.Mesh(box3, M.empty));
  const edges = new T.LineSegments(new T.EdgesGeometry(box3), new T.LineDashedMaterial({
    color: slot.type === "weapon" ? 0xff6050 : slot.type === "engine" ? 0xffe050 : 0xff60ff,
    dashSize: cell * 0.2, gapSize: cell * 0.15,
  }));
  edges.computeLineDistances();
  g.add(edges);
  return g;
}
