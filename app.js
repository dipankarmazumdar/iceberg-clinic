'use strict';

const cases = [
  {
    tab: 'Small files', title: 'The daily scan slowed down', table: 'events',
    evidence: 'The same daily report now takes 38 seconds. It prunes to the expected day and reads about as many bytes as last month. The scan profile shows more file opens and more time scheduling tasks.',
    metrics: [['Data files', '24,000'], ['Mean size', '4 MB'], ['Latency', '38 s']],
    choices: ['Evolve partitions', 'Compact data files', 'Sort by customer', 'Expire snapshots'], best: 1,
    feedback: ['Partition evolution helps when filters select too many partitions. Here the scan already selects the intended day.', 'Bin-pack small files in the hot partition. Fewer opens can reduce overhead. Compare file counts, bytes read, task time, and latency on the same query before scheduling regular rewrites.', 'Customer ordering helps selective customer filters. This report reads the whole day, so tighter customer bounds offer little benefit.', 'Expiring snapshots controls retention. The small files belong to the current snapshot and the reader still needs them.']
  },
  {
    tab: 'Customer lookup', title: 'One customer reads the whole day', table: 'customer_events',
    evidence: 'The date filter selects one partition. Its files are close to target size, yet customer_id = 42 falls inside every file’s recorded bounds.',
    metrics: [['Partition', '1 day'], ['Mean size', '256 MB'], ['Filter', 'ID = 42']],
    choices: ['Raise target size', 'Bin-pack again', 'Sort by customer ID', 'Expire snapshots'], best: 2,
    feedback: ['Larger files reduce opens, but each can cover an even wider range of IDs. Inspect bounds first.', 'Bin-packing addresses file sizes. It gives the writer no instruction to group adjacent customer IDs.', 'Range-distribute and sort the rewrite by customer ID. In this layout, three files have bounds that exclude 42. Sorting costs shuffle and rewrite compute. Check representative filters and how quickly new writes introduce overlap.', 'Snapshot retention has no effect on the customer bounds of the current data files.']
  },
  {
    tab: 'CDC deletes', title: 'CDC made the read path heavier', table: 'accounts_cdc',
    evidence: 'Frequent MERGE commits append position delete files. Data-file sizes remain steady. The reader spends more time opening delete files and filtering out deleted row positions.',
    metrics: [['Data file', 'A.parquet'], ['Delete files', '3 applicable'], ['Rows shown', '4']],
    choices: ['Evolve partitions', 'Maintain delete files', 'Expire snapshots', 'Add compute'], best: 1,
    feedback: ['Changing the partition spec affects subsequent writes. Existing files still carry applicable deletes.', 'Consolidating position delete files can reduce opens while keeping the same path-and-position references. Rewriting affected data files can apply the deletes and write only surviving rows. Compare the rewrite cost with the frequency of those reads.', 'The active snapshot still references these deletes. Expiration alone cannot remove their read-time cost.', 'More compute may reduce elapsed time, but each scan still processes the applicable deletes. Inspect the hot files first.']
  }
];
const node = id => document.getElementById(id);
let active = 0;
let answers = [null, null, null];
let solved = new Set();
let alternate = false;
let showBefore = false;

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem('iceberg-clinic-v1'));
    if (Array.isArray(saved) && saved.length === cases.length) {
      answers = saved.map((value, i) => Number.isInteger(value) && value >= 0 && value < cases[i].choices.length ? value : null);
      solved = new Set(answers.map((value,i) => value === cases[i].best ? i : -1).filter(i => i >= 0));
    }
  } catch {}
}
function persist() {
  try { localStorage.setItem('iceberg-clinic-v1', JSON.stringify(cases.map((c,i) => solved.has(i) ? c.best : answers[i]))); } catch {}
}
function layout(i, applied) {
  if (i === 0) {
    const count = applied ? 2 : 12;
    return {files:Array.from({length:count}, () => [applied ? '24 MB' : '4 MB','hit']), note: 'Partition sample · '+count+' Parquet files · 48 MB total. '+(applied ? 'Same data, fewer file opens. Output sizes shown only for this sample.' : 'Each tile requires a separate file open.')};
  }
  if (i === 1) {
    const bounds = applied ? [[1,25],[26,50],[51,75],[76,100]] : [[1,87],[4,92],[15,98],[8,100]];
    const files = bounds.map(([lo,hi]) => [lo+'–'+hi,lo <= 42 && hi >= 42 ? 'hit' : 'skipfile']);
    return {files,note:'Min–max customer ID per file · '+files.filter(f=>f[1]==='hit').length+' of 4 candidate files for ID 42. Mint files need inspection. Bounds alone cannot confirm a matching row.'};
  }
  if (applied && alternate) return {files:[['B.parquet','hit'],['row 0: Kai','hit']],note:'New data file B contains Kai, formerly at position 2 in A. The current scan of B needs none of A’s position deletes.'};
  return {files:applied ? [['A.parquet','hit'],['del: 0,1,3','del']] : [['A.parquet','hit'],['del: 0','del'],['del: 1','del'],['del: 3','del']],note:'A holds [Ava, Bo, Kai, Lee]. Mask positions 0, 1, and 3 on read. Kai survives. '+(applied ? 'One consolidated delete file still masks the same rows.' : 'Three separate position delete files refer to A.')};
}
function paintLayout() {
  const applied = answers[active] === cases[active].best && !showBefore;
  const model = layout(active,applied);
  node('files').innerHTML = model.files.map(([name,style],i) => '<span class="file '+style+'" style="--i:'+i+'">'+name+'</span>').join('');
  node('diagram-caption').textContent = model.note;
  node('layout-state').textContent = applied ? 'After maintenance' : 'Original layout';
}
function render() {
  const c = cases[active], selected = answers[active], applied = selected === c.best;
  node('progress').textContent = solved.size+' / 3 diagnosed';
  node('tabs').innerHTML = cases.map((item,i)=>'<button data-case="'+i+'" aria-pressed="'+(active===i)+'">'+item.tab+'</button>').join('');
  node('case').innerHTML = '<div><p class="label">Case '+(active+1)+' of 3 · '+c.table+'</p><h3 tabindex="-1" id="case-title">'+c.title+'</h3><p class="bodycopy">'+c.evidence+'</p><p class="label">Illustrative query profile</p><dl class="metric">'+c.metrics.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl><div class="diagram"><img class="parquet-mark" src="./assets/parquet.png" alt="Apache Parquet"><strong id="layout-state"></strong><div class="files" id="files"></div><p class="caption" id="diagram-caption"></p></div></div><div><h3>What would you try first?</h3><div class="options">'+c.choices.map((name,i)=>'<button class="option" data-choice="'+i+'" aria-pressed="'+(selected===i)+'">'+name+'</button>').join('')+'</div><div class="feedback" role="status">'+(selected===null?'':c.feedback[selected])+'</div>'+(applied && active===2?'<p class="caption">Equality deletes identify rows by field values. A position-delete rewrite does not convert equality deletes. Check the operations supported by your engine and version.</p>':'')+'<div class="tools">'+(applied?'<button class="textbtn" id="compare">'+(showBefore?'View after':'View before')+'</button>':'')+(applied && active===2?'<button class="textbtn" id="rewrite">'+(alternate?'Consolidate deletes':'Rewrite data file')+'</button>':'')+(applied && solved.size<3?'<button class="next" id="next">Next investigation</button>':'')+'</div></div>';
  paintLayout();
  node('complete').hidden = solved.size !== 3;
  if (solved.size === 3) node('complete').innerHTML = '<p class="eyebrow">3 / 3 diagnosed</p><h3>You traced three different read costs.</h3><p>Compaction reduced opens. Sorting narrowed the candidate files. Delete maintenance changed how the reader assembled live rows. Take the same profiles into the session to compare the cost of each rewrite.</p><div class="actions"><a class="primary" href="#session">Explore session ARC205-S</a><a class="secondary" href="#resources">Get the technical resources</a><button class="textbtn" id="reset">Reset investigations</button></div>';
}
function changeCase(i) { active=i; alternate=false; showBefore=false; render(); node('case-title').focus(); }
node('cases').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  if (btn.hasAttribute('data-case')) return changeCase(Number(btn.dataset.case));
  if (btn.hasAttribute('data-choice')) {
    const i=Number(btn.dataset.choice); answers[active]=i; showBefore=false; alternate=false;
    if(i===cases[active].best) solved.add(active);
    persist(); render(); node('case').querySelector('[data-choice="'+i+'"]').focus({preventScroll:true}); return;
  }
  if(btn.id==='next') return changeCase(cases.findIndex((c,i)=>!solved.has(i)));
  if(btn.id==='reset'){answers=[null,null,null];solved.clear();persist();return changeCase(0);}
  if(btn.id==='compare') showBefore=!showBefore;
  if(btn.id==='rewrite'){alternate=!alternate;showBefore=false;}
  render();node(btn.id)?.focus({preventScroll:true});
});
function drawIceberg() {
  const lines = [];
  for(let band=0;band<29;band++){
    const t=band/28, ridge=Math.pow(Math.sin(Math.PI*t),.66);
    const points=[];
    for(let x=0;x<=180;x++){
      const a=x*Math.PI/90, jag=1+.09*Math.sin(3*a+.7)+.075*Math.cos(5*a)+.036*Math.sin(9*a+t);
      const radius=(.14+.85*ridge)*(1+.22*(.5-t));
      points.push([(250+148*radius*jag*Math.cos(a)-44*(1-t)).toFixed(1),(45+t*177+31*radius*jag*Math.sin(a)+13*Math.cos(3*a)*ridge).toFixed(1)].join(','));
    }
    lines.push('<polygon points="'+points.join(' ')+'" fill="#12343f" stroke="'+(band<9?'#cef6e6':'#65cebd')+'" stroke-width="1.35"/>');
  }
  node('land').innerHTML=lines.join('');
}
restore();drawIceberg();render();
