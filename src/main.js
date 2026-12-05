import * as THREE from 'three';
import './style.css';
import './selection.css';
import './menu.css';

const $ = (id) => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#efd0aa');
scene.fog = new THREE.FogExp2('#efd0aa', 0.0018);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.className = 'webgl';
$('game').append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, .1, 1400);
scene.add(new THREE.HemisphereLight('#c8e5ef', '#a77a4b', 1.65));
const sunlight=new THREE.Vector3(-100,110,50);
const sun = new THREE.DirectionalLight('#ffe0b0', 3.1);
sun.position.copy(sunlight); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 300 });
sun.shadow.bias = -.0002;sun.shadow.normalBias=.035; scene.add(sun, sun.target);
// A sky dome and tiny local reflection map add depth without image downloads.
const sky=new THREE.Mesh(new THREE.SphereGeometry(1200,32,16),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,
  uniforms:{topColor:{value:new THREE.Color('#6ca3bd')},horizonColor:{value:new THREE.Color('#efd0aa')},sunDirection:{value:sunlight.clone().normalize()}},
  vertexShader:`varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 topColor;uniform vec3 horizonColor;uniform vec3 sunDirection;varying vec3 direction;
    void main(){vec3 d=normalize(direction);float alignment=max(dot(d,sunDirection),0.);
      vec3 color=mix(horizonColor,topColor,smoothstep(0.,.38,max(d.y+.025,0.)));
      color+=vec3(1.,.65,.28)*pow(alignment,64.)*.3;
      color=mix(color,vec3(3.,2.5,1.8),smoothstep(.99955,.99985,alignment));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));sky.frustumCulled=false;scene.add(sky);
const reflectionPixels=new Uint8Array(128*64*4);
for(let y=0;y<64;y++)for(let x=0;x<128;x++){
  const i=(y*128+x)*4,t=y/63;
  const c=t<.5?[120+100*t,166+60*t,193]:[205-85*(t-.5),176-100*(t-.5),130-90*(t-.5)];
  reflectionPixels.set([...c.map(Math.round),255],i);
}
const reflections=new THREE.DataTexture(reflectionPixels,128,64);reflections.mapping=THREE.EquirectangularReflectionMapping;reflections.colorSpace=THREE.SRGBColorSpace;reflections.needsUpdate=true;
scene.environment=reflections;scene.environmentIntensity=.65;
const mat = (color, roughness = .9) => new THREE.MeshStandardMaterial({ color, roughness });
const sand = mat('#c5ad79'), asphalt = mat('#414643'), white = mat('#ede7ca'), red = mat('#c85b39');
// Simple ground-plane hit areas keep arcade collisions inexpensive.
let obstacles=[],trackRoot=scene;
const bikeRadius=.8;
function addObstacle(x,z,radius){obstacles.push({x,z,radius});}
function mesh(geo, material, x = 0, y = 0, z = 0, parent = trackRoot) {
  const obj = new THREE.Mesh(geo, material); obj.position.set(x, y, z); obj.castShadow = true; obj.receiveShadow = true; parent.add(obj); return obj;
}
const ground = mesh(new THREE.PlaneGeometry(4000, 4000), sand); ground.rotation.x = -Math.PI / 2;
// Every circuit shares the same racing rules and desert environment.
const mapOptions=[
  {id:'red-rock',name:'Red Rock Circuit',style:'BALANCED',description:'Sweeping bends and open desert. The original BABUTA circuit.',sand:'#c5ad79',horizon:'#efd0aa',sky:'#6ca3bd',seed:173,
   route:[[0,0],[0,130],[-75,230],[-200,230],[-285,130],[-260,-10],[-325,-120],[-225,-235],[-85,-245],[30,-160],[70,-70]]},
  {id:'copper-canyon',name:'Copper Canyon',style:'TECHNICAL',description:'A winding canyon loop. Link tight corners and find your rhythm.',sand:'#b28c66',horizon:'#edba98',sky:'#829fae',seed:391,
   route:[[0,0],[0,140],[-70,230],[-160,190],[-240,240],[-340,170],[-300,60],[-390,-40],[-330,-160],[-210,-200],[-130,-120],[-40,-220],[70,-170],[85,-65]]},
  {id:'sun-dune',name:'Sun Dune Speedway',style:'HIGH SPEED',description:'Long straights across golden dunes. Open the throttle and chase the sun.',sand:'#d4b779',horizon:'#f4d6a2',sky:'#80b3c5',seed:719,
   route:[[0,0],[0,200],[-55,320],[-180,360],[-390,330],[-470,210],[-470,-100],[-400,-260],[-220,-300],[-50,-260],[65,-140],[65,-60]]},
];
const samples=900,roadWidth=13.5,mapWorlds=new Map();
let selectedMap=0,activeMap=0,curve,points,length,startP,startT,startAngle,startRed,startGreen,gridT;
// Sand grain and asphalt aggregate are generated locally.
const textureCanvas = document.createElement('canvas'); textureCanvas.width = textureCanvas.height = 128;
const tx = textureCanvas.getContext('2d');let seed = 173;
function random(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
const pixels = tx.createImageData(128, 128);
for(let i=0;i<pixels.data.length;i+=4){const v=105+random()*35;pixels.data[i]=v;pixels.data[i+1]=v;pixels.data[i+2]=v;pixels.data[i+3]=255;}tx.putImageData(pixels,0,0);
const grain = new THREE.CanvasTexture(textureCanvas);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(300,300);sand.map=grain;
grain.colorSpace=THREE.SRGBColorSpace;sand.bumpMap=grain;sand.bumpScale=.045;
const roadPixels=new Uint8Array(128*128*4);let roadSeed=821;
for(let i=0;i<roadPixels.length;i+=4){roadSeed=(roadSeed*16807)%2147483647;const value=155+roadSeed/2147483647*85;roadPixels.set([value,value,value,255],i);}
const roadTexture=new THREE.DataTexture(roadPixels,128,128);roadTexture.wrapS=roadTexture.wrapT=THREE.RepeatWrapping;roadTexture.repeat.set(.65,.65);roadTexture.colorSpace=THREE.SRGBColorSpace;roadTexture.magFilter=THREE.LinearFilter;roadTexture.minFilter=THREE.LinearMipmapLinearFilter;roadTexture.generateMipmaps=true;roadTexture.needsUpdate=true;
asphalt.map=roadTexture;asphalt.bumpMap=roadTexture;asphalt.bumpScale=.018;asphalt.roughness=.96;
function nearest(x, z) {
  let best = Infinity, index = 0;
  for(let i=0;i<samples;i++){const d=(points[i].x-x)**2+(points[i].z-z)**2;if(d<best){best=d;index=i;}}
  return { distance: Math.sqrt(best), index, p: points[index] };
}
function crossesStartLine(fromX,fromZ,toX,toZ){
  const before=(fromX-startP.x)*startT.x+(fromZ-startP.z)*startT.z;
  const after=(toX-startP.x)*startT.x+(toZ-startP.z)*startT.z;
  if(before>=0||after<0)return false;
  const fraction=-before/(after-before);
  const x=fromX+(toX-fromX)*fraction-startP.x,z=fromZ+(toZ-fromZ)*fraction-startP.z;
  return Math.abs(x*startT.z-z*startT.x)<=roadWidth/2;
}

// Retain each lazily built circuit so returning to a map reuses its GPU resources.
function buildMap(index){
  trackRoot=new THREE.Group();obstacles=[];seed=mapOptions[index].seed;
  // One closed spline is shared by the road, AI riders, lap gates and minimap.
  curve = new THREE.CatmullRomCurve3(mapOptions[index].route.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'catmullrom',.45);
  points=curve.getSpacedPoints(samples);length=curve.getLength();gridT=.025-5/length;
  const curbPaint=mat('#ffffff');curbPaint.vertexColors=true;
  $('track-length').textContent = `${(length / 1000).toFixed(1)} KM`;
  function strip(inner, outer, material, height = .025) {
    const vertices = [], indices = [],uvs=[];
    for (let i = 0; i <= samples; i++) {
      const p = points[i], t = curve.getTangentAt(i / samples), n = new THREE.Vector3(t.z, 0, -t.x);
      for (const offset of [inner, outer]){vertices.push(p.x + n.x * offset, height, p.z + n.z * offset);uvs.push(offset,i/samples*length);}
      if (i < samples) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();
    if(Array.isArray(material)){
      const colored=g.toNonIndexed(),colors=[];
      for(let i=0;i<samples;i++){const c=material[Math.floor(i/4)%2].color;for(let v=0;v<6;v++)colors.push(c.r,c.g,c.b);}
      colored.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.dispose();
      const curb=mesh(colored,curbPaint);curb.castShadow=false;return curb;
    }
    const m = mesh(g, material); m.castShadow = false; return m;
  }
  strip(-roadWidth / 2 - 2, roadWidth / 2 + 2, mat('#b6a17b'), .015);
  strip(-roadWidth / 2, roadWidth / 2, asphalt, .035);
  strip(-6.36, -6.22, white, .045); strip(6.22, 6.36, white, .045);
  strip(-7.05,-6.76,[red,white],.065);strip(6.76,7.05,[red,white],.065);
  for (let i = 0; i < samples; i += 6) {
    const p = points[i], t = curve.getTangentAt(i / samples), angle = Math.atan2(t.x, t.z);
    const dash = mesh(new THREE.BoxGeometry(.13, .012, 3.3), white, p.x, .055, p.z);dash.rotation.y = angle;dash.castShadow = false;
    if (i % 12 === 0) for (const side of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(.14, .9, .14), white, p.x + t.z * 8 * side, .45, p.z - t.x * 8 * side);post.rotation.y = angle;
      addObstacle(post.position.x,post.position.z,.13);
      const reflector = mesh(new THREE.BoxGeometry(.18, .12, .18), red, post.position.x, .78, post.position.z); reflector.rotation.y = angle;
    }
  }
  const sceneryMeshes=[];
  function batchScenery(){
    const batches=new Map();
    for(const object of sceneryMeshes){
      object.updateWorldMatrix(true,false);const key=`${object.geometry.id}:${object.material.id}`;
      if(!batches.has(key))batches.set(key,[]);batches.get(key).push(object);
    }
    for(const objects of batches.values()){
      const batch=new THREE.InstancedMesh(objects[0].geometry,objects[0].material,objects.length);
      batch.castShadow=true;batch.receiveShadow=true;
      objects.forEach((object,i)=>{batch.setMatrixAt(i,object.matrixWorld);object.removeFromParent();});
      batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();trackRoot.add(batch);
    }
  }
  const rockMaterials = ['#af8061','#ba8c65','#c39870','#b68b67','#d0a87c'].map(c=>mat(c));
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 450; i++) {
    const x = random() * 1700 - 1000, z = random() * 1500 - 700;
    if(nearest(x,z).distance < 20) continue;
    const size = random() < .17 ? 14 + random()*38 : 1 + random()*5;
    const rock = mesh(rockGeo, rockMaterials[i%5],x,size*.35-1,z);
    rock.scale.set(size*(1+random()),size*(.6+random()*.8),size*(.7+random()));rock.rotation.set(random()*.2,random()*6,random()*.15);
    // Keep the full rock footprint clear of the racing surface.
    const radius=Math.max(rock.scale.x,rock.scale.y,rock.scale.z);
    const clearance=nearest(x,z).distance-10;
    if(radius>clearance)rock.scale.multiplyScalar(clearance/radius);
    addObstacle(x,z,Math.min(radius,clearance));
    sceneryMeshes.push(rock);
  }
  // Layered mesas form a broad, low-poly desert skyline.
  for (let i=0;i<38;i++) {
    const a=i/38*Math.PI*2, radius=650+random()*250, h=45+random()*100;
    const mountain=mesh(new THREE.CylinderGeometry(15+random()*30,70+random()*90,h,5+Math.floor(random()*3)),rockMaterials[i%5],Math.cos(a)*radius-100,h*.42,Math.sin(a)*radius);
    mountain.rotation.y=random()*6; mountain.castShadow=false;
    mesh(new THREE.CylinderGeometry(18,27,h*.12,6),rockMaterials[(i+1)%5],mountain.position.x,h*.95,mountain.position.z);
  }
  const cactusMat = mat('#727e4c');
  const cactusTrunk=new THREE.CylinderGeometry(.23,.28,3.7,9),cactusArm=new THREE.CylinderGeometry(.16,.18,.9,8),cactusTip=new THREE.CylinderGeometry(.16,.18,1.2,8);
  function cactus(x,z,scale){
   const group=new THREE.Group();group.position.set(x,0,z);group.scale.setScalar(scale);trackRoot.add(group);
   addObstacle(x,z,1.1*scale);
   sceneryMeshes.push(mesh(cactusTrunk,cactusMat,0,1.85,0,group));
   for(const side of [-1,1]){const arm=mesh(cactusArm,cactusMat,side*.5,side===1?2:1.3,0,group);arm.rotation.z=Math.PI/2;sceneryMeshes.push(arm,mesh(cactusTip,cactusMat,side*.9,side===1?2.5:1.8,0,group));}
  }
  for(let i=0;i<160;i++){const x=random()*950-620,z=random()*850-420;if(nearest(x,z).distance>15)cactus(x,z,.6+random()*1.3);}
  batchScenery();
  // Start / finish stripe.
  startP=curve.getPointAt(.025); startT=curve.getTangentAt(.025); startAngle=Math.atan2(startT.x,startT.z);
  const startGroup=new THREE.Group();startGroup.position.copy(startP);startGroup.rotation.y=startAngle;trackRoot.add(startGroup);
  for(let x=0;x<16;x++)for(let z=0;z<3;z++)mesh(new THREE.BoxGeometry(.8,.015,.8),(x+z)%2?asphalt:white,(x-7.5)*.8,.06,(z-1)*.8,startGroup);
  function labelTexture(text){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#313a30';ctx.fillRect(0,0,512,128);ctx.fillStyle='#f1e8d4';ctx.font='bold italic 42px Arial';ctx.textAlign='center';ctx.fillText(text,256,90);return new THREE.CanvasTexture(c);}
  const gate=new THREE.Group();gate.position.copy(startP);gate.rotation.y=startAngle;trackRoot.add(gate);
  for(const side of [-1,1])mesh(new THREE.BoxGeometry(.28,7,.28),mat('#575e4e'),side*8,3.5,0,gate);
  for(const side of [-1,1])addObstacle(startP.x+startT.z*8*side,startP.z-startT.x*8*side,.2);
  mesh(new THREE.BoxGeometry(16.5,1.4,.25),new THREE.MeshStandardMaterial({map:labelTexture('BABUTA - Racing Game')}),0,6.9,0,gate);
  // Two lamps face the riders waiting behind the start gate.
  mesh(new THREE.BoxGeometry(3.4,1.25,.5),mat('#242a27'),0,5.55,0,gate);
  startRed=new THREE.MeshStandardMaterial({color:'#ff493b',emissive:'#ff2818',emissiveIntensity:0});
  startGreen=new THREE.MeshStandardMaterial({color:'#35ed78',emissive:'#19ff61',emissiveIntensity:0});
  const startLampGeometry=new THREE.SphereGeometry(.43,20,12);
  mesh(startLampGeometry,startRed,.85,5.55,-.3,gate);
  mesh(startLampGeometry,startGreen,-.85,5.55,-.3,gate);

  const box=new THREE.Box3().setFromPoints(points),bounds={center:box.getCenter(new THREE.Vector3()),size:box.getSize(new THREE.Vector3())};
  const world={bounds,root:trackRoot,obstacles,curve,points,length,startP,startT,startAngle,startRed,startGreen,gridT};
  trackRoot=scene;
  return world;
}
function activateMap(index){
  activeMap=index;
  for(const world of mapWorlds.values())world.root.removeFromParent();
  if(!mapWorlds.has(index))mapWorlds.set(index,buildMap(index));
  const world=mapWorlds.get(index);
  ({obstacles,curve,points,length,startP,startT,startAngle,startRed,startGreen,gridT}=world);
  scene.add(world.root);
  const option=mapOptions[index];
  sand.color.set(option.sand);scene.background.set(option.horizon);scene.fog.color.set(option.horizon);
  sky.material.uniforms.horizonColor.value.set(option.horizon);sky.material.uniforms.topColor.value.set(option.sky);
  $('track-name').textContent=option.name;$('track-number').textContent=String(index+1).padStart(2,'0');
  $('track-length').textContent=`${(length/1000).toFixed(1)} KM`;
}
activateMap(0);

function bike(color = '#e74c2b', riderColor = '#e8dfc8') {
  const root=new THREE.Group(), body=new THREE.Group();root.add(body);
  const paint=new THREE.MeshPhysicalMaterial({color,roughness:.24,metalness:.28,clearcoat:1,clearcoatRoughness:.18}),black=mat('#202523',.8),metal=new THREE.MeshStandardMaterial({color:'#b3b9b5',roughness:.28,metalness:.85}),suit=mat(riderColor),visor=new THREE.MeshStandardMaterial({color:'#253b3a',roughness:.12,metalness:.55});
  const wheels=[],rimGeometry=new THREE.TorusGeometry(.27,.035,8,24),spokeGeometry=new THREE.BoxGeometry(.035,.53,.045),discGeometry=new THREE.CylinderGeometry(.21,.21,.025,24);
  for(const z of [-.88,.91]){
    const assembly=new THREE.Group();assembly.position.set(0,.5,z);body.add(assembly);wheels.push(assembly);
    const wheel=mesh(new THREE.TorusGeometry(.39,.12,12,32),black,0,0,0,assembly);wheel.rotation.y=Math.PI/2;
    const rim=mesh(rimGeometry,metal,0,0,0,assembly);rim.rotation.y=Math.PI/2;
    for(let i=0;i<5;i++){const spoke=mesh(spokeGeometry,metal,0,0,0,assembly);spoke.rotation.x=i*Math.PI/5;}
    for(const side of [-1,1]){const disc=mesh(discGeometry,metal,side*.14,0,0,assembly);disc.rotation.z=Math.PI/2;}
    const hub=mesh(new THREE.CylinderGeometry(.27,.27,.12,16),metal,0,.5,z,body);hub.rotation.z=Math.PI/2;
    for(const side of [-1,1]){const fork=mesh(new THREE.CylinderGeometry(.045,.045,.8,7),metal,side*.15,.84,z-.08,body);fork.rotation.x=-.2;}
  }
  const tank=mesh(new THREE.SphereGeometry(.49,14,10),paint,0,1.12,.14,body);tank.scale.set(.7,.7,1.18);
  const fairing=mesh(new THREE.SphereGeometry(.5,12,8),paint,0,.95,.65,body);fairing.scale.set(.69,1.05,.75);fairing.rotation.x=-.4;
  const tail=mesh(new THREE.BoxGeometry(.42,.22,.72),paint,0,1.04,-.72,body);tail.rotation.x=-.13;
  mesh(new THREE.BoxGeometry(.4,.11,.6),black,0,1.2,-.45,body);
  const screen=mesh(new THREE.SphereGeometry(.35,12,8),new THREE.MeshStandardMaterial({color:'#748e85',transparent:true,opacity:.7,roughness:.2}),0,1.4,.72,body);screen.scale.set(.8,.8,.45);screen.rotation.x=-.6;
  const tailLight=new THREE.MeshStandardMaterial({color:'#ff3424',emissive:'#ff2414',emissiveIntensity:1.2,roughness:.25});
  mesh(new THREE.BoxGeometry(.25,.09,.06),tailLight,0,1.1,-1.08,body);
  const headLight=new THREE.MeshStandardMaterial({color:'#fff0ce',emissive:'#fff0ce',emissiveIntensity:2,roughness:.18});
  for(const side of [-1,1]){const lamp=mesh(new THREE.SphereGeometry(.1,12,8),headLight,side*.16,1.03,1.0,body);lamp.scale.set(1,.5,.35);}
  const engine=mesh(new THREE.CylinderGeometry(.22,.24,.48,12),metal,0,.76,-.05,body);engine.rotation.z=Math.PI/2;
  for(let i=0;i<4;i++)mesh(new THREE.BoxGeometry(.49,.025,.3),black,0,.65+i*.065,-.05,body);
  const handlebar=mesh(new THREE.CylinderGeometry(.025,.025,.8,8),metal,0,1.36,.48,body);handlebar.rotation.z=Math.PI/2;
  for(const side of [-1,1]){const grip=mesh(new THREE.CylinderGeometry(.045,.045,.16,8),black,side*.36,1.36,.48,body);grip.rotation.z=Math.PI/2;}
  const stripeMaterial=mat('#f5ead2',.35);
  for(const side of [-1,1]){const stripe=mesh(new THREE.BoxGeometry(.012,.06,.55),stripeMaterial,side*.34,1.07,.54,body);stripe.rotation.x=-.18;}
  const torso=mesh(new THREE.CapsuleGeometry(.22,.44,5,10),suit,0,1.61,-.22,body);torso.rotation.x=.7;
  const helmet=mesh(new THREE.SphereGeometry(.25,14,12),paint,0,1.96,.12,body);helmet.scale.set(.88,1,1.08);
  const face=mesh(new THREE.SphereGeometry(.24,12,8),visor,0,1.98,.22,body);face.scale.set(.84,.47,.68);
  for(const side of [-1,1]){
    const arm=mesh(new THREE.CapsuleGeometry(.085,.48,4,8),suit,side*.29,1.51,.2,body);arm.rotation.x=1.05;arm.rotation.z=side*.25;
    mesh(new THREE.SphereGeometry(.1,8,6),black,side*.34,1.37,.48,body);
    const leg=mesh(new THREE.CapsuleGeometry(.13,.43,4,8),black,side*.3,1.0,-.25,body);leg.rotation.x=-.55;
    mesh(new THREE.BoxGeometry(.17,.17,.35),black,side*.29,.65,-.42,body);
  }
  const exhaust=mesh(new THREE.CylinderGeometry(.1,.12,.75,9),metal,.32,.67,-.55,body);exhaust.rotation.x=Math.PI/2;
  Object.assign(root.userData,{body,paint,suit,fairing,screen,wheels,tailLight});scene.add(root);return root;
}
const player=bike();
const bikeOptions = [
  {name:'BABUTA R600',color:'#e74c2b',suit:'#e8dfc8',maxSpeed:61,acceleration:12,handling:1,fairingWidth:.69,screenHeight:.8},
  {name:'SWIFT S400',color:'#527e78',suit:'#d9e1ce',maxSpeed:54,acceleration:14,handling:1.24,fairingWidth:.53,screenHeight:.55},
  {name:'NOVA X900',color:'#c59736',suit:'#343b33',maxSpeed:66,acceleration:10.8,handling:.9,fairingWidth:.82,screenHeight:1},
];
let selectedBike=0;
function selectBike(index){
  if(state.started||state.screen!=='garage')return;
  selectedBike=(index+bikeOptions.length)%bikeOptions.length;
  const option=bikeOptions[selectedBike];
  player.userData.paint.color.set(option.color);player.userData.suit.color.set(option.suit);
  player.userData.fairing.scale.x=option.fairingWidth;player.userData.screen.scale.y=option.screenHeight;
  bikeOptions.forEach((_,i)=>{const button=$(`bike-option-${i}`);button.classList.toggle('selected',i===selectedBike);button.setAttribute('aria-pressed',String(i===selectedBike));});
  $('selected-bike-name').textContent=`${option.name} SELECTED`;
}
// Five lanes fit inside the road, with every front wheel behind the stripe.
const rivals=[
  {bike:bike('#b6b69c','#39453c'),lane:-4,maxSpeed:23},
  {bike:bike('#e8bc60','#514d42'),lane:-2,maxSpeed:26},
  {bike:bike('#587e77','#e5ddc5'),lane:2,maxSpeed:29},
  {bike:bike('#6789ad','#343b49'),lane:4,maxSpeed:27},
];
function positionRival(r){
  r.bike.position.copy(curve.getPointAt(r.t));const t=curve.getTangentAt(r.t);
  r.bike.position.x+=t.z*r.lane;r.bike.position.z-=t.x*r.lane;
  r.bike.rotation.y=Math.atan2(t.x,t.z);
  const next=curve.getTangentAt((r.t+.005)%1);
  r.bike.userData.body.rotation.z=r.speed>0?THREE.MathUtils.clamp((next.x-t.x)*-10,-.4,.4):0;
}
function separatePlayer(x,z,radius,rival=null){
  const dx=player.position.x-x,dz=player.position.z-z,minDistance=bikeRadius+radius;
  if(Math.abs(dx)>=minDistance||Math.abs(dz)>=minDistance)return false;
  const distance=Math.hypot(dx,dz);
  if(distance>=minDistance)return false;
  const direction=Math.sign(state.speed)||1;
  const nx=distance>1e-8?dx/distance:-Math.sin(state.heading)*direction,nz=distance>1e-8?dz/distance:-Math.cos(state.heading)*direction;
  player.position.x+=nx*(minDistance-distance+.001);player.position.z+=nz*(minDistance-distance+.001);
  const approach=(Math.sin(state.heading)*nx+Math.cos(state.heading)*nz)*direction;
  if(approach<0){state.speed*=rival?.55:Math.max(0,1+approach);if(rival)rival.speed*=.75;}
  state.impactRemaining=.8;
  return true;
}
function moveRacers(dt){
  // At most 25 cm per step prevents fast bikes crossing small posts or riders.
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(state.speed),...rivals.map(r=>r.speed),30)*dt/.25)),step=dt/steps;
  for(let i=0;i<steps;i++){
    for(const r of rivals){r.speed=Math.min(r.maxSpeed,r.speed+10*step);r.t=(r.t+r.speed*step/length)%1;positionRival(r);}
    player.position.x+=Math.sin(state.heading)*state.speed*step;player.position.z+=Math.cos(state.heading)*state.speed*step;
    // Repeat to resolve contact at corners and beside another rider.
    for(let pass=0;pass<3;pass++){
      let contact=false;
      for(const r of rivals)contact=separatePlayer(r.bike.position.x,r.bike.position.z,bikeRadius,r)||contact;
      for(const obstacle of obstacles)contact=separatePlayer(obstacle.x,obstacle.z,obstacle.radius)||contact;
      if(!contact)break;
    }
  }
}
const state={screen:'welcome',started:false,paused:false,finished:false,startRemaining:0,goRemaining:0,speed:0,heading:0,steer:0,lap:1,lapTime:0,best:Infinity,checkpoint:0,lastT:.005,offroad:false,impactRemaining:0};
function updateStartLights(){
  const waiting=state.startRemaining>0,green=state.started&&!waiting;
  startRed.emissiveIntensity=waiting?2:0;startGreen.emissiveIntensity=green?2:0;
  $('start-signal').classList.toggle('hidden',!state.started||state.paused||state.finished||(!waiting&&state.goRemaining<=0));
  $('start-red').classList.toggle('lit',waiting);$('start-green').classList.toggle('lit',green);
  const message=waiting?`WAIT · ${Math.ceil(state.startRemaining)} — RED LIGHT`:'GO!';
  if($('start-message').textContent!==message)$('start-message').textContent=message;
}
function beginCountdown(){state.startRemaining=5;state.goRemaining=0;keys.clear();stopStartTones();if(soundEnabled){void prepareAudio();playStartTone();}updateStartLights();}
const keys=new Set(),startTones=new Set();let audio,osc,gain,soundEnabled=true;
async function prepareAudio(){
  try{
    if(!audio){audio=new AudioContext();osc=audio.createOscillator();gain=audio.createGain();osc.type='sawtooth';osc.connect(gain);gain.connect(audio.destination);gain.gain.value=0;osc.start();}
    await audio.resume();
  }catch{soundEnabled=false;stopStartTones();$('options-status').textContent='Game sound is not available in this browser.';updateSoundControls();}
}
function stopStartTones(){
  for(const tone of startTones){tone.oscillator.stop();tone.oscillator.disconnect();tone.envelope.disconnect();}
  startTones.clear();
}
function playStartTone(green=false){
  if(!soundEnabled||!audio||state.paused)return;
  const oscillator=audio.createOscillator(),envelope=audio.createGain(),now=audio.currentTime,duration=green?.65:.16;
  oscillator.type='sine';oscillator.frequency.value=green?1046.5:660;
  envelope.gain.setValueAtTime(0,now);envelope.gain.linearRampToValueAtTime(.12,now+.01);envelope.gain.exponentialRampToValueAtTime(.001,now+duration);
  oscillator.connect(envelope);envelope.connect(audio.destination);
  const tone={oscillator,envelope};startTones.add(tone);
  oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();startTones.delete(tone);};
  oscillator.start();oscillator.stop(now+duration+.02);
}
function reset(full=false){const t=full||state.startRemaining>0?gridT:Math.max(0,nearest(player.position.x,player.position.z).index/samples-.004);player.position.copy(curve.getPointAt(t));const tangent=curve.getTangentAt(t);state.heading=Math.atan2(tangent.x,tangent.z);state.speed=0;state.steer=0;state.impactRemaining=0;state.lastT=t;player.rotation.y=state.heading;player.userData.body.rotation.z=0;if(full){state.lap=1;state.lapTime=0;state.checkpoint=0;state.finished=false;rivals.forEach(r=>{r.t=gridT;r.speed=0;positionRival(r);});if(state.started)beginCountdown();}$('notice').textContent='FIND YOUR LINE.';}
reset(true);
function bestLapKey(){return selectedMap===0?'babuta-best':`babuta-best-${mapOptions[selectedMap].id}`;}
function loadMapBest(){
  state.best=Infinity;
  try{
    const savedBest=Number(localStorage.getItem(bestLapKey())??(selectedMap===0?localStorage.getItem('apex-best'):null));
    if(Number.isFinite(savedBest)&&savedBest>0){state.best=savedBest;localStorage.setItem(bestLapKey(),String(savedBest));}
  }catch{}
}
loadMapBest();
function selectMap(index){
  if(state.started||state.screen!=='maps')return;
  selectedMap=(index+mapOptions.length)%mapOptions.length;
  mapOptions.forEach((_,i)=>{
    const button=$(`map-option-${i}`);button.classList.toggle('selected',i===selectedMap);button.setAttribute('aria-pressed',String(i===selectedMap));
  });
  $('selected-map-name').textContent=`${mapOptions[selectedMap].name.toUpperCase()} SELECTED`;
}
function confirmMap(){
  if(state.started||state.screen!=='maps')return;
  activateMap(selectedMap);loadMapBest();reset(true);showMenu('garage');
  $('garage-map-name').textContent=mapOptions[selectedMap].name;
}
mapOptions.forEach((option,i)=>{
  const preview=new THREE.CatmullRomCurve3(option.route.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'catmullrom',.45);
  const route=preview.getSpacedPoints(120),bounds=new THREE.Box3().setFromPoints(route),size=bounds.getSize(new THREE.Vector3());
  const scale=Math.min(230/size.x,126/size.z),center=bounds.getCenter(new THREE.Vector3());
  $(`map-path-${i}`).setAttribute('d',route.map((p,j)=>`${j?'L':'M'}${(140+(p.x-center.x)*scale).toFixed(1)},${(80+(p.z-center.z)*scale).toFixed(1)}`).join(' ')+' Z');
  $(`map-length-${i}`).textContent=`${(preview.getLength()/1000).toFixed(1)} KM`;
  $(`map-option-${i}`).onclick=()=>selectMap(i);
  $(`map-option-${i}`).onfocus=()=>selectMap(i);
});
function formatTime(t,html=false){const m=String(Math.floor(t/60)).padStart(2,'0'),s=String(Math.floor(t%60)).padStart(2,'0'),c=String(Math.floor(t*100)%100).padStart(2,'0');return html?`${m}:${s}<span>.${c}</span>`:`${m}:${s}.${c}`;}
function showMenu(screen){
  if(state.started)return;
  state.screen=screen;keys.clear();
  $('main-menu').classList.toggle('choosing-map',screen==='maps');
  $('main-menu').classList.toggle('hidden',screen==='garage');
  $('bike-selection').classList.toggle('hidden',screen!=='garage');
  for(const page of ['welcome','options','about','maps'])$(`${page}-page`).classList.toggle('hidden',page!==screen);
  const focusTarget={welcome:'start',options:'options-title',about:'about-title',maps:`map-option-${selectedMap}`,garage:`bike-option-${selectedBike}`};
  $(focusTarget[screen]).focus();
}
function start(){if(state.started||state.screen!=='garage')return;state.started=true;state.screen='race';reset(true);$('bike-selection').classList.add('hidden');document.body.classList.remove('menu-open');$('game').setAttribute('tabindex','-1');$('game').focus();}
function pause(force){if(!state.started||state.finished)return;state.paused=force??!state.paused;if(state.paused)stopStartTones();else if(soundEnabled)void prepareAudio();$('pause-overlay').classList.toggle('hidden',!state.paused);$('pause').textContent=state.paused?'▷':'Ⅱ';keys.clear();}
$('start').onclick=()=>showMenu('maps');
$('confirm-map').onclick=confirmMap;
$('garage-back').onclick=()=>showMenu('maps');
$('open-options').onclick=()=>showMenu('options');$('open-about').onclick=()=>showMenu('about');
for(const id of ['options-back','about-back','maps-back'])$(id).onclick=()=>showMenu('welcome');
$('pause').onclick=()=>pause();$('resume').onclick=()=>{if(state.finished){reset(true);$('pause-title').textContent='RIDE PAUSED.';$('pause-copy').textContent='The horizon can wait.';$('resume').textContent='BACK TO THE ROAD';$('pause-overlay').classList.add('hidden');}else pause(false);};
bikeOptions.forEach((_,i)=>{$(`bike-option-${i}`).onclick=()=>selectBike(i);});
$('confirm-bike').onclick=start;
addEventListener('keydown',e=>{
  if(!state.started){
    if(e.key==='Escape'&&state.screen!=='welcome'){e.preventDefault();showMenu(state.screen==='garage'?'maps':'welcome');return;}
    if(state.screen==='maps'){
      if(e.target===$('maps-back'))return;
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){selectMap(selectedMap+(e.key==='ArrowRight'?1:-1));$(`map-option-${selectedMap}`).focus();}
      if(['1','2','3'].includes(e.key))selectMap(Number(e.key)-1);
      if(e.key==='Enter'){e.preventDefault();if(!e.repeat)confirmMap();}
      return;
    }
    if(state.screen!=='garage'){
      if(state.screen==='welcome'&&e.key==='Enter'&&!e.repeat&&(!e.target||e.target===document.body||e.target===$('start'))){e.preventDefault();showMenu('maps');}
      return;
    }
    if(e.target===$('garage-back'))return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){selectBike(selectedBike+(e.key==='ArrowRight'?1:-1));$(`bike-option-${selectedBike}`).focus();}
    if(['1','2','3'].includes(e.key))selectBike(Number(e.key)-1);
    if(e.key==='Enter'){e.preventDefault();if(!e.repeat)start();}
    return;
  }
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
  keys.add(e.key);if(!e.repeat&&(e.key==='Escape'||e.key==='p'||e.key===' '))pause();if(e.key.toLowerCase()==='r')reset(state.finished);
});
addEventListener('keyup',e=>keys.delete(e.key));addEventListener('blur',()=>{keys.clear();if(state.started&&!state.paused)pause(true);});
document.querySelectorAll('[data-key]').forEach(button=>{button.addEventListener('pointerdown',e=>{e.preventDefault();if(!state.started||state.paused||state.finished)return;button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);});for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>keys.delete(button.dataset.key));});
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();$('options-status').textContent='';}catch{$('options-status').textContent='Fullscreen is not available in this browser.';}};
function updateSoundControls(){
  $('menu-sound').textContent=soundEnabled?'ON':'OFF';
  $('menu-sound').setAttribute('aria-pressed',String(soundEnabled));
  $('sound').setAttribute('aria-label',soundEnabled?'Mute game sound':'Enable game sound');
  $('sound').setAttribute('aria-pressed',String(soundEnabled));
  $('sound').innerHTML=soundEnabled?'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4zM15 8q6 4 0 8m3-11q9 7 0 14"/></svg>':'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4zM15 9l6 6m0-6-6 6"/></svg>';
}
$('sound').onclick=async()=>{
  soundEnabled=!soundEnabled;$('options-status').textContent='';
  if(soundEnabled)await prepareAudio();else{stopStartTones();if(gain)gain.gain.setTargetAtTime(0,audio.currentTime,.01);}
  updateSoundControls();
};
$('menu-sound').onclick=()=>$('sound').onclick();
$('menu-fullscreen').onclick=()=>$('fullscreen').onclick();
updateSoundControls();
showMenu('welcome');
const map=$('minimap').getContext('2d');
function mapPoint(p){const bounds=mapWorlds.get(activeMap).bounds,scale=Math.min(190/bounds.size.x,130/bounds.size.z);return {x:120+(p.x-bounds.center.x)*scale,y:80+(p.z-bounds.center.z)*scale};}
function drawMap(){map.clearRect(0,0,240,160);map.lineWidth=5;map.strokeStyle='#878b7670';map.lineJoin='round';map.beginPath();points.forEach((p,i)=>{const q=mapPoint(p);if(i===0)map.moveTo(q.x,q.y);else map.lineTo(q.x,q.y);});map.closePath();map.stroke();map.lineWidth=1;map.strokeStyle='#e5dfc9';map.stroke();for(const r of rivals){const q=mapPoint(r.bike.position);map.fillStyle='#7d846c';map.beginPath();map.arc(q.x,q.y,2.5,0,Math.PI*2);map.fill();}const q=mapPoint(player.position);map.fillStyle='#ed542e';map.strokeStyle='#f9f1dd';map.lineWidth=2;map.beginPath();map.arc(q.x,q.y,5,0,Math.PI*2);map.fill();map.stroke();}
const cameraTarget = new THREE.Vector3(), desiredCamera=new THREE.Vector3();let last=performance.now(),hudTimer=0;
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min((now-last)/1000,.05);last=now;
  const waiting=state.startRemaining>0;
  if(state.started&&!state.paused&&!state.finished){
    if(waiting){
      const previousSecond=Math.ceil(state.startRemaining-1e-9);
      state.startRemaining=Math.max(0,state.startRemaining-dt);
      if(state.startRemaining<1e-9){state.startRemaining=0;state.goRemaining=1.5;state.speed=6;for(const r of rivals)r.speed=6;playStartTone(true);}
      else if(Math.ceil(state.startRemaining-1e-9)<previousSecond)playStartTone();
    }else state.goRemaining=Math.max(0,state.goRemaining-dt);
  }
  updateStartLights();
  const active=state.started&&!state.paused&&!state.finished&&state.startRemaining===0;
  if(active){
    state.impactRemaining=Math.max(0,state.impactRemaining-dt);
    state.lapTime+=dt;const nearestRoad=nearest(player.position.x,player.position.z);state.offroad=nearestRoad.distance>roadWidth/2;
    const throttle=keys.has('ArrowUp'),brake=keys.has('ArrowDown');
    const bikeSpec=bikeOptions[selectedBike];
    // Signed speed supports reverse; direction changes brake to zero first.
    const resistance=1.1+Math.abs(state.speed)*.022+(state.offroad?7:0);
    if(throttle&&brake)state.speed=Math.sign(state.speed)*Math.max(0,Math.abs(state.speed)-25*dt);
    else if(throttle)state.speed=state.speed<0?Math.min(0,state.speed+25*dt):Math.max(0,state.speed+(bikeSpec.acceleration-resistance)*dt);
    else if(brake)state.speed=state.speed>0?Math.max(0,state.speed-25*dt):Math.min(0,state.speed-(10-resistance)*dt);
    else state.speed=Math.sign(state.speed)*Math.max(0,Math.abs(state.speed)-resistance*dt);
    state.speed=THREE.MathUtils.clamp(state.speed,state.offroad?-4:-8,state.offroad?26:bikeSpec.maxSpeed);
    const steer=(keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0);
    state.steer=THREE.MathUtils.damp(state.steer,steer,7,dt);
    state.heading+=state.steer*(.55+Math.abs(state.speed)*.009)*bikeSpec.handling*THREE.MathUtils.clamp(state.speed/6,-1,1)*dt;
    const previousX=player.position.x,previousZ=player.position.z;
    moveRacers(dt);
    const currentRoad=nearest(player.position.x,player.position.z);state.offroad=currentRoad.distance>roadWidth/2;
    // Test the actual movement across the painted stripe before any recovery teleport.
    const crossedFinish=currentRoad.distance<=65&&crossesStartLine(previousX,previousZ,player.position.x,player.position.z);
    if(currentRoad.distance>65){reset();$('notice').textContent='BACK ON TRACK';}
    player.rotation.y=state.heading;player.userData.body.rotation.z=THREE.MathUtils.damp(player.userData.body.rotation.z,-state.steer*.4*THREE.MathUtils.clamp(state.speed/20,-1,1),8,dt);
    const t=currentRoad.index/samples;
    if(state.checkpoint===0&&t>.22&&t<.3)state.checkpoint=1;
    if(state.checkpoint===1&&t>.47&&t<.55)state.checkpoint=2;
    if(state.checkpoint===2&&t>.72&&t<.8)state.checkpoint=3;
    if(state.checkpoint===3&&crossedFinish){
      state.best=Math.min(state.best,state.lapTime);try{localStorage.setItem(bestLapKey(),String(state.best));}catch{}
      state.lapTime=0;state.checkpoint=0;state.lap++;
      if(state.lap>3){state.finished=true;state.speed=0;$('pause-title').textContent='HORIZON CHASED.';$('pause-copy').textContent=`Three laps. One great ride. Best lap: ${formatTime(state.best)}`;$('resume').textContent='RIDE AGAIN';$('pause-overlay').classList.remove('hidden');}
    }
    state.lastT=t;
    $('notice').textContent=state.impactRemaining>0?'COLLISION · FIND A CLEAR LINE':state.offroad?'OFF ROAD · EASE BACK ONTO THE ASPHALT':state.speed>45?'KEEP CHASING THE HORIZON.':'FIND YOUR LINE.';
  }
  for(const r of rivals)positionRival(r);
  if(active){
    for(const wheel of player.userData.wheels)wheel.rotation.x+=state.speed*dt/.39;
    for(const r of rivals)for(const wheel of r.bike.userData.wheels)wheel.rotation.x+=r.speed*dt/.39;
  }
  player.userData.tailLight.emissiveIntensity=active&&((state.speed>0&&keys.has('ArrowDown'))||(state.speed<0&&keys.has('ArrowUp')))?3:1.2;
  const forward=new THREE.Vector3(Math.sin(state.heading),0,Math.cos(state.heading));
  const speed=Math.abs(state.speed);
  const side=new THREE.Vector3(forward.z,0,-forward.x);
  desiredCamera.copy(player.position).addScaledVector(forward,-8.8-speed*.045).addScaledVector(side,state.started?0:2.5);desiredCamera.y=4.3+speed*.012;
  camera.position.lerp(desiredCamera,1-Math.exp(-dt*5));cameraTarget.copy(player.position).addScaledVector(forward,10+speed*.13);cameraTarget.y=1.2;camera.lookAt(cameraTarget);camera.fov=THREE.MathUtils.damp(camera.fov,54+speed*.13,2,dt);camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  sun.position.copy(player.position).add(sunlight);sun.target.position.copy(player.position);
  if(audio&&osc&&gain){osc.frequency.setTargetAtTime(35+speed*2.3+((keys.has('ArrowUp')||keys.has('ArrowDown'))?10:0),audio.currentTime,.1);gain.gain.setTargetAtTime(soundEnabled&&state.started&&!state.paused&&!state.finished?.018:0,audio.currentTime,.15);}
  hudTimer+=dt;if(hudTimer>.06){hudTimer=0;$('speed').textContent=String(Math.round(speed*3.6)).padStart(3,'0');$('gear').textContent=state.speed<-.05?'R':speed<1?'N':Math.min(6,1+Math.floor(speed/11));$('rpm-fill').style.width=`${speed<1?5:20+((speed%11)/11)*70}%`;$('time').innerHTML=formatTime(state.lapTime,true);$('best').textContent=Number.isFinite(state.best)?formatTime(state.best):'— — : — —';$('lap').innerHTML=`${String(Math.min(state.lap,3)).padStart(2,'0')} <small>/ 03</small>`;drawMap();}
  renderer.render(scene,camera);
}
camera.position.copy(player.position).add(new THREE.Vector3(3,4,-9));
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
requestAnimationFrame(frame);$('loading').style.opacity=0;setTimeout(()=>$('loading').remove(),650);
