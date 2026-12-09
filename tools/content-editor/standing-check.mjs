// Check the shipped cast against the same ground line and camera as the story renderer.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import vm from "node:vm";
import {catalog,applyEdits} from "./catalog.mjs";

const read=name=>readFileSync(new URL("../../current/"+name,import.meta.url),"utf8");
const src=read("standing.js"),context=vm.createContext({});
vm.runInContext(src,context);
const evalModel=code=>vm.runInContext(code,context);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+" differs from "+expected);
const dir=new URL("../../current/",import.meta.url);
const files=Object.fromEntries(readdirSync(dir).filter(f=>f.endsWith(".js")).map(f=>[f,read(f)]));
const model=catalog(files);
const profiles=model.groups.filter(g=>g.section==="standing");
assert.equal(profiles.length,16);
const roster=Object.fromEntries(profiles.map(({fields:[field]})=>[field.actor,field.value]));
const geometry=evalModel("standingGeometry"),cameraFor=evalModel("standingCamera");
const cielAt=evalModel("cielStandingId");

function checkFraming(cast){
  const camera=cameraFor(cast,10);
  assert.ok(camera>0&&camera<=1);
  let previousCiel=null;
  for(const [i,expected] of ["ciel","ciel11","ciel12"].entries()){
    const age=10+i,ciel=cielAt(age);
    assert.equal(ciel,expected);
    near(cameraFor(cast,age),camera);
    const frames={};
    let leastCrop=Infinity;
    for(const [id,actor] of Object.entries(cast)){
      const {scale,window}=geometry(cast,id,age);
      assert.ok(window>0&&Number.isFinite(scale)&&scale+1e-9>=window,id+" must reach the common baseline");
      assert.ok(camera*window<=1+1e-9,id+" must fit in the scene");
      const crown=actor.crown??0;
      frames[id]={
        head:camera*scale*(actor.jaw-crown)/400,
        top:camera*(window-scale*crown/400)
      };
      assert.ok(frames[id].head>0&&frames[id].top>=frames[id].head,id+" must show its whole head");
      leastCrop=Math.min(leastCrop,scale-window);
    }
    near(leastCrop,0);
    const ref=frames[ciel],cm=frames.seb.head/23;
    const magnification={ciel:1.12,ciel11:1.14,ciel12:1.18};
    for(const [id,actor] of Object.entries(cast)){
      near(frames[id].head,frames.seb.head*(magnification[id]??1));
      near((frames[id].top-ref.top)/cm,actor.height-cast[ciel].height);
    }
    if(previousCiel){
      assert.ok(ref.head>previousCiel.head);
      near((ref.top-previousCiel.top)/cm,cast[ciel].height-previousCiel.height);
    }
    previousCiel={...ref,height:cast[ciel].height};
  }
}
checkFraming(roster);
const dialogueFit=evalModel("dialogueStandingGeometry");
const headTop=(fit,actor)=>fit.window-fit.scale*actor.crown/400;
const sebastianTop=headTop(dialogueFit(roster,"seb"),roster.seb);
for(const id of ["bard","finny","mey","owl","snake","soma","tanaka","lau"]){
  const actor=roster[id],original=geometry(roster,id),framed=dialogueFit(roster,id);
  const gap=sebastianTop-headTop(framed,actor);
  assert.ok(gap>0&&gap<(sebastianTop-headTop(original,actor))/2,id+" should stand closer to Sebastian in dialogue");
  assert.ok(framed.scale>=framed.window,id+" must fill the frame down to its bottom edge");
}
assert.deepEqual(dialogueFit(roster,"agni"),geometry(roster,"agni"));
assert.equal(roster.ciel12.height,152);
for(const age of [10,11,12]){
  assert.equal(roster["liz"+(age+1)].height-roster[cielAt(age)].height,4);
}
const edited=structuredClone(roster);
edited.seb.height+=6;
edited.liz12.crown+=8;
edited.ciel11.jaw-=4;
checkFraming(edited);
const legacy=structuredClone(roster);
for(const actor of Object.values(legacy))delete actor.crown;
checkFraming(legacy);
const seb=model.fields.get("portrait:seb").field;
const change={...seb.value,height:190,eye:69.75,glow:0,crop:{x:45,y:20,size:37}};
const updated=applyEdits(model,{version:model.version,changes:{[seb.id]:change}});
assert.deepEqual(Object.keys(updated),["standing.js"]);
assert.deepEqual(catalog({...files,...updated}).fields.get(seb.id).field.value,change);
const {crown,...oldDraft}=change;
const restored=applyEdits(model,{version:model.version,changes:{[seb.id]:oldDraft}});
assert.equal(catalog({...files,...restored}).fields.get(seb.id).field.value.crown,crown);
for(const invalid of [{crown:-1},{crown:change.eye+1},{eye:change.jaw},{jaw:401},{height:0},{crop:{x:-1,y:20,size:37}},{glow:81}]){
  assert.throws(()=>applyEdits(model,{version:model.version,changes:{[seb.id]:{...change,...invalid}}}));
}
console.log("PASS standing: calibrated Ciel heads, height differences, shared camera and baseline across ages, legacy and edited profiles");

assert.equal(evalModel("standingHalo(24)"),"drop-shadow(0 0 7px #eff8ff16) drop-shadow(0 0 24px #c1e4ff27)");
assert.equal(evalModel("standingHalo(48,84.7)"),"drop-shadow(0 0 14px #eff8ff16) drop-shadow(0 0 48px #c1e4ff27)");
assert.equal(evalModel("standingHalo(24,100)"),"drop-shadow(0 0 7px #eff8ff00) drop-shadow(0 0 24px #c1e4ff00)");
assert.equal(evalModel("standingHalo(24,0)"),"drop-shadow(0 0 7px #eff8ff90) drop-shadow(0 0 24px #c1e4ffff)");
for(const glow of [null,0,80]){
  const profile={...change,glow,glowTransparency:0};
  const output=applyEdits(model,{version:model.version,changes:{[seb.id]:profile}});
  assert.deepEqual(catalog({...files,...output}).fields.get(seb.id).field.value,profile);
}
for(const glowTransparency of [null,-1,101,"80",NaN]){
  assert.throws(()=>applyEdits(model,{version:model.version,changes:{[seb.id]:{...change,glowTransparency}}}));
}
console.log("PASS halo: public defaults, independent radius and transparency, legacy and boundary values");
