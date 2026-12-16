import * as T from "./three.module.min.js";

// Rigid parts use bone-local coordinates in the same projected pixels as the hulls.
function joint(parent, name, x, y, z = 0) {
  const bone = new T.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}

function piece(parent, material, geometry, x, y, z) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function oval(parent, mat, x, y, z, w, h, d) {
  const mesh = piece(parent, mat, new T.SphereGeometry(1, 24, 16), x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

// Each ring gives height, half-width, depth and optional fore/aft offset.
function shell(parent, mat, x, y, z, rings, power = 0.65) {
  const points = [],
    uv = [],
    index = [];
  const shape = (v) => Math.sign(v) * Math.pow(Math.abs(v), power);
  const rows = [
    [rings[0][0], 0, 0, rings[0][3]],
    ...rings,
    [rings.at(-1)[0], 0, 0, rings.at(-1)[3]],
  ];
  rows.forEach(([h, w, d, forward = 0], j) => {
    for (let i = 0; i <= 24; i++) {
      const a = (i * Math.PI) / 12;
      points.push(-w * shape(Math.sin(a)), h, forward - d * shape(Math.cos(a)));
      uv.push(i / 24, (h - rows[0][0]) / (rows.at(-1)[0] - rows[0][0]));
      const p = points.length / 3 - 1;
      if (i && j) {
        if (j > 1) index.push(p - 26, p - 25, p);
        if (j < rows.length - 1) index.push(p - 26, p, p - 1);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return piece(parent, mat, g, x, y, z);
}

function spike(parent, mat, base, tip, radius) {
  const a = new T.Vector3(...base),
    b = new T.Vector3(...tip),
    axis = b.clone().sub(a);
  const mesh = piece(
    parent,
    mat,
    new T.ConeGeometry(radius, axis.length(), 16),
    ...a.lerp(b, 0.5).toArray(),
  );
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
}

function surface(color, map = null, shine = 25, specular = 0x333333) {
  return new T.MeshPhongMaterial({
    color,
    map,
    bumpMap: map,
    bumpScale: 0.42,
    shininess: shine,
    specular,
  });
}

function megapol({ hips, chest, head, limbs }, maps) {
  const steel = surface(0xbdbec1, maps.alloy, 47, 0xcacaca),
    edge = surface(0x747b88, maps.alloy, 36, 0x888888),
    suit = surface(0xa50e1c, maps.weave, 18),
    black = surface(0x191925, null, 35),
    lens = surface(0x45040a, null, 85, 0xffaaaa);
  oval(hips, black, 0, 0, 0, 5.5, 3.6, 3.8);
  shell(hips, edge, 0, 0, 0, [
    [-3, 1.4, 3.4, 0.6],
    [-0.8, 4.8, 4],
    [1.3, 5.5, 4],
    [1.8, 5, 3.7],
  ]);
  shell(chest, suit, 0, 0, 0, [
    [-1, 4, 3],
    [5, 4.6, 3.4],
    [11, 7, 4],
    [14, 3, 3],
    [17, 2.7, 2.7],
  ]);
  for (let i = 0; i < 7; i++)
    oval(chest, suit, 0, 13 + i * 0.58, 0, 3.31, 0.42, 3.31);
  shell(chest, black, 0, 0, 0, [
    [1, 4, 3.6],
    [7, 5.9, 4.6],
    [11, 7, 4],
    [13, 5.2, 3.4],
  ]);
  shell(chest, steel, 0, 0, 0, [
    [0.4, 1.5, 4],
    [3, 1.9, 4.3],
    [7.5, 4.7, 5],
    [9.5, 3.2, 4.9],
    [10, 2, 4.4],
  ]);
  oval(chest, edge, 0, 5.3, 4.8, 1.65, 1.65, 0.65);
  oval(chest, black, 0, 5.3, 5.3, 1.13, 1.13, 0.32);
  oval(chest, steel, 0, 5.3, 5.57, 0.85, 0.85, 0.2);
  shell(
    head,
    steel,
    0,
    0,
    0,
    [
      [0, 2.7, 3, 0.55],
      [2, 4, 4],
      [5.7, 4.2, 4.3],
      [7.5, 3.4, 3.5],
      [8.7, 1.8, 2],
      [9, 0.65, 1],
    ],
    0.92,
  );
  oval(head, black, 0, 3.5, 3.45, 3.25, 3.4, 1.48);
  for (let i = 0; i < 3; i++)
    oval(
      head,
      i === 1 ? edge : steel,
      0,
      1.55 + i * 1.23,
      -0.6,
      4.4,
      0.94,
      4.03,
    );
  shell(head, edge, 0, 0, 4, [
    [-0.8, 1.25, 1],
    [1.4, 1.7, 1.5],
    [3, 1.1, 1.2],
    [6, 0.4, 0.9],
  ]);
  for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
    oval(head, steel, s * 2.6, 2.1, 3, 0.85, 2.5, 1.3).rotation.z = -s * 0.34;
    oval(head, steel, s * 1.54, 4.55, 4.36, 1.14, 2.03, 0.48).rotation.z =
      -s * 0.32;
    oval(head, lens, s * 1.54, 4.55, 4.73, 0.73, 1.56, 0.32).rotation.z =
      -s * 0.32;
    spike(head, steel, [s * 0.7, 6.6, 3.3], [s * 4.4, 10.2, -2], 1.4);
    oval(head, edge, s * 3.96, 3.7, 0, 0.42, 1.15, 1.15);
    const plate = shell(chest, steel, s * 3.25, 10, 2.2, [
      [-2.3, 1.7, 2],
      [1, 2.7, 2.5],
      [2.6, 2, 2.3],
      [3, 1.4, 2],
    ]);
    plate.rotation.z = -s * 0.64;
    oval(chest, black, s * 4, 11.3, 4.7, 1.06, 0.31, 0.12).rotation.z =
      -s * 0.64;
    shell(chest, edge, s * 2.7, 7, -3.4, [
      [-5, 1, 1],
      [-3, 2, 1.9],
      [5, 2.5, 2.2],
      [7, 1.6, 1.6],
    ]);
    for (let i = 0; i < 5; i++)
      oval(chest, black, s * 2.7, 8 + i * 0.68, -5.49, 1.25, 0.19, 0.21);
    oval(chest, steel, s * 2.7, 5.45, -5.26, 1.02, 1.02, 0.25);
    oval(chest, black, s * 2.7, 5.45, -5.45, 0.62, 0.62, 0.21);
    oval(arm, suit, 0, -4, 0, 2.14, 5, 2.12);
    oval(arm, edge, 0, 0, 0, 3, 3.25, 3.6);
    oval(arm, steel, s * 0.65, -0.3, 0, 2.8, 2.65, 3.36);
    shell(chest, steel, s * 6.77, 12, 0, [
      [-2, 0.42, 3],
      [1, 0.53, 4],
      [5, 0.46, 2.8],
      [7, 0.36, 1.6],
    ]).rotation.z = -s * 0.53;
    oval(arm, edge, s * 1.37, 0.43, 2.88, 0.98, 0.98, 0.42);
    oval(arm, steel, s * 1.37, 0.43, 3.17, 0.66, 0.66, 0.25);
    for (let i = 0; i < 4; i++)
      oval(arm, suit, 0, -6 - i * 0.53, 0, 2.18, 0.44, 2.27);
    shell(arm, edge, 0, 0, 0, [
      [-6, 2.1, 2.1],
      [-5.5, 2.55, 2.6],
      [-3, 2.7, 2.8],
      [-2.6, 2.2, 2.3],
    ]);
    oval(forearm, black, 0, 0, 0, 2.05, 2, 2.15);
    shell(forearm, steel, 0, 0, 0, [
      [-7, 1.6, 1.7],
      [-6.4, 2.05, 2.2],
      [-2, 2.4, 2.5],
      [0.2, 1.95, 2.1],
    ]);
    oval(forearm, edge, s * 1.94, -3, 0, 0.59, 3.4, 1.58);
    oval(forearm, suit, 0, -3.7, 2.13, 1.2, 1.55, 0.32);
    oval(hand, black, 0, -0.9, 0, 1.4, 1.65, 1.6);
    for (let i = 0; i < 4; i++)
      oval(hand, suit, 0, -2, i * 0.76 - 1.1, 1.1, 1, 0.46);
    oval(hand, suit, -s * 1.05, -1, 1, 0.62, 1.12, 0.69);
    oval(thigh, suit, 0, -5, 0, 2.7, 6.7, 2.95);
    for (let i = 0; i < 5; i++)
      oval(thigh, suit, 0, -1 - i * 0.56, 0, 3.08, 0.48, 3.18);
    shell(thigh, edge, 0, 0, 0, [
      [-10, 2, 2.5],
      [-7, 2.65, 3.25],
      [-3, 3, 3.3],
      [-2.5, 2.5, 2.7],
    ]);
    shell(thigh, steel, 0, 0, 1.45, [
      [-7, 1, 1.8],
      [-5.2, 2.3, 2.35],
      [-1, 2.57, 1.82],
      [0.2, 1.6, 1.5],
    ]);
    oval(shin, suit, 0, 0, 0, 2.4, 2.52, 2.84);
    shell(shin, edge, 0, 0, 0, [
      [-11, 1.8, 2.15],
      [-6, 2.2, 2.5],
      [-3, 2.8, 3.2],
      [-1.2, 2.4, 2.7],
    ]);
    shell(shin, steel, 0, 0, 2, [
      [-7, 0.95, 1],
      [-1, 2.3, 1.5],
      [1.6, 1.9, 1.25],
      [2, 1, 1],
    ]);
    oval(shin, edge, 0, 0, 3.42, 1.18, 1.25, 0.42);
    oval(shin, black, 0, 0, 3.78, 0.38, 0.38, 0.16);
    shell(shin, steel, 0, -9, 0, [
      [-2.4, 2.26, 2.7],
      [-2, 2.42, 2.8],
      [1, 2.1, 2.45],
      [2, 1.75, 2.15],
    ]);
    shell(foot, black, 0, 0, 1.5, [
      [-3, 2.1, 4],
      [-2.4, 2.32, 4.25],
      [0.2, 1.95, 2.55, -0.98],
    ]);
    shell(foot, steel, 0, 0, 3, [
      [-2.52, 2.3, 2.96],
      [-1.38, 2.28, 2.88],
      [-0.24, 1.64, 1.9, -0.78],
    ]);
  }
}

function armour({ hips, chest, head, limbs }, maps, flight) {
  const plate = surface(flight ? 0x971913 : 0x132ea8, maps.alloy, 62, 0xd2dcff),
    trim = surface(flight ? 0xbcc2ce : 0x486def, maps.alloy, 50, 0xffffff),
    jointMat = surface(flight ? 0x282322 : 0x921225, maps.weave),
    glass = surface(0x101326, null, 100, 0xffffff),
    gold = surface(0xd59443, maps.alloy, 46);
  oval(hips, jointMat, 0, 0, 0, 5.7, 3.4, 4);
  shell(
    chest,
    plate,
    0,
    0,
    0,
    [
      [-3, 2, 3, 1],
      [1, 5, 4],
      [5, 4.4, 4],
      [9, 6.8, 5],
      [12, 7, 4],
      [14, 4, 3],
    ],
    0.86,
  );
  for (let j = 0; j < 6; j++)
    oval(chest, jointMat, 0, 13 + j * 0.67, 0, 3.4, 0.54, 3.6);
  shell(
    head,
    plate,
    0,
    0,
    0,
    [
      [0, 2, 2.5, 1],
      [2, 3.7, 4],
      [5, 4.1, 4.6],
      [7, 3.6, 4],
      [8.5, 2, 2.8],
      [9, 0.6, 1],
    ],
    flight ? 0.55 : 1,
  );
  oval(head, glass, 0, 4, 3.8, 3.35, flight ? 1.7 : 3.2, 1.18);
  if (flight) {
    shell(head, trim, 0, 0, 4.4, [
      [-0.5, 1.5, 1],
      [1.7, 2.6, 1.2],
      [3, 2, 0.8],
      [4, 0.45, 0.6],
    ]);
    shell(hips, jointMat, 0, 0, 0, [
      [-1, 5.7, 4.3],
      [1.6, 5.7, 4.3],
    ]);
  } else spike(head, plate, [0, 7, 1], [0, 9.7, -5], 1.9);
  for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
    oval(arm, jointMat, 0, -3.6, 0, 2.45, 5.8, 2.6);
    oval(thigh, jointMat, 0, -5, 0, 2.92, 6.9, 3.2);
    oval(shin, jointMat, 0, 0, 0, 2.5, 2.7, 2.9);
    oval(hand, jointMat, 0, -1, 0, 1.42, 1.9, 1.7);
    for (let j = 0; j < 4; j++)
      oval(hand, jointMat, 0, -2.7, j * 0.78 - 1.2, 1, 0.99, 0.46);
    oval(hand, jointMat, -s * 1.28, -1, 1, 0.54, 1.48, 0.64);
    shell(
      foot,
      flight ? plate : jointMat,
      0,
      0,
      1.6,
      [
        [-3, 2.07, 4.4],
        [-2.2, 2.23, 4.55],
        [-1, 2, 3.9],
        [0.7, 1.8, 2, -1.44],
      ],
      0.8,
    );
    shell(
      shin,
      plate,
      0,
      0,
      0,
      [
        [-10, 1.95, 2],
        [-7, 2.57, 2.9],
        [-3, 3, 3.3],
        [-1, 2.48, 3],
        [0.9, 1.6, 1.5, 1.4],
      ],
      0.76,
    );
    if (flight) {
      shell(chest, trim, s * 5, 14, -3, [
        [0, 1, 0.7],
        [6, 1.4, 0.68],
        [7, 1.18, 0.6],
      ]).rotation.z = -s * 0.26;
      const conduit = new T.CatmullRomCurve3(
        [
          [8, 12, 0],
          [10, 11, 1],
          [11, 8, 2],
          [10, 5, 2],
        ].map(([x, y, z]) => new T.Vector3(s * x, y, z)),
      );
      piece(chest, gold, new T.TubeGeometry(conduit, 20, 0.24, 8), 0, 0, 0);
      shell(chest, trim, s * 3, 0, -4, [
        [1, 1.3, 1.7],
        [3, 2.2, 2.4],
        [12, 2.3, 2.5],
        [15, 1.4, 1.8],
      ]);
      for (const z of [-6, 5])
        shell(chest, gold, s * 1.85, 0, z, [
          [4, 0.68, 0.7],
          [5, 1, 1],
          [10, 1, 1],
          [11, 0.8, 0.8],
        ]);
      oval(head, gold, s * 1.76, 0.14, 5, 0.76, 0.76, 0.76);
      oval(hips, jointMat, s * 4, 0.4, 3, 1.8, 1.7, 1.8);
      oval(arm, glass, 0, 0, 0, 3.25, 3.3, 3.4);
      oval(forearm, jointMat, 0, -3.35, 0, 1.89, 4.62, 1.88);
      for (const [bone, y, r] of [
        [arm, 0, 3.65],
        [arm, -5, 2.8],
        [forearm, -3, 2.7],
        [shin, -9, 2.9],
        [shin, -1, 3.2],
      ]) {
        const band = piece(
          bone,
          trim,
          new T.CylinderGeometry(r, r, 3.85, 24),
          0,
          y,
          0,
        );
        if (bone === shin || y === 0) band.rotation.z = Math.PI / 2;
        oval(bone, gold, 0, y - 1.71, 0, r * 0.95, 0.47, r * 0.95);
      }
      shell(thigh, trim, 0, 0, 1, [
        [-10, 1.6, 2],
        [-6, 3, 3],
        [-3, 2.9, 2.7],
        [-1, 1.5, 2],
      ]);
      const hose = new T.CatmullRomCurve3(
        [
          [2, 0, 0],
          [3.6, -1, 0],
          [4, -7, -0.5],
          [2, -10, 0],
        ].map(([x, y, z]) => new T.Vector3(s * x, y, z)),
      );
      piece(shin, gold, new T.TubeGeometry(hose, 18, 0.27, 8), 0, 0, 0);
    } else {
      oval(chest, plate, s * 3.9, 10, 2.1, 1.75, 6.5, 2.4).rotation.z =
        -s * 0.51;
      spike(chest, trim, [s * 1.4, 8, 4.5], [s * 5.6, 16, 2.8], 0.82);
      spike(chest, trim, [s * 2, 6, 4.1], [s * 4.6, 0.4, 3], 0.64);
      oval(arm, plate, s * 1.86, -0.8, 0, 0.88, 4.35, 3.25).rotation.z =
        -s * 0.14;
      shell(
        forearm,
        plate,
        0,
        0,
        0,
        [
          [-7, 1.45, 1.8],
          [-4, 2.17, 2.74],
          [-1, 2.65, 3],
          [0.4, 1.72, 2],
        ],
        0.92,
      );
      spike(forearm, plate, [s * 1.7, -3, 0], [s * 4.4, 1.5, -3], 1.62);
      oval(thigh, plate, s * 1.1, -5, 0.6, 2.6, 6.6, 3.16);
      spike(thigh, trim, [s * 2.7, -6, 2], [s * 2, -0.5, 3], 0.73);
      oval(shin, plate, 0, 0, 2, 2.52, 3.44, 1.6);
      for (let j = 0; j < 4; j++)
        oval(shin, jointMat, 0, -10 + j * 0.52, 0, 2.05, 0.42, 2.2);
    }
  }
}
const marsec = (bones, maps) => armour(bones, maps, true);
const disruptor = (bones, maps) => armour(bones, maps, false);

function skeletoid({ hips, chest, head, limbs }, maps) {
  const skin = surface(0x946724, maps.hide, 19),
    ridge = surface(0xc39845, maps.hide),
    tendon = surface(0x80572a, maps.hide),
    eye = surface(0x190b08, null, 95, 0xffffff),
    tooth = surface(0xffde97, null),
    lip = surface(0xa6432c, maps.hide),
    throat = surface(0x320b09, null);
  oval(hips, skin, 0, 0, 0, 5.55, 4.2, 4.6);
  oval(chest, skin, 0, 6.6, 0, 5.85, 10, 5.1);
  oval(chest, skin, 0, 12, -1, 7.9, 5.7, 5.55);
  oval(chest, skin, 0, 15, -1.4, 4.6, 4.1, 5.7);
  for (let i = 0; i < 7; i++)
    oval(
      chest,
      ridge,
      0,
      14 - i * 1.75,
      -6.1 + 0.087 * i * i,
      1.08,
      1.36,
      0.97,
    );
  oval(chest, ridge, 0, 13.6, 1, 4.6, 4.6, 5.8);
  oval(head, skin, 0, 3, 1.8, 5.2, 5.2, 6.05);
  oval(head, skin, 0, 0.55, 5.1, 3.76, 4.9, 4.5).rotation.x = -0.64;
  const muzzle = joint(head, "Mouth", 0, -1.35, 9.22);
  muzzle.rotation.x = 0.14;
  const rim = piece(muzzle, lip, new T.TorusGeometry(2, 0.49, 12, 36), 0, 0, 0);
  rim.scale.y = 1.28;
  oval(muzzle, throat, 0, 0, 0, 1.96, 2.53, 0.42);
  for (let i = 0; i < 14; i++) {
    const theta = (i * Math.PI) / 7,
      x = Math.sin(theta),
      y = Math.cos(theta);
    spike(
      muzzle,
      tooth,
      [1.75 * x, 2.22 * y, 0.29],
      [x * 0.96, y * 1.14, 0.94],
      0.24,
    );
  }
  for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
    oval(head, ridge, 3.04 * s, 4.35, 5.4, 1.94, 1.82, 1.66);
    oval(head, tendon, 3.04 * s, 4.42, 6.39, 1.35, 1.34, 0.86);
    oval(head, eye, 3.04 * s, 4.51, 6.94, 0.98, 1.02, 0.8);
    oval(head, tooth, 3.04 * s - 0.29, 4.93, 7.63, 0.19, 0.19, 0.09);
    oval(head, tendon, 2.72 * s, 0.9, 7.42, 0.32, 0.71, 0.31).rotation.z =
      s * 0.48;
    for (let i = 0; i < 3; i++) {
      oval(
        chest,
        ridge,
        s * 3.35,
        10 - i * 2.15,
        3.45,
        2.96,
        0.42,
        1.03,
      ).rotation.z = s * 0.47;
      oval(
        chest,
        ridge,
        s * 3.36,
        10 - i * 2.15,
        -4,
        2.74,
        0.52,
        1.4,
      ).rotation.z = s * 0.47;
    }
    oval(arm, skin, 0, 0, 0, 3.14, 3.37, 3.43);
    oval(arm, ridge, 0, 2.35, 0, 2.65, 1.56, 2.8);
    oval(arm, tendon, 0, 3.35, 0, 1.9, 0.87, 2.15);
    oval(arm, skin, 0, -4.26, 0, 1.55, 5.6, 1.85);
    oval(arm, ridge, s * 0.81, -4.1, 0.8, 0.77, 4.4, 0.83);
    oval(forearm, tendon, 0, 0, 0, 1.66, 1.85, 1.7);
    oval(forearm, skin, 0, -3.6, 0, 1.22, 4.39, 1.27);
    oval(forearm, ridge, s * 0.66, -4.8, 0, 0.88, 3.74, 1.2);
    oval(hand, skin, 0, -1, 0, 1.44, 2.3, 1.6);
    for (const side of [-1, 1]) {
      spike(hand, ridge, [0, -1.4, side * 0.92], [0, -4.55, side * 0.36], 0.97);
      // The autopsy plate shows two open arches, not a solid calf.
      oval(thigh, skin, side * 1.48, -5, 0, 0.88, 6.21, 1.35).rotation.z =
        side * 0.04;
      oval(shin, skin, side * 1.18, -5.75, 0, 0.88, 6.28, 1.19).rotation.z =
        -side * 0.06;
    }
    oval(shin, skin, 0, 0, 0, 2.25, 2.85, 2.84);
    oval(shin, ridge, 0, 0.35, 1, 1.68, 2.34, 2.18);
    oval(foot, skin, 0, -0.18, 0.7, 2.58, 2.27, 3.17);
    for (const toe of [-1, 0, 1]) {
      oval(foot, skin, 1.75 * toe, -1.25, 3, 1.03, 1.28, 2.8).rotation.y =
        toe * 0.29;
      spike(
        foot,
        ridge,
        [2.23 * toe, -1.13, 4.57],
        [3.2 * toe, -3, 7.33 - Math.abs(toe)],
        0.85,
      );
    }
  }
}

function ridgeLine(parent, mat, r, points) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  piece(parent, mat, new T.TubeGeometry(curve, 16, r, 8), 0, 0, 0);
}

function anthropod({ hips, chest, head, limbs }, maps) {
  const skin = surface(0x766489, maps.dermis, 14),
    hide = surface(0x68547a, maps.dermis, 12),
    crest = surface(0x968ab8, maps.dermis, 23),
    horn = surface(0xb68378, maps.hide),
    cavity = surface(0x170e26),
    eye = surface(0x753c2f, null, 70, 0xffffff),
    fang = surface(0xecd8b9);
  hips.scale.setScalar(0.91);
  oval(hips, hide, 0, 0, 0, 9.6, 6.8, 7.3);
  oval(chest, skin, 0, 7, 0, 11.7, 11, 8.35);
  oval(chest, skin, 0, 12, -1, 14, 9.4, 9);
  head.position.set(0, 14, 1.6);
  oval(head, skin, 0, 3, 0, 9.1, 9.3, 8.6);
  oval(head, hide, 0, 2, 6.9, 6.6, 6.5, 4.1);
  oval(head, cavity, 0, 3.4, 10.25, 4.9, 2.9, 1.27);
  for (let i = -4; i <= 4; i++) {
    let x = i * 0.96,
      y = 5.91 - 0.081 * x * x;
    spike(
      head,
      fang,
      [x, y, 11 - 0.046 * x * x],
      [x * 0.94, y - 1.47, 11.62 - 0.046 * x * x],
      0.38,
    );
    spike(
      head,
      fang,
      [x, 1 + 0.064 * x * x, 11 - 0.049 * x * x],
      [x * 0.91, 2.37 + 0.064 * x * x, 11.63 - 0.049 * x * x],
      0.32,
    );
  }
  for (let i = 0; i < 9; i++) {
    const z = i < 3 ? -8.8 : -10 + (i - 3) ** 2 * 0.115;
    oval(chest, crest, 0, 18 - i * 2.25, z, 1.7, 1.65, 1.35);
  }
  for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
    arm.position.set(12 * s, 11, -0.2);
    forearm.position.y = -10;
    hand.position.y = -10;
    thigh.position.x = s * 6;
    oval(head, cavity, s * 5.3, 6.1, 6.4, 1.79, 1.4, 1.32);
    oval(head, eye, s * 5.3, 6.1, 7.13, 1.12, 0.99, 1.06);
    ridgeLine(head, crest, 0.58, [
      [s * 2.7, 6.5, 8.3],
      [s * 6.6, 7.9, 5.2],
      [s * 8.6, 5, 2],
      [s * 8.6, 4, -2],
    ]);
    oval(head, crest, s * 4.65, 0.12, 9.5, 1.37, 1.52, 1.81);
    oval(head, cavity, s * 4.65, 0.14, 10.86, 0.91, 1.07, 0.66);
    for (let i = 0; i < 3; i++) {
      const y = 4 + i * 3.55;
      ridgeLine(chest, crest, 0.49, [
        [0, y, 7.82],
        [s * 5, y + 0.82, 7.25],
        [s * 9, y + 1, 5.81],
        [s * 11.7, y + 3, 3],
      ]);
      ridgeLine(chest, crest, 0.62, [
        [s * 1, y, -8.35],
        [s * 6, y + 1.3, -8.42],
        [s * 10, y + 3, -6.93],
        [s * 12, y + 4, -3],
      ]);
    }
    oval(arm, skin, 0, -3, 0, 5, 8, 5.4);
    oval(forearm, skin, 0, -3.5, 0, 4.32, 8.3, 4.57);
    oval(hand, hide, 0, 0, 0, 3.35, 3.7, 3.56);
    for (const z of [-1.85, 1.85])
      spike(hand, horn, [0, -1.9, z], [s * 0.51, -6.8, z + 0.65], 1.37);
    oval(thigh, skin, 0, -4, 0, 5.7, 8.8, 6.25);
    oval(shin, hide, 0, -4, 0, 5.28, 8.71, 5.57);
    oval(foot, skin, 0, 0.4, 1.72, 5.8, 4.69, 7.5);
    for (const i of [-1, 0, 1]) {
      oval(foot, skin, 3.35 * i, -1.34, 5.5, 2.36, 2.86, 3.71);
      spike(
        foot,
        horn,
        [3.38 * i, -2.2, 7],
        [4 * i, -3.1, 11 - 0.94 * Math.abs(i)],
        1.47,
      );
    }
    for (const [bone, r] of [
      [arm, 5.11],
      [forearm, 4.3],
      [thigh, 5.93],
      [shin, 5.38],
    ]) {
      for (const y of [-2, -6])
        ridgeLine(bone, crest, 0.4, [
          [0, y - 1, r],
          [s * r * 0.75, y + 1, r * 0.68],
          [s * r, y, 0],
          [s * r * 0.73, y - 1, -r * 0.71],
          [0, y, -r],
        ]);
    }
  }
}

function brainsucker({ hips, chest, head, limbs }, maps) {
  const shell = surface(0xa54e1d, maps.chitin, 16),
    dark = surface(0x6c2d10, maps.chitin, 16),
    amber = surface(0xea9039, maps.chitin, 24),
    eye = surface(0x761624, null, 64, 0xffdcc2),
    pit = surface(0x250d0f);
  chest.position.y = 0;
  head.position.set(0, 6, 0);
  oval(head, shell, 0, 2, -2, 14.3, 12.3, 15);
  oval(head, dark, 0, 4, -3, 13.6, 10.8, 14.51);
  oval(head, shell, 0, -5, 8, 8.75, 10.6, 7.5);
  for (let i = 0; i < 14; i++) {
    oval(
      head,
      amber,
      0,
      1 - i * 1.35,
      11.45 + i * 0.12,
      7.23 - i * 0.37,
      1.67,
      4.86 - i * 0.22,
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 0.38;
    oval(
      head,
      amber,
      0,
      2 + 11.45 * Math.cos(a),
      -2 - 14.64 * Math.sin(a),
      6 - i * 0.44,
      1.64,
      2.4,
    ).rotation.x = -a;
  }
  for (const { s, arm, forearm, thigh, shin } of limbs) {
    for (let j = 0; j < 4; j++) {
      const a = 0.89 + j * 0.36,
        x = s * 12.35 * Math.sin(a),
        z = 13.2 * Math.cos(a) - 2;
      oval(head, amber, x, 6, z, 2.45, 2, 2.53);
      oval(head, pit, 1.1 * x, 6.5, z * 1.13, 1.56, 1.5, 1.61);
    }
    oval(head, dark, s * 3.12, 1.76, 15, 2.39, 2.32, 2.06);
    oval(head, eye, s * 3.12, 1.84, 16, 1.63, 1.51, 1.62);
    for (const [root, knee, front] of [
      [arm, forearm, true],
      [thigh, shin, false],
    ]) {
      const sign = front ? 1 : -1;
      root.position.set(s * 6, -3, sign * 6);
      knee.position.set(s * 6, 0, sign * 3.21);
      oval(root, shell, s * 3, 0, sign * 1.5, 6.58, 4.64, 4.52).rotation.y =
        -s * sign * 0.45;
      oval(knee, shell, 0, 0, 0, 4.03, 4.75, 4.21);
      oval(knee, shell, 0, -5, 0, 3.46, 7.4, 3.53);
      spike(knee, amber, [0, -8, 0], [0, -19, sign * 1.36], 3.45);
      for (let i = 0; i < 3; i++) {
        const r = 3.37 - i * 0.77;
        oval(knee, dark, s * r, -4.7 - i * 4, 0, 1.03, 1.37, 1.35);
        oval(knee, pit, s * (r + 0.52), -4.7 - i * 4, 0, 0.7, 0.82, 0.82);
      }
    }
  }
}

function portraitCamera(yaw) {
  const camera = new T.OrthographicCamera(-29, 29, 29, -29, 50, 150);
  camera.position.setFromSphericalCoords(
    100,
    T.MathUtils.degToRad(84),
    T.MathUtils.degToRad(yaw),
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

// Capture occlusion in the same neutral stance as the four paintovers.
function turnaround(renderer, model, atlas) {
  const { scene } = model;
  model.update(0, 0, 0, false);
  scene.updateMatrixWorld();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    g.setAttribute(
      "rest",
      g.attributes.position.clone().applyMatrix4(mesh.matrixWorld),
    );
    g.setAttribute(
      "restNormal",
      g.attributes.normal
        .clone()
        .applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld)),
    );
  });
  const height = atlas.image.height,
    halfWidth = (30 * 512) / height;
  const target = new T.WebGLRenderTarget(2048, height, {
    depthTexture: new T.DepthTexture(2048, height),
  });
  const matrices = [],
    directions = [];
  scene.overrideMaterial = new T.MeshDepthMaterial();
  target.scissorTest = true;
  for (const yaw of [0, 45, 180, 90]) {
    const camera = portraitCamera(yaw);
    Object.assign(camera, {
      left: -halfWidth,
      right: halfWidth,
      top: 30,
      bottom: -30,
    });
    camera.updateProjectionMatrix();
    target.viewport.set(matrices.length * 512, 0, 512, height);
    target.scissor.copy(target.viewport);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    matrices.push(
      new T.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    directions.push(camera.position.clone().normalize());
  }
  renderer.setRenderTarget(null);
  scene.overrideMaterial.dispose();
  scene.overrideMaterial = null;
  return {
    atlas: { value: atlas },
    depths: { value: target.depthTexture },
    angles: { value: matrices },
    rays: { value: directions },
    illustrated: model.illustrated,
  };
}

// Project the registered PCX once, in the illustration pose. Store coordinates
// on the parts so the paint follows the joints. The captured depth prevents
// painting the face onto the chest or the arm onto the side of the body.
function bindPaint(renderer, scene, yaw, paint, fit, turns) {
  const camera = portraitCamera(yaw);
  scene.updateMatrixWorld();
  const transform = new T.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const uv = new T.Vector3(),
    normal = new T.Vector3();
  const direction = camera.position.clone().normalize();
  const sample = (x, y, k) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      p = 2 * (j * 117 + i) + k;
    return T.MathUtils.lerp(
      T.MathUtils.lerp(fit[p], fit[p + 2], x - i),
      T.MathUtils.lerp(fit[p + 234], fit[p + 236], x - i),
      y - j,
    );
  };
  // A corrective shape in bone-local space matches the illustrated pose
  // without baking its foreshortening into the walk. Keep the depth intact.
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position,
      corrected = position.clone();
    const projected = transform.clone().multiply(mesh.matrixWorld);
    const inverse = projected.clone().invert();
    for (let i = 0; i < position.count; i++) {
      uv.fromBufferAttribute(position, i).applyMatrix4(projected);
      const x = T.MathUtils.clamp((1 + uv.x) * 58, 0, 115.999),
        y = T.MathUtils.clamp((1 - uv.y) * 58, 0, 115.999);
      uv.x += sample(x, y, 0) / 232;
      uv.y -= sample(x, y, 1) / 232;
      uv.applyMatrix4(inverse);
      corrected.setXYZ(i, uv.x, uv.y, uv.z);
    }
    mesh.geometry.morphAttributes.position = [corrected];
    const shape = new T.BufferGeometry();
    shape.setAttribute("position", corrected);
    shape.setIndex(mesh.geometry.index);
    shape.computeVertexNormals();
    mesh.geometry.morphAttributes.normal = [shape.attributes.normal];
    mesh.updateMorphTargets();
    mesh.morphTargetInfluences[0] = 1;
  });
  const target = new T.WebGLRenderTarget(1024, 1024, {
    depthTexture: new T.DepthTexture(1024, 1024),
  });
  const depth = new T.MeshDepthMaterial();
  scene.overrideMaterial = depth;
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  scene.overrideMaterial = null;
  depth.dispose();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.morphAttributes.position[0],
      normals = mesh.geometry.morphAttributes.normal[0];
    const matrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const coords = new T.BufferAttribute(
      new Float32Array(position.count * 4),
      4,
    );
    for (let i = 0; i < position.count; i++) {
      uv.fromBufferAttribute(position, i)
        .applyMatrix4(mesh.matrixWorld)
        .applyMatrix4(transform)
        .multiplyScalar(0.5)
        .addScalar(0.5);
      normal.fromBufferAttribute(normals, i).applyNormalMatrix(matrix);
      coords.setXYZW(i, uv.x, uv.y, uv.z, normal.dot(direction));
    }
    mesh.geometry.setAttribute("plate", coords);
    mesh.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, turns);
      shader.uniforms.art = { value: paint };
      shader.uniforms.front = { value: target.depthTexture };
      shader.vertexShader =
        `attribute vec4 plate; varying vec4 projected;
        attribute vec3 rest, restNormal; varying vec3 bindPoint, bindNormal;\n` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        bindPoint = rest; bindNormal = restNormal; projected = plate;`,
        );
      shader.fragmentShader =
        `uniform sampler2D art,front,atlas,depths; varying vec4 projected;
        uniform mat4 angles[4]; uniform vec3 rays[4]; uniform float illustrated;
        varying vec3 bindPoint, bindNormal;
        vec4 paintAround() {
          // Reflect both point and normal before testing visibility. Weights
          // depend on the surface, never the live orbit or animation phase.
          vec3 mirror = vec3(bindPoint.x < 0. ? -1. : 1.,1.,1.);
          vec3 n = normalize(bindNormal)*mirror;
          vec4 sum = vec4(0.);
          for(int i=0;i<4;i++) {
            vec3 p = (angles[i]*vec4(bindPoint*mirror,1.)).xyz*.5+.5;
            p.x = (p.x + float(i))*.25;
            float dz = p.z-texture2D(depths,p.xy).r;
            vec4 ink = texture2D(atlas,p.xy);
            float w = pow(max(0.,dot(rays[i],n)),4.) * ink.a * (1.-smoothstep(.002,.011,dz));
            if(i==1) w *= .28;
            sum += vec4(ink.rgb,1.)*w;
          }
          return vec4(sum.rgb/max(sum.a,.00001),smoothstep(.001,.085,sum.a));
        }\n` +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            `#include <map_fragment>
        vec4 texel = texture2D(art,projected.xy);
        float behind = projected.z-texture2D(front,projected.xy).r;
        float visible = smoothstep(-.12,.32,projected.w)*(1.-smoothstep(.002,.012,behind));
        vec4 fill = paintAround();
        float original = illustrated*visible*texel.a;
        texel.rgb = mix(fill.rgb,texel.rgb,original);
        float coverage = mix(fill.a,1.,original);
        diffuseColor.rgb = mix(diffuseColor.rgb,texel.rgb*1.42,coverage*.95);`,
          )
          .replace(
            "#include <opaque_fragment>",
            `
        // The illustration already contains directional highlights and shadows.
        outgoingLight = mix(outgoingLight,texel.rgb,coverage*(.66+.25*original));
        #include <opaque_fragment>`,
          );
    };
  });
}

