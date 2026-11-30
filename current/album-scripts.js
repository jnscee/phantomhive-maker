"use strict";

const scriptPrefix="earl-phantomhive-script-v1/";
const scriptRecords=new Map();
let scriptShelf=null,scriptReplay=null,albumSection="cg";
const scriptCharacters={
  "세바스찬":"assets/portraits/sebastian-head.webp","타나카":"assets/npc-tanaka.webp","피니안":"assets/npc-finny.webp",
  "메이린":"assets/npc-mey.webp","바르도":"assets/npc-bard.webp","스네이크":"assets/npc-snake.webp",
  "소마":"assets/portraits/soma.webp","아그니":"assets/portraits/agni.webp","엘리자베스":"assets/portraits/elizabeth-garden-party.png","라우":"assets/npc-lau.webp"
};
const scriptLabels={
  "인물별 회상":["Character memories","人物別回想"],
  "나이 미상":["Age unknown","年齢不明"],
  "인물 목록으로":["Back to characters","人物一覧へ"],
  "다음 방문":["Return visit","再訪"],"이전에 고른 선택":["Previously chosen","選択済み"],
  "지난 방문에서 한 말을 고르세요.":["Choose what you said on the previous visit.","前の訪問での返答を選んでください。"],"엔딩":["Endings","エンディング"],
  "자유행동에서 만난 인물의 이벤트가 여기에 기록됩니다.":["Events with characters you meet on outings appear here.","自由行動で出会った人物のイベントがここに記録されます。"],
  "수집한 CG":["Collected CGs","収集したCG"],"CG 앨범":["CG gallery","CGアルバム"]
};
function scriptText(label){
  return (gameLanguage!=="ko"&&scriptLabels[label]?.[gameLanguage==="ja"?1:0])||translatedLine(label);
}
function collectScript(record){
  if(previewLesson||previewFair||storyDemo||typeof editorPreview!=="undefined"||
      (typeof tourSession!=="undefined"&&tourSession))return;
  const key=JSON.stringify(record);
  if(scriptRecords.has(key))return;
  scriptRecords.set(key,record);
  try{localStorage.setItem(scriptPrefix+key,"1");}catch{storageOk=false;}
}
function loadScriptRecords(byId){
  try{
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(scriptPrefix))continue;
      const json=key.slice(scriptPrefix.length);
      if(scriptRecords.has(json))continue;
      let record;
      try{record=JSON.parse(json);}catch{continue;}
      const event=byId.get(record?.id);
      if(!event)continue;
      const visit=record.kind==="visit"&&event.visitPlace;
      const oldVisit=record.kind==="event"&&event.visitOnly;
      const echo=record.kind==="echo"&&Object.hasOwn(visitRecollections,event.id);
      if(visit||oldVisit||echo)scriptRecords.set(json,record);
    }
  }catch{}
}
function isVisitMonth(month){
  return Number.isInteger(month)&&month>=1&&month<=35;
}
function visitAgeBetween(first,last){
  const age=ageAt(first,1);
  return age===ageAt(last,28)?age:null;
}
function visitRecordAge(record){
  if([10,11,12].includes(record.age))return record.age;
  if(!isVisitMonth(record.month))return null;
  if(Number.isInteger(record.day)&&record.day>=1&&record.day<=28)return ageAt(record.month,record.day);
  return visitAgeBetween(record.month,record.month);
}
function cachedVisitAge(record){
  if(record.ageVerified===true)return visitRecordAge(record);
  if(record.ageVerified===false)return null;
  if(record.kind==="event")return null; // Archived before visit timing was recorded.
  // Old cache keys mixed recorded ages with guesses made at the end of the
  // month. A pre-birthday age could not have come from that guess.
  if(isVisitMonth(record.month)){
    const {month,age}=record,stableAge=visitAgeBetween(month,month);
    return stableAge??(age===ageAt(month,1)?age:null);
  }
  if(record.kind==="echo")return [10,11,12].includes(record.age)?record.age:null;
  // The oldest keys kept only the end-of-month age, not the month. Age 10
  // cannot be an upward birthday guess within this campaign.
  return record.age===10?10:null;
}
function rememberVisit(kind,event,entry){
  const index=Number.isInteger(entry.index)&&event.choices[entry.index]?entry.index:null;
  const record={kind,id:event.id,index};
  if(isVisitMonth(entry.month))record.month=entry.month;
  const age=visitRecordAge(entry);
  if(age!==null)record.age=age;
  record.ageVerified=age!==null;
  collectScript(record);
}
function savedVisitOnScreen(run,month,place){
  const seq=run.sequence;
  return run.month===month&&run.visitTurn===month&&run.visit===place&&seq?.visitBefore&&
    [0,1,2].includes(seq.index)&&(run.phase==="visit"||seq.readingVisitOutcome);
}
function restoreVisitEcho(run,event,memory){
  const source=run.events?.find(entry=>entry.id===event.id);
  if(memory!==true){
    if(memory&&typeof memory==="object")rememberVisit("echo",event,{...memory,index:memory.index??source?.index});
    return;
  }
  // An old flag proves a return visit, but not which month if several visits
  // fit between the original event and the last visit in this slot.
  const first=isVisitMonth(source?.month)?source.month+1:1;
  const last=isVisitMonth(run.visitTurn)?run.visitTurn:run.month;
  let age=null,month;
  if(isVisitMonth(last)&&last<=run.month&&first<=last){
    age=visitAgeBetween(first,last);
    if(first===last){
      month=last;
      if(age===null&&savedVisitOnScreen(run,last,visitRecollections[event.id].place))age=campaignAge(run);
    }
  }
  rememberVisit("echo",event,{index:source?.index,month,age});
}
function restoreScriptRecords(){
  const byId=new Map(events.map(e=>[e.id,e]));
  loadScriptRecords(byId);
  for(const slot of coverSaveSlots){
    const run=saves[slot];
    if(run?.v!==1)continue;
    for(const entry of run.events||[]){
      const event=byId.get(entry.id||legacyEventIds[entry.title]);
      if(!event?.visitPlace||entry.source==="schedule")continue;
      // Some early events were also available at month-end. The old visit log
      // pairs the interaction with its actual result, even before source was saved.
      const choice=event.choices[entry.index];
      const fromVisit=event.visitOnly||entry.source==="visit"||choice&&run.log?.some((line,i)=>
        line==="자유행동 · "+visits[event.visitPlace]+" · 교류"&&run.log[i+1]===choice.result);
      if(fromVisit){
        const onScreen=entry.age==null&&entry.day==null&&savedVisitOnScreen(run,entry.month,event.visitPlace)&&
          !run.sequence.visitEvent&&(!run.sequence.readingVisitOutcome||
            (run.termOutcome?.id===event.id&&run.termOutcome.index===entry.index));
        rememberVisit("visit",event,onScreen?{...entry,age:campaignAge(run)}:entry);
      }
    }
    for(const [id,memory] of Object.entries(run.visitMemories||{})){
      const event=byId.get(id);
      if(event&&Object.hasOwn(visitRecollections,id))restoreVisitEcho(run,event,memory);
    }
  }
  const byTitle=new Map();
  for(const event of events)byTitle.set(event.title,byTitle.has(event.title)?null:event);
  for(const years of Object.values(saves.growthGallery||{})){
    if(!Array.isArray(years))continue;
    for(const year of years)for(const item of year.entries||[]){
      const event=byTitle.get(item.title);
      if(event?.visitOnly)rememberVisit("visit",event,{month:item.month,age:item.age});
    }
  }
}
function previousVisitChoices(event){
  const indices=new Set();
  for(const r of scriptRecords.values())if(r.id===event.id&&Number.isInteger(r.index)&&event.choices[r.index])indices.add(r.index);
  return indices;
}
function visitChoiceButtons(event,replay=false){
  const previous=previousVisitChoices(event);
  return event.choices.map((choice,i)=>{
    if(replay&&scriptReplay.group.echo&&!visitRecollections[event.id].lines[i])return "";
    const locked=!replay&&choice.when&&!choice.when(state),seen=previous.has(i);
    const label=escapeHTML(choice.label)+(locked?" · "+escapeHTML(choice.hint):"");
    return btn((seen?choiceMark():"")+label,(replay?"script-choice:":"visit-choice:")+i,locked,seen?"visit-chosen":"");
  }).join("");
}
function choiceMark(){
  return '<span class="choice-mark"><span aria-hidden="true">✓</span> '+scriptText("이전에 고른 선택")+'</span>';
}
function makeScriptShelf(){
  const byId=new Map(events.map(e=>[e.id,e])),groups=new Map();
  loadScriptRecords(byId);
  const records=[...scriptRecords.values()].map(r=>({record:r,age:cachedVisitAge(r)}));
  const occurrence=r=>JSON.stringify([r.id,r.kind==="echo",r.month,r.index??null]);
  const dated=new Set(records.filter(({record,age})=>age!==null&&isVisitMonth(record.month)).map(({record})=>occurrence(record)));
  for(const {record:r,age} of records){
    const event=byId.get(r.id);
    if(!event)continue;
    const echo=r.kind==="echo",memory=visitRecollections[event.id];
    if(echo?!memory:!event.visitPlace)continue;
    // A stale guess for this same month and reply must not compete with a
    // recovered age. Real ages still get separate entries across campaigns.
    if(age===null&&r.ageVerified!==false&&dated.has(occurrence(r)))continue;
    const key=[event.id,echo,age].join("/");
    if(groups.has(key))continue;
    const card=visitEncounterCards.find(c=>c.id===event.id);
    const person=echo?servants[memory.person]?.name:card?.npc||castName(event);
    if(Object.hasOwn(scriptCharacters,person))groups.set(key,{event,card,person,echo,age});
  }
  // One directly playable entry per age, independent of save slot and choice.
  const ordered=[...groups.values()].sort((a,b)=>events.indexOf(a.event)-events.indexOf(b.event)||
    a.echo-b.echo||(a.age??13)-(b.age??13));
  return {groups:ordered,person:null,entry:null};
}
function scriptIndex(){
  const {groups,person}=scriptShelf;
  if(person===null){
    const cards=Object.entries(scriptCharacters).filter(([name])=>groups.some(g=>g.person===name)).map(([name,img])=>
      btn('<img src="'+img+'" alt=""><strong>'+name+'</strong>',"script-person:"+name,false,"script-person")).join("");
    return cards?'<div class="script-people">'+cards+'</div>':'<p class="cover-empty">'+scriptText("자유행동에서 만난 인물의 이벤트가 여기에 기록됩니다.")+'</p>';
  }
  const items=groups.map((g,i)=>{
    if(g.person!==person)return "";
    const title=escapeHTML(scriptText(g.event.title)),suffix=g.echo?scriptText("다음 방문"):"";
    const age=g.age===null?scriptText("나이 미상"):gameLanguage==="ja"?g.age+"歳":scriptText(g.age+"세");
    const label='<span>'+title+'</span><small>'+[suffix,age].filter(Boolean).join(" · ")+'</small><i aria-hidden="true">▶</i>';
    return btn(label,"script-entry:"+i,false,"script-item");
  }).join("");
  return '<div class="script-items">'+items+'</div>';
}
function openScriptReplay(group){
  const {event,card,echo,age}=group;
  const opening=echo?[["",scriptText("지난 방문에서 한 말을 고르세요.")]]:
    card?.lines??event.lines??[[event.narration?"":castName(event),event.text]];
  stopRecruitAuto();
  scriptReplay={group,opening,rows:opening,at:0,age};
  tab="scriptMemory";render(true);
}
function chooseScriptBranch(index){
  const r=scriptReplay,{event,card,echo,person}=r.group,choice=event.choices[index];
  if(r.at!==r.opening.length-1||!choice)return;
  const echoLine=echo&&visitRecollections[event.id].lines[index];
  if(echo&&!echoLine)return;
  const line=choice.response||event.responses?.[index];
  let reply;
  if(echo)reply=[[person,echoLine]];
  else if(choice.responseLines?.length)reply=choice.responseLines;
  else if(card)reply=[card.choices[index].reply];
  else reply=line?[[castName(event),line]]:[["","방문을 마치고 마차로 돌아왔다."]];
  r.rows=r.opening.concat(reply);
  r.at=r.opening.length;
  render(true);
}
function closeScriptReplay(){
  stopRecruitAuto();scriptReplay=null;
  const entry=scriptShelf.entry;
  scriptShelf.entry=null;tab="album";render();
  $("panel").scrollTop=scriptShelf.listScroll;
  focusAction("script-entry:"+entry);
}
function scriptCielHead(age){
  const id=cielStandingId(age),profile=standingProfiles[id];
  if(profile.crop)return '<span class="script-ciel-head"><img src="assets/portraits/heads/'+id+'.webp" alt=""></span>';
  // Stock art has no separate head file. Frame the face using the editor's
  // eye and jaw landmarks (measured on a 400px-high standing).
  const height=400/((profile.jaw-profile.eye)*2.9)*100;
  const center=(profile.eye+(profile.jaw-profile.eye)*.12)/4;
  return '<span class="script-ciel-head"><img src="'+cielArt(age)+'" alt="" style="height:'+height+'%;top:50%;left:50%;transform:translate(-'+profile.eyeX+'%,-'+center+'%)"></span>';
}
function showScriptReplay(host){
  const r=scriptReplay,{event,person,echo}=r.group,[who,line,,cue]=r.rows[r.at];
  const prompt=r.opening.length-1,asking=r.at===prompt;
  const end=r.at<=prompt?prompt:r.rows.length-1,last=r.at===end;
  host.hidden=false;host.dataset.review="false";
  clearTimeout(recruitTimer);if(last)stopRecruitAuto();
  const room=event.room||visitsVN[echo?visitRecollections[event.id].place:event.visitPlace]?.[0]||"library";
  const art=cue?.cg?"assets/endings/"+cue.cg+".webp":sceneArt[room]||sceneArt.library;
  const ciel=r.age===null?null:cielArt(r.age);
  const liz=person==="엘리자베스";
  const file=(art,id)=>recruitNames[id]!=="시엘"||(ciel&&id===cielStandingId(r.age))?art:ciel;
  const cast=novelCast(cue,file)??(
    sceneStanding(person,"left",liz?elizabethPortrait(r.age??11):portraits[person],liz?elizabethAge(r.age??11):undefined)+
    (ciel?sceneStanding("시엘","right",ciel):""));
  const speaker=(who==="시엘"&&ciel?scriptCielHead(r.age):"")+escapeHTML(who);
  const next=asking?"":'<button type="button" class="line-next" data-read="'+(last?"finish":"next")+'" aria-label="'+(last?"회상 마치기":"다음 대사")+'">▼</button>';
  const answers=asking?'<div class="answers" role="group" aria-label="대화 선택지">'+visitChoiceButtons(event,true)+'</div>':"";
  host.innerHTML='<div class="review-room" style="background-image:url(&quot;'+escapeHTML(art)+'&quot;)"></div>'+cast+
    sceneLine(speaker,escapeHTML(line),next,'data-book="album-script" aria-live="polite"')+answers+readerControls(r.at,last,recruitAuto);
  playNovelCue(host,"album-script:"+event.id+":"+r.at,cue);
  bindSceneReader(host,r.at,end,line,to=>{r.at=to;render(true);},asking?null:closeScriptReplay,cue?.wait);
}
function scriptAction(action,id){
  const back=action==="back"||action==="system-back";
  if(tab==="scriptMemory"&&back){closeScriptReplay();return true;}
  if(tab==="scriptMemory"&&action==="script-choice"){
    chooseScriptBranch(Number(id));return true;
  }
  if(tab!=="album"||albumPicture!==null)return false;
  if(action==="album-section"&&["cg","endings","people"].includes(id)){
    albumSection=id;scriptShelf=id==="people"?makeScriptShelf():null;
    render();focusAction("album-section:"+id);return true;
  }
  if(!scriptShelf)return false;
  if(action==="script-person"&&scriptShelf.groups.some(g=>g.person===id))scriptShelf.person=id;
  else if(action==="script-entry"&&scriptShelf.groups[id]?.person===scriptShelf.person){
    scriptShelf.listScroll=$("panel").scrollTop;
    scriptShelf.entry=Number(id);
    openScriptReplay(scriptShelf.groups[id]);return true;
  }else if(back&&scriptShelf.person){
    const person=scriptShelf.person;scriptShelf.person=null;render();focusAction("script-person:"+person);return true;
  }else return false;
  render(true);return true;
}
