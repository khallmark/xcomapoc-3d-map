import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';

// Build from the viewer sources and the five checked render files only. A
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
 .replace('/*landmarks*/','').replace(/<button class="source"[^>]*>[^<]*<\/button\s*>/g,'')
 .replace('original sampling','point sampling');
for(const name of ['geometry','lighting','renderer','craft','physics','flight','camera'])page=page.replace(`/*${name}*/`,()=>source(`${name}.js`));
if(/atob\(|CITY_CATALOG|CITY_MAPS|class="source"|\/\*private\*\//.test(page))throw Error('Unexpected source in public build');
files.set('index.html',page);
files.set('.nojekyll','');
// Refuse to reuse a folder that could contain a previous or private build.
mkdirSync(output);
for(const [name,data] of files)writeFileSync(join(output,name),data);