export async function createStudies(renderer) {
  const maps = {};
  const asset = (name) => new URL(name, import.meta.url).href;
  await Promise.all(
    ["alloy", "weave", "hide", "dermis", "chitin"].map(async (name) => {
      const map = await new T.TextureLoader().loadAsync(asset(name + ".png"));
      map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
      map.repeat.set(3, 1.5);
      maps[name] = map;
    }),
  );
  const models = {};
  await Promise.all(
    Object.entries(subjects).map(
      async ([name, { build, yaw, offset, extent }]) => {
        const [paint, fit, atlas] = await Promise.all([
          new T.TextureLoader().loadAsync(asset(name + "-paint.webp")),
          fetch(asset(name + "-fit.bin")).then((r) => r.arrayBuffer()),
          new T.TextureLoader().loadAsync(asset(name + "-turn.webp")),
        ]);
        paint.colorSpace = atlas.colorSpace = T.SRGBColorSpace;
        const model = study(build, maps);
        const turns = turnaround(renderer, model, atlas);
        model.update(0, 0, 0, true);
        bindPaint(
          renderer,
          model.scene,
          yaw,
          paint,
          new Float32Array(fit),
          turns,
        );
        models[name] = { ...model, yaw, offset, extent };
      },
    ),
  );
  return models;
}

