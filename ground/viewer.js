import {decode} from './decode.js?v=2';
import {renderer, rigs} from './renderer.js';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
window.recoverViewer(canvas, $('message'));
const tileset = $('tileset'), layout = $('layout'), divider = $('divider');
const iso = {yaw: Math.PI/4, pitch: Math.PI/6};
const camera = {...iso, mode: 'model', walls: true, solo: false, split: .5};
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let gpu, catalog, model, pack, map, request, frame, fitZoom, pulse, checkFrame, configure, liftView;
const [initialSet, initialLayout, initialFloor] = location.hash.slice(1).split('/');

reducedMotion.onchange = draw;
function draw() {
    if (!map || frame) return;
    clearTimeout(pulse);
    cancelAnimationFrame(checkFrame);
    frame = requestAnimationFrame(time => {
        frame = null;
        if (gpu.draw(camera, reducedMotion.matches ? null : time)) {
            // Pace the effect at 30 Hz. Back off after a slow frame
            // without permanently freezing the lift after a map load.
            checkFrame = requestAnimationFrame(next => {
                if (next-time < 30) draw();
                else pulse = setTimeout(draw, Math.min(250,(next-time)/2));
            });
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

// Lighting follows the setting: the X-COM base is underground, tilesets
// 39-48 are in the alien dimension and 51-58 are crash sites in the city.
// Only the park and the slum streets are open to the sky. Every other
// human building is inside a megastructure, even where the map cuts off
// the floors above.
function climate(id) {
    const n = Number(id.slice(0,2));
    return n === 37 ? 'base' : n >= 39 && n <= 48 ? 'alien' : n >= 51 ? 'ufo' : n === 11 || n === 28 ? 'city' : 'interior';
}

function showLayout(level) {
    liftView = false;
    const view = pack.views[layout.selectedIndex];
    map = model ? model.scene(pack, view.key) : view;
    gpu.setMap(map);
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
        } else gpu.setAtlas(next);
        pack = next;
        camera.profile = climate(set.id);
        configure?.(rigs[camera.profile]);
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
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
tileset.onchange = () => load();
layout.onchange = () => showLayout();
for (const button of $('modes').children) button.onclick = () => changeMode(button.dataset.mode);
$('solo').onclick = () => { camera.solo = !camera.solo; floor(camera.level); };
$('walls').onclick = () => { camera.walls = !camera.walls; floor(camera.level); };
$('reset').onclick = () => { liftView = false; fit(); };
$('top').onclick = () => fit(true);
$('minus').onclick = () => zoom(1/1.4);
$('plus').onclick = () => zoom(1.4);
$('turnLeft').onclick = () => orbit(-Math.PI/4);
$('turnRight').onclick = () => orbit(Math.PI/4);
// Hold the opening lift close-up until another view is chosen.
function closeUp() {
    const scale=Math.min(canvas.clientWidth/310,canvas.clientHeight/182);
    Object.assign(camera,{zoom:scale,x:-48*scale,y:-62*scale-20});
    draw();
}
new ResizeObserver(() => { fit(); if (liftView) closeUp(); }).observe(canvas);
window.onkeydown = e => {
    if (e.key==='Escape') $('city')?.click();
    if (e.target.matches('select,input') || e.ctrlKey || e.metaKey || e.altKey || !map) return;
    const id = {q:'turnLeft',e:'turnRight',r:'reset',t:'top',w:'walls',i:'solo','+':'plus','=':'plus','-':'minus'}[e.key.toLowerCase()];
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
    liftView = false;
    zoom(Math.exp(-clamp(e.deltaY, -150, 150)*.002), e.offsetX-canvas.clientWidth/2, e.offsetY-canvas.clientHeight/2);
};
canvas.onpointerdown = e => {
    liftView = false;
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
    configure = window.study(false, (value, pass, rain, storm) => {
        Object.assign(camera, {lit: value != null, spill: value != null ? value/100 : 0, glow: (value ?? 100)/100, pass, rain, storm});
        draw();
    });
    // Without a link, open on the police lift close-up from the city study.
    const lift = !location.hash || location.hash.startsWith('#02/13/');
    await load(lift ? '13' : initialLayout, lift ? Number(initialFloor) || 1 : Number(initialFloor));
    liftView = lift;
    if (lift) closeUp();
    if(location.search.includes('bench'))window.renderStudy=(spill,time)=>gpu.draw({...camera,spill},time);
} catch (e) { error(e); }
