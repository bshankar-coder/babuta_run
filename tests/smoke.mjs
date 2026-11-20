import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as Three from 'three';

// Exercise the real game loop without requiring a GPU or a desktop browser.
const elements = new Map(), events = new Map();
const storage = new Map([['apex-best','92.5']]);
const context2d = new Proxy({ createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}) }, {get:(o,k)=>k in o?o[k]:()=>{}});
function element(id) {
  if(!elements.has(id)) elements.set(id, {style:{},classList:{add(){},toggle(){},remove(){}},textContent:'',innerHTML:'',append(){},remove(){},setAttribute(){},focus(){},blur(){},getContext:()=>context2d});
  return elements.get(id);
}
class Renderer {
  constructor(){this.shadowMap={};this.domElement={};}
  setPixelRatio(){} setSize(){} render(){}
}
let nextFrame, now=0;
const sandbox = vm.createContext({
  THREE:{...Three,WebGLRenderer:Renderer},
  document:{getElementById:element,createElement:()=>element('canvas'),querySelectorAll:()=>[]},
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
function key(type,value){events.get(type)({key:value,repeat:false,preventDefault(){}});}
tick(5);assert.equal(element('speed').textContent,'000');
assert.equal(evaluate('state.best'),92.5,'Existing lap records survive the game rename');
assert.equal(storage.get('babuta-best'),'92.5','Existing record migrates to the renamed storage key');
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
element('confirm-bike').onclick();key('keydown','ArrowUp');tick(180);
assert.ok(evaluate('state.speed')>25,'Up arrow accelerates the bike');
assert.ok(evaluate('player.position.distanceTo(curve.getPointAt(.005))')>25,'Bike travels through the scene');
key('keydown','ArrowLeft');const heading=evaluate('state.heading');tick(15);key('keyup','ArrowLeft');
assert.ok(evaluate('state.heading')>heading,'Left arrow steers');
key('keyup','ArrowUp');key('keydown','ArrowDown');tick(120);key('keyup','ArrowDown');
assert.equal(evaluate('state.speed'),0,'Down arrow stops the bike');
key('keydown','Escape');const pausedTime=evaluate('state.lapTime');tick(60);
assert.equal(evaluate('state.lapTime'),pausedTime,'Pause freezes the race clock');
key('keydown','Escape');key('keydown','r');
assert.ok(evaluate('nearest(player.position.x,player.position.z).distance')<1,'Reset returns to the road');
assert.equal(evaluate('state.speed'),0);
for(let i=0;i<3;i++){
  evaluate('state.checkpoint=3;state.lastT=.99;player.position.copy(curve.getPointAt(.001));state.lapTime=80;');tick();
}
assert.equal(evaluate('state.finished'),true,'Three complete laps finish the ride');
assert.ok(evaluate('Number.isFinite(state.best)'),'Best lap is recorded');
assert.equal(Number(storage.get('babuta-best')),evaluate('state.best'),'New records use the BABUTA storage key');
element('resume').onclick();assert.equal(evaluate('state.finished'),false);assert.equal(evaluate('state.lap'),1);
element('bike-option-2').onclick();assert.equal(evaluate('selectedBike'),0,'Bike cannot change during a ride');
console.log('PASS: bike selection, keyboard navigation, selected appearance/stats, start gate, acceleration, travel, steering, braking, pause, reset, laps, and replay.');
