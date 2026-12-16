// GND1: all layouts in a building share geometry and one material texture.
// Validate batch ranges before passing offsets to WebGL.
export function decode(buffer) {
    const [magic,length,area,bytes]=new Uint32Array(buffer,0,4);
    if (magic!==0x31444e47 || !length || length%24 || !area || area%1024 || area>1024*4096)
        throw Error('Invalid ground scene');
    const vertices=new Float32Array(buffer,16,length);
    const colors=new Uint16Array(buffer,16+vertices.byteLength,area);
    const pixels=new Uint8Array(area*4);
    const expand=n=>((n&31)<<3)|((n&31)>>2);
    for (let i=0;i<area;i++) {
        const c=colors[i];
        pixels[i*4]=expand(c>>10);
        pixels[i*4+1]=expand(c>>5);
        pixels[i*4+2]=expand(c);
        pixels[i*4+3]=c>>15 ? 255 : 0;
    }
    const end=buffer.byteLength-bytes;
    const {set,views}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,end)));
    let cursor=16+vertices.byteLength+colors.byteLength;
    for (const view of views) {
        let size=0;
        view.batches=view.batches.map(([start,count,copies,z])=>{
            if (![start,count,copies,z].every(n=>Number.isSafeInteger(n)&&n>=0) || !copies ||
                count%3 || (start+count)*8>length || z>=view.size[2]) throw Error('Invalid draw batch');
            const offset=size;
            size+=copies*8;
            return {start,count,copies,z,offset};
        });
        if (!size || cursor+size>end) throw Error('Incomplete placements');
        view.instances=new Uint16Array(buffer,cursor,size/2);
        cursor+=size;
    }
    if (cursor!==end || views[0]?.key!=='plan0' || views.filter(v=>!v.key.startsWith('plan')).length!==
        (set.count===1 ? 0 : set.count)) throw Error('Incomplete ground scene');
    return {set,views,vertices,atlas:{width:1024,height:area/1024,pixels}};
}
