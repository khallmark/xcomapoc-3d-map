// Deform the mesh in character space while keeping the paint in bind space.
export const vertexShader = `
varying vec3 p,n;
attribute vec4 confidence,frontSide,backSide;
varying vec4 weights,uvA,uvB;
uniform float phase, swing, floorY, height, rig, gridScale;
uniform vec3 grid[27];
mat2 turn(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
vec3 lattice(vec3 v){
  vec3 g=clamp(v/gridScale+1.,0.,2.);
  ivec3 base=ivec3(min(floor(g),1.));
  vec3 f=g-vec3(base);
  for(int i=0;i<8;i++){
    ivec3 corner=ivec3(i/4,(i/2)%2,i%2);
    vec3 weight=mix(1.-f,f,vec3(corner));
    ivec3 b=base+corner;
    v+=grid[b.x*9+b.y*3+b.z]*weight.x*weight.y*weight.z;
  }
  return v;
}
void main(){
  weights=confidence; uvA=frontSide; uvB=backSide;
  p=position;n=normal;
  vec3 v=p;
  if(rig==2.) v=lattice(v);
  if(rig==1.){
    v.y-=floorY;
    v/=height;
    float side=sign(v.x);
    float stride=side*sin(phase)*swing;
    float lift=max(0.,side*cos(phase));
    float bend=.94*lift*lift;
    float leg=1.-smoothstep(.32,.46,v.y);
    float arm=smoothstep(.075,.145,abs(v.x))*smoothstep(.35,.48,v.y)*(1.-smoothstep(.69,.8,v.y));
    mat2 shin=turn(-bend),thigh=turn(stride+.48*bend);
    vec2 knee=vec2(.22,0.),hip=vec2(.45,0.);
    float lower=1.-smoothstep(.17,.27,v.y);
    mat2 ankle=turn(-.68*max(0.,stride)*(1.-smoothstep(.05,.12,v.y)));
    v.yz=ankle*(v.yz-vec2(.07,0.))+vec2(.07,0.);
    n.yz=ankle*n.yz;
    vec2 foot=mix(v.yz,shin*(v.yz-knee)+knee,lower);
    vec2 moving=thigh*(foot-hip)+hip;
    v.yz=mix(v.yz,moving,leg);
    n.yz=mix(n.yz,thigh*mix(n.yz,shin*n.yz,lower),leg);
    mat2 shoulder=turn(-stride*.63);
    v.yz=mix(v.yz,shoulder*(v.yz-vec2(.73,0.))+vec2(.73,0.),arm);
    n.yz=mix(n.yz,shoulder*n.yz,arm);
    v.y-=.45*(1.-cos(stride));
    v.x+=.018*cos(phase)*smoothstep(0.,.6,v.y);
    v*=height;
    v.y+=floorY;
  }
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}`;

// Periodic Catmull-Rom interpolation keeps velocity continuous at the seam.
export function sampleGrid(frames, time, out) {
  const k = Math.floor(time),
    t = time - k,
    length = frames.length;
  const [a, b, c, d] = [-1, 0, 1, 2].map(
    (i) => frames[(k + i + length) % length],
  );
  for (let i = 0; i < 27; i++)
    for (let j = 0; j < 3; j++) {
      const v = b[i][j],
        w = c[i][j],
        start = (w - a[i][j]) * 0.5,
        end = (d[i][j] - v) * 0.5;
      out[3 * i + j] =
        v +
        start * t +
        (3 * (w - v) - 2 * start - end) * t * t +
        (2 * (v - w) + start + end) * t * t * t;
    }
}
