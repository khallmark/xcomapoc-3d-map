import {decode} from './decode.js?v=2';
import {renderer} from './renderer.js';
import {stage, sample} from './battle.js';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const tileset = $('tileset'), layout = $('layout'), divider = $('divider');
const iso = {yaw: Math.PI/4, pitch: Math.PI/6};
const camera = {...iso, mode: 'model', walls: true, solo: false, split: .5};
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
let gpu, catalog, model, pack, map, request, frame, fitZoom, atlas;
// Firefight state: a baked timeline, its clock, and the playback anchor.
const fight = {timeline: null, time: 0, playing: false, start: 0, seed: 7};
const [initialSet, initialLayout, initialFloor] = location.hash.slice(1).split('/');

function draw() {
    if (!map || frame) return;
    frame = requestAnimationFrame(() => {
        frame = null;
        if (fight.timeline) {
            const cut = [camera.solo ? (camera.level-1)*20-1 : -1e9, camera.level*20+6];
            camera.fx = sample(fight.timeline, fight.time, cut);
            gpu.hide(camera.fx.removed);
        } else camera.fx = null;
        // Blasts shake the view a few pixels; the stored camera never moves.
        const shake = camera.fx?.shake ?? 0, t = fight.time*90;
        gpu.draw(shake ? {...camera, x: camera.x+shake*6*Math.sin(t*1.7), y: camera.y+shake*5*Math.cos(t*2.3)} : camera);
        if (fight.timeline) {
            $('clock').value = fight.time;
            $('clockText').textContent = `${fight.time.toFixed(1)} s`;
        }
        $('zoom').value = `${Math.round(camera.zoom / fitZoom * 100)}%`;
    });
}

function fit(top = false) {
    if (!map) return;
    const [w,h,d] = map.size;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const narrow = width <= 770 && innerHeight > 500;
    const pad = narrow ? 24 : 160;
    const sx = top ? w * 24 * Math.SQRT2 : (w+h)*24;
    const sy = top ? h * 24 * Math.SQRT2 : (w+h)*12 + d*40;
    fitZoom = Math.max(.02, Math.min((width-pad)/sx, (height-(narrow ? 200 : 124))/sy));
    const view = top ? {yaw: Math.PI/2, pitch: Math.PI/2} : iso;
    Object.assign(camera, view, {zoom: fitZoom, x: 0, y: -22});
    draw();
}

function zoom(factor, x = 0, y = 0) {
    if (!map) return;
    const target = clamp(camera.zoom*factor, fitZoom*.4, 10);
    camera.x = x + (camera.x-x)*target/camera.zoom;
    camera.y = y + (camera.y-y)*target/camera.zoom;
    camera.zoom = target;
    draw();
}

function changeMode(mode) {
    camera.mode = mode;
    const locked = mode === 'classic' || mode === 'compare';
    for (const button of $('modes').children) button.setAttribute('aria-pressed', button.dataset.mode === mode);
    for (const id of ['turnLeft','turnRight','top']) $(id).disabled = locked;
    divider.hidden = mode !== 'compare';
    if (locked) orbit(iso.yaw - camera.yaw, iso.pitch);
    $('hint').textContent = matchMedia('(pointer: coarse)').matches
        ? (locked ? 'Drag to pan · Pinch to zoom' : 'Drag to rotate · Two fingers to pan and zoom')
        : (locked ? 'Drag to pan · Scroll to zoom' : 'Drag to rotate · Shift + drag to pan · Scroll to zoom');
    draw();
}

function floor(level) {
    if (!map) return;
    const direction = Math.sign(level - camera.level);
    while (direction && level > 0 && level <= map.size[2] && !map.occupied.has(level)) level += direction;
    if (!map.occupied.has(level)) return;
    camera.level = level;
    for (const button of $('levels').children) {
        button.setAttribute('aria-pressed', Number(button.value) === camera.level);
        button.classList.toggle('lower', !camera.solo && Number(button.value) < camera.level);
    }
    $('levels').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'});
    $('solo').setAttribute('aria-pressed', camera.solo);
    $('walls').setAttribute('aria-pressed', camera.walls);
    history.replaceState(null, '', `#${pack.set.id.slice(0,2)}/${layout.value}/${level}`);
    draw();
}

function showLayout(level) {
    const view = pack.views[layout.selectedIndex];
    map = model ? model.scene(pack, view.key) : view;
    gpu.setMap(map);
    clearFight();
    const [w,h,d] = map.size;
    $('dimensions').textContent = `${view.label} · ${w} × ${h} × ${d} tiles`;
    $('levels').replaceChildren();
    map.occupied = new Set(map.batches.map(b => b.z + 1));
    for (let i = d; i >= 1; i--) {
        const button = document.createElement('button');
        button.value = button.textContent = i;
        button.disabled = !map.occupied.has(i);
        button.title = button.disabled ? 'Empty floor' : `View through floor ${i}`;
        button.onclick = () => floor(i);
        $('levels').append(button);
    }
    camera.solo = false;
    camera.walls = true;
    floor(map.occupied.has(level) ? level : view.floor ?? Math.max(...map.occupied));
    fit();
}

