import * as T from "./three.module.min.js";
import { vertexShader, sampleGrid } from "./rig.js";
import { createStudies } from "./studies.js";

const root = document.getElementById("character-panel")?.shadowRoot ?? document;
const $ = (s) => root.querySelector(s);
const panel = $("dialog");
const asset = (name) => new URL(name, import.meta.url).href;
const roster = $(".roster");
const address = new URL(panel ? asset("./") : location.href);
function updateAddress() {
  if (panel) $("#demos a").href = address;
  else history.replaceState(null, "", address);
}
const stage = $("article canvas"),
  source = $("#source canvas"),
  pose = $("#pose");
const renderer = new T.WebGLRenderer({
  canvas: stage,
  alpha: true,
  antialias: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000),
  scene = new T.Scene();
const material = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: {
    atlas: { value: null },
    painted: { value: false },
    a: { value: new T.Vector4() },
    b: { value: new T.Vector4() },
    cells: { value: new T.Vector2() },
    slots: { value: new T.Vector2() },
    blend: { value: 0 },
    mode: { value: 0 },
    grid: { value: new Float32Array(81) },
    gridScale: { value: 1 },
    rig: { value: 0 },
    phase: { value: 0 },
    swing: { value: 0 },
    height: { value: 1 },
    floorY: { value: 0 },
  },
  vertexShader,
  fragmentShader: `varying vec3 p,n;
    varying vec4 weights,uvA,uvB;
    uniform bool painted;
    uniform sampler2D atlas;
    uniform vec4 a,b;
    uniform vec2 cells;
    uniform float blend,mode;
    vec3 projectArt(vec4 view,float cell){
      vec2 uv=vec2(dot(p.xz,vec2(view.y,-view.x)),.5*dot(p.xz,view.xy)-.8660254*p.y);
      uv=clamp(.5+(uv+view.zw)/cells.y,.001,.999);
      return texture2D(atlas,vec2((cell+uv.x)/cells.x,uv.y)).rgb;
    }
    uniform vec2 slots;
    void main(){
      vec3 norm=normalize(n)*(gl_FrontFacing?1.:-1.);
      float sun=max(0.,dot(norm,normalize(vec3(-.72,1.633,.46))));
      float fill=max(0.,dot(norm,normalize(cameraPosition)));
      vec3 color;
      if(painted){
        color=weights.x*texture2D(atlas,uvA.xy).rgb+weights.y*texture2D(atlas,uvA.zw).rgb
             +weights.z*texture2D(atlas,uvB.xy).rgb+weights.w*texture2D(atlas,uvB.zw).rgb;
      }else color=mix(projectArt(a,slots.x),projectArt(b,slots.y),blend);
      color*=vec3(.71,.76,.84)+.055*norm.y+vec3(.36,.29,.19)*sun+.09*fill;
      if(mode==1.)color=vec3(.74,.85,.94)*(.27+.56*sun+.24*fill)+.16*pow(1.-fill,3.);
      if(mode==2.)color=vec3(.43,.95,.87)*(.25+.75*fill);
      gl_FragColor=vec4(color,1.);
    }`,
});
const u = material.uniforms;
const mesh = new T.Mesh(new T.BufferGeometry(), material);
let hull = mesh.geometry,
  restored;
scene.add(mesh);
let unit,
  model,
  image,
  yaw = 45,
  pitch = 30,
  zoom = 1,
  request = 0;
const rad = Math.PI / 180;
const pan = new T.Vector2();
const play = $("#play"),
  timeline = $("#timeline");
const studyButton = $("#study"),
  referenceButton = $("#reference");
let studies,
  study,
  portrait,
  showArt = true,
  articulated = true;
function referenceView(art) {
  showArt = art;
  if (art && !clip && articulated) {
    yaw = study.yaw;
    pitch = study.pitch ?? 6;
  } else if (!art) {
    yaw = Math.round(yaw / 45) * 45;
    pitch = 30;
  }
}
referenceButton.onclick = () => {
  referenceView(!showArt);
  updateMode();
  draw();
};
let clip,
  clock = 0,
  tick,
  paused = true,
  paint = 0,
  textures = [];
