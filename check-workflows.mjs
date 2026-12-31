import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const items = JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url)));
const data = JSON.parse(readFileSync(new URL('./assets/workflow-index.json', import.meta.url)));
const source = readFileSync(new URL('./assets/workflow-composer.js', import.meta.url), 'utf8');
function setup(pool=items, workflowData=data) {
  const boxes = {'#wfRecipes': {innerHTML:''}, '#wfDiagnosis': {innerHTML:''}};
  const host = {querySelector: s=>boxes[s] || null, querySelectorAll:()=>[], addEventListener(){}};
  let copied='';
  const context = {navigator:{clipboard:{writeText:async text=>{copied=text}}},window:{matchMedia:()=>({matches:true})},document:{addEventListener(){}},clearTimeout};
  // Inspect the actual private engine without adding test-only public API to production.
  vm.runInNewContext(source.replace('      init(options) {', '      synthesizeWorkflows, runCompose, swapStep, hasTerm, copyRecipeMarkdown, inspect:()=>currentRecipes,\n      init(options) {'), context);
  const api = context.window.ShijuWorkflow;
  api.init({stageEl:host,workflowData,getItems:()=>pool,getLang:()=> 'zh',tr:x=>x,tx:(i,k)=>i[k],coverOf:()=>'',resourceLinks:()=>[],toast:()=>{},searchScore:()=>{throw Error('Full prompt search must not admit workflow recommendations');}});
  return {api,boxes,getCopied:()=>copied};
}
const {api,boxes,getCopied}=setup();
const learners = new Set(['website-typewords','website-ethanenglish','skill-kouyu']);
for (const q of ['学习英语','learn English','英语听力','练习口语','背单词','英语']) {
  const {intent,recipes}=api.synthesizeWorkflows(q);
  assert.equal(intent.primary?.id,'language',q);
  assert.ok(recipes.length,q);
  for(const r of recipes) for(const s of r.steps) {
    assert.ok(learners.has(s.item.id),`${q}: unrelated ${s.item.id}`);
    assert.equal(s.stageIdx,1,'Learning tools are alternative engines, not fabricated stages');
  }
}
for(const q of ['', '学习', '火星移民签证办理', 'zxqv987nomatch', '学习 Python']) assert.equal(api.synthesizeWorkflows(q).recipes.length,0,q);
// Check eligibility of both recommendations and replacements, including after
// a genuine course is added alongside an implementation using that language.
function candidates(engine, query) {
  const result = engine.synthesizeWorkflows(query);
  return new Set(result.recipes.flatMap(r => r.steps.flatMap(s =>
    [s.item.id, ...s.alternatives.map(a => a.item.id)])));
}
for (const q of ['我想系统学习 Python','如何自学Python','Python 入门','Python 教程','Python 学习',
  'learn Python','how to learn Python?','learning Python','Python tutorial','study Python']) {
  assert.equal(candidates(api,q).size,0,q);
}
for (const [q, bad] of [['学习 GitHub','website-typewords'],['学习 GitHub','website-chinatextbook'],
  ['学习 JavaScript','website-stringtune'],['学习视频剪辑','website-deeptutor'],
  ['学习 CSS','skill-modern-web-guidance'],['学习编程','skill-notebooklm-py'],['学习 Blender','skill-threejs-skills']]) {
  assert.ok(!candidates(api,q).has(bad),q);
}
for (const [q, expected] of [['学习 Three.js','website-threejs-journey'],['learn WebGL','website-threejs-journey'],
  ['学习英语听力','website-ethanenglish'],['我想学英语口语','skill-kouyu'],['ComfyUI 教程','comfyui-minimax-h3-guide'],
  ['Python API','skill-notebooklm-py'],['机器学习','skill-aris-research']]) {
  assert.ok(candidates(api,q).has(expected),q);
}
// A shared word like 教学 is not evidence of subject expertise.
const artTools = new Set(['website-openmaic','website-drawnix','website-excalidraw']);
for (const q of ['我想做画画教学','我想教小朋友画画','给孩子做绘画教学','儿童美术课',
  '我想制作手绘教程','教孩子画画，不要录屏','I want to teach drawing','prepare a drawing lesson']) {
  assert.deepEqual(candidates(api,q),artTools,q);
}
for (const q of ['教学','我想做钢琴教学','陶艺教学','制作木雕课程','学习画画','教我画画',
  'AI 绘画教学','美术史教学','I want to teach pottery']) {
  assert.equal(candidates(api,q).size,0,q);
}
assert.deepEqual(candidates(api,'我想做画画教学视频'),new Set([...artTools,'website-dogsc']));
assert.deepEqual(candidates(api,'Windows 画画教学视频'),artTools);
assert.deepEqual(candidates(api,'我想做画画教学PPT'),new Set([...artTools,'skill-ppt-master']));
assert.deepEqual(candidates(api,'画画教学，不用Drawnix'),new Set(['website-openmaic','website-excalidraw']));
assert.deepEqual(candidates(api,'画画教学，不要AI'),new Set(['website-drawnix','website-excalidraw']));
assert.equal(candidates(api,'画画教学，不要白板').size,0);
assert.equal(candidates(api,'我要学素描').size,0);
assert.equal(api.synthesizeWorkflows('我要做儿童绘画教学App').intent.primary.id,'frontend');
assert.equal(api.synthesizeWorkflows('做画画教学网站').intent.primary.id,'frontend');
const noBoard=setup(items.filter(i=>!['website-drawnix','website-excalidraw'].includes(i.id))).api;
assert.equal(candidates(noBoard,'我想做画画教学视频').size,0);
api.runCompose('我想做画画教学');
assert.equal(api.inspect().length,1);
assert.match(boxes['#wfDiagnosis'].innerHTML,/绘画教学/);
assert.deepEqual(Array.from(api.inspect()[0].steps,s=>s.item.id),['website-openmaic','website-drawnix']);
api.swapStep(0,1,0);
assert.equal(api.inspect()[0].steps[1].item.id,'website-excalidraw');
assert.deepEqual(Array.from(api.inspect()[0].steps[1].alternatives,s=>s.item.id),['website-drawnix']);
await api.copyRecipeMarkdown(0,null);
assert.match(getCopied(),/绘画分步示范/);
assert.match(getCopied(),/协作白板/);
assert.doesNotMatch(getCopied(),/LearnHarness|Academic Workflow/);
api.runCompose('钢琴教学');
assert.match(boxes['#wfRecipes'].innerHTML,/没有匹配该学科/);
const samples = [
  {id:'course',title:'Python 入门课程'},
  {id:'library',title:'Python SDK',tags:'资料学习',description:'A Python API for study materials'},
  {id:'lesson',title:'Byte School',description:'Learn Python from scratch'},
  {id:'other',title:'Git tutorial',description:'Built using Python'},
  {id:'js',title:'JavaScript course'},
  {id:'shortcut',title:'Automation',description:'无需学习 Python。No need to learn Python.'},
  {id:'bot',title:'机器人助手'}
];
const school = setup(samples,{domains:[],presets:[],stages:data.stages,
  items:samples.map(i=>({id:i.id,k:'w',st:1,d:{}}))}).api;