function error(e) {
    $('message').hidden = false;
    $('message').textContent = e.message;
    console.error(e);
}

async function load(choice,level) {
    request?.abort();
    request = new AbortController();
    const {signal} = request;
    const set = catalog.sets.find(s => s.id === tileset.value);
    $('message').textContent = `Loading ${set.title}…`;
    $('message').hidden = false;
    layout.disabled = true;
    try {
        const response = await fetch(model ? `${set.id}.gz` : set.file, {signal});
        if (!response.ok) throw Error(`Could not load ${set.title}. Choose another map or reload.`);
        const body = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
        const next = model ? await body.json() : decode(await body.arrayBuffer());
        if (signal.aborted) return;
        if (model) {
            next.set = set;
            next.views = model.choices(next);
            gpu.setAtlas(model.prepare(next, catalog.palette));
            atlas = null;
        } else { gpu.setAtlas(next); atlas = next.atlas; }
        pack = next;
        $('name').textContent = set.title;
        document.title = `${set.title} · Ground missions`;
        $('source').textContent = `${set.group} · ${set.id} · ${set.count} sector${set.count === 1 ? '' : 's'}`;
        layout.replaceChildren();
        const group = document.createElement('optgroup');
        group.label = 'Sector previews';
        for (const {key,title} of pack.views) {
            const parent = key.startsWith('plan') ? layout : group;
            parent.append(new Option(title, key));
        }
        if (group.childElementCount) layout.append(group);
        if (pack.views.some(v=>v.key===choice)) layout.value = choice;
        layout.disabled = layout.options.length === 1;
        showLayout(level);
        $('message').hidden = true;
    } catch (e) {
        if (!signal.aborted) error(e);
    }
}

function step(delta) {
    tileset.selectedIndex = (tileset.selectedIndex + delta + tileset.length) % tileset.length;
    load();
}
// Pivot around the selected room in closeups, and the whole map at fit.
function orbit(delta, pitch = camera.pitch) {
    if (!map) return;
    const {x, y} = camera;
    const focus = clamp(camera.zoom/fitZoom-1, 0, 1);
    const height = (camera.level-.5-map.size[2]/2)*20*2.30940108*camera.zoom*focus;
    const depth = (y+22-height*Math.cos(camera.pitch)) / Math.sin(camera.pitch);
    camera.x = x*Math.cos(delta) + depth*Math.sin(delta);
    camera.y = (depth*Math.cos(delta) - x*Math.sin(delta))*Math.sin(pitch) + height*Math.cos(pitch) - 22;
    camera.yaw += delta;
    camera.pitch = pitch;
    draw();
}
function clearFight() {
    fight.timeline = null;
    fight.playing = false;
    fight.time = 0;
    $('fire').textContent = 'Fire';
    $('clock').disabled = $('replay').disabled = $('intact').disabled = true;
    $('clockText').textContent = '';
}
// Bake once per map, floor and seed; every frame after that is a lookup.
function arm() {
    if (fight.timeline) return;
    fight.timeline = stage(map, {seed: fight.seed, level: camera.level, atlas});
    $('clock').max = fight.timeline.duration;
    $('clock').disabled = $('replay').disabled = $('intact').disabled = false;
}
function tick(now) {
    if (!fight.playing) return;
    fight.time = Math.min(fight.timeline.duration, (now - fight.start)/1000);
    if (fight.time >= fight.timeline.duration) play(false);
    draw();
    requestAnimationFrame(tick);
}
function play(on) {
    if (on) arm();
    fight.playing = on;
    fight.start = performance.now() - fight.time*1000;
    $('fire').textContent = on ? 'Pause' : fight.time ? 'Resume' : 'Fire';
    if (on) requestAnimationFrame(tick);
}
function seek(time) {
    arm();
    fight.time = Math.max(0, Math.min(fight.timeline.duration, time));
    fight.start = performance.now() - fight.time*1000;
    draw();
}
$('fire').onclick = () => {
    if (fight.timeline && fight.time >= fight.timeline.duration) fight.time = 0;
    play(!fight.playing);
};
$('replay').onclick = () => { seek(0); play(true); };
$('intact').onclick = () => { play(false); seek(0); $('fire').textContent = 'Fire'; };
$('clock').oninput = () => { play(false); seek(Number($('clock').value)); };
$('seed').onchange = () => {
    fight.seed = Number($('seed').value) || 1;
    clearFight();
    draw();
};
// Reproducible captures: groundFx.load(seed, floor) then groundFx.seek(seconds).
window.groundFx = {
    seek: time => { play(false); seek(time); },
    load: (seed = 7, level = camera.level) => { fight.seed = seed; $('seed').value = seed; floor(level); clearFight(); arm(); draw(); return fight.timeline; },
    get timeline() { return fight.timeline; },
    camera,
    // Fixed reference camera: centre a world point at a zoom relative to fit.
    focus(point, scale = 3, yaw = iso.yaw, pitch = iso.pitch) {
        const v = [(point[0]-map.size[0]*12)*Math.SQRT2, (point[1]-map.size[1]*12)*Math.SQRT2, (point[2]-map.size[2]*10)*2.30940108];
        const depth = v[0]*Math.cos(yaw)+v[1]*Math.sin(yaw);
        const sx = v[0]*Math.sin(yaw)-v[1]*Math.cos(yaw), sy = v[2]*Math.cos(pitch)-depth*Math.sin(pitch);
        Object.assign(camera, {yaw, pitch, zoom: fitZoom*scale});
        camera.x = -sx*camera.zoom;
        camera.y = sy*camera.zoom;
        draw();
    }
};
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
tileset.onchange = () => load();
layout.onchange = () => showLayout();
for (const button of $('modes').children) button.onclick = () => changeMode(button.dataset.mode);
$('solo').onclick = () => { camera.solo = !camera.solo; floor(camera.level); };
$('walls').onclick = () => { camera.walls = !camera.walls; floor(camera.level); };
$('reset').onclick = () => fit();
$('top').onclick = () => fit(true);
$('minus').onclick = () => zoom(1/1.4);
$('plus').onclick = () => zoom(1.4);
$('turnLeft').onclick = () => orbit(-Math.PI/4);
$('turnRight').onclick = () => orbit(Math.PI/4);
new ResizeObserver(() => fit()).observe(canvas);
window.onkeydown = e => {
    if (e.key==='Escape') $('city')?.click();
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey || !map) return;
    const id = {q:'turnLeft',e:'turnRight',r:'reset',t:'top',w:'walls',i:'solo',f:'fire',b:'replay','+':'plus','=':'plus','-':'minus'}[e.key.toLowerCase()];
    if (id) $(id).click();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        floor(camera.level + (e.key === 'ArrowUp' ? 1 : -1));
    }
};

