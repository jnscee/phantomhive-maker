const assert=require("node:assert/strict");
const path=require("node:path");

async function runEditorScenario(browser,base,scenario){
  // A fresh regular Firefox profile exercises service workers just as a normal game editor tab does.
  const viewport={width:1050,height:800};
  const context=browser.browserType().name()==="firefox"
    ?await browser.browserType().launchPersistentContext("",{viewport})
    :await browser.newContext({viewport});
  const page=await context.newPage();
  await page.emulateMedia({reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(12000);
  const button=name=>page.getByRole("button",{name,exact:true});
  const label=name=>page.getByLabel(name,{exact:true});
  const saved=()=>page.getByText("이 브라우저에 저장했습니다.",{exact:true}).waitFor();
  try{
    await page.goto(new URL("editor/",base).href);
    await scenario({page,button,label,saved,search:page.getByRole("searchbox"),game:page.frameLocator("#game-dialog iframe"),viewport});
    assert.deepEqual(errors,[]);
    console.log("PASS editor",scenario.name,browser.browserType().name());
  }catch(error){
    console.error("Editor feedback:",await page.locator("#status").textContent(),"Page errors:",errors);
    throw error;
  }finally{await context.close();}
}

async function storyEditing({page,button,label,saved,search,game,viewport}){
  // Moving a dialogue must carry its direction, even across several cards and in a narrow layout.
  await button("2번 대사 앞에 삽입").click();
  await label("2번 대사").fill("순서를 확인합니다.");
  await page.getByText("2번 대사 연출",{exact:true}).click();
  await label("왼쪽 스탠딩").selectOption("seb");
  await label("배경 음악").selectOption("romantic");
  await label("2번 대사").press("Alt+ArrowDown");
  assert.equal(await label("3번 대사").inputValue(),"순서를 확인합니다.");
  await page.setViewportSize({width:390,height:844});
  await button("3번 대사 위치 선택").click();
  await label("옮길 위치").selectOption({index:0});
  await button("이 위치로 이동").click();
  assert.equal(await label("1번 대사").inputValue(),"순서를 확인합니다.");
  await button("변경 비교 · 검사").click();
  await page.getByText("current/prologue.js",{exact:true}).waitFor();
  const diff=await page.locator(".diff-add").allTextContents();
  assert(diff.some(line=>line.includes("순서를 확인합니다.")&&line.includes('"left":"seb"')&&line.includes('"bgm":"romantic"')));
  await button("닫기").click();
  await button("수정 취소").click();
  await page.setViewportSize(viewport);
  await button("스토리").click();
  await button("＋ 콘텐츠 추가").click();
  await page.locator("#add-kind").selectOption("expression");
  await label("표정을 사용할 인물").selectOption("soma");
  await label("표정 이름").fill("검증 표정");
  await page.locator("#add-file").setInputFiles(path.resolve(__dirname,"../../current/assets/portraits/soma.webp"));
  await button("추가하고 저장").click();
  await page.getByRole("heading",{name:"소마 · 검증 표정"}).waitFor();
  await button("이벤트").click();
  await button("＋ 이벤트").click();
  await page.locator("#new-title").fill("편지의 도착");
  await page.locator("#new-result").fill("봉투를 보관했다.");
  await label("1번 대사").fill("편지가 도착했다.");
  await button("브라우저에 저장").click();
  await saved();
  await button("장면 흐름도").click();
  await button("＋ 선택지 추가").click();
  await label("버튼 문구").fill("봉인을 살핀다");
  await label("선택 후 대사").fill("봉인이 열렸다.");
  await label("변화하는 수치").selectOption("통찰");
  await label("증감량").fill("3");
  await label("선택 조건").selectOption("통찰");
  await label("필요 수치 이상").fill("500");
  await button("새 장면을 만들어 연결").click();
  await page.locator("#new-title").fill("봉투 속 쪽지");
  await page.locator("#new-result").fill("기록했다.");
  await label("1번 대사").fill("접힌 쪽지가 보인다.");
  await page.getByText("1번 대사 연출",{exact:true}).click();
  await label("왼쪽 스탠딩").selectOption("soma");
  await label("왼쪽 표정").selectOption({label:"검증 표정"});
  await button("브라우저에 저장").click();
  await page.getByRole("heading",{name:"봉투 속 쪽지",exact:true}).waitFor();
  await page.reload();
  await search.fill("편지의 도착");
  await page.locator("#list button").filter({hasText:"편지의 도착"}).click();
  await button("장면 흐름도").click();
  const map=page.locator(".connection-map");
  await map.getByRole("button",{name:"봉투 속 쪽지",exact:true}).waitFor();
  await map.locator("svg path").first().waitFor({state:"attached"});
  assert.equal(await map.locator("svg path").count(),1);
  await button("게임에서 미리보기 ↗").click();
  const locked=game.getByRole("button",{name:/봉인을 살핀다.*500/});
  await locked.waitFor();
  assert.equal(await locked.isEnabled(),false);
  await button("닫기").click();
  await map.getByRole("button",{name:"봉인을 살핀다 · 봉투 속 쪽지 연결 편집"}).click();
  await label("필요 수치 이상").fill("0");
  await button("게임에서 미리보기 ↗").click();
  await game.getByRole("button",{name:"봉인을 살핀다",exact:true}).click();
  const impact=game.locator("#impact-summary");
  await game.getByText("봉인이 열렸다.",{exact:true}).waitFor();
  await game.getByRole("button",{name:"다음 장면",exact:true}).click();
  await impact.getByRole("button",{name:"확인"}).click();
  await game.getByText("접힌 쪽지가 보인다.",{exact:true}).waitFor();
  const image=game.locator("#conversation .cast-left img");
  assert.match(await image.getAttribute("src"),/assets\/expressions\/extra-/);
  await image.evaluate(element=>element.decode());
  await game.getByRole("button",{name:"기록을 덮는다",exact:true}).click();
  await game.getByText("기록했다.",{exact:true}).waitFor();
  await button("닫기").click();
  await button("장면 흐름도").click();
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
}

async function musicAssignment({page,button,label,saved,search,game}){
  await button("BGM 배정").click();
  const target=label("BGM 배정 대상");
  const entries=page.locator("#list button");
  await search.fill("바이올린");
  await entries.filter({hasText:"바이올린"}).click();
  await label("일정 BGM").selectOption("romantic");
  assert.match(await page.getByLabel("배정할 BGM 미리 듣기").getAttribute("src"),/romantic\.mp3/);
  await target.selectOption("event");
  await search.fill("봉인된 장부");
  await entries.filter({hasText:"봉인된 장부"}).click();
  await label("이벤트 BGM").selectOption("harvest");
  await button("게임에서 미리보기 ↗").click();
  const checkPreviewTrack=async expected=>{
    await game.locator('script[src="editor-preview.js"]').waitFor({state:"attached"});
    const frame=await (await page.locator("#game-dialog iframe").elementHandle()).contentFrame();
    await frame.waitForLoadState("load");
    await frame.waitForFunction(track=>typeof musicPlayer!=="undefined"&&musicPlayer.backgroundTrack===track,expected);
    // The game iframe can reclaim focus as its scene starts playing.
    await page.locator("#game-dialog form button").evaluate(button=>button.click());
    await page.locator("#game-dialog").waitFor({state:"hidden"});
  };
  await checkPreviewTrack("harvest");
  await button("브라우저에 저장").click();
  await saved();
  await page.reload();
  await button("BGM 배정").click();
  await target.selectOption("activity");
  await search.fill("바이올린");
  await entries.filter({hasText:"바이올린"}).click();
  assert.equal(await label("일정 BGM").inputValue(),"romantic");
  await button("게임에서 미리보기 ↗").click();
  await checkPreviewTrack("romantic");
  await label("일정 BGM").selectOption("");
  await button("게임에서 미리보기 ↗").click();
  await checkPreviewTrack("violin");
  await button("수정 취소").click();
}

async function endingDirection({page,button,label,game}){
  const stage=page.locator(".line-stage");
  const entries=page.locator("#list button");
  const pathOf=()=>stage.locator(".stage-bg").getAttribute("data-path");
  async function selectGroup(title){
    await entries.filter({hasText:title}).click();
    await page.locator('#entry-nav [data-pane="dialogue"]').click();
  }
  await selectGroup("문장 없는 마차 · 사업가");
  assert.equal(await pathOf(),"assets/room-library.webp");
  const lines=page.locator(".dialogue-card > textarea");
  const last=await lines.count();
  await lines.last().focus();
  assert.equal(await pathOf(),"assets/endings/london-merchant.webp");
  const text=await lines.last().inputValue();
  await page.getByText(new RegExp("^"+last+"번 대사 연출")).click();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await stage.locator(".stage-frame").evaluate(frame=>{
    const animate=frame.animate.bind(frame);
    frame.animate=(frames,options)=>{
      frame.dataset.testEffect=JSON.stringify(frames);
      return animate(frames,options);
    };
  });
  await label("화면 전환").selectOption("shake");
  assert.match(await stage.locator(".stage-frame").getAttribute("data-test-effect"),/translateX\(-5px\)/);
  await label("배경 음악").selectOption("romantic");
  await button("이 컷부터 게임에서 재생").click();
  await game.locator(".ending-cg").waitFor();
  assert.equal(await game.locator(".ending-cg").getAttribute("src"),await pathOf());
  await game.getByText(text,{exact:false}).last().waitFor();
  const frame=await (await page.locator("#game-dialog iframe").elementHandle()).contentFrame();
  await frame.waitForFunction(()=>musicPlayer.backgroundTrack==="romantic");
  await button("닫기").click();
  await label("CG 교체").selectOption("black");
  assert.equal(await pathOf(),"assets/endings/black.webp");
  await selectGroup("문장 없는 마차 · 정보상");
  assert.equal(await pathOf(),"assets/room-street.webp");
  await lines.last().focus();
  assert.equal(await pathOf(),"assets/endings/london-broker.webp");
  await selectGroup("엔딩 · 문장 없는 마차");
  await lines.last().focus();
  assert.equal(await pathOf(),"assets/endings/vowNoTitle.webp");
  await selectGroup("마지막 명령 · 무관의 주인");
  await lines.last().focus();
  assert.equal(await pathOf(),"assets/endings/black.webp");
}

module.exports=async function checkStoryFlow(browser,base){
  await runEditorScenario(browser,base,endingDirection);
  await runEditorScenario(browser,base,storyEditing);
  await runEditorScenario(browser,base,musicAssignment);
};