for (const q of ['学习 Python','learn python','Python tutorial']) {
  assert.deepEqual(candidates(school,q),new Set(['course','lesson']),q);
}
for (const q of ['learn Java','机器学习']) assert.equal(candidates(school,q).size,0,q);
api.runCompose('火星移民签证办理',false);
assert.match(boxes['#wfRecipes'].innerHTML,/暂未找到相关工具/);
api.runCompose('学习英语',false);
assert.match(boxes['#wfRecipes'].innerHTML,/未找到合适条目的阶段/);
assert.match(boxes['#wfRecipes'].innerHTML,/匹配依据/);
assert.doesNotMatch(boxes['#wfRecipes'].innerHTML,/全阶段兼容/);
await api.copyRecipeMarkdown(0,null);
assert.match(getCopied(),/匹配依据: 英语/);
assert.match(getCopied(),/未匹配阶段/);
assert.match(getCopied(),/未验证实际运行兼容性/);
for(const q of ['开发英语学习网站','build an English learning website']) {
  const r=api.synthesizeWorkflows(q);assert.equal(r.intent.primary.id,'frontend');
  assert.ok(r.recipes.length);for(const rec of r.recipes) for(const s of rec.steps) assert.ok(!learners.has(s.item.id));
}
for(const p of data.presets) for(const q of [p.queryZh,p.queryEn]) {
  const result=api.synthesizeWorkflows(q);assert.ok(result.recipes.length,p.id+q);
  const signatures=new Set();
  for(const r of result.recipes) {
    const ids=r.steps.map(s=>s.item.id), groups=r.steps.map(s=>s.meta.cg).filter(Boolean);
    assert.equal(new Set(ids).size,ids.length);
    assert.equal(new Set(groups).size,groups.length);
    const sig=[...ids].sort().join('|');assert.ok(!signatures.has(sig));signatures.add(sig);
    for(const s of r.steps) {
      assert.equal(s.stageIdx,s.meta.st,'No cross-stage fallback');assert.ok(s.reasons.length);
      for(const alt of s.alternatives) {
        assert.equal(alt.meta.st,s.stageIdx);
        assert.ok(!r.steps.some(o=>o!==s&&(o.item.id===alt.item.id || (alt.meta.cg&&o.meta.cg===alt.meta.cg))));
      }
    }
  }
  // Swap choices must stay safe even after earlier swaps have changed the other slots.
  api.runCompose(q,false);
  for(let ri=0;ri<api.inspect().length;ri++) for(let si=0;si<api.inspect()[ri].steps.length;si++) {
    const st=api.inspect()[ri].steps[si];if(!st.alternatives.length)continue;
    api.swapStep(ri,si,0);
    const r=api.inspect()[ri], ids=r.steps.map(s=>s.item.id),groups=r.steps.map(s=>s.meta.cg).filter(Boolean);
    assert.equal(new Set(ids).size,ids.length);assert.equal(new Set(groups).size,groups.length);
    assert.ok(r.conflictFree);
  }
}
const fake=[{id:'poster',title:'spring art',description:'A landscape',tags:''},{id:'pr',title:'PR review',description:'Review pull requests',tags:''}];
const {api:boundaries}=setup(fake,{domains:[{id:'coding',zh:'编程',en:'Coding',kws:['pr']}],presets:[],stages:data.stages,items:fake.map(i=>({id:i.id,k:'w',st:1,d:{coding:10}}))});
assert.equal(boundaries.hasTerm('c++ compiler','c++'),true);
assert.equal(boundaries.hasTerm('threeXjs','three.js'),false);
assert.deepEqual(Array.from(boundaries.synthesizeWorkflows('pr').recipes.flatMap(r=>r.steps.map(s=>s.item.id))),['pr'],'PR must not match spring');
console.log('Workflow checks passed: subject-specific learning, English relevance, unknown/learning gaps, task intent, ASCII boundaries, all bilingual presets, stage integrity, safe alternatives and repeated swaps.');

