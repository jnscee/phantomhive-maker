"use strict";
let playbackTimer=0, playbackElapsed=0, speed=1, lessonPage=0;
let lessonPlacementSession=null;

const motionObjects={page:"▱",glint:"★",coin:"£",lens:"◎",dust:"·",letter:"▱",steam:"～",leaf:"♣",speech:"…",notes:"♫",beat:"♪",contract:"▤",toy:"◇",delivery:"▦",stamp:"◆",sun:"☆"};
let resumeLesson=null;
function stopPlayback(){clearInterval(playbackTimer);playbackTimer=0;resumeLesson=null;}
function syncLessonPlayback(paused){
  if(paused){clearInterval(playbackTimer);playbackTimer=0;}
  else resumeLesson?.();
}
function snapStats(run){return {...run.stats,건강:run.hp,스트레스:run.stress,의욕:run.motivation};}
function dayPlate(turn,day){
  const d=calendarDate(turn,day),m=d.getUTCMonth(),month=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][m];
  return '<div class="date-top">'+d.getUTCFullYear()+'<span> '+turn+' / '+state.duration+'</span></div><div class="date-paper"><div><b>'+month+'</b><i>'+["SUN","MON","TUE","WED","THU","FRI","SAT"][d.getUTCDay()]+'</i></div><strong>'+String(day).padStart(2,"0")+'</strong></div>';
}
function lessonArtMarkup(id){
  const [room,frames,movement,prop]=choreography[id],pose=frames.split(" ");
  const placement=lessonPlacement(id,lessonPlacementSession?.activity===id?lessonPlacementSession.placement:undefined);
  const style="--actor-x:"+placement.x+"%;--actor-bottom:"+placement.bottom+"%;--actor-ratio:"+placement.scale;
  return '<div class="lesson-art"><div class="lesson-plane" data-room="'+room+'" data-activity="'+id+'"><img class="stage-room" src="'+sceneArt[room]+'" alt="">'+
    '<div class="performer '+movement+'" style="'+style+'"'+(illustratedActivities.includes(id)?' data-illustrated':'')+' data-frames="'+pose.join(" ")+'"><img src="'+actors[pose[0]]+'" alt="'+courseName(id)+' 중인 시엘"><span class="motion-object '+prop+'" aria-hidden="true">'+motionObjects[prop]+'</span></div></div></div>';
}
function playMarkup(){
  const seq=state.sequence, part=seq.index, id=seq.activity||state.plan[part], [room,,,,line]=choreography[id];
  const outcome=lessonGrades[seq.grade]?.label;
  const stageText=(advancedCourse(state,id)?advancedLessons[id]+" ":"")+(outcome?lessonPlayback(id,seq.grade,seq.remark):line);
  const all=Object.keys(seq.after).filter(k=>seq.before[k]!==seq.after[k]);
  const rows=all.map(k=>{
    const delta=seq.after[k]-seq.before[k];
    return '<div class="stage-stat '+deltaTone(k,delta)+'"><span>'+statLabel(k)+'</span><em data-stat="'+k+'">'+seq.before[k]+'</em><i><b></b></i><small>'+signed(delta)+'</small></div>';
  }).join("");
  const controls=previewLesson
    ? '<select id="preview-lesson" aria-label="미리 볼 일정">'+Object.keys(choreography).map(key=>'<option value="'+key+'"'+(key===id?' selected':'')+'>'+actions[key].name+'</option>').join("")+'</select><a href="./">표지로</a>'
    : '<button data-action="speed">재생 ×'+speed+'</button><button data-action="skip">이 순 마치기 ›</button>';
  const weather=weatherFor(state);
  const season=weather?' <span class="season-weather" data-weather="'+state.weather+'">'+weather.name+'</span>':"";
  return lessonArtMarkup(id)+
    '<div class="stage-top"><b>'+stageNames[room]+season+'</b><span>'+slotNames[part]+' · '+courseName(id)+(outcome?' · '+outcome:'')+'</span></div>'+
    '<div class="stage-record">'+rows+'</div><div class="stage-foot"><p>'+stageText+'</p><div>'+controls+'</div></div>';
}
// Match background-size: cover, using the actual visible room even on the first frame.
function fitLessonRoom(image){
  const plane=image.parentElement,view=plane.parentElement.getBoundingClientRect();
  if(!view.width||!view.height)return;
  const aspect=image.naturalWidth/image.naturalHeight||(plane.dataset.room==="gym"?1119/630:1.5);
  const height=Math.max(view.height,view.width/aspect);
  plane.style.setProperty("--lesson-width",view.width+"px");
  plane.style.setProperty("--painted-width",(height*aspect)+"px");
  plane.style.setProperty("--painted-height",height+"px");
}
function startPlayback(resumeAt=0){
  stopPlayback();
  // The placement editor loads this file without the game lifecycle.
  playbackListeners.add(syncLessonPlayback);
  const seq=state.sequence, index=seq.index, turn=state.month;
  const firstDay=index*10+1,lastDay=index===2?new Date(Date.UTC(1886,turn,0)).getUTCDate():firstDay+9;
  const actor=$("playback").querySelector(".performer"),poses=actor.dataset.frames.split(" ");
  const roomImage=actor.parentElement.querySelector(".stage-room");
  fitLessonRoom(roomImage);
  if(!roomImage.complete)roomImage.addEventListener("load",()=>fitLessonRoom(roomImage),{once:true});
  const custom=actor.hasAttribute("data-illustrated");
  const frameMs=custom?((seq.activity||state.plan[index])==="exercise"?260:(seq.activity||state.plan[index])==="recovery"?950:460):
    poses[0]==="trot1"?180:poses.includes("step1")?280:poses[0]==="bowOut"?390:800;
  const sprite=actor.querySelector("img"), fields=[...$("playback").querySelectorAll("[data-stat]")];
  if(motionMode!=="reduced")for(const pose of new Set(poses)){const image=new Image();image.src=actors[pose];}
  playbackElapsed=resumeAt;
  let then=performance.now(),shownDay=-1;
  function paint(){
    if(state.phase!=="scene"||tab!=="plan"||state.sequence!==seq||!actor.isConnected){stopPlayback();return;}
    const now=performance.now();
    if(playbackPaused)return;
    if(!lessonPlacementSession||lessonPlacementSession.playing)playbackElapsed+=Math.min(now-then,240)*speed;
    const elapsed=playbackElapsed;
    then=now;
    const pct=Math.min(1,elapsed/6200);
    const day=firstDay+Math.floor((lastDay-firstDay)*Math.min(1,pct*1.16));
    if(day!==shownDay){$("date").innerHTML=dayPlate(turn,day);shownDay=day;}
    const poseInterval=motionReduced()?Math.max(800,frameMs):economyGraphics?Math.max(360,frameMs):frameMs;
    const frame=motionMode==="reduced"?poses[0]:poses[Math.floor(elapsed/poseInterval)%poses.length];
    if(sprite.dataset.pose!==frame){const src=actors[frame];if(sprite.getAttribute("src")!==src)sprite.src=src;sprite.dataset.pose=frame;}
    for(const field of fields){
      const key=field.dataset.stat,v=Math.round(seq.before[key]+(seq.after[key]-seq.before[key])*Math.min(1,pct*1.35));
      if(field.dataset.painted===String(v))continue;
      field.dataset.painted=String(v);
      field.textContent=v;field.nextElementSibling.firstElementChild.style.width=Math.min(100,v/statMax(key)*100)+"%";
    }
    if(pct>=1){if(previewLesson||lessonPlacementSession)playbackElapsed=0;else finishScene();}
  }
  resumeLesson=()=>{
    if(playbackPaused||playbackTimer)return;
    then=performance.now();
    playbackTimer=setInterval(paint,economyGraphics?150:85);
    paint();
  };
  resumeLesson();
}