const pointers = new Map();
canvas.oncontextmenu = e => e.preventDefault();
canvas.onwheel = e => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY, -150, 150)*.002), e.offsetX-canvas.clientWidth/2, e.offsetY-canvas.clientHeight/2);
};
canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
};
canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
canvas.onpointermove = e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX-prev.clientX, dy = e.clientY-prev.clientY;
    pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
        const other = [...pointers.values()].find(p => p !== e);
        const distance = p => Math.hypot(other.clientX-p.clientX, other.clientY-p.clientY);
        zoom(distance(e)/Math.max(1,distance(prev)), (other.offsetX+prev.offsetX-canvas.clientWidth)/2,
             (other.offsetY+prev.offsetY-canvas.clientHeight)/2);
        camera.x += dx/2;
        camera.y += dy/2;
    } else if (e.shiftKey || e.buttons !== 1 || $('top').disabled) {
        camera.x += dx;
        camera.y += dy;
    } else {
        orbit(dx*.008, clamp(camera.pitch+dy*.006, .05, Math.PI/2));
    }
    draw();
};
divider.onpointerdown = e => divider.setPointerCapture(e.pointerId);
divider.onpointermove = e => {
    if (!divider.hasPointerCapture(e.pointerId)) return;
    camera.split = clamp(e.clientX/canvas.clientWidth, .08, .92);
    divider.style.left = `${camera.split*100}%`;
    draw();
};

try {
    if ($('city')) $('city').href = '../'+location.search;
    gpu = renderer(canvas);
    catalog = await (await fetch('catalog.json?v=2',{cache:'no-cache'})).json();
    if (catalog.palette) model = await import('./model.js');
    else if (!catalog.full) {
        for (const button of document.querySelectorAll('[data-mode=classic], [data-mode=compare]')) button.remove();
    }
    for (const label of new Set(catalog.sets.map(s => s.group))) {
        const group = document.createElement('optgroup');
        group.label = label;
        for (const set of catalog.sets.filter(s => s.group === label)) {
            group.append(new Option(`${set.id.slice(0,2)} · ${set.title}`, set.id));
        }
        tileset.append(group);
    }
    tileset.value = catalog.sets.find(s=>s.id.slice(0,2)===initialSet)?.id ?? '02POLICE';
    changeMode('model');
    await load(initialLayout, Number(initialFloor));
} catch (e) { error(e); }
