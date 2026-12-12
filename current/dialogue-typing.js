"use strict";

// Paint only the unread text transparent. Layout, Korean syllables, buttons and
// the complete sentence exposed to assistive technology stay intact.
(()=>{
  if(!globalThis.CSS?.highlights || !globalThis.Highlight || !Intl.Segmenter)return;
  const scene=document.getElementById("scene");
  const selector=[
    "#overture:not([hidden]) #opening-line",
    "#conversation:not([hidden]) .dialogue > p",
    "#conversation:not([hidden]) .award-dialogue-line > p",
    "#conversation:not([hidden]) .farewell-bubble > p",
    "#sheet:not([hidden]) .shop-talk > p",
    "#ciel-aside:not(:empty)"
  ].join(",");
  const segmenter=new Intl.Segmenter("ko",{granularity:"grapheme"});
  const highlightName="dialogue-unread";
  let line=null, textNode=null, displayedText="", signature="", started=0, frame=0;
  function reveal(){
    cancelAnimationFrame(frame);
    frame=0;
    CSS.highlights.delete(highlightName);
  }
  const mobileReading=matchMedia("(max-width:960px) and (orientation:portrait), (max-height:550px) and (orientation:landscape)");
  function sync(){
    const next=scene.querySelector(selector);
    const choices=next?.closest("#conversation")?.querySelector(".answers:not([hidden]) button");
    if(!next||motionReduced()||(mobileReading.matches && choices)){
      reveal();line=textNode=null;signature="";return;
    }
    // A settings change may re-render the same passage, including the prologue
    // which keeps its span and replaces only its text node.
    // Localisation may update the same Text node in place. Its live Range then
    // collapses, so rebuild the grapheme offsets for the newly displayed text.
    const content=next.textContent;
    if(next===line && next.firstChild===textNode && content===displayedText)return;
    const key=next.id+"|"+next.parentElement.textContent;
    const same=key===signature;
    const complete=same&&!frame;
    reveal();
    line=next;textNode=next.firstChild;displayedText=content;signature=key;
    if(complete)return;
    if(!same)started=performance.now();
    const unread=new Highlight(),letters=[];
    const walker=document.createTreeWalker(line,NodeFilter.SHOW_TEXT);
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      if(node.parentElement.closest("button,a")||!node.textContent.trim())continue;
      const range=document.createRange();
      range.selectNodeContents(node);unread.add(range);
      for(const {index,segment} of segmenter.segment(node.data)){
        const previous=letters.at(-1);
        // Closing punctuation belongs to the preceding visible grapheme.
        if(previous && previous[1]===node && /^[\p{Pe}\p{Pf}.!?…,。！？]+$/u.test(segment)){
          previous[2]=index+segment.length;
        }else{
          letters.push([range,node,index+segment.length]);
        }
      }
    }
    if(!letters.length)return;
    CSS.highlights.set(highlightName,unread);
    let shown=0;
    function tick(now){
      const count=Math.min(letters.length,1+Math.floor(Math.max(0,now-started)/24));
      // Remove the still-nonempty highlight so its last painted glyphs are invalidated.
      if(count===letters.length){reveal();return;}
      while(shown<count){
        const [range,node,end]=letters[shown++];
        range.setStart(node,end);
      }
      frame=requestAnimationFrame(tick);
    }
    tick(performance.now());
  }
  mobileReading.addEventListener("change",sync);
  const watch=new MutationObserver(sync);
  for(const id of ["conversation","overture","panel","ciel-aside"]){
    watch.observe(document.getElementById(id),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["hidden"]});
  }
  watch.observe(document.getElementById("sheet"),{attributes:true,attributeFilter:["hidden"]});
  watch.observe(document.documentElement,{attributes:true,attributeFilter:["data-game-motion"]});
  function finishOnInput(event){
    const control=event.target.closest("button");
    const choice=control?.closest(".answers[role=group]") ||
      control?.matches('[data-action^="choose:"],[data-action^="visit-choice:"],[data-action^="script-choice:"]');
    if(event.type==="click" && choice && !control.disabled){
      // Let the game commit this choice on the first click, even mid-sentence.
      // Show the resulting line in full on its first painted frame.
      const prompt=scene.querySelector(selector);
      requestAnimationFrame(()=>{
        sync();
        if(line && line!==prompt)reveal();
      });
      return;
    }
    if(!frame||!line?.isConnected||window.getSelection()?.toString())return;
    const within=event.target.closest(".dialogue, .award-dialogue, .farewell-bubble, .shop-talk, #ciel-aside");
    const advance=control?.matches(".answers button,.line-next,#opening-read,#ciel-greet,[data-farewell=next],[data-action^='fair-result-next']");
    if(!(within?.contains(line)||advance||event.key==="ArrowRight"&&inOpening()))return;
    if(control&&!advance)return;
    reveal();
    if(inOpening()&&openingAuto){
      stopOpeningAuto();
      const auto=document.getElementById("opening-auto");
      auto.textContent="자동 재생";auto.setAttribute("aria-pressed","false");
    }
    if(recruitAuto){
      stopRecruitAuto();
      const auto=scene.querySelector('[data-read="auto"]');
      if(auto){auto.textContent="자동 재생";auto.setAttribute("aria-pressed","false");}
    }
    event.preventDefault();event.stopImmediatePropagation();
    if(event.isTrusted)musicPlayer.unlock();
  }
  document.addEventListener("click",finishOnInput,true);
  document.addEventListener("keydown",event=>{
    if(event.key==="ArrowRight"&&!event.altKey&&!event.ctrlKey&&!event.metaKey)finishOnInput(event);
  },true);
  sync();
})();

