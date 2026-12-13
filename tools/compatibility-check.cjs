"use strict";
const assert=require("node:assert/strict");

// Use a fresh origin store in each browser. Never visit the public site.
module.exports=async function checkCompatibility(browser,base){
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route("https://**/*",route=>route.abort());
  const ready=async()=>{
    await page.locator(".book-cover").waitFor();
    assert.ok(await page.locator("#launch-help").isHidden());
  };
  const reload=async()=>{await page.reload();await ready();};
  try{
    await page.goto(base);
    await ready();
    const good=await page.evaluate(()=>({...initial(),phase:"plan",fund:612}));
    const seed=async(book,backup)=>{
      await page.evaluate(({book,backup})=>{
        localStorage.clear();
        localStorage.setItem(storageKey,typeof book==="string"?book:JSON.stringify(book));
        if(backup)localStorage.setItem(backupKey,JSON.stringify(backup));
      },{book,backup});
      await reload();
    };
    await seed({auto:good,1:{...good,events:{}},2:{...good,fund:830},growthGallery:{ill:[null]}});
    assert.deepEqual(await page.evaluate(()=>[saves.auto.fund,!!saves[1],saves[2].fund]),[612,false,830]);
    await page.locator('[data-action="cover:continue"]').click();
    await page.locator('[data-action="load:2"]').click();
    await page.locator('#picker [data-action="confirm"]').click();
    assert.deepEqual(await page.evaluate(()=>[state.fund,!!localStorage.getItem(damagedKey)]),[830,true]);

    for(const broken of [{...good,events:null},{...good,log:null},{...good,stats:{}},{...good,phase:"scene"}]){
      await seed({auto:broken,1:{...good,fund:880}},{auto:good,1:{...good,fund:424}});
      assert.deepEqual(await page.evaluate(()=>[state.fund,saves[1].fund]),[612,880]);
    }
    await seed({auto:good});
    await page.evaluate(()=>{state.fund=723;persist();});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(backupKey)).auto.fund),612);
    await page.evaluate(()=>localStorage.setItem(storageKey,"{"));
    await reload();
    assert.equal(await page.evaluate(()=>state.fund),612);
    await page.evaluate(()=>persist());
    assert.equal(await page.evaluate(()=>localStorage.getItem(damagedKey)),"{");

    await seed([null,good]);
    await page.evaluate(()=>{state=initial();state.phase="plan";state.fund=724;persist();});
    await reload();
    assert.deepEqual(await page.evaluate(()=>[saves.auto.fund,saves[1].fund]),[724,612]);

    await seed({});
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===storageKey)throw new DOMException("Full","QuotaExceededError");
        return set.call(this,k,v);
      };
    });
    await page.locator(".book-cover [data-action=reset]").click();
    await page.locator("#opening-skip").click();
    await page.locator('[data-action="contract-slot:1"]').click();
    assert.ok(await page.locator("#save-notice").isVisible());
    assert.deepEqual(await page.evaluate(()=>[storageOk,!!saves[1],localStorage.getItem(storageKey)]),[false,true,"{}"]);
    await reload(); // Discard the quota simulation before seeding the next case.

    await seed({auto:good});
    await page.locator("#game-language").selectOption("en");
    await page.locator('[data-action="cover:settings"]').click();
    await page.locator('[data-action="text-size:130"]').click();
    await page.locator('[data-action="economy:on"]').click();
    await reload();
    assert.deepEqual(await page.evaluate(()=>[textSize,economyGraphics,document.documentElement.hasAttribute("data-economy")]),["130",true,true]);
    await page.locator('[data-action="cover:continue"]').click();
    await page.locator("#nav").waitFor();
    assert.equal(await page.evaluate(()=>getComputedStyle($("nav")).backdropFilter),"none");
    for(const [width,height] of [[640,360],[844,390],[800,600],[1080,1920],[3840,2160],[390,844],[1280,800]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&
        document.documentElement.scrollHeight<=h+1,[width,height]);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      const result=await page.evaluate(()=>{
        const bad=[];
        for(const el of document.querySelectorAll("#nav button,#system-save,#system-book")){
          const r=el.getBoundingClientRect();
          if(!r.width||r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||
             el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2||
             !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))bad.push(el.dataset.action);
        }
        return {bad,width:$("scene").clientWidth,height:$("scene").clientHeight};
      });
      assert.deepEqual(result.bad,[],width+"×"+height+" "+JSON.stringify(result));
      if(width===1080)assert.ok(result.height>1400);
      if(width===3840)assert.ok(result.width>2900);
    }

    await page.setViewportSize({width:800,height:600});
    await page.evaluate(()=>{tab="plan";render();});
    await page.locator("#calendar .lesson b").first().waitFor();
    const overflow=await page.evaluate(async()=>{
      await document.fonts.ready;
      const labels=[];
      for(let i=0;i<categories.length;i++){
        lessonPage=i;render();
        for(const label of document.querySelectorAll("#calendar .lesson b")){
          if(label.scrollWidth>label.clientWidth+2)labels.push(label.innerText);
        }
      }
      return labels;
    });
    assert.deepEqual(overflow,[]);
    await page.evaluate(()=>{
      state=initial();state.phase="plan";tab="plan";state.visit="none";
      state.plan=["rest","rest","study"];execute();
    });
    await page.waitForFunction(()=>playbackElapsed>0);
    const paused=await page.evaluate(()=>{
      window.dispatchEvent(new Event("pagehide"));
      document.dispatchEvent(new Event("freeze"));
      document.dispatchEvent(new Event("resume"));
      return [playbackElapsed,playbackTimer,playbackPaused];
    });
    assert.deepEqual(paused.slice(1),[0,true]);
    await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
    await page.waitForFunction(t=>!playbackPaused&&playbackTimer&&playbackElapsed>t,paused[0]);
    assert.deepEqual(errors,[]);
    console.log("PASS saves, backups, quota, localized controls, resize, display preferences and playback resume",browser.browserType().name());
  }finally{await page.close();}
};
