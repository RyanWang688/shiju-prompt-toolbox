// Fixed local exercises. No prompt is executed and no project files are accessed.
const examples=[
 ['做一个导出功能','Add export','目标：导出当前筛选结果。待确认：格式、列顺序、最大行数。','Goal: export filtered rows. Confirm format, column order and row limit.'],
 ['我想改善搜索','Improve search','先问一个问题：用户现在是找不到结果，还是等得太久？','First question: are results irrelevant or too slow?'],
 ['滚动时标题停在顶部','Keep a heading visible on scroll','吸顶定位 · position: sticky; top: 0','Sticky positioning · position: sticky; top: 0'],
 ['两份报表金额不同','Two reports disagree','金额冲突时以哪份为准？上一次你是怎么核实的？','Which amount wins? How did you check the last mismatch?'],
 ['下载 → 修改 → 再上传','Download → edit → upload','试试原位编辑，保留版本历史。比较操作步骤和撤销成本。','Try inline editing with version history. Compare steps and rollback cost.'],
 ['[5, 12, 83] ms','[5, 12, 83] ms','示例追踪：查询占 83%。先验证索引命中率，暂不改代码。','Example trace: queries account for 83%. Check index usage before editing.'],
 ['Array.includes / Set.has','Array.includes / Set.has','',''],
 ['if (ok) return true; else return false;','if (ok) return true; else return false;','return Boolean(ok);','return Boolean(ok);'],
 ['return price; log(price);','return price; log(price);','return price;  // 后面的语句不可达','return price;  // following statement unreachable'],
 ['数量必须为正整数','Positive quantities only','Number.isInteger(qty) && qty > 0','Number.isInteger(qty) && qty > 0'],
 ['改进列表','Improve the list','验收目标：保留筛选条件，刷新后仍在原页。','Acceptance: preserve filters and page after refresh.'],
 ['[3,1,2] → sort','[3,1,2] → sort','',''],
 ['每次重新加载都有重复项','Duplicates on reload','原因：重试时无条件追加。按 ID 更新已有记录。','Retries append existing items. Upsert by ID.'],
 ['qty = -1','qty = -1','✓ 校验拒绝负数 · 将此输入加入回归用例','✓ Negative input rejected · keep as a regression case'],
 ['接入导入器','Build an importer','① 解析表头 → ② 校验行 → ③ 对比写入数','① Parse headers → ② Validate rows → ③ Verify write count'],
 ['A → A → B','A → A → B','',''],
 ['42 / 60','42 / 60','',''],
 ['目标：更新测试数据','Refresh test data','边界：只写测试库，不向生产环境发送请求。','Boundary: test database only. No production requests.'],
 ['4 套重复配置','4 overlapping configurations','保留一份配置和一个可执行检查。','Keep one config and one executable check.'],
 ['目标：修复排序','Fix sorting','目标 + 验收条件 → 选取测试流程 → 对比结果','Goal + criteria → test workflow → compare results'],
 ['不知道先做什么','Where to begin?','先确认是排查故障、评审方案还是实施改动。','Choose diagnosis, design review or implementation.'],
 ['新工作区','New workspace','检查可用模型 → 设置预算 → 确认路由','Check models → set budget → review routing'],
 ['好的，下面我来详细解释修改……','Sure, let me explain the changes…','+ return total;','+ return total;'],
 ['// 加一\nn++;','// Add one\nn++;','n++;','n++;'],
 ['为了能够更好地实现快速保存的目的','In order to be able to save faster','快速保存','Save faster'],
 ['系统可能出现一个相关的错误','A related error may occur','文件为空时，导入器返回 EmptyFile。','The importer returns EmptyFile for empty files.'],
 ['UI → SQL','UI → SQL','UI → Service → Repository → SQL','UI → Service → Repository → SQL'],
 ['测试：空列表总计应为 0','Test: empty list totals 0','先让用例失败 → 实现初始值 0 → 重构','Fail first → initialize to 0 → refactor'],
 ['偶发白屏','Intermittent blank screen','缩小复现范围 → 记录错误 → 隔离加载失败','Reduce case → log errors → isolate failed load'],
 ['列表渲染方案','Rendering options','分页：便于定位。虚拟列表：适合连续滚动。','Pagination: navigation. Virtualization: continuous scroll.'],
 ['发布前检查','Release check','并行：键盘检查 ∥ 视觉回归 → 合并报告','Keyboard checks ∥ visual regression → merge reports'],
 ['缓存用户数据','Cache user data','切换账号会读到前一个用户的数据吗？离线时怎么办？','Could account switching expose stale data? What happens offline?']
];
const n=i<10?i:i===10?10+choice:19+choice;
const sample=examples[n],english=Number(en);
caption.textContent=t('本地示例 · 未调用模型或插件','Local example · no model or plugin run');
area.innerHTML='<section class="panel"><small></small><h3></h3><div style="background:#191c22;padding:5px 12px;border-radius:8px"><pre></pre></div></section>';
area.querySelector('small').textContent=qs.get('label');
area.querySelector('h3').textContent=sample[english];
const out=area.querySelector('pre');
function run(){
 let result=sample[2+english];
 if(n===6){
  const values=Array.from({length:4000},(_,k)=>k),set=new Set(values);
  const measure=fn=>{let sum=0,start=performance.now();for(let k=0;k<4000;k++)sum+=fn(k);return (performance.now()-start).toFixed(2)+' ms · '+sum};
  result=t('本机查找耗时，不含建表','Local lookup only, setup excluded')+'\nArray  '+measure(x=>values.includes(x))+'\nSet    '+measure(x=>set.has(x));
 }
 if(n===11)result=JSON.stringify([3,1,2].sort((a,b)=>a-b))==='[1,2,3]'?'✓ [1, 2, 3]':'×';
 if(n===15)result=JSON.stringify([...new Set(['A','A','B'])]);
 if(n===16)result='42 ÷ 60 × 100 = '+42/60*100+'%';
 out.textContent=result;
 if(!reduce)out.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],260)
}
again.textContent=n===6?t('重新测量','Measure'):t('重看','Replay');again.onclick=run;run();
