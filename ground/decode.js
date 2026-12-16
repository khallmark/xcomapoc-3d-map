function expand555(colors) {
    const pixels=new Uint8Array(colors.length*4);
    const expand=n=>((n&31)<<3)|((n&31)>>2);
    for (let i=0;i<colors.length;i++) {
        const c=colors[i];
        pixels[i*4]=expand(c>>10);
        pixels[i*4+1]=expand(c>>5);
        pixels[i*4+2]=expand(c);
        pixels[i*4+3]=c>>15 ? 255 : 0;
    }
    return pixels;
}

// All layouts share one atlas. GND2 pairs each mesh draw list with an
// equal number of sprites in painter order, rather than mesh order.
export function decode(buffer) {
    const [magic,length,area,bytes]=new Uint32Array(buffer,0,4);
    const full=magic===0x32444e47, width=full ? 2048 : 1024;
    if ((!full && magic!==0x31444e47) || !length || length%24 || !area || area%width || area>width*4096)
        throw Error('Invalid ground scene');
    const vertices=new Float32Array(buffer,16,length);
    let cursor=16+vertices.byteLength;
    const pixels=full ? new Uint8Array(buffer,cursor,area*4) : expand555(new Uint16Array(buffer,cursor,area));
    cursor+=area*(full ? 4 : 2);
    const end=buffer.byteLength-bytes;
    const {set,views,rotor}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,end)));
    if (rotor && (![rotor.start,rotor.count].every(n=>Number.isSafeInteger(n)&&n>=0) ||
        rotor.count%3 || (rotor.start+rotor.count)*8>length)) throw Error('Invalid lift rotor');
    for (const view of views) {
        let size=0;
        view.batches=view.batches.map(([start,count,copies,z,glass=false,effect])=>{
            if (![start,count,copies,z].every(n=>Number.isSafeInteger(n)&&n>=0) || !copies ||
                count%3 || (start+count)*8>length || z>=view.size[2]) throw Error('Invalid draw batch');
            const offset=size;
            size+=copies*8;
            return {start,count,copies,z,offset,glass,effect};
        });
        if (!size || cursor+size*(full ? 2 : 1)>end) throw Error('Incomplete placements');
        view.instances=new Uint16Array(buffer,cursor,size/2);
        cursor+=size;
        if (full) {
            view.classic=new Uint16Array(buffer,cursor,size/2);
            cursor+=size;
        }
    }
    if (cursor!==end || views[0]?.key!=='plan0' || views.filter(v=>!v.key.startsWith('plan')).length!==
        (set.count===1 ? 0 : set.count)) throw Error('Incomplete ground scene');
    return {set,views,vertices,rotor,atlas:{width,height:area/width,pixels}};
}
