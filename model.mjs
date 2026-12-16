import {readFileSync} from 'node:fs';

// Evaluate only our own offline build, stopping before any WebGL or DOM work.
export function loadModel(path){
 const html=readFileSync(path,'utf8');
 const begin=html.indexOf('const $='),end=html.indexOf('// WebGL renderer');
 if(begin<0||end<begin||!html.includes('const [packed,lots]='))throw Error('Expected a private explorer build');
 const run=Function('document','mapIndex',html.slice(begin,end)+`
  return {lots,materials,paint,vents,vent,detailHeight,detailData,raised,modules,layout,sheets,turnXY,footprints,trim,
   patterns,partners,debris,replaced,architecture,vegetation,isPart,seen,sheetY,rowHeight,stations,transfer,
   tracks,junction,towers,tubes,posts,walks,ids,art,atlasWidth,colors,rectangles,roofs,views,instances,
   evening,atlasHeight,model,outside,buf,count,height,shade,referenceShadows,loadSprites};
 }return start(mapIndex);`);
 return number=>run({getElementById:()=>({getContext:()=>true})},number);
}
