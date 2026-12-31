// Run after python build.py. No network requests or third-party packages.
import {strict as assert} from 'node:assert';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const html=read('index.html').replaceAll('\r\n','\n');
const items=JSON.parse(html.split('\n').find(s=>s.startsWith('const seed=')).slice(11,-1));
const original=JSON.parse(read('prompts.json'));
const topics=vm.runInNewContext('('+html.match(/^const topicNames=(.*);$/m)[1]+')');
const modes=vm.runInNewContext('('+html.match(/const guideDemos=({[^}]*})/)[1]+')');
const seen=new Set(),bodies=new Set();
let sections=0,choices=0;
const websiteIssues=[], suppliedReferences=[];
function checkWebsitePreview(x){
  const dates=[x.previewNote,x.en.previewNote].map(note=>note.match(/\d{4}-\d{2}-\d{2}/)?.[0]);
  const [date,translated]=dates;
  if(!date || !translated || date!==translated ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)
    websiteIssues.push(x.id+' invalid or mismatched dates: '+dates.join(' / '));
  if(!x.previewSource?.trim()) websiteIssues.push(x.id+' missing screenshot source');
  if(x.previewEvidence==='provided-project-screenshot'){
    // This date records receipt of the reference, not the time the image was taken.
    if(date!==x.addedAt || !x.previewNote.includes('截图日期未知') || !/capture date unknown/i.test(x.en.previewNote))
      websiteIssues.push(x.id+' must distinguish receipt date from unknown capture date');
    suppliedReferences.push(x.id);
  }else if(!/^https?:\/\//i.test(x.previewSource) || /\.(png|jpe?g|webp|gif)([?#]|$)/i.test(x.previewSource))
    websiteIssues.push(x.id+' expected a page URL for the screenshot');
}
assert.equal(original.length,items.length);
for(const [n,x] of items.entries()){
  const kind=x.kind, label=x.id;
  assert(!seen.has(label),label);seen.add(label);
  assert.equal(original[n].id,label);
  assert.equal(original[n].prompt,x.prompt);
  if(x.lab){
    assert(x.repository?.startsWith('https://github.com/'),label);
    assert(Number.isInteger(x.labOrder)&&items.filter(i=>i.labOrder===x.labOrder).length===1,label);
    for(const entry of [x.lab,x.en.lab]){
      for(const field of ['name','goal','when','example','story','needs','task','project','verify'])
        assert(entry[field]?.trim(),label+' lab '+field);
      assert(entry.steps.length===3&&entry.steps.every(step=>step.trim()),label);
      assert.notEqual(entry.task,entry.project,label);
    }
  }
  if(kind==='prompt'){
    if(x.refinement){
      assert(x.en.refinement?.trim() && x.refinement.trim(),label+' bilingual refinement');
      assert(x.cardPreview?.src && existsSync(new URL(x.cardPreview.src,import.meta.url)),label+' cover');
      if(x.guide)for(const row of [x,x.en])for(const part of row.guide)
        assert(part.text.includes(row.refinement),label+' refinement missing from guide');
    }
    assert(!bodies.has(x.prompt.trim()),label);bodies.add(x.prompt.trim());
  }else{
    assert.match(x.source,/^https?:\/\//,label);
    for(const url of [x.repository,x.documentation,x.officialUrl].filter(Boolean))
      assert(['http:','https:'].includes(new URL(url).protocol),label);
  }
  const categories=kind==='skill'?x.skillTopics:x.topics;
  const valid=topics[{prompt:'提示词',skill:'Skills',website:'实用网站'}[kind]];
  assert(categories?.length&&categories.every(c=>valid.includes(c)),label);
  for(const row of [x,x.en]){
    for(const field of ['title','description','tags','previewNote',row===x.en&&kind!=='prompt'?'notes':'prompt'])
      assert.equal(typeof row[field]==='string'&&!!row[field].trim(),true,label+' '+field);
  }
  assert(x.previewEvidence&&x.preview?.alt,label);
  if(x.preview.type==='animation')assert(x.cardPreview?.type==='image',label);
  for(const media of [x.preview,x.cardPreview].filter(Boolean)){
    assert(media.src.startsWith('assets/'+label+'/')&&!media.src.includes('..'),label);
    assert(existsSync(new URL(media.src,import.meta.url)),media.src);
  }
  if(kind==='website'){
    assert(x.previewEvidence.includes('screenshot'),label);
    checkWebsitePreview(x);
  }
  if(!x.guide)continue;
  sections++;
  const mode=label.match(/^prompt-motion-prompt-(ui|lp|artstyle|camera|motion)-24$/)?.[1]||modes[label];
  assert(mode,label+' needs a guide player');
  if(!['glass','type'].includes(mode)){
    const file=({color:'tools',stack:'tools',expand:'tools',lp:'lp2'})[mode]||mode;
    const page=read('assets/guide-preview/'+file+'.html');
    assert(!page.includes('/* PLAYER_CODE */'),label);
  }
  assert.equal(x.guide.length,x.en.guide.length,label);
  for(const [idx,part] of x.guide.entries()){
    const en=x.en.guide[idx];
    assert.equal(part.choices?.length,en.choices?.length,label);
    for(const option of [part,en]){
      assert(option.title&&option.label,label);
      for(const entry of option.choices||[option])assert(entry.text?.trim(),label);
    }
    choices+=part.choices?.length||1;
  }
}
if(suppliedReferences.length) console.warn('Supplied references with unknown capture date: '+suppliedReferences.join(', '));
assert.equal(websiteIssues.length,0,websiteIssues.join('\n'));
console.log(items.length+' entries, '+sections+' collections, '+choices+' choices checked.');