const subjects = {
  xcom2: { build: megapol, yaw: 16, offset: [26, 38] },
  xcom3: { build: marsec, yaw: 7, offset: [12, 30] },
  xcom4: { build: disruptor, yaw: 18, offset: [52, 38] },
  skel: { build: skeletoid, yaw: -24, offset: [75, 40] },
  antrp: { build: anthropod, yaw: -22, offset: [45, 18], extent: [30, 35] },
  bsk: { build: brainsucker, yaw: 13, offset: [68, 10], extent: [29, 32] },
};

// Offline silhouette fitting uses the exact same rig and pose as the viewer.
export function portraitTriangles(name) {
  const { build, yaw } = subjects[name];
  const model = study(build, {});
  model.update(0, 0, 0, true);
  model.scene.updateMatrixWorld();
  const camera = portraitCamera(yaw);
  const triangles = new Float32Array(model.triangles * 6),
    point = new T.Vector3();
  let n = 0;
  model.scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (const i of mesh.geometry.index.array) {
      point
        .fromBufferAttribute(mesh.geometry.attributes.position, i)
        .applyMatrix4(mesh.matrixWorld)
        .project(camera);
      triangles[n++] = (1 + point.x) * 232;
      triangles[n++] = (1 - point.y) * 232;
    }
  });
  return triangles;
}

