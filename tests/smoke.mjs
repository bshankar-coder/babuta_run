import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as Three from 'three';

// Exercise the real game loop without requiring a GPU or a desktop browser.
const elements = new Map(), events = new Map();
const storage = new Map([['apex-best','92.5']]);
let focusedId,fullscreenRequests=0;
const context2d = new Proxy({ createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}) }, {get:(o,k)=>k in o?o[k]:()=>{}});
function element(id) {
  if(!elements.has(id)) {
    const classes=new Set(),attributes=new Map(),handlers=new Map();
    elements.set(id, {style:{},attributes,handlers,
      classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle(c,force){const add=force??!classes.has(c);if(add)classes.add(c);else classes.delete(c);return add;}},
      textContent:'',innerHTML:'',append(){},remove(){},setAttribute:(k,v)=>attributes.set(k,v),focus(){focusedId=id;},blur(){},getContext:()=>context2d,
      addEventListener:(type,callback)=>handlers.set(type,callback),setPointerCapture(){}});
  }
  return elements.get(id);
}
class Renderer {
  constructor(){this.shadowMap={};this.domElement={};}
  setPixelRatio(){} setSize(){} render(){}
}
let nextFrame, now=0;
const touchButtons=['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].map(key=>Object.assign(element(`touch-${key}`),{dataset:{key}}));
element('body').classList.add('menu-open');
const audioTones=[];
class AudioContext {
  constructor(){this.currentTime=0;this.destination={};}
  createOscillator(){return {connect(){},disconnect(){},start(){if(this.type==='sine')audioTones.push(this.frequency.value);},stop(){},frequency:{setTargetAtTime(){}}};}
  createGain(){return {connect(){},disconnect(){},gain:{value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}
  async resume(){}
}
const sandbox = vm.createContext({
  THREE:{...Three,WebGLRenderer:Renderer},
  document:{body:element('body'),documentElement:{async requestFullscreen(){fullscreenRequests++;}},getElementById:element,createElement:()=>element('canvas'),querySelectorAll:()=>touchButtons},
  AudioContext,
  innerWidth:1440,innerHeight:900,devicePixelRatio:1,
  performance:{now:()=>0},setTimeout:()=>{},
  requestAnimationFrame:callback=>{nextFrame=callback;},
  addEventListener:(type,callback)=>events.set(type,callback),
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},console,
});
const code=(await readFile(new URL('../src/main.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'');
vm.runInContext(code,sandbox);
const evaluate=code=>vm.runInContext(code,sandbox);
function tick(count=1){for(let i=0;i<count;i++){now+=1000/60;nextFrame(now);}}
function key(type,value,target){events.get(type)({key:value,target,repeat:false,preventDefault(){}});}
tick(5);assert.equal(element('speed').textContent,'000');
assert.equal(evaluate('state.best'),92.5,'Existing lap records survive the game rename');
assert.equal(storage.get('babuta-best'),'92.5','Existing record migrates to the renamed storage key');
assert.equal(evaluate('state.screen'),'welcome','Welcome is the first screen');
assert.equal(element('bike-selection').classList.contains('hidden'),true,'Garage is hidden initially');
assert.equal(focusedId,'start','Start Game receives initial keyboard focus');
element('confirm-bike').onclick();
assert.equal(evaluate('state.started'),false,'Hidden garage controls cannot skip the menu');
touchButtons[3].handlers.get('pointerdown')({preventDefault(){},pointerId:1});
assert.equal(evaluate('keys.size'),0,'Touch throttle cannot skip the menu');
key('keydown','ArrowRight');assert.equal(evaluate('selectedBike'),0,'Menu arrow keys cannot change the bike');
element('open-options').onclick();
assert.equal(evaluate('state.screen'),'options');
assert.equal(focusedId,'options-title');
key('keydown','Enter');assert.equal(evaluate('state.started'),false,'Enter on Options cannot start the race');
assert.equal(evaluate('soundEnabled'),true,'Sound defaults to on');
assert.equal(element('menu-sound').attributes.get('aria-pressed'),'true');
await element('menu-sound').onclick();
assert.equal(evaluate('soundEnabled'),false,'Options mutes game sound');
await element('sound').onclick();
assert.equal(element('menu-sound').textContent,'ON','Toolbar and Options share the same sound setting');
await element('menu-fullscreen').onclick();assert.equal(fullscreenRequests,1,'Options requests fullscreen');
element('options-back').onclick();assert.equal(evaluate('state.screen'),'welcome');
element('open-about').onclick();
assert.equal(evaluate('state.screen'),'about');assert.equal(focusedId,'about-title');
element('about-back').onclick();assert.equal(evaluate('state.screen'),'welcome');
element('start').onclick();assert.equal(evaluate('state.screen'),'garage');
assert.equal(evaluate('state.started'),false,'Start Game opens bike selection without starting the countdown');
element('garage-back').onclick();assert.equal(evaluate('state.screen'),'welcome');
key('keydown','Enter');assert.equal(evaluate('state.screen'),'garage','Enter opens bike selection from welcome');
key('keydown','Escape');assert.equal(evaluate('state.screen'),'welcome','Escape returns from garage');
element('start').onclick();
key('keydown','ArrowUp');tick(5);
assert.equal(evaluate('state.started'),false,'Accelerator cannot skip bike selection');
key('keydown','ArrowRight');
assert.equal(evaluate('selectedBike'),1,'Right arrow selects the next bike');
assert.equal(evaluate('player.userData.paint.color.getHexString()'),'527e78','Selection changes the 3D bike');
key('keydown','ArrowLeft');assert.equal(evaluate('selectedBike'),0);
element('bike-option-2').onclick();assert.equal(evaluate('selectedBike'),2,'Cards select a bike');
assert.equal(evaluate('player.userData.suit.color.getHexString()'),'343b33');
assert.equal(evaluate('bikeOptions[selectedBike].maxSpeed'),66,'Selected bike supplies its driving stats');
element('bike-option-0').onclick();
element('confirm-bike').onclick();key('keydown','ArrowUp');
assert.deepEqual(audioTones,[660],'Countdown starts with an audible five-second cue');
assert.equal(evaluate('state.screen'),'race');
assert.equal(element('body').classList.contains('menu-open'),false,'Race restores the gameplay HUD');
const gridPosition=evaluate('player.position.clone()'),rivalStart=evaluate('rivals[0].t');
function assertGrid(){
  assert.equal(evaluate('rivals.length+1'),5,'Race has the player and four rivals');
  assert.ok(evaluate('[player,...rivals.map(r=>r.bike)].every(b=>b.position.clone().sub(startP).dot(startT)<-2)'), 'All bikes fit behind the start stripe');
  assert.ok(evaluate('[player,...rivals.map(r=>r.bike)].every(b=>nearest(b.position.x,b.position.z).distance<roadWidth/2-1)'), 'All bikes fit inside the road');
  assert.ok(evaluate('[player,...rivals.map(r=>r.bike)].every((b,i,all)=>all.slice(i+1).every(other=>b.position.distanceTo(other.position)>1.5))'), 'Grid bikes do not overlap');
  assert.ok(evaluate('state.speed===0&&rivals.every(r=>r.speed===0&&r.t===gridT)'), 'All five wait at rest on the grid');
}
assertGrid();
assert.equal(evaluate('startRed.emissiveIntensity'),2,'Red start lamp lights immediately');
assert.equal(evaluate('startGreen.emissiveIntensity'),0,'Green lamp stays dark before the start');
tick(120);
key('keydown','Escape');const pausedCountdown=evaluate('state.startRemaining'),pausedToneCount=audioTones.length;tick(60);
assert.equal(audioTones.length,pausedToneCount,'Pause produces no countdown sounds');
assert.equal(evaluate('state.startRemaining'),pausedCountdown,'Pause freezes the countdown');
key('keydown','Escape');key('keydown','ArrowUp');tick(179);
assert.equal(evaluate('state.speed'),0,'Throttle cannot move the bike during red');
assert.equal(evaluate('player.position.distanceTo(new THREE.Vector3(...'+JSON.stringify(gridPosition.toArray())+'))'),0,'Player waits on the grid');
assert.equal(evaluate('rivals[0].t'),rivalStart,'Rivals wait for green too');
assertGrid();
assert.equal(evaluate('state.lapTime'),0,'Countdown does not count toward lap time');
assert.ok(evaluate('state.startRemaining')>0,'Light stays red until all five seconds elapse');
tick();
assert.equal(evaluate('state.startRemaining'),0,'Green begins after five seconds');
assert.equal(evaluate('startRed.emissiveIntensity'),0);
assert.equal(evaluate('startGreen.emissiveIntensity'),2,'Green start lamp lights');
assert.equal(element('start-message').textContent,'GO!');
assert.deepEqual(audioTones,[660,660,660,660,660,1046.5],'Five countdown beeps are followed by a distinct green-light tone');
assert.ok(evaluate('state.speed>0&&player.position.distanceTo(curve.getPointAt(gridT))>0'), 'Player launches on the green frame');
assert.ok(evaluate('rivals.every(r=>r.speed>0&&r.t>gridT)'), 'Every rival launches on the same green frame');
tick(180);
assert.ok(evaluate('state.speed')>25,'Up arrow accelerates the bike');
assert.ok(evaluate('player.position.distanceTo(curve.getPointAt(.005))')>25,'Bike travels through the scene');
key('keydown','ArrowLeft');const heading=evaluate('state.heading');tick(15);key('keyup','ArrowLeft');
assert.ok(evaluate('state.heading')>heading,'Left arrow steers');
key('keyup','ArrowUp');key('keydown','ArrowDown');
for(let i=0;i<240&&evaluate('state.speed')>0;i++)tick();
assert.equal(evaluate('state.speed'),0,'Down arrow brakes forward movement to a stop before reversing');
evaluate(`
  const reverseStart=curve.getPointAt(.6),reverseTangent=curve.getTangentAt(.6);
  player.position.copy(reverseStart);state.heading=Math.atan2(reverseTangent.x,reverseTangent.z);state.steer=0;
`);
tick(120);
assert.ok(evaluate('state.speed<0&&state.speed>=-8'),'Holding down reverses at a limited speed');
assert.equal(evaluate('state.speed'),-8,'Reverse reaches its 8 m/s road speed limit');
assert.ok(evaluate('player.position.clone().sub(reverseStart).dot(reverseTangent)<-5'),'Reverse moves behind the bike heading');
assert.equal(element('gear').textContent,'R','HUD shows reverse gear');
assert.ok(Number(element('speed').textContent)>0,'HUD displays positive speed while reversing');
const reverseHeading=evaluate('state.heading');key('keydown','ArrowLeft');tick(12);key('keyup','ArrowLeft');
assert.ok(evaluate('state.heading')<reverseHeading,'Steering turns in the opposite direction when reversing');
key('keyup','ArrowDown');tick(600);
assert.equal(Math.abs(evaluate('state.speed')),0,'Releasing down coasts reverse movement to a stop');
key('keydown','ArrowUp');tick(60);key('keyup','ArrowUp');
assert.ok(evaluate('state.speed')>0,'Up arrow drives forward after reversing');
evaluate('state.speed=-4');key('keydown','ArrowUp');tick();
assert.ok(evaluate('state.speed')>-4&&evaluate('state.speed')<=0,'Up arrow brakes reverse before driving forward');
key('keydown','ArrowDown');tick(60);key('keyup','ArrowUp');key('keyup','ArrowDown');
assert.equal(Math.abs(evaluate('state.speed')),0,'Holding both directions stops the bike');
touchButtons[2].handlers.get('pointerdown')({preventDefault(){},pointerId:2});tick(20);
assert.ok(evaluate('state.speed')<0,'Touch down arrow also reverses');
touchButtons[2].handlers.get('pointerup')();tick(240);
assert.equal(Math.abs(evaluate('state.speed')),0,'Releasing touch reverse coasts to a stop');
key('keydown','Escape');const pausedTime=evaluate('state.lapTime');tick(60);
assert.equal(evaluate('state.lapTime'),pausedTime,'Pause freezes the race clock');
key('keydown','Escape');key('keydown','r');
assert.ok(evaluate('nearest(player.position.x,player.position.z).distance')<1,'Reset returns to the road');
assert.equal(evaluate('state.speed'),0);
// Hit a real roadside post at maximum speed using the largest supported frame.
evaluate(`
  const collisionPost=obstacles[0];
  player.position.set(collisionPost.x,0,collisionPost.z-1.8);
  state.heading=0;state.speed=61;state.steer=0;
`);
now+=50;nextFrame(now);
assert.ok(evaluate('state.speed<1'),'Head-on scenery collision stops the bike');
assert.ok(evaluate('player.position.z<collisionPost.z'),'Fast movement cannot tunnel through a small post');
assert.ok(evaluate('Math.hypot(player.position.x-collisionPost.x,player.position.z-collisionPost.z)>=bikeRadius+collisionPost.radius'),'Scenery collision leaves the bike outside the object');
assert.match(element('notice').textContent,/COLLISION/,'Impact gives visible feedback');
evaluate('state.heading=Math.PI');key('keydown','ArrowUp');tick(90);key('keyup','ArrowUp');
assert.ok(evaluate('player.position.z<collisionPost.z-3'),'Rider can accelerate away from an obstacle');
// A direct overlap must resolve without NaN coordinates, including at rest.
evaluate('player.position.set(collisionPost.x,0,collisionPost.z);state.speed=0');tick();
assert.ok(evaluate('Number.isFinite(player.position.x)&&Number.isFinite(player.position.z)'),'Exact object overlap resolves safely');
assert.ok(evaluate('Math.hypot(player.position.x-collisionPost.x,player.position.z-collisionPost.z)>=bikeRadius+collisionPost.radius'),'Stationary overlap is separated');
evaluate(`
  rivals[0].t=.4;rivals[0].speed=0;positionRival(rivals[0]);
  const collisionTangent=curve.getTangentAt(.4);
  player.position.copy(rivals[0].bike.position).addScaledVector(collisionTangent,-2);
  state.heading=Math.atan2(collisionTangent.x,collisionTangent.z);state.speed=61;state.steer=0;
`);
now+=50;nextFrame(now);
assert.ok(evaluate('state.speed<40'),'Hitting another bike reduces speed');
assert.ok(evaluate('player.position.distanceTo(rivals[0].bike.position)>=2*bikeRadius-.001'),'Rival contact separates the bikes');
key('keydown','Escape');
const collisionPause=evaluate('player.position.toArray().join()'),rivalPause=evaluate('rivals[0].t');tick(30);
assert.equal(evaluate('player.position.toArray().join()'),collisionPause,'Pause freezes collision response');
assert.equal(evaluate('rivals[0].t'),rivalPause,'Pause freezes rival movement after contact');
key('keydown','Escape');key('keydown','r');
assert.equal(evaluate('state.impactRemaining'),0,'Reset clears collision feedback');
// An on-road obstacle checks tunneling without the off-road speed cap.
evaluate(`
  const fastObstacle=curve.getPointAt(.55),fastTangent=curve.getTangentAt(.55);
  addObstacle(fastObstacle.x,fastObstacle.z,.1);
  player.position.copy(fastObstacle).addScaledVector(fastTangent,-1.5);
  state.heading=Math.atan2(fastTangent.x,fastTangent.z);state.speed=61;state.steer=0;
`);
now+=50;nextFrame(now);
assert.ok(evaluate('player.position.clone().sub(fastObstacle).dot(fastTangent)<0'),'Maximum-speed collision cannot pass through a narrow object');
assert.ok(evaluate('state.speed<1'),'Maximum-speed head-on impact stops the bike');
evaluate('player.position.copy(fastObstacle).addScaledVector(fastTangent,1.2);state.heading=Math.atan2(fastTangent.x,fastTangent.z);state.speed=-8');
key('keydown','ArrowDown');tick(6);key('keyup','ArrowDown');
assert.ok(evaluate('Math.abs(state.speed)<1'),'Reversing into an obstacle stops the bike');
assert.ok(evaluate('player.position.clone().sub(fastObstacle).dot(fastTangent)>=.9'),'Reverse cannot pass through an obstacle');
evaluate('obstacles.pop();reset()');
// The spline wraps before the painted stripe: crossing that seam is not a lap.
evaluate(`
  state.checkpoint=3;state.lapTime=80;state.steer=0;
  player.position.copy(curve.getPointAt(.998));
  const seamTangent=curve.getTangentAt(.998);
  state.heading=Math.atan2(seamTangent.x,seamTangent.z);state.speed=61;
`);
tick(5);
assert.equal(evaluate('state.lap'),1,'Crossing the spline seam before the stripe does not count a lap');
assert.equal(evaluate('state.checkpoint'),3,'Checkpoints remain armed until the stripe');
assert.ok(evaluate('state.lapTime>80'),'Lap timer continues before the stripe');
function approachStripe(distance,speed,lateral=0){
  evaluate(`
    player.position.copy(startP).addScaledVector(startT,${distance});
    player.position.x+=startT.z*${lateral};player.position.z-=startT.x*${lateral};
    state.heading=startAngle;state.steer=0;state.speed=${speed};
  `);
}
approachStripe(0.05,-8);tick();
assert.equal(evaluate('state.lap'),1,'Crossing the stripe backward does not count a lap');
approachStripe(-0.05,30,evaluate('roadWidth/2+2'));tick();
assert.equal(evaluate('state.lap'),1,'Crossing outside the road does not count a lap');
approachStripe(-2,0);tick();
assert.equal(evaluate('state.lap'),1,'Waiting behind the stripe does not count a lap');
key('keydown','r');tick();
assert.equal(evaluate('state.lap'),1,'Reset near the stripe does not count a lap');
evaluate('state.checkpoint=0');approachStripe(-0.05,30);tick();
assert.equal(evaluate('state.lap'),1,'Crossing without all checkpoints does not count a lap');
for(let i=0;i<3;i++){
  evaluate('state.checkpoint=3;state.lapTime=80;');
  approachStripe(-0.05,30,i-1);tick();
  assert.equal(evaluate('state.lap'),i+2,'Forward crossing of the painted stripe counts exactly one lap');
  tick(3);
  assert.equal(evaluate('state.lap'),i+2,'Moving beyond the stripe cannot count the same lap twice');
}
assert.equal(evaluate('state.finished'),true,'Three complete laps finish the ride');
assert.ok(evaluate('Number.isFinite(state.best)'),'Best lap is recorded');
assert.equal(Number(storage.get('babuta-best')),evaluate('state.best'),'New records use the BABUTA storage key');
element('resume').onclick();assert.equal(evaluate('state.finished'),false);assert.equal(evaluate('state.lap'),1);
assert.equal(audioTones.at(-1),660,'Replay repeats the countdown sound');
assert.equal(evaluate('state.startRemaining'),5,'Replay starts a fresh five-second countdown');
assertGrid();
key('keydown','r');assertGrid();
tick(300);
assert.ok(evaluate('state.speed>0&&rivals.every(r=>r.speed>0&&r.t>gridT)'), 'All five launch on replay without held throttle');
evaluate('reset(true)');assertGrid();
await element('sound').onclick();const mutedToneCount=audioTones.length;
key('keydown','ArrowUp');tick(60);
key('keydown','ArrowDown');tick(30);key('keyup','ArrowDown');
assert.equal(audioTones.length,mutedToneCount,'Mute also silences countdown sounds');
assert.equal(evaluate('state.speed'),0,'Replay also waits for green');
events.get('blur')();const blurredCountdown=evaluate('state.startRemaining');tick(60);
assert.equal(evaluate('state.startRemaining'),blurredCountdown,'Losing focus pauses the countdown');
assert.equal(evaluate('keys.size'),0,'Losing focus clears held throttle');
element('bike-option-2').onclick();assert.equal(evaluate('selectedBike'),0,'Bike cannot change during a ride');
console.log('PASS: menus, sound controls and countdown cues, bike selection, red/green launch, acceleration, steering, braking, keyboard/touch reverse, collisions, pause, reset, laps, and replay.');
