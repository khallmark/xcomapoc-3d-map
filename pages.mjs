import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {decode as ground} from './ground/decode.js';

// Build from the viewer sources and checked render files only. A
// private offline page must never be an input to the Pages assembly step.
const [, , scenes,output,fullDirectory]=process.argv;
if(!scenes||!output)throw Error('Usage: node pages.mjs scenes output [full-ground-directory]');

// The full atlas stays outside Git. Removing the release and rebuilding
// restores the reduced scenes. A broken download must not replace the site.
async function releaseScenes(){
 if(process.env.GITHUB_ACTIONS!=='true')return;
 const url='https://github.com/khallmark/xcomapoc-3d-map/releases/download/ground-v2/ground-full.tar';
 const response=await fetch(url);
 if(response.status===404)return;
 if(!response.ok)throw Error(`Ground release: HTTP ${response.status}`);
 const input=Buffer.from(await response.arrayBuffer());
 if(createHash('sha256').update(input).digest('hex')!=='39926dc6b0da8c68aef58340aa180d44397ef1a76ed34c31dfeef0ff8fd679cf')
  throw Error('Ground release checksum mismatch');
 const dir='build/ground-release';
 mkdirSync('build',{recursive:true});
 mkdirSync(dir);
 execFileSync('tar',['-xf','-','-C',dir],{input});
 return dir;
}
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const decode=Function(source('decode.js')+'\nreturn decodeScene;')();
const files=new Map();

// Link crawlers read the initial HTML without running the WebGL viewer.
function addPage(path,html,title,description,alt){
 const url=`https://khallmark.github.io/xcomapoc-3d-map/${path}`;
 const image=`${path}preview.jpg`;
 files.set(image,readFileSync(new URL(image,import.meta.url)));
 files.set(`${path}index.html`,html.replace(/<title>.*?<\/title>/,`<title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${url}preview.jpg">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${alt}">
    <meta name="twitter:card" content="summary_large_image">`));
}

for(let i=1;i<=5;i++){
 const name=`city-${i}.bin`,data=readFileSync(join(scenes,name));
 const raw=gunzipSync(data,{maxOutputLength:96*1024*1024});
 const {instances,views}=decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 if(instances.length<1000)throw Error('Incomplete scene');
 console.log(`${name}: ${instances.length} placements, ${Object.keys(views).length} landmarks`);
 files.set(name,data);
}
let page=source('explore.template').replace('/*private*/',()=>source('decode.js')+source('public.js'))
 .replace('id="ground" hidden','id="ground"')
 .replace('/*landmarks*/','').replace(/<button class="source"[^>]*>[^<]*<\/button\s*>/g,'')
 .replace('original sampling','point sampling');
for(const name of ['geometry','lighting','renderer','craft','physics','flight','camera'])page=page.replace(`/*${name}*/`,()=>source(`${name}.js`));
if(/atob\(|CITY_CATALOG|CITY_MAPS|class="source"|\/\*private\*\//.test(page))throw Error('Unexpected source in public build');
addPage('',page,'X-COM: Apocalypse | Explore Mega-Primus in 3D',
 'Fly a Hoverbike through Mega-Primus, follow the people tubes and explore all five city maps in your browser.',
 'Blue glass buildings and elevated people tubes in a 3D view of Mega-Primus.');
files.set('.nojekyll','');
const full=fullDirectory || await releaseScenes();
const sets=[];
let plans=0;
for(let i=1;i<=58;i++){
 if([9,13,16,17,24,29,31,34,38,49].includes(i))continue;
 const id=String(i).padStart(2,'0'),name=`ground-${id}.bin`;
 const data=readFileSync(join(full || scenes,name));
 const raw=gunzipSync(data,{maxOutputLength:96*1024*1024});
 const {set,views}=ground(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 if(set.id.slice(0,2)!==id)throw Error(`Wrong tileset in ${name}`);
 if(!!views[0].classic!==!!full)throw Error(`Unexpected texture format in ${name}`);
 plans+=views.filter(v=>v.key.startsWith('plan')).length;
 const file=full ? `full-${id}.bin` : name;
 sets.push({...set,file});
 files.set('ground/'+file,data);
}
const sectors=sets.reduce((n,s)=>n+s.count,0);
if(sets.length!==48||sectors!==446||plans!==63)throw Error('Incomplete ground catalog');
console.log(`Ground (${full ? 'full' : 'reduced'}): ${sets.length} tilesets, ${sectors} sectors, ${plans} layouts`);
files.set('ground/catalog.json',JSON.stringify({sets,full:!!full}));
for(const file of ['viewer.js','renderer.js','decode.js','style.css'])files.set('ground/'+file,source('ground/'+file));
const groundPage=source('ground/index.html')
 .replace('<!-- city link -->','<a href="../" id="city" title="Return to city (Esc)">‹ Mega-Primus</a>')
 .replace('<div>OpenApoc<strong>', '<div><strong>');
addPage('ground/',groundPage,'X-COM: Apocalypse | Explore the ground maps in 3D',
 'Step inside the police station, robot factory and X-COM base. Explore 48 ground tilesets floor by floor in your browser.',
 'A cutaway of the Mega-Primus police station with two patrol vehicles in the hangar.');
// Refuse to reuse a folder that could contain a previous or private build.
mkdirSync(output);
mkdirSync(join(output,'ground'));
for(const [name,data] of files)writeFileSync(join(output,name),data);
