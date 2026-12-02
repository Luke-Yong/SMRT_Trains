// Distances are metres. Edges run from A toward C, then into the depot
// on the reception branch. Reverse running traverses the same edges backwards.
function buildRailway() {
  const edges=[], switches=[], stations=[], berths=[];
  const nodes=new Map();
  const node=(x,z,h=0)=>{
    const key=[x,z,h].join('/');
    if(!nodes.has(key)) nodes.set(key,{x,z,h,in:[],out:[]});
    return nodes.get(key);
  };
  const blend=t=>t*t*(3-2*t);
  // Linear through the crossing diamond, tangent to each approach at its toe.
  const lateral=t=>t<.25? t*t/.375 : t>.75?1-(1-t)*(1-t)/.375:(t-.125)/.75;
  function edge(a,b,name,sw=null,mode=0,curve=null) {
    const point=curve || (t=>[a.x+(b.x-a.x)*lateral(t),a.h+(b.h-a.h)*blend(t),a.z+(b.z-a.z)*t]);
    const samples=[0];let prev=point(0);
    for(let i=1;i<=96;i++){
      const p=point(i/96);
      samples.push(samples[i-1]+Math.hypot(...p.map((v,j)=>v-prev[j])));prev=p;
    }
    const e={a,b,name,sw,mode,point,length:samples[96],at(d){
      let lo=0,hi=96;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(samples[mid]<=d)lo=mid;else hi=mid;}
      return point((lo+Math.max(0,Math.min(1,(d-samples[lo])/(samples[hi]-samples[lo]))))/96);
    }};
    a.out.push(e);b.in.push(e);edges.push(e);return e;
  }
  function turnout(name,options=['Straight','Cross']){
    const s={name,options,request:0,setting:0,locked:false,edges:[]};switches.push(s);return s;
  }
  // A 3.2 m beam and 0.46 m signal heads fit within a 3.8 m track pitch.
  const pitch=3.8,centre=44.5,islandPitch=2*1.58+3.2;
  const main=[centre-islandPitch,centre,centre+islandPitch];
  const throat=[centre-pitch,centre,centre+pitch],outer=[throat[0],throat[2]];
  const pair=[throat[0],centre],mid=(pair[0]+pair[1])/2;
  const terminal=[mid-islandPitch/2,mid+islandPitch/2];
  function bank(name,z0,z1,xs,from,to,scissors=false){
    const s=turnout(name,scissors?['Straight','Roadside to far','Far to roadside']:undefined);
    const link=(i,j,mode)=>edge(node(xs[i],z0),node(xs[j],z1),name,s,mode);
    link(from,from,0);link(to,to,0);link(from,to,1);
    if(scissors)link(to,from,2);
    xs.forEach((x,i)=>{if(i!==from && i!==to)edge(node(x,z0),node(x,z1),name+' bypass');});
    s.scissors=scissors;
  }
  function parallel(xs,z0,z1,name){return xs.map(x=>edge(node(x,z0),node(x,z1),name));}
  function taper(xs,ys,z0,z1,name){
    xs.forEach((x,i)=>edge(node(x,z0),node(ys[i],z1),name));
  }
  parallel(terminal,-1026,-975,'Station A');
  taper(terminal,pair,-975,-945,'A approach');
  bank('A scissors',-945,-889,pair,0,1,true);
  parallel(pair,-889,-172,'A - B');
  taper(pair,outer,-172,-138,'B south approach');
  bank('B south / D',-138,-100,throat,2,1);
  bank('B south / A',-100,-62,throat,0,1);
  taper(throat,main,-62,-34,'B platform approach');
  const home=parallel(main,-34,34,'Station B')[0];
  taper(main,throat,34,62,'B platform approach');
  bank('B north / A',62,100,throat,1,0);
  bank('B north / D',100,138,throat,1,2);
  parallel(outer,138,250,'B - C');
  taper(outer,pair,250,284,'B north approach');
  parallel(pair,284,889,'B - C');
  bank('C scissors',889,945,pair,0,1,true);
  taper(pair,terminal,945,975,'C approach');
  parallel(terminal,975,1026,'Station C');
  for(const [name,z,xs,faces] of [['A',-1000,terminal,['1 / 2']],['B',0,main,['a / b','c / d']],['C',1000,terminal,['1 / 2']]]){
    xs.slice(1).forEach((x,i)=>stations.push({name,z,left:xs[i]+1.58,right:x-1.58,faces:faces[i]}));
  }
  // Carry the reception track above the roadside main before turning back to the yard.
  edge(node(centre,138),node(centre,250,6),'Depot reception');
  edge(node(centre,250,6),node(centre,368,6),'Depot reception');
  edge(node(main[1],368,6),node(0,368,6),'Depot reception',null,0,t=>[
    main[1]*(1+Math.cos(Math.PI*t))/2,6,368+main[1]*Math.sin(Math.PI*t)/2]);
  edge(node(0,368,6),node(0,248),'Depot reception');
  function fork(name,x,z,end,branch,h,option){
    const sw=turnout(name,['Straight',option]);
    edge(node(x,z,h),node(x,end,h),name,sw,0);
    edge(node(x,z,h),node(branch,end,h),name,sw,1);
  }
  fork('Depot upper ramp',0,248,211,-pitch,0,'Level 3');
  fork('Depot middle ramp',0,211,174,pitch,0,'Level 2');
  for(let floor=0;floor<3;floor++){
    const h=6*floor;
    if(floor===1){
      edge(node(pitch,174),node(pitch,108,h),'Level 2 approach');
      edge(node(pitch,108,h),node(0,84,h),'Level 2 reception');
    }else if(floor===2){
      // Start folding above L1 at t=.5, when the ramp is a full storey higher.
      edge(node(-pitch,211),node(0,111,h),'Level 3 approach',null,0,t=>
        [-pitch*(1-blend(Math.max(0,Math.min(1,(t-.5)/.3)))),h*blend(t),211-100*t]);
    }
    edge(node(0,[174,84,111][floor],h),node(0,44,h),'Level '+(floor+1)+' reception');
    const prefix='L'+(floor+1);
    fork(prefix+' west points',0,44,10,-pitch,h,'Stable 1');
    fork(prefix+' east points',0,10,-24,pitch,h,'Stable 3');
    edge(node(-pitch,10,h),node(-pitch,-24,h),prefix+' stable 1');
    [-pitch,0,pitch].forEach((bx,i)=>{
      const e=edge(node(bx,-24,h),node(bx,-84,h),prefix+' stable '+(i+1));
      e.parked=true;berths.push(e);
    });
  }
  for(const e of edges)if(e.sw)e.sw.edges.push(e);
  return {edges,switches,stations,berths,home,pitch};
}
