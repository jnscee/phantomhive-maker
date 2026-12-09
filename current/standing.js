"use strict";

// Vertical anchors are measured from the top at 400 px high. Horizontal anchors are percentages.
// Crown marks the top of the head under ribbons, flyaway hair or headwear.
const standingProfiles={
  ciel:{"height":140,"crown":3.82,"eye":86,"jaw":126,"eyeX":50,"jawX":50,"glow":24,"crop":null},
  ciel11:{"height":146,"crown":2.08,"eye":77.4,"jaw":119,"eyeX":46.9,"jawX":49.0,"glow":24,"crop":null},
  ciel12:{"height":152,"crown":3.82,"eye":79.2,"jaw":116.4,"eyeX":49.3,"jawX":50.1,"glow":24,"crop":null},
  seb:{"height":186,"crown":14,"eye":68.1,"jaw":107.1,"eyeX":50,"jawX":50,"glow":24,"crop":{"x":44.41,"y":17.44,"size":51.52}},
  agni:{"height":193,"crown":6,"eye":53,"jaw":89,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  bard:{"height":181,"crown":6,"eye":52,"jaw":98,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  finny:{"height":163,"crown":10,"eye":68,"jaw":112,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  mey:{"height":165,"crown":23,"eye":94,"jaw":139,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  owl:{"height":165,"crown":4,"eye":77,"jaw":117,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  snake:{"height":177,"crown":4,"eye":64,"jaw":109,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  soma:{"height":171,"crown":20,"eye":74,"jaw":118,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  tanaka:{"height":166,"crown":4,"eye":64,"jaw":108,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  lau:{"height":178,"crown":13,"eye":62,"jaw":100.85,"eyeX":50,"jawX":50.61,"glow":24,"crop":null},
  liz11:{"height":144,"crown":18,"eye":87,"jaw":126,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  liz12:{"height":150,"crown":19,"eye":78,"jaw":113,"eyeX":50,"jawX":50,"glow":null,"crop":null},
  liz13:{"height":156,"crown":15,"eye":89,"jaw":134,"eyeX":50,"jawX":50,"glow":null,"crop":null}
};
const guestStandingArt={lau:"assets/npc-lau.webp",liz11:"assets/npc-lizzy-11.webp",liz12:"assets/portraits/elizabeth-12.webp",liz13:"assets/npc-lizzy.webp"};
function cielStandingId(age){return age>=12?"ciel12":age===11?"ciel11":"ciel";}
// Each stage unit represents 100 cm. Ciel's progressively narrower portraits
// need more magnification to match the painted head width of the adult cast.
const cielPortraitMagnification={ciel:1.12,ciel11:1.14,ciel12:1.18};
function standingLayout(profiles){
  const figures={};
  let highestBottom=-Infinity,lowestChin=Infinity,highestTop=-Infinity;
  for(const [id,actor] of Object.entries(profiles)){
    const crown=actor.crown??0;
    const headHeight=23*(cielPortraitMagnification[id]??1);
    const cmPerPixel=headHeight/(actor.jaw-crown);
    const canvasHeight=400*cmPerPixel;
    const top=actor.height+crown*cmPerPixel;
    figures[id]={scale:canvasHeight/100,window:top/100};
    highestBottom=Math.max(highestBottom,top-canvasHeight);
    lowestChin=Math.min(lowestChin,actor.height-headHeight);
    highestTop=Math.max(highestTop,top);
  }
  // Crop all torsos at one world height. Keep even the shortest face visible
  // if an editor supplies heights too far apart for the available bust art.
  const floor=Math.min(highestBottom,lowestChin);
  for(const fit of Object.values(figures))fit.window-=floor/100;
  return {figures,camera:Math.min(1,91/(highestTop-floor))};
}
const gameStandingLayout=standingLayout(standingProfiles);
function standingGeometry(profiles,id){
  const {figures}=profiles===standingProfiles?gameStandingLayout:standingLayout(profiles);
  return figures[id]??figures.seb;
}
function dialogueStandingGeometry(profiles,id){
  const fit=standingGeometry(profiles,id),actor=profiles[id];
  if(!actor||id.startsWith("ciel")||id.startsWith("liz")||actor.height>=profiles.seb.height)return fit;
  // In a waist-up shot a full-body height difference is exaggerated. Bring the
  // shorter NPCs' heads closer to Sebastian, revealing more torso where available.
  const lift=(profiles.seb.height-actor.height)*.72/100;
  const window=fit.window+lift;
  const zoom=Math.min(window/fit.window,1.10);
  return {scale:Math.max(window,fit.scale*zoom),window};
}
function standingCamera(profiles){
  return profiles===standingProfiles?gameStandingLayout.camera:standingLayout(profiles).camera;
}
// Transparency refers to the wider shadow. At 84.7% the two alpha bytes are 22 and 39.
const defaultGlowTransparency=84.7;
function standingHalo(radius,transparency=defaultGlowTransparency){
  if(!radius)return "drop-shadow(0 0 0 transparent)";
  const alpha=255*(1-transparency/100);
  const hex=value=>Math.round(value).toString(16).padStart(2,"0");
  return "drop-shadow(0 0 "+(radius*7/24)+"px #eff8ff"+hex(alpha*22/39)+") drop-shadow(0 0 "+radius+"px #c1e4ff"+hex(alpha)+")";
}
