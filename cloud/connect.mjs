import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const config=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url)));
const endpoint=process.argv[2]==='off'?'':process.argv[2];
if (endpoint!=='') {
  assert.match(endpoint,/^https:\/\/shiju-workflow\.[a-z0-9-]+\.workers\.dev$/);
  const response=await fetch(endpoint+'/recommend',{
    method:'POST',headers:{Origin:config.vars.ORIGIN,'Content-Type':'application/json'},
    body:JSON.stringify({query:'我想做画画教学，需要准备课堂讲义和用自由画笔分步示范',lang:'zh'}),
    signal:AbortSignal.timeout(24000),redirect:'error'
  });
  assert.equal(response.status,200,'Cloud inference check failed. Endpoint unchanged.');
  const responseBody=await response.json();
  const {steps}=[responseBody,...responseBody.alternatives||[]].find(route=>
    route.steps.some(x=>x.stage===0&&x.id==='website-openmaic')&&
    route.steps.some(x=>x.stage===1&&['website-drawnix','website-excalidraw'].includes(x.id)))||{};
  assert.ok(steps,'No validated teaching route. Endpoint unchanged.');
  console.log('Verified',steps.map(x=>x.id));
}
const template=new URL('../index.template.html',import.meta.url);
const hash=createHash('sha256').update(endpoint).digest('hex').slice(0,10);
writeFileSync(new URL('../assets/workflow-cloud.js',import.meta.url),
  '// Public endpoint only. Empty keeps the original, fully local workflow.\nwindow.SHIJU_WORKER = '+JSON.stringify(endpoint)+';\n');
writeFileSync(template,readFileSync(template,'utf8').replace(/workflow-cloud\.js\?v=\w+/,'workflow-cloud.js?v='+hash));
console.log('Rebuild with build.py and publish the site.');