function pause() {
  cancelAnimationFrame(tick);
  paused = true;
  play.textContent = clip ? "▶ Resume" : "▶ Play cycle";
}
panel?.addEventListener("close", pause);
function animate() {
  paused = false;
  play.textContent = "Ⅱ Pause";
  let last = performance.now();
  function step(now) {
    clock =
      (clock +
        (now - last) / (clip.heavy ? 1550 : Math.max(950, clip.length * 115))) %
      1;
    last = now;
    timeline.value = clock * 1000;
    draw();
    tick = requestAnimationFrame(step);
  }
  tick = requestAnimationFrame(step);
}
timeline.oninput = () => {
  pause();
  clock = timeline.valueAsNumber / 1000;
  draw();
};
play.onclick = () => {
  if (!clip) {
    pose.value = "Cycle";
    return load();
  }
  if (paused) animate();
  else pause();
};
function draw() {
  if (!model) return;
  const w = stage.clientWidth,
    h = stage.clientHeight;
  if (!w || !h) return;
  const { ids, offsets, size } = model;
  const angle = ((yaw % 360) + 360) % 360;
  let lo = ids.findLastIndex((i) => i * 45 <= angle);
  if (lo < 0) lo = ids.length - 1;
  const hi = (lo + 1) % ids.length;
  const fraction =
    ((angle - ids[lo] * 45 + 360) % 360) /
    (((ids[hi] - ids[lo] + 8) % 8 || 8) * 45);
  const nearest = fraction < 0.5 ? lo : hi;
  for (const [slot, index] of [
    [u.a, lo],
    [u.b, hi],
  ]) {
    const i = ids[index],
      r = i * 45 * rad;
    slot.value.set(Math.sin(r), Math.cos(r), ...offsets[i]);
  }
  u.slots.value.set(lo, hi);
  u.cells.value.set(ids.length, 2 * size);
  u.blend.value = T.MathUtils.smoothstep(fraction, 0.22, 0.78);
  const active = study && articulated && (!study.staticPose || showArt);
  const posing = active && showArt && !clip;
  const extent = posing
    ? [27, 29]
    : active && study.extent
      ? study.extent
      : active && clip
        ? [28, 38]
        : (clip?.extent ?? model.extent);
  const scale = (zoom * Math.min(w / extent[0], h / extent[1])) / 2;
  if (clip) {
    u.phase.value = clock * 2 * Math.PI;
    if (clip.grid) sampleGrid(clip.grid, clock * clip.length, u.grid.value);
  }
  if (
    stage.width !== Math.floor(w * renderer.getPixelRatio()) ||
    stage.height !== Math.floor(h * renderer.getPixelRatio())
  )
    renderer.setSize(w, h, false);
  // Frame both canvases around the same detail, even when switching to Studio.
  const dx = pan.x * Math.min(w, h),
    dy = pan.y * Math.min(w, h);
  camera.left = (-w / 2 - dx) / scale;
  camera.right = (w / 2 - dx) / scale;
  camera.top = (h / 2 + dy) / scale;
  camera.bottom = (-h / 2 + dy) / scale;
  camera.position.setFromSphericalCoords(400, (90 - pitch) * rad, angle * rad);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  if (active)
    study.update(
      clock * 2 * Math.PI,
      clip ? (clip.swing ?? 0.44) : 0,
      u.mode.value,
      posing,
    );
  renderer.render(active ? study.scene : scene, camera);
  const art = study && showArt;
  referenceButton.textContent = art ? "UFOpaedia art" : "Original sprite";
  if (source.clientWidth) {
    if (source.width !== w * 2 || source.height !== h * 2) {
      source.width = w * 2;
      source.height = h * 2;
    }
    const ctx = source.getContext("2d"),
      cell = (clip?.size ?? size) * 2,
      d = 2 * cell * scale;
    ctx.clearRect(0, 0, w * 2, h * 2);
    ctx.save();
    ctx.translate(2 * dx, 2 * dy);
    ctx.imageSmoothingEnabled = !!art;
    if (art) {
      const [left, top] = study.offset;
      const ratio = posing ? scale / 4 : (zoom * Math.min(w, h)) / 232;
      ctx.drawImage(
        portrait,
        w + (left - 232) * ratio,
        h + (top - 232) * ratio,
        portrait.width * ratio,
        portrait.height * ratio,
      );
    } else
      ctx.drawImage(
        image,
        nearest * cell,
        clip ? (Math.round(clock * clip.length) % clip.length) * cell : 0,
        cell,
        cell,
        w - d / 2,
        h - d / 2,
        d,
        d,
      );
    ctx.restore();
  }
  $("#stats").textContent =
    `${Math.round(angle)}° / ${Math.round(pitch)}° · ${(active ? study.triangles : mesh.geometry.index.count / 3).toLocaleString()} tris`;
  $("#facing").textContent = art
    ? "Original illustration · 329 × 417 crop"
    : `${ids[nearest] * 45}° / 30° · ` +
      (clip
        ? `Frame ${(Math.round(clock * clip.length) % clip.length) + 1}/${clip.length}`
        : `${model.unique} unique ${model.unique === 1 ? "view" : "views"}`);
  $("#zoom").textContent = Math.round(zoom * 100) + "%";
  Array.from($("#strip").children).forEach((el, i) =>
    el.setAttribute("aria-pressed", !posing && nearest === i),
  );
}
function match(angle) {
  yaw = angle;
  pitch = 30;
  if (study) {
    showArt = false;
    updateMode();
  }
  draw();
}
function thumbnail(img, index) {
  const c = document.createElement("canvas");
  c.width = c.height = img.height;
  c.getContext("2d").drawImage(img, -index * c.width, 0);
  return c;
}
function paintedGeometry(buffer) {
  const count = new Uint32Array(buffer, 0, 1)[0];
  const data = new T.InterleavedBuffer(
    new Float32Array(buffer, 4, count * 15),
    15,
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.InterleavedBufferAttribute(data, 3, 0));
  for (const [i, name] of ["confidence", "frontSide", "backSide"].entries())
    g.setAttribute(name, new T.InterleavedBufferAttribute(data, 4, 3 + 4 * i));
  g.setIndex(
    new T.BufferAttribute(
      new Uint32Array(buffer, 4 + data.array.byteLength),
      1,
    ),
  );
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}
async function illustration(key) {
  const [buffer, map, back] = await Promise.all([
    fetch(asset(key + "-plate.bin")).then((r) => r.arrayBuffer()),
    new T.TextureLoader().loadAsync(asset(key + "-plate.webp")),
    new T.TextureLoader().loadAsync(asset(key + "-back.webp")),
  ]);
  map.flipY = back.flipY = false;
  const count = new DataView(buffer).getUint32(0, true);
  const points = new T.InterleavedBuffer(
    new Float32Array(buffer, 4, count * 5),
    5,
  );
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.InterleavedBufferAttribute(points, 3, 0),
  );
  geometry.setAttribute("uv", new T.InterleavedBufferAttribute(points, 2, 3));
  geometry.setIndex(
    new T.BufferAttribute(new Uint32Array(buffer, 4 + count * 20), 1),
  );
  geometry.computeVertexNormals();
  const surface = new T.ShaderMaterial({
    uniforms: {
      art: { value: map },
      rear: { value: back },
      mode: { value: 0 },
    },
    vertexShader: `varying vec2 st; varying vec3 n; varying float front;
      void main(){st=uv; n=normalMatrix*normal; front=normal.z;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D art,rear; uniform int mode;
      varying vec2 st; varying vec3 n; varying float front;
      void main(){
        float light=.55+.45*dot(normalize(n),normalize(vec3(-.4,.65,.6)));
        vec3 base=texture2D(rear,st).rgb*(.76+.29*light);
        vec3 rgb=mix(base,texture2D(art,st).rgb,smoothstep(-.32,.18,front));
        if(mode==1) rgb=vec3(.84,.9,.94)*light;
        if(mode==2) rgb=vec3(.35,.94,.85);
        gl_FragColor=vec4(rgb,1.);
      }`,
  });
  const scene = new T.Scene();
  scene.add(new T.Mesh(geometry, surface));
  return {
    scene,
    staticPose: true,
    yaw: 0,
    pitch: 0,
    offset: [67.5, 23.5],
    triangles: geometry.index.count / 3,
    update(time, swing, mode) {
      surface.uniforms.mode.value = mode;
      surface.wireframe = mode === 2;
    },
    dispose() {
      geometry.dispose();
      surface.dispose();
      map.dispose();
      back.dispose();
    },
  };
}
async function load() {
  pause();
  play.disabled = studyButton.disabled = referenceButton.disabled = true;
  const next = pose.value === "Cycle" ? unit.clip : null;
  const token = ++request,
    data = unit.poses[next ? "Idle" : pose.value];
  const original = new Image();
  original.src = asset(data.path + ".png");
  const reference = next ? new Image() : original;
  if (next) reference.src = asset(unit.key + "-cycle.png");
  const detailed =
    ["xcom2", "xcom3", "xcom4", "skel", "antrp", "bsk"].includes(unit.key) &&
    data === unit.poses.Idle;
  const repainted = !detailed && data === unit.poses.Idle;
  const alien =
    repainted && !next && unit.group === "Alien" && unit.key !== "gun";
  const key = alien ? unit.key.replace(/[12]$/, "") : unit.key;
  const plate = new Image();
  if (detailed || alien) plate.src = asset(key + "-art.png");
  $("output").textContent = "Loading…";
  try {
    const [buf, neural, basic, models, turn, surface, sculpt] =
      await Promise.all([
        fetch(asset(data.path + ".bin")).then((r) => r.arrayBuffer()),
        new T.TextureLoader().loadAsync(asset(data.path + "-neural.webp")),
        new T.TextureLoader().loadAsync(asset(data.path + "-4.png")),
        detailed ? (studies ??= createStudies(renderer)) : null,
        repainted &&
          fetch(asset(unit.key + "-painted.bin")).then((r) => r.arrayBuffer()),
        repainted &&
          new T.TextureLoader().loadAsync(asset(unit.key + "-painted.webp")),
        alien ? illustration(key) : null,
        (detailed || alien) && plate.decode(),
        original.decode(),
        reference.decode(),
      ]);
    if (token !== request) {
      neural.dispose();
      basic.dispose();
      if (surface) surface.dispose();
      sculpt?.dispose();
      return;
    }
    const pos = new Float32Array(buf, 0, data.count * 3);
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      pos[i] = x * Math.SQRT2;
      pos[i + 1] = z * 2.30940108 + data.base;
      pos[i + 2] = y * Math.SQRT2;
    }
    hull.dispose();
    restored?.dispose();
    restored = turn ? paintedGeometry(turn) : null;
    mesh.geometry = hull = new T.BufferGeometry();
    mesh.geometry.setAttribute("position", new T.BufferAttribute(pos, 3));
    // Swapping the ground renderer's Z-up axes reverses the winding.
    const indices = new Uint32Array(buf, pos.byteLength);
    for (let i = 0; i < indices.length; i += 3)
      [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
    mesh.geometry.setIndex(new T.BufferAttribute(indices, 1));
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    for (const t of textures) t.dispose();
    textures = surface ? [neural, basic, surface] : [neural, basic];
    for (const t of textures) t.flipY = false;
    clip = next;
    clock = 0;
    timeline.value = 0;
    timeline.hidden = !clip;
    play.hidden = !unit.clip;
    play.disabled = false;
    u.rig.value = clip ? (clip.grid ? 2 : 1) : 0;
    u.gridScale.value = data.size * 0.75;
    u.swing.value = clip?.swing ?? 0;
    image = reference;
    model = data;
    study?.dispose?.();
    study = sculpt ?? models?.[unit.key];
    portrait = plate;
    if (study) referenceView(articulated && !clip);
    else if (showArt) referenceView(false);
    studyButton.textContent = detailed ? "Articulated" : "Painted";
    studyButton.disabled = studyButton.hidden = !study && !restored;
    referenceButton.disabled = referenceButton.hidden = !study;
    $("#source strong").hidden = !!study;
    updateMode();
    $("#strip").replaceChildren(
      ...data.ids.map((i, j) => {
        const button = document.createElement("button");
        button.append(thumbnail(original, j), i * 45 + "°");
        button.onclick = () => match(i * 45);
        return button;
      }),
    );
    $("output").textContent = "";
    if (!showArt && !data.ids.includes(((Math.round(yaw / 45) % 8) + 8) % 8))
      match(data.ids[0] * 45);
    else draw();
    stage.dataset.model = clip ? unit.key + "-cycle" : data.path;
    if (clip && (!panel || panel.open)) animate();
    else pause();
  } catch (error) {
    if (detailed) studies = null;
    if (token === request)
      $("output").textContent =
        "Could not load this pose. Select it again to retry.";
    console.error(error);
  }
}
function select(item) {
  unit = item;
  $("h1").textContent = item.name;
  $("#detail").textContent =
    item.group +
    " / " +
    item.key +
    " · " +
    item.parts.length +
    " image pack" +
    (item.parts.length === 1 ? "" : "s");
  $("#detail").title = item.parts.join(", ");
  const old = pose.value;
  pose.replaceChildren(...Object.keys(item.poses).map((p) => new Option(p, p)));
  if (item.clip) pose.add(new Option("Cycle", "Cycle"));
  if (item.poses[old] || (old === "Cycle" && item.clip)) pose.value = old;
  pose.disabled = pose.length === 1;
  root
    .querySelectorAll("nav button")
    .forEach((b) => b.setAttribute("aria-pressed", b.id === item.key));
  address.hash = item.key;
  updateAddress();
  zoom = 1;
  pan.set(0, 0);
  load();
}
pose.onchange = load;
const compare = $("#compare");
compare.onclick = (e) => {
  const panel = $("#source");
  panel.hidden = !panel.hidden;
  e.currentTarget.setAttribute("aria-pressed", !panel.hidden);
  draw();
};
if (matchMedia("(max-width: 760px)").matches) compare.click();