api.runCompose('我想做游戏');
assert.equal(api.inspect().length,5);
for(const route of api.inspect()){
  assert.ok(route.steps.length>=2&&route.check&&route.note);
  assert.ok(route.steps.every(s=>s.output&&s.task&&s.reasons[0]));
  const groups=route.steps.map(s=>s.meta.cg).filter(Boolean);
  assert.equal(new Set(groups).size,groups.length);
}
assert.match(boxes['#wfRecipes'].innerHTML,/gstack 与 pstack/);
assert.match(boxes['#wfRecipes'].innerHTML,/工具清单与冲突检查/);
await api.copyRecipeMarkdown(0,null);
assert.match(getCopied(),/接收 · 一页玩法规格/);
assert.match(getCopied(),/连续重开/);
api.runCompose('做游戏只要动作捕捉');
assert.equal(api.inspect().length,1);
assert.match(boxes['#wfRecipes'].innerHTML,/缺少视频转骨骼/);
api.runCompose('我想做游戏不要3D');
assert.doesNotMatch(boxes['#wfRecipes'].innerHTML,/动作捕捉|3D 建模/);
api.runCompose('我想做游戏宣传片');
assert.ok(!api.inspect().some(r=>r.curated));
api.runCompose('访谈剪辑');
assert.equal(api.inspect().length,2);
assert.match(boxes['#wfRecipes'].innerHTML,/二选一/);