// The embedded editor uses the actual schedule stage and playback, with isolated preview state.
// A private channel and parent origin bind commands to the iframe which requested this session.
function startLessonPlacementEditor(config){
  if(window.parent===window||!config||typeof config.channel!=="string"||!/^[\w-]{16,128}$/.test(config.channel))return;
  const actor=$("playback").querySelector(".performer"),plane=actor?.parentElement;
  if(!actor||!Object.hasOwn(choreography,plane.dataset.activity))return;
  let parentOrigin;
  try{parentOrigin=new URL(document.referrer||location.href).origin;}catch{return;}
  if(!/^https?:\/\//.test(parentOrigin))return;
  lessonPlacementSession?.dispose();
  const activity=plane.dataset.activity,controller=new AbortController(),signal=controller.signal;
  const session=lessonPlacementSession={activity,channel:config.channel,placement:lessonPlacement(activity),playing:false,
    dispose(){controller.abort();observer.disconnect();}};
  document.documentElement.dataset.placementEditor="true";
  document.documentElement.dataset.placementPlaying="false";
  // Playback is explicitly controlled here; do not save or change the player's motion preference.
  motionMode="full";syncMotion();
  stopPlayback();
  actor.tabIndex=0;
  actor.setAttribute("role","group");
  actor.setAttribute("aria-label","시엘 도트 · 드래그하거나 방향키로 위치 조정 · Shift와 방향키로 크게 이동");
  actor.setAttribute("aria-keyshortcuts","ArrowUp ArrowDown ArrowLeft ArrowRight");
  actor.querySelector("img").draggable=false;
  const roomImage=plane.querySelector(".stage-room");
  function notify(type){
    window.parent.postMessage({type,channel:session.channel,activity,placement:{...session.placement},playing:session.playing},parentOrigin);
  }
  function place(value,report=false){
    session.placement=lessonPlacement(activity,value);
    actor.style.setProperty("--actor-x",session.placement.x+"%");
    actor.style.setProperty("--actor-bottom",session.placement.bottom+"%");
    actor.style.setProperty("--actor-ratio",String(session.placement.scale));
    if(report)notify("placement-change");
  }
  function play(playing,report=true){
    session.playing=playing===true;
    document.documentElement.dataset.placementPlaying=String(session.playing);
    if(report)notify("placement-playing");
  }
  let drag=null;
  actor.addEventListener("pointerdown",event=>{
    if(event.button!==0||!event.isPrimary)return;
    event.preventDefault();event.stopPropagation();
    actor.focus({preventScroll:true});
    play(false);
    const bounds=plane.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,bounds,placement:{...session.placement}};
    actor.setPointerCapture(event.pointerId);
    actor.dataset.dragging="true";
  },{signal});
  actor.addEventListener("pointermove",event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    event.preventDefault();
    place({...drag.placement,x:drag.placement.x+(event.clientX-drag.x)/drag.bounds.width*100,
      bottom:drag.placement.bottom-(event.clientY-drag.y)/drag.bounds.height*100},true);
  },{signal});
  function release(event){
    if(!drag||event.pointerId!==drag.pointer)return;
    drag=null;delete actor.dataset.dragging;
    if(actor.hasPointerCapture(event.pointerId))actor.releasePointerCapture(event.pointerId);
  }
  actor.addEventListener("pointerup",release,{signal});
  actor.addEventListener("pointercancel",release,{signal});
  actor.addEventListener("lostpointercapture",release,{signal});
  actor.addEventListener("dragstart",event=>event.preventDefault(),{signal});
  actor.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();},{signal});
  actor.addEventListener("keydown",event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    play(false);
    const step=event.shiftKey?1:0.1,next={...session.placement};
    if(event.key==="ArrowLeft")next.x-=step;
    if(event.key==="ArrowRight")next.x+=step;
    if(event.key==="ArrowUp")next.bottom+=step;
    if(event.key==="ArrowDown")next.bottom-=step;
    place(next,true);
  },{signal});
  window.addEventListener("message",event=>{
    const message=event.data;
    if(event.source!==window.parent||event.origin!==parentOrigin||!message||message.channel!==session.channel)return;
    if(message.type==="placement-set"&&message.placement&&typeof message.placement==="object")place(message.placement);
    if(message.type==="placement-playing"&&typeof message.playing==="boolean")play(message.playing);
    if(message.type==="placement-sync")notify("placement-ready");
  },{signal});
  const observer=new ResizeObserver(()=>fitLessonRoom(roomImage));
  observer.observe(plane);
  roomImage.addEventListener("load",()=>fitLessonRoom(roomImage),{signal});
  window.addEventListener("pagehide",()=>{stopPlayback();session.dispose();},{signal,once:true});
  fitLessonRoom(roomImage);
  startPlayback(0);
  notify("placement-ready");
}
function restInsteadOfLesson(){
  const seq=state.sequence,index=seq.index;
  state.plan[index]="rest";
  if(seq.bookedFees)seq.bookedFees[index]=courseTuition(state,"rest");
  const month=state.past.findLast(row=>row.month===state.month);
  if(month?.plan)month.plan[index]="rest";
}
function enterSlot(){
  const seq=state.sequence,planned=state.plan[seq.index];
  updateIllness(state);
  const warning=events.find(event=>event.beforeSlot && (event.id!=="discipline"||!seq.overloadReviewed) && event.sees(state));
  if(warning){
    delete state.termPage;
    state.pending=warning.id;state.phase="slotEvent";tab="plan";persist();render(true);return;
  }
  const wasIll=Boolean(state.ill);
  const id=seq.sickChoice?.slot===seq.index && seq.sickChoice.recover?"recovery":planned;
  seq.activity=id;seq.onSickLeave=wasIll && (id==="rest"||id==="recovery");
  if(wasIll&&!seq.onSickLeave)seq.workedWhileIll=true;
  // Use the fee booked for this slot, including absences and mid-month promotions.
  const paid=seq.bookedFees?.[seq.index]??actions[planned].cost;
  seq.trainingPaid??=state.plan.slice(0,seq.index).reduce((total,key)=>total+actions[key].cost,0);
  seq.trainingPaid+=paid;
  seq.before=snapStats(state);
  state.fund-=paid;
  seq.grade=lessonResult(state,id,seq.index);
  seq.remark=(state.counts[id]||0)%2;
  delete seq.examNote;
  if(id!==planned)seq.sickAbsence=true;
  if(id==="riding"&&state.stats.체력<90)seq.strainedRide=true;
  seq.linkedFrom=state.linkMonth===state.month&&linkedSubject(state.linkFrom,id)?state.linkFrom:null;
  const changes=applyActivity(state,id,seq.grade,planned);
  if(advancedCourse(state,id)){
    state.advancedStudy??={};
    state.advancedStudy[id]=Math.min(2,(state.advancedStudy[id]||0)+1);
  }
  state.counts[id]=(state.counts[id]||0)+1;
  if(seq.onSickLeave&&id!==planned)state.log.push(actions[planned].name+" 결석 · 요양으로 대체 · 예약 비용 "+money(paid));
  if(!wasIll&&state.ill)state.log.push("병환 · 다음 일정 전 요양 권고");
  if(seq.onSickLeave&&!state.ill)state.log.push("컨디션 회복 · 다음 순부터 일정에 복귀");
  seq.after=snapStats(state);
  state.log.push(slotNames[seq.index]+" · "+courseName(id)+" · "+(seq.grade?lessonGrades[seq.grade].label+" · ":"")+changes.join(" / "));
  state.phase="scene";tab="plan";persist();render(true);
}
function hasPendingVisit(){
  return !state.ill && state.visit!=="none"&&state.visitTurn!==state.month&&canVisit(state.visit);
}
function continueSequence(){
  const seq=state.sequence;
  if(seq.index<(seq.contest?contestSlot-1:2)){seq.index++;enterSlot();return;}
  seq.index=2;
  if(hasPendingVisit()){state.phase="visit";tab="plan";persist();render(true);}
  else {
    if(state.ill && state.visit && state.visit!=="none")state.log.push("자유행동 · 병환으로 방문 취소");
    settleMonth();
  }
}
function matchesSlot(event,id){
  return Boolean(id&&(event.slot===id||event.examSubjects?.includes(id)));
}
function finishScene(){
  if(state.phase!=="scene")return;
  stopPlayback();
  const id=state.sequence.activity||state.plan[state.sequence.index];
  const eligible=state.duration===35&&!state.sequence.onSickLeave&&!state.ill?events.filter(e=>matchesSlot(e,id)&&(!e.examSubjects||examAttendanceReady(state,id))&&!state.flags[e.id]&&e.sees(state)):[];
  state.sequence.slotQueue=eligible.map(e=>e.id);
  nextSlotEvent(state);persist();render(true);
}
function faceDialogue(){
  const con=$("conversation"),event=["slotEvent","event"].includes(state.phase)&&tab==="plan"?pendingEvent():null;
  if(tab==="plan"&&state.phase==="weatherBriefing"){
    const weather=weatherFor(state);
    con.hidden=false;con.dataset.review="false";
    con.innerHTML=staged("세바스찬",weather?.name||"",escapeHTML(weather?.scene||"도련님, 오늘 일정을 준비해 두었습니다."),"","","library","세바스찬","weather-close");
    playNovelCue(con,null);
    return true;
  }
  if(tab==="scriptMemory"&&scriptReplay){showScriptReplay(con);return true;}
  if(showEndingScene(con))return true;
  if(tab==="staffMemory"&&recruitMemory){showRecruitMemory(con);return true;}
  if(event?.contest&&(state.sequence?.duel||state.fairBook?.[event.contest.id])){
    con.dataset.review="false";con.hidden=false;con.innerHTML=contestScene(event);
    playNovelCue(con,null);
    return true;
  }
  if(event&&Object.hasOwn(recruitScenes,event.id)){con.dataset.review="false";showMonthlyRecruit(con,event);return true;}
  const review=state.phase==="review"&&tab==="plan";
  con.dataset.review=String(review);
  const chapter=chapterView();if(chapter){con.hidden=false;con.innerHTML=chapter;return true;}
  if(review){con.hidden=false;con.innerHTML=reviewMarkup();return true;}
  if(!event&&tab!=="chat"){con.hidden=true;con.innerHTML="";return false;}
  con.hidden=false;
  if(event){
    const buttons=event.choices.map((c,i)=>btn(c.label+(c.when&&!c.when(state)?' · '+c.hint:""),"choose:"+i,Boolean(c.when&&!c.when(state)),"vn-choice")).join("");
    con.innerHTML=termDialogue(event,buttons)||staged(castName(event),"",storyLine(event),buttons,"",event.examSubjects?choreography[state.sequence.activity||state.plan[state.sequence.index]][0]:event.slot?choreography[event.slot][0]:event.id.startsWith("season-")&&event.speaker==="엘리자베스"?"garden":"ballroom");
    const cue=termCue(event);
    playNovelCue(con,cue?"event:"+event.id+":"+(state.termPage||0):null,cue);
    return true;
  }
  playNovelCue(con,null);
  const c=chatDialogue();
  con.innerHTML=dialogueCast("세바스찬")+'<article class="dialogue">'+sceneSpeaker(c.caption)+'<p>'+escapeHTML(c.line).replaceAll("\n","<br>")+'</p>'+(c.effects?'<small>'+escapeHTML(c.effects)+'</small>':'')+'<div class="answers">'+c.buttons+'</div></article>';
  return true;
}
function sebastianRegard(abilities){
  const average=stats.reduce((total,key)=>total+abilities[key],0)/stats.length;
  return average>=350?3:average>=225?2:average>=100?1:0;
}
const butlerGreetings=[
  "차를 한 잔 드시지요. 잔은 오른쪽에 두었습니다. 편지를 펼치시기 전에 봉투의 이름부터 확인하시는 걸 잊지 마시기 바랍니다.",
  "편지 두 통과 차를 가져왔습니다. 어떤 편지를 먼저 여시겠습니까? 편지의 내용은 미리 분류해 두었습니다.",
  "봉투는 그대로 두었습니다. 제 짐작을 미리 말씀드리면 주제 넘는 짓이겠지요. 어디까지나 전 집사니까요.",
  "오늘 답신을 기다릴 분께는 차를 한 잔 더 내드렸습니다. ……저도 이제 제법 능숙해졌지요?"
];
const homeChatGreetings={
  unwell:"차는 침실로 올리겠습니다. 오늘은 어느 서류를 물릴까요?",
  stressed:"오늘은 찻잔이 식을 때까지 한 장도 넘기지 않으셨군요."
};
const monthlyChatTopics=["chess", "seal", "route"];
const homeChatTopics={
  chess:{"label": "체스판을 펼친다", "title": "체스 한 수", "line": "흑은 내 거야. 백을 잡았으면 네가 먼저 둬.", "reply": "그럼 이 폰을 두 칸 앞으로. 제 손보다 판을 보시는 편이 좋을 겁니다, 도련님."},
  seal:{"label": "서신의 인장을 살핀다", "title": "봉랍의 흔적", "line": "인장이 거꾸로 찍혔어. 답장을 쓰기 전에 지난 편지를 가져와.", "reply": "여기 있습니다. 두 통을 나란히 놓으니, 도련님께서도 어느 손으로 눌렀는지 보이시겠지요?"},
  route:{"label": "마차 노선을 의논한다", "title": "런던의 길", "line": "다리를 건너지 말고 강을 따라가. 조금 돌아도 공장이 문을 열 때 도착할 수 있어.", "reply": "그럼 마부에게 그렇게 전하지요. 돌아오는 길도 같은 길로 잡을까요?"},

  health:{title:"몸 상태",line:"좋은 타이밍에 물었네. 오늘 회의는 삼십 분 늦춰 줘.",memoryFlag:"morningGloves",
    memoryLine:"눈치가 좋은 줄 알았는데, 의외의 것을 묻네.\n시엘이 반대쪽 손도 내민다."},
  business:{title:"",line:"장식은 나중으로. 고객이 혼자서도 상자를 열 수 있는지부터 볼래."},
  tea:{title:"오후의 홍차",line:"……그래. 한 잔만 더. 그동안은 서류도 그대로 두자고.",memoryFlag:"teaBlend",
    memoryLine:"설탕은 하나. 그래, 오늘도 그걸로.\n시엘이 서류에서 눈을 떼지 않고 잔을 받는다."}
};
const butlerReplies={
 health:["삼십 분 늦추겠습니다. 그동안만큼은 장부를 제게 주시지요.","그 정도면 차가 식기 전에 눈을 좀 붙이실 수 있겠군요. 깨워 드리겠습니다.","삼십 분이면 충분하시겠습니까? 그럼 그 시각에 맞춰 손님을 들이겠습니다.","예. 삼십 분 뒤에 깨워 드리지요. 다시 부르실 때까지 여기 있겠습니다."],
 business:["그럼 이 매듭을 한 손으로 풀어 보십시오. 다른 손엔 장난감을 들고 있다고 생각하시고요.","리본부터 보셨군요. 어느 끝을 당겨야 하는지 고객도 알아볼까요?","알겠습니다. 매듭만 바꾼 견본을 하나 더 가져오지요. 두 상자 중 어느 것을 먼저 집는지 보시겠습니까?","저도 뚜껑을 고쳐야겠다 싶었습니다만, 리본 하나를 빼면 그만이군요. 이번엔 도련님 안이 한 수 위였습니다."],
 tea:["한 잔 더 올리지요. 이번엔 설탕을 넣기 전에 향부터 맡아 보십시오.","조금 더 진하게 우려 보았습니다. 어느 쪽이 나은지는 도련님께서 말씀해 주시지요.","예, 같은 차로 올리겠습니다. 두 번째 잔을 청하시면 그날의 차는 합격이라고 여겨도 되겠습니까?","한 잔 더, 입니까. 그럼 저도 배운 보람이 있군요."]
};
const chatFollowups={
  chess:[["나이트를 가리킨다", "그쪽을 보라고? 네가 그렇게 친절할 때는 반대편을 보는 게 낫더군."]],
  seal:[["두 편지를 빛에 비춘다", "종이도 달라. 인장을 빌린 건지 훔친 건지는 아직 모르겠군."]],
  route:[["귀갓길을 지도에 짚는다", "돌아올 때는 시장을 거쳐. 우리 완구가 어느 창가에 놓였는지 직접 볼 거야."]],

  health:[
    ["회의 서류만 두고 간다","그 빨간 봉투도 두고 가. ……그 눈빛은 뭐야? 읽을 작정이면 안경부터 가져오라고 했겠지."],
    ["깨울 시각을 확인한다","큰 바늘이 여섯에 닿으면 깨워. 안 일어난다는 이유로 재워 놓지 말고."]
  ],
  business:[
    ["견본에 가격표를 달아 본다","가격표는 뒤집어 둬. 값이 보이면 부모의 손이 먼저 움직이는 법이지. 고객님이 먼저 고르는지 보려던 거잖아?"],
    ["판매원의 의견을 받아 적는다","마지막 손님 말고, 아무것도 안 사고 나간 손님 이야기를 좀 들어야겠어. 우리가 모르는 건 그쪽이니까."]
  ],
  tea:[
    ["찻잔 옆에 레몬을 놓는다","한 조각만 둬. 아까는 차를 마셨는데 레몬 맛밖에 기억이 안 나더군."],
    ["남은 과자를 권한다","반으로 잘라. 그렇다고 나머지 반을 접시에 그대로 올려놓으라는 뜻은 아니고."]
  ]
};
const chatVariations={
  health:[
    ["창문을 조금 열어 줘. 오늘 아침엔 빗소리밖에 못 들었거든.","정원 쪽으로 열겠습니다. 서풍이라 빗물이 책상까지 들이칠 염려는 없을 겁니다."],
    ["오늘 서명은 여기까지만 할래. …마지막 두 줄을 세 번이나 읽었는데 무슨 말인지 모르겠어.","그럼 그 두 줄부터 내일 읽으시지요. 같은 자리에 연필을 끼워 두겠습니다."]
  ],
  business:[
    ["팔린 숫자 옆에 반품도 적어. 태엽이 끊어져서 돌아온 물건까지 실적에 넣을 셈이야?","분리해 두었습니다. 그중 세 개는 같은 날 만든 물건이라, 제작실에 그날 장부도 청해 두었지요."],
    ["상자 밑에 상호를 찍었군. 고객이 뒤집어 봐야 회사 이름을 알겠어?","뚜껑 안쪽은 어떠십니까? 장난감을 꺼내는 순간에 한 번은 눈에 들 테니까요."]
  ],
  tea:[
    ["오늘은 작은 잔으로 줘. 아까부터 한 모금 마실 때마다 잉크가 손등에 묻잖아.","잉크병도 왼쪽으로 옮기겠습니다. 그래야 이번에는 어느 쪽이 범인이었는지 알겠군요."],
    ["지난번보다 덜 떫네. 잎을 바꿨어?","같은 잎입니다. 오늘은 도련님께서 편지를 펴시기 전에 따라 드렸거든요."]
  ]
};
function chatDialogue(){
  const spoken=state.spoken?.turn===state.month?state.spoken:null;
  if(spoken){
    const end=btn("대화를 마친다","back");
    const follow=chatFollowups[spoken.topic]||[];
    if(spoken.followIndex!=null&&follow[spoken.followIndex])return {caption:"시엘 팬텀하이브",line:follow[spoken.followIndex][1],buttons:end};
    if(spoken.replyRead&&spoken.reply)return {caption:"세바스찬 미카엘리스",line:spoken.reply,buttons:follow.map(([label],i)=>btn(label,"chat-follow:"+i)).join("")+end};
    // Earlier saves stored the quoted speech and its direction in one line.
    const memory=homeChatTopics[spoken.topic]?.memoryLine;
    const oldText=memory?.split("\n");
    const legacy=oldText?.length===2&&spoken.line==="“"+oldText[0]+"” "+oldText[1];
    return {caption:"시엘 팬텀하이브",line:legacy?memory:spoken.line,buttons:spoken.reply?btn("세바스찬의 대답을 듣는다","chat-reply")+end:end};
  }
  const monthlyTopic=monthlyChatTopics[(state.month-1)%monthlyChatTopics.length];
  return {caption:"세바스찬 미카엘리스",line:state.ill||state.hp<35?homeChatGreetings.unwell:state.stress>60?homeChatGreetings.stressed:butlerGreetings[sebastianRegard(state.stats)],
    buttons:btn("몸 상태를 묻는다","chatline:health")+btn("팬텀사 이야기를 꺼낸다","chatline:business")+btn("차를 한 잔 더 따른다","chatline:tea")+btn(homeChatTopics[monthlyTopic].label,"chatline:"+monthlyTopic)+btn("다음에","back")};
}
function speak(id){
  if(state.phase!=="plan"||state.spoken?.turn===state.month)return;
  if(!Object.hasOwn(homeChatTopics,id))return;
  const greeting=chatDialogue().line;
  if(id==="tea"||id==="health")state.flags.attention=(state.flags.attention||0)+1;
  const snapshot=choiceSnapshot();
  let reply=homeChatTopics[id].reply ?? butlerReplies[id][sebastianRegard(state.stats)];
  const before=snapStats(state);
  if(id==="health"){
    changeStat("통찰",6);
    state.stress=cap(state.stress-6);
  }else if(id==="business"){
    changeStat("경영",7);
    changeStat("지성",4);
  }else if(id==="tea"){
    changeStat("매력",6);
    state.motivation=cap(state.motivation+5);
    state.flags.quietTea=(state.flags.quietTea||0)+1;
  }else{
    changeStat({chess:"의지",seal:"통찰",route:"경영"}[id],6);
  }
  const after=snapStats(state);
  const effects=Object.keys(after).filter(k=>before[k]!==after[k])
    .map(k=>statLabel(k)+" "+signed(after[k]-before[k])).join(" · ")||"수치 변동 없음";
  const {title,line:usual,memoryFlag,memoryLine}=homeChatTopics[id];
  let line=memoryFlag&&state.flags[memoryFlag]?memoryLine:usual;
  const count=state.chatCounts?.[id]||0;
  if(chatVariations[id] && (count%3 || (id==="health" && (state.ill||state.hp<35)))){
    const variation=chatVariations[id][id==="health"&&(state.ill||state.hp<35)?0:(count-1)%2];
    [line,reply]=variation;
  }
  state.chatCounts??={};state.chatCounts[id]=count+1;
  state.spoken={turn:state.month,topic:id,title,line,reply,effects,greeting};
  showChoiceImpact({health:"몸 상태를 묻는다",business:"팬텀사 이야기를 꺼낸다",tea:"차를 한 잔 더 따른다"}[id] ?? homeChatTopics[id].label,snapshot);
  persist();render(true);
}