function study(build, maps) {
  const alien = build === skeletoid;
  const scene = new T.Scene();
  const sun = new T.DirectionalLight(0xffecd6, 2.6),
    rim = new T.DirectionalLight(0xaed9ff, 2.15);
  sun.position.set(-36, 81.65, 23);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -36,
    right: 36,
    top: 36,
    bottom: -36,
    near: 45,
    far: 140,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.115;
  rim.position.set(1, 0.52, -1);
  scene.add(sun, rim, new T.HemisphereLight(0xfff7ed, 0xb6a9a7, 1.05));
  const hips = joint(scene, "Hips", 0, -1),
    chest = joint(hips, "Chest", 0, 1.6),
    head = joint(chest, "Head", 0, 16, alien ? 2 : 0);
  const limbs = [-1, 1].map((s) => {
    const side = s > 0 ? "Left" : "Right";
    const arm = joint(chest, side + " shoulder", s * 7.47, 11.7),
      forearm = joint(arm, side + " elbow", 0, -8),
      hand = joint(forearm, side + " wrist", 0, -7.2);
    const thigh = joint(hips, side + " hip", s * 3.25, 0),
      shin = joint(thigh, side + " knee", 0, -11.5),
      foot = joint(shin, side + " ankle", 0, -11.5);
    return { s, arm, forearm, hand, thigh, shin, foot };
  });
  build({ hips, chest, head, limbs }, maps);
  const clay = new T.MeshPhongMaterial({ color: 0xadc2d3 });
  const wire = new T.MeshBasicMaterial({ color: 0x69eedd, wireframe: true });
  const illustrated = { value: 0 };
  function update(phase, swing, mode, portrait) {
    illustrated.value = portrait ? 1 : 0;
    scene.overrideMaterial = [null, clay, wire][mode];
    scene.traverse((mesh) => {
      if (mesh.morphTargetInfluences)
        mesh.morphTargetInfluences[0] = portrait ? 1 : 0;
    });
    if (build === brainsucker) {
      const stride = swing * Math.sin(phase);
      hips.position.y = portrait ? 0 : 2 + 1.45 * swing * Math.cos(phase * 2);
      head.rotation.set(0.13 + 0.08 * stride, 0, 0.09 * stride);
      for (const { s, arm, forearm, thigh, shin } of limbs) {
        arm.rotation.set(0, -stride * 0.33, s * 0.08);
        thigh.rotation.set(0, stride * 0.33, s * 0.21);
        forearm.rotation.set(
          -0.16 + s * stride,
          0.23 * s,
          s * (0.07 + 0.31 * swing * Math.cos(phase)),
        );
        shin.rotation.set(
          0.26 - s * stride,
          -0.16 * s,
          s * (0.29 - 0.31 * swing * Math.cos(phase)),
        );
      }
      return;
    }
    if (portrait) {
      hips.position.set(0, 0, 0);
      if (build === anthropod) {
        chest.rotation.set(0.11, 0, 0);
        head.rotation.set(-0.17, 0, 0);
        for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
          arm.rotation.set(0.04, 0, s * 0.45);
          forearm.rotation.set(-0.18, 0, -s * 0.09);
          hand.rotation.set(0, 0, 0);
          thigh.rotation.set(s * 0.24, 0, s * 0.12);
          shin.rotation.set(0.11, 0, 0);
          foot.rotation.set(-thigh.rotation.x - 0.11, s * 0.11, 0);
        }
        return;
      }
      if (build === marsec || build === disruptor) {
        const flight = build === marsec;
        chest.rotation.set(0.06, flight ? 0.08 : 0.24, 0);
        head.rotation.set(0, flight ? -0.12 : -0.57, 0);
        for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
          const left = s < 0;
          arm.rotation.set(0.12, 0, s * (flight ? 0.24 : left ? 0.95 : 0.52));
          forearm.rotation.set(
            flight ? (left ? -1.35 : -0.84) : left ? -2.55 : -1.35,
            0,
            left ? (flight ? 0.9 : -0.86) : -0.78,
          );
          hand.rotation.set(0, 0, 0);
          thigh.rotation.set(
            left ? -0.52 : -0.09,
            0,
            s * (flight ? 0.22 : left ? 0.67 : 0.36),
          );
          shin.rotation.set(left ? 0.73 : 0.32, 0, left ? 0.17 : -0.13);
          foot.rotation.set(-thigh.rotation.x - shin.rotation.x, s * 0.6, 0);
        }
        return;
      }
      chest.rotation.set(
        alien ? 0.35 : 0.04,
        alien ? 0.12 : 0.21,
        alien ? 0.07 : 0.04,
      );
      head.rotation.set(alien ? -0.24 : 0, alien ? 0.12 : -0.59, 0);
      for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
        const bent = s < 0;
        arm.rotation.set(
          alien ? 0.22 : bent ? -0.27 : 0.33,
          0,
          s * (alien ? 0.54 : bent ? 0.66 : 0.48),
        );
        forearm.rotation.set(
          alien ? -0.63 : bent ? -1.66 : -0.62,
          0,
          alien ? 0 : bent ? 1.06 : -0.27,
        );
        hand.rotation.set(0.09, 0, 0);
        thigh.rotation.set(
          alien ? -0.42 : bent ? -0.72 : 0.09,
          0,
          s * (alien ? 0.19 : 0.53),
        );
        shin.rotation.set(
          alien ? 0.64 : bent ? 0.94 : 0.22,
          0,
          alien ? 0 : bent ? 0.33 : -0.09,
        );
        foot.rotation.set(
          -thigh.rotation.x - shin.rotation.x,
          s * 0.23,
          -s * 0.17,
        );
      }
      return;
    }
    const step = Math.sin(phase) * swing,
      reach = 23 * Math.sin(step),
      drop = 23 * Math.cos(step) - 0.32;
    hips.position.set(0.58 * swing * Math.cos(phase), drop - 24, 0);
    chest.rotation.set(
      (alien ? 0.14 : 0) + 0.11 * swing,
      0.32 * step,
      -0.06 * swing * Math.cos(phase),
    );
    head.rotation.set(-chest.rotation.x * 0.8, -0.82 * chest.rotation.y, 0);
    for (const { s, arm, forearm, hand, thigh, shin, foot } of limbs) {
      // Two equal links solve the ankle target. Only the returning leg lifts.
      const lift = Math.max(0, s * Math.cos(phase)) ** 2 * swing;
      const down = drop - 7 * lift;
      const bend = Math.acos(Math.min(1, Math.hypot(reach, down) / 23));
      thigh.rotation.set(-Math.atan2(s * reach, down) - bend, 0, 0);
      shin.rotation.set(2 * bend, 0, 0);
      foot.rotation.set(
        -thigh.rotation.x - shin.rotation.x + 0.55 * lift,
        0,
        0,
      );
      arm.rotation.set(
        0.16 + s * step * 0.86,
        0,
        s * (build === anthropod ? 0.32 : alien ? 0.17 : 0.096),
      );
      forearm.rotation.set(-0.28 - 0.3 * swing + 0.21 * s * step, 0, 0);
      hand.rotation.x = 0.09 - 0.13 * s * step;
    }
  }
  let triangles = 0;
  scene.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = part.receiveShadow = true;
      triangles += part.geometry.index.count / 3;
    }
  });
  return { scene, update, triangles, illustrated };
}
