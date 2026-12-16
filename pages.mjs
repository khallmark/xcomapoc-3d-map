import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {decode as ground} from './ground/decode.js';

// Build from the viewer sources and checked render files only. A
// private offline page must never be an input to the Pages assembly step.
const [, , scenes,output,fullDirectory,spriteDirectory,characterDirectory]=process.argv;
if(!scenes||!output)throw Error('Usage: node pages.mjs scenes output [full-ground-directory] [city-sprites-directory] [characters-directory]');

// Full renders stay outside Git. Removing a release and rebuilding
// restores the reduced scenes. A broken download must not replace the site.
async function releaseScenes(tag,name,digest){
 if(process.env.GITHUB_ACTIONS!=='true')return;
 const url=`https://github.com/khallmark/xcomapoc-3d-map/releases/download/${tag}/${name}.tar`;
 const response=await fetch(url);
 if(response.status===404)return;
 if(!response.ok)throw Error(`${tag} release: HTTP ${response.status}`);
 const input=Buffer.from(await response.arrayBuffer());
 if(createHash('sha256').update(input).digest('hex')!==digest)throw Error(`${tag} release checksum mismatch`);
 const dir=`build/${tag}`;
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
 if(roster){
  const dir=path?'../characters/':'characters/';
  const controls=source('characters/index.html').match(/<aside>[\s\S]*<\/main>/)[0]
   .replace(/<div id="demos">[\s\S]*?<\/div>/,`<div id="demos">
     <button id="return" title="Back to the map (Esc)"></button>
     <a href="${dir}" target="_blank" aria-label="Open this character in a new tab" title="Open this character in a new tab">↗</a>
    </div>`);
  html=html.replace('</body>',()=>`<div id="character-panel"><template shadowrootmode="open">
     <style>${source('characters/style.css')}</style>
     <dialog aria-label="Tactical roster" closedby="any"><div class="roster">${controls}</div></dialog>
    </template></div>
    <script type="module" src="${dir}panel.js"></script>
  </body>`);
 }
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

const sprites=spriteDirectory || await releaseScenes('city-v1','city-sprites',
 'a7996f25b43267ab2f0c3adfa131dd01ecefc5444b6c7092443883a46e47eff9');
for(let i=1;i<=5;i++){
 const name=`city-${i}.bin`,data=readFileSync(join(scenes,name));
 const raw=gunzipSync(data,{maxOutputLength:96*1024*1024});
 const {instances,views}=decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 if(instances.length<1000)throw Error('Incomplete scene');
 console.log(`${name}: ${instances.length} placements, ${Object.keys(views).length} landmarks`);
 files.set(name,data);
 if(sprites){
  const file=`sprites-${i}.bin`,picture=readFileSync(join(sprites,file));
  const size=2048+6400*3360;
  if(gunzipSync(picture,{maxOutputLength:size}).length!==size)throw Error(`Invalid ${file}`);
  files.set(file,picture);
 }
}
// Character art stays outside Git like the other renders. Without it the
// roster and its links are left out of the site.
const roster=characterDirectory || await releaseScenes('characters-v2','characters',
 'fffedee2cddd5bc19e76eb27b79c22683c4f5ed04f62ec4414a62fdd833c0505');
if(roster){
 const catalog=JSON.parse(readFileSync(join(roster,'catalog.json'),'utf8'));
 const need=new Set(['catalog.json','alloy.png','weave.png','hide.png','dermis.png','chitin.png']);
 for(const {key,group,poses,clip} of catalog){
  for(const {path} of Object.values(poses))for(const end of ['.bin','.png','-4.png','-neural.webp'])need.add(path+end);
  if(clip)need.add(key+'-cycle.png');
  // Keep the earlier painted meshes and alien plates alongside the new rigs.
  if(key!=='xcom2' && key!=='skel')for(const end of ['-painted.bin','-painted.webp'])need.add(key+end);
  if(['xcom2','xcom3','xcom4','skel','antrp','bsk'].includes(key)){
   for(const end of ['-paint.webp','-turn.webp','-fit.bin','-art.png'])need.add(key+end);
   if(key==='antrp'||key==='bsk')for(const end of ['-plate.bin','-plate.webp'])need.add(key+end);
  }else if(group==='Alien' && key!=='gun'){
   const subject=key.replace(/[12]$/,'');
   for(const end of ['-art.png','-plate.bin','-plate.webp','-back.webp'])need.add(subject+end);
  }
 }
 if(catalog.length!==51 || need.size!==716)throw Error('Incomplete character catalog');
 let bytes=0;
 for(const name of need){
  if(!/^[\w-]+\.(bin|png|webp|json)$/.test(name))throw Error(`Unexpected character file ${name}`);
  const data=readFileSync(join(roster,name));
  if(!data.length)throw Error(`Empty character asset ${name}`);
  bytes+=data.length;
  files.set('characters/'+name,data);
 }
 for(const file of ['panel.js','viewer.js','rig.js','studies.js','style.css','three.module.min.js','three.LICENSE.txt'])files.set('characters/'+file,source('characters/'+file));
 files.set('characters/index.html',source('characters/index.html'));
 console.log(`Characters: ${catalog.length} appearances, ${need.size} files, ${(bytes/1048576).toFixed(1)} MiB`);
}else console.log('Characters: disabled');
console.log(`City sprite comparisons: ${sprites?'enabled':'disabled'}`);
files.set('study.js',source('study.js'));
let page=source('explore.template').replace('/*private*/',()=>source('decode.js')+source('public.js'))
 .replace('/*study*/',()=>source('study.js'))
 .replace('id="ground" hidden','id="ground"')
 .replace('/*landmarks*/','').replace(/<button class="source"[^>]*>[^<]*<\/button\s*>/g,'')
 .replace('original sampling','point sampling');
if(roster)page=page.replace('<!-- roster link -->','<a id="roster" href="characters/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.5"/><path d="M5 22v-5a7 7 0 0 1 14 0v5"/></svg>Characters</a>');
if(roster&&!page.includes('id="roster"'))throw Error('City page layout changed');
if(!sprites)page=page.replace(/<button id="(sprites|compare)"[^>]*>[^<]*<\/button\s*>/g,'');
for(const name of ['geometry','lighting','renderer','craft','physics','flight','sprites','reflections','storm','camera'])page=page.replace(`/*${name}*/`,()=>source(`${name}.js`));
if(/atob\(|CITY_CATALOG|CITY_MAPS|class="source"|\/\*private\*\//.test(page))throw Error('Unexpected source in public build');
addPage('',page,'X-COM: Apocalypse | Explore Mega-Primus in 3D',
 'Fly a Hoverbike through Mega-Primus, follow the people tubes and explore all five city maps in your browser.',
 'Blue glass buildings and elevated people tubes in a 3D view of Mega-Primus.');
files.set('.nojekyll','');
const full=fullDirectory || await releaseScenes('ground-v2','ground-full',
 '39926dc6b0da8c68aef58340aa180d44397ef1a76ed34c31dfeef0ff8fd679cf');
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
 .replace('<!-- city link -->','<a href="../" id="city" title="Return to city (Esc)"><span class="long">‹ Mega-Primus</span><span class="short">‹ City</span></a>'+(roster?'<a href="../characters/" id="roster">Characters</a>':''))
 .replace('<div>OpenApoc<strong>', '<div><strong>');
if(roster&&!groundPage.includes('id="roster"'))throw Error('Ground page layout changed');
addPage('ground/',groundPage,'X-COM: Apocalypse | Explore the ground maps in 3D',
 'Step inside the police station, robot factory and X-COM base. Explore 48 ground tilesets floor by floor in your browser.',
 'A cutaway of the Mega-Primus police station with two patrol vehicles in the hangar.');
// Refuse to reuse a folder that could contain a previous or private build.
mkdirSync(output);
mkdirSync(join(output,'ground'));
if(roster)mkdirSync(join(output,'characters'));
for(const [name,data] of files)writeFileSync(join(output,name),data);