const studio = $("#studio");
function setStudio(active) {
  roster.classList.toggle("studio", active);
  studio.setAttribute("aria-pressed", active);
  studio.textContent = active ? "Exit studio" : "Studio";
  if (active) address.searchParams.set("view", "studio");
  else address.searchParams.delete("view");
  updateAddress();
  if (!active) {
    studio.focus();
    $("nav [aria-pressed=true]")?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }
}
studio.onclick = () => setStudio(!roster.classList.contains("studio"));
if (address.searchParams.get("view") === "studio")
  setStudio(true);

function stepCharacter(direction) {
  const buttons = [...root.querySelectorAll("nav button")];
  const index = buttons.findIndex(
    (b) => b.getAttribute("aria-pressed") === "true",
  );
  if (index < 0) return;
  const next = buttons[(index + direction + buttons.length) % buttons.length];
  if (next.hidden) {
    const search = $("input[type=search]");
    search.value = "";
    search.dispatchEvent(new Event("input"));
  }
  next.click();
}
$("#previous").onclick = () => stepCharacter(-1);
$("#next").onclick = () => stepCharacter(1);
document.addEventListener("keydown", (e) => {
  if (panel && !panel.open) return;
  if (!roster.classList.contains("studio")) return;
  if (e.key === "Escape") {
    e.preventDefault();
    setStudio(false);
  }
  if (e.composedPath()[0] === timeline || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "ArrowLeft") stepCharacter(-1);
  if (e.key === "ArrowRight") stepCharacter(1);
});
function updateMode() {
  const active = (study || restored) && articulated;
  const illustrationPose = study?.staticPose && showArt && articulated;
  if (study?.staticPose)
    studyButton.textContent = illustrationPose ? "Sculpt" : "Painted";
  const painted = !!(restored && active && !illustrationPose);
  mesh.geometry = painted ? restored : hull;
  u.painted.value = painted;
  u.atlas.value = textures[painted ? 2 : paint];
  const box = mesh.geometry.boundingBox;
  if (box) {
    u.floorY.value = box.min.y;
    u.height.value = box.max.y - box.min.y;
  }
  const mode = u.mode.value;
  studyButton.setAttribute("aria-pressed", !!active && !mode);
  const i = mode ? mode + 1 : active ? -1 : paint;
  Array.from($("#mode").children).forEach((b, j) =>
    b.setAttribute("aria-pressed", i === j),
  );
  $("#surface").textContent = [
    painted
      ? "Reconstructed · AI paint"
      : active
        ? "UFOpaedia sculpt"
        : paint
          ? "Scale2x · 4×"
          : "Real-ESRGAN · 4×",
    active ? studyButton.textContent + " · Clay" : "Untextured mesh",
    active ? studyButton.textContent + " · Wire" : "Wireframe",
  ][mode];
}
studyButton.onclick = () => {
  articulated = true;
  if (study) referenceView(!clip);
  u.mode.value = 0;
  material.wireframe = false;
  updateMode();
  draw();
};
root.querySelectorAll("#mode button").forEach(
  (button, i) =>
    (button.onclick = () => {
      if (i < 2) {
        articulated = false;
        if (study) referenceView(false);
        paint = i;
      }
      u.mode.value = Math.max(0, i - 1);
      material.wireframe = i === 3;
      updateMode();
      draw();
    }),
);
function magnify(by, anchor = new T.Vector2(), target = anchor) {
  const next = T.MathUtils.clamp(zoom * by, 0.4, 5);
  const limit = Math.max(0, (next - 1) / 2);
  pan
    .sub(anchor)
    .multiplyScalar(next / zoom)
    .add(target)
    .clampScalar(-limit, limit);
  zoom = next;
  draw();
}
$("#plus").onclick = () => magnify(1.2);
$("#minus").onclick = () => magnify(1 / 1.2);
$("#reset").onclick = () => {
  zoom = 1;
  pan.set(0, 0);
  if (study && articulated && !clip) {
    referenceView(true);
    updateMode();
    return draw();
  }
  match(model?.ids.length === 1 ? model.ids[0] * 45 : 45);
};
for (const c of [stage, source]) {
  const pointers = new Map();
  const point = (e) =>
    new T.Vector2(
      e.offsetX - c.clientWidth / 2,
      e.offsetY - c.clientHeight / 2,
    ).divideScalar(Math.min(c.clientWidth, c.clientHeight));
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
  };
  c.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  c.onpointermove = (e) => {
    const from = pointers.get(e.pointerId);
    if (!from) return;
    const to = point(e);
    pointers.set(e.pointerId, to);
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((p) => p !== to);
      const distance = from.distanceTo(other);
      if (distance)
        magnify(
          to.distanceTo(other) / distance,
          from.lerp(other, 0.5),
          to.clone().lerp(other, 0.5),
        );
    } else if (e.shiftKey) {
      magnify(1, from, to);
    } else {
      yaw -= e.movementX * 0.65;
      pitch = T.MathUtils.clamp(pitch + e.movementY * 0.45, -86, 86);
      draw();
    }
  };
  c.onwheel = (e) => {
    e.preventDefault();
    magnify(Math.exp(-e.deltaY * 0.001), point(e));
  };
}
new ResizeObserver(draw).observe(stage);
const catalog = await fetch(asset("catalog.json")).then((r) => r.json());
const nav = $("nav");
for (const group of ["X-COM", "Alien", "Civilian", "Faction"]) {
  const items = catalog.filter((item) => item.group === group);
  const title = document.createElement("h2");
  title.append(
    group,
    Object.assign(document.createElement("span"), {
      textContent: items.length,
    }),
  );
  nav.append(title);
  for (const item of items) {
    const b = document.createElement("button"),
      img = new Image();
    b.id = item.key;
    b.onclick = () => select(item);
    b.textContent = item.name;
    b.dataset.search = [item.name, item.group, item.key, ...item.parts]
      .join(" ")
      .toLowerCase();
    img.onload = () => b.prepend(thumbnail(img, 0));
    img.src = asset(item.poses.Idle.path + ".png");
    nav.append(b);
  }
}
$("input").oninput = (e) => {
  const q = e.target.value.toLowerCase().trim();
  let hits = 0,
    title;
  nav.querySelector("p")?.remove();
  for (const b of nav.children) {
    if (b.tagName === "H2") {
      title = b;
      b.hidden = true;
      continue;
    }
    b.hidden = !b.dataset.search.includes(q);
    if (!b.hidden) {
      title.hidden = false;
      hits++;
    }
  }
  if (!hits)
    nav.append(
      Object.assign(document.createElement("p"), {
        textContent: "No characters found",
      }),
    );
};
select(
  catalog.find((x) => x.key === address.hash.slice(1)) ||
    catalog.find((x) => x.key === "xcom2"),
);