// Use the browser's line breaks for every language. Each column is exactly
// one visible page, so translated text and inline markup stay intact.
function turnDialoguePage(card,direction=1){
  const text=card?.querySelector(":scope > p");
  if(!text?.clientWidth)return false;
  const page=Math.round(text.scrollLeft/text.clientWidth);
  const target=page+direction;
  if(target<0||target>=Math.round(text.scrollWidth/text.clientWidth))return false;
  text.scrollLeft=target*text.clientWidth;
  updateDialoguePage(card);
  return true;
}
function updateDialoguePage(card){
  const text=card.querySelector(":scope > p");
  if(!text?.clientWidth)return;
  card.toggleAttribute("data-paged",text.scrollWidth>text.clientWidth+1);
  text.scrollLeft=Math.round(text.scrollLeft/text.clientWidth)*text.clientWidth;
  const more=Math.round(text.scrollLeft/text.clientWidth)+1<Math.round(text.scrollWidth/text.clientWidth);
  if(!more)text.scrollLeft=text.scrollWidth;
  card.toggleAttribute("data-more",more);
  const button=card.querySelector(".page-continue");
  if(more&&!card.querySelector(":scope > .line-next")){
    const next=document.createElement("button");
    next.type="button";
    next.className="line-next page-continue";
    next.textContent="▼";
    next.setAttribute("aria-label",translatedLine("다음 대사"));
    card.append(next);
  }else if(!more){
    button?.remove();
  }
}

(()=>{
  const host=document.getElementById("conversation");
  let card=null;
  const resize=new ResizeObserver(()=>{if(card)updateDialoguePage(card);});
  function syncReadingCard(){
    const current=host.querySelector(":scope > article.dialogue:not(#impact-summary), .contest-screen > article.dialogue");
    if(current!==card){
      resize.disconnect();
      card=current;
      const text=card?.querySelector(":scope > p");
      if(!text)return;
      card.classList.add("reading-card");
      // First measurement belongs to ResizeObserver, after the new scene has
      // acquired its final grid size. A forced layout here can create a phantom page.
      resize.observe(text);
      return;
    }
    if(card)updateDialoguePage(card);
  }
  new MutationObserver(syncReadingCard).observe(host,{subtree:true,childList:true,characterData:true});
  document.fonts.ready.then(syncReadingCard);
  window.addEventListener("resize",syncReadingCard);
  function readPage(event){
    if(!card||host.hidden||!card.getClientRects().length||window.getSelection()?.toString())return;
    const button=event.target.closest("button");
    const previous=event.key==="ArrowLeft"||button?.dataset.read==="previous";
    if(event.type==="click"){
      if(button&&!button.matches(".line-next,[data-read=previous]"))return;
      if(!card.contains(event.target)&&!host.contains(button))return;
    }else if(!card.dataset.book||event.altKey||event.ctrlKey||event.metaKey||
      !["ArrowLeft","ArrowRight"].includes(event.key))return;
    if(!turnDialoguePage(card,previous?-1:1)&&!button?.matches(".page-continue"))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  document.addEventListener("click",readPage,true);
  document.addEventListener("keydown",readPage,true);
})();
