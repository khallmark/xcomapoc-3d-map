// Held weapons and stand-in soldiers for the ground firefight.
// Each weapon is a list of boxes in grip-local physical units: the grip is at
// the origin, +X points down the barrel, +Z is up, and one tile is 24 across.
// Shapes and colours follow the Equip Unit icons (UFODATA/PEQUIP.PCK) and the
// UFOpaedia plates named in battle.js. A box is [cx,cy,cz, hx,hy,hz, rgb, glow].
const gun = [.5,.52,.55], dark = [.17,.18,.2], steel = [.68,.7,.72];
export const arms = {
    lawpistol: [[2,0,1.2,2.6,.6,.9,steel],[0,0,-.7,.6,.55,1.6,[.62,.5,.3]],[4.9,0,1.3,.4,.35,.35,dark]],
    m4000: [[3,0,1,4,1.1,1.4,gun],[10.5,0,1.5,3.5,.5,.5,dark],[3.5,0,-1.4,1.6,1.2,1.6,dark],[-2.4,0,.9,1.8,.8,1.1,gun],[0,0,-1.3,.6,.6,1.4,dark]],
    sniper: [[4,0,1,5.5,.8,1.1,dark],[13,0,1.3,4,.4,.4,gun],[4.5,0,2.8,3,.55,.55,steel],[-2.8,0,.6,2.4,.7,1.4,dark],[0,0,-1.2,.6,.6,1.3,dark],[1.5,0,2.8,.3,.6,.6,[1,.2,.1],1]],
    autocannon: [[4,0,1.6,6,1.7,2.2,gun],[12.5,0,2,3,.9,.9,dark],[2,0,-1.6,2,1.8,1.6,dark],[-3,0,1.6,1.4,1.2,1.6,gun]],
    plasma: [[3,0,1,3.5,.9,1.2,[.3,.31,.33]],[7,0,1.2,1,1,1,[.95,.85,.3],1],[0,0,-1,.6,.6,1.3,dark]],
    toxigun: [[3,0,1,3.6,.9,1.3,[.15,.3,.5]],[6.8,0,1.2,.6,.6,.6,[.45,1,.25],1],[1.8,0,-1.1,1.3,1.2,1.2,[.25,.55,.25]],[0,0,-1,.6,.6,1.2,dark]],
    disruptor: [[4,0,1.2,5,1.2,1.6,[.62,.22,.45]],[2,0,3,2.5,.4,.8,[.85,.85,.9]],[9.4,0,1.2,.6,.9,.9,[.6,.5,1],1],[0,0,-1.2,.7,.7,1.4,[.45,.18,.3]]],
    devastator: [[5,0,1.6,6.5,1.6,2.2,[.38,.12,.1]],[11,0,1.6,.8,2.2,2.2,dark],[12.5,0,1.6,.8,.9,.9,[1,.5,.15],1],[2,0,-1.4,1.5,1.4,1.4,[.2,.42,.22]]],
    launcher: [[5,0,2.6,9,1.6,1.6,[.36,.4,.36]],[0,0,-.4,.6,.6,1.6,dark],[14,0,2.6,.5,1.8,1.8,dark]],
    dimension: [[6,0,1.6,7,1.4,1.4,gun],[14.5,0,1.6,3,.5,.5,steel],[3,0,1.6,.6,1.7,1.7,[.95,.5,.15]],[0,0,-1.2,.6,.6,1.4,[.5,.32,.2]]],
    grenade: [[1,0,0,1.5,1.4,1.4,[.42,.5,.25]],[1,0,1.6,.5,.5,.3,[.85,.3,.15],1]]
};

// A soldier stand-in, feet at the origin facing +X. The 3D tactical
// characters thread owns real suits; this only gives the gun a body.
export function figure(suit) {
    const skin = [.75,.6,.5], boots = suit.map(c => c*.45);
    return [[0,-1.9,5,1.3,1.2,5,suit],[0,1.9,5,1.3,1.2,5,suit],[0,-1.9,.8,1.6,1.3,.8,boots],[0,1.9,.8,1.6,1.3,.8,boots],
        [0,0,14,2.2,3.4,4,suit],[0,0,20,1.9,1.9,2.1,suit],[1.6,0,20.2,.5,1.4,.6,skin],
        [2.5,-3,14.5,2.8,.9,.9,suit],[2.5,3,14.5,2.8,.9,.9,suit]];
}
