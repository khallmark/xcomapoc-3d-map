import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {decode as ground} from './ground/decode.js';

// Build from the viewer sources and checked render files only. A
// private offline page must never be an input to the Pages assembly step.
const [, , scenes,output]=process.argv;
if(!scenes||!output)throw Error('Usage: node pages.mjs scenes output');
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const decode=Function(source('decode.js')+'\nreturn decodeScene;')();
const files=new Map();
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
files.set('index.html',page);
files.set('.nojekyll','');
const sets=[];
let plans=0;
for(let i=1;i<=58;i++){
 if([9,13,16,17,24,29,31,34,38,49].includes(i))continue;
 const id=String(i).padStart(2,'0'),name=`ground-${id}.bin`;
 const data=readFileSync(join(scenes,name));
 const raw=gunzipSync(data,{maxOutputLength:96*1024*1024});
 const {set,views}=ground(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 if(set.id.slice(0,2)!==id)throw Error(`Wrong tileset in ${name}`);
 plans+=views.filter(v=>v.key.startsWith('plan')).length;
 sets.push(set);
 files.set('ground/'+name,data);
}
const sectors=sets.reduce((n,s)=>n+s.count,0);
if(sets.length!==48||sectors!==446||plans!==63)throw Error('Incomplete ground catalog');
console.log(`Ground: ${sets.length} tilesets, ${sectors} sectors, ${plans} layouts`);
files.set('ground/catalog.json',JSON.stringify({sets}));
for(const file of ['viewer.js','renderer.js','decode.js','style.css'])files.set('ground/'+file,source('ground/'+file));
files.set('ground/index.html',source('ground/index.html')
 .replace('<!-- city link -->','<a href="../" id="city" title="Return to city (Esc)">‹ Mega-Primus</a>')
 .replace('<div>OpenApoc<strong>', '<div><strong>')
 .replace(/<button data-mode="classic">[\s\S]*?data-mode="compare".*?<\/button>/,'<button data-mode="mesh">Mesh</button>'));
// Refuse to reuse a folder that could contain a previous or private build.
mkdirSync(output);
mkdirSync(join(output,'ground'));
for(const [name,data] of files)writeFileSync(join(output,name),data);
