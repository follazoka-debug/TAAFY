const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const toast=m=>{const t=$('#toast');if(!t)return alert(m);t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)};
async function api(url,body){
  const r=await fetch('/api/'+url,body&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();
  if(!r.ok){if(r.status===401&&$('.app-shell'))location.href='login.html';throw new Error(d.error)}
  return d;
}
const on=(el,ev,fn)=>el?.addEventListener(ev,async e=>{try{await fn(e)}catch(x){toast(x.message)}});
function auth(id,url){on($(id),'submit',async e=>{e.preventDefault();await api(url,{name:$('#parentName')?.value,email:$('#email').value,password:$('#password').value,remember:$('#remember')?.checked});location.href=url==='register'?'children.html':'dashboard.html'})}
auth('#loginForm','login');auth('#registerForm','register');

const stat=(label,value)=>`<article class="stat-card"><small>${label}</small><strong>${value}</strong></article>`;
const svg=(h,body,label)=>`<h4>${label}</h4><svg class="score-chart" viewBox="0 0 600 ${h}" role="img" aria-label="${label}">${body}</svg>`;
const text=(x,y,t)=>`<text x="${x}" y="${y}" text-anchor="middle">${t}</text>`;
const bar=(x,v,max,w,color)=>`<rect x="${x}" y="${190-v/max*160}" width="${w}" height="${v/max*160}" rx="4" fill="${color}"/>${text(x+w/2,182-v/max*160,v)}`;
function chart({scores,week,after}){
  if(!scores.length)return '<p class="muted">لا يوجد تقييم بعد. <a class="text-link" href="assessment.html">ابدأ أول تقييم</a></p>';
  const a=scores[0],z=scores.at(-1);
  let out='<p class="muted">الدرجة من 100، والأعلى أفضل.</p>';
  if(scores.length>1&&after){
    out+=svg(230,Object.keys(a.sections).map((k,i)=>{const x=510-i*100;return bar(x+42,a.sections[k],100,34,'#d99a6c')+bar(x+4,z.sections[k],100,34,'#236b59')+text(x+40,218,k)}).join(''),'أول تقييم (برتقالي) مقارنة بآخر تقييم (أخضر)');
  }else out+=`<p class="tip-box">للمقارنة قبل وبعد: سجّل نشاطًا واحدًا على الأقل ثم <a class="text-link" href="assessment.html">أعد التقييم</a>.</p>`;
  const x=i=>scores.length>1?560-i*520/(scores.length-1):300,y=s=>190-s.score*1.6;
  out+=svg(210,`<polyline fill="none" stroke="#236b59" stroke-width="4" points="${scores.map((s,i)=>x(i)+','+y(s))}"/>`+scores.map((s,i)=>`<circle cx="${x(i)}" cy="${y(s)}" r="6" fill="#236b59"/>`+text(x(i),y(s)-12,s.score)).join(''),'تطور الدرجة مع كل تقييم');
  const max=Math.max(1,...week.map(d=>d.n));
  out+=svg(230,week.map((d,i)=>bar(525-i*83,d.n,max,45,'#398a70')+text(547-i*83,218,new Date(d.day).toLocaleDateString('ar-EG',{weekday:'short'}))).join(''),'المهام والأنشطة في آخر 7 أيام');
  out+=svg(200,`<g fill="none" stroke-width="24"><circle cx="300" cy="100" r="75" stroke="#e8ebe4"/><circle cx="300" cy="100" r="75" stroke="#236b59" pathLength="100" stroke-dasharray="${z.score} 100" transform="rotate(-90 300 100)"/></g>`+text(300,108,z.score+'/100'),'الدرجة الحالية');
  return out;
}
async function start(){
  const page=$('.page-content')?.dataset.current;if(!page)return;
  $$('.side-link').forEach(a=>a.classList.toggle('active',a.dataset.page===page));
  $('#pageTitle').textContent={dashboard:'لوحة التحكم',children:'أطفالي',assessment:'تقييم عادات الطفل',plan:'خطة التعافي',activities:'مركز الأنشطة',reports:'التقارير'}[page];
  const side=$('.sidebar');
  on($('#menuToggle'),'click',e=>{e.stopPropagation();side.classList.toggle('open')});
  document.addEventListener('click',e=>{if(!side.contains(e.target))side.classList.remove('open')});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){side.classList.remove('open');$('#childModal')?.classList.remove('show')}});
  $$('a[title="تسجيل الخروج"]').forEach(a=>on(a,'click',async e=>{e.preventDefault();await api('logout',{});localStorage.removeItem('taafyChild');location.href='index.html'}));
  const me=await api('me'),kids=me.children;
  $('#parentDisplay').textContent=me.name;$('.avatar').textContent=me.name[0];
  if($('#welcomeName'))$('#welcomeName').textContent=me.name.split(' ')[0];
  const kid=kids.find(k=>k.id==localStorage.getItem('taafyChild'))||kids[0];
  if(!kid&&page!=='children')return location.href='children.html';
  const prog=kid?await api('progress?childId='+kid.id):null;
  if(kids.length&&$('.page-content')){
    const old=$('#globalChildSwitcher'); if(old)old.remove();
    const switcher=document.createElement('section');switcher.id='globalChildSwitcher';switcher.className='child-selector card';
    switcher.innerHTML=`<div class="child-avatar">🧒</div><div class="grow"><strong>الطفل الحالي: ${esc(kid.name)}</strong><small class="muted">اختر طفلًا لعرض بياناته وتقييماته في كل صفحات الموقع</small></div><label class="child-switch-label"><span class="muted small">تبديل الطفل</span><select id="globalChildSelect" aria-label="اختيار الطفل">${kids.map(k=>`<option value="${k.id}" ${k.id===kid.id?'selected':''}>${esc(k.name)} — ${k.age} سنوات</option>`).join('')}</select></label>`;
    $('.page-content').prepend(switcher);
    on($('#globalChildSelect'),'change',async e=>{localStorage.setItem('taafyChild',e.target.value);location.reload()});
  }
  $$('.kid-name').forEach(e=>e.textContent=kid.name);
  $$('.kid-age').forEach(e=>e.textContent='العمر: '+kid.age);
  if($('#today'))$('#today').textContent=new Date().toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  if($('#stats'))$('#stats').innerHTML=stat('آخر مؤشر متابعة',prog.scores.at(-1)?.score??'-')+stat('مهام وأنشطة مكتملة',prog.total)+stat('أيام الالتزام',prog.days);
  if($('#chart'))$('#chart').innerHTML=chart(prog);

  const grid=$('#childrenGrid');
  if(grid){
    const add=grid.lastElementChild;
    grid.innerHTML=kids.map(k=>`<article class="child-card card"><span class="child-avatar large">🧒</span><h3>${esc(k.name)}</h3><p class="muted">العمر: ${k.age}</p><div class="child-card-actions"><a class="btn btn-soft" data-kid="${k.id}" href="child-profile.html">عرض الملف</a><a class="btn btn-outline" data-kid="${k.id}" href="assessment.html">التقييم</a></div></article>`).join('');
    grid.append(add);
    $$('[data-kid]').forEach(a=>a.onclick=()=>localStorage.setItem('taafyChild',a.dataset.kid));
    $$('[data-open-modal]').forEach(b=>b.onclick=()=>$('#childModal').classList.add('show'));
    $('[data-close-modal]').onclick=()=>$('#childModal').classList.remove('show');
    on($('#childForm'),'submit',async e=>{e.preventDefault();const {id}=await api('children',{name:$('#childName').value,age:$('#childAge').value,notes:$('#childNotes').value});localStorage.setItem('taafyChild',id);location.href='assessment.html'});
  }
  if($('#notes'))$('#notes').textContent=kid.notes||'لا توجد ملاحظات بعد.';

  $$('.task-check').forEach(c=>{const task=c.closest('.task-item').querySelector('strong').textContent;c.checked=prog.today.includes(task);on(c,'change',async()=>{await api('done',{childId:kid.id,task,done:c.checked});toast('تم الحفظ')})});
  $$('.complete-activity').forEach(b=>{const task=b.closest('.activity-card').querySelector('h3').textContent,mark=()=>{b.textContent='تم إنجازه اليوم ✓';b.disabled=true};b.textContent='سجّل كنشاط منجز';if(prog.today.includes(task))mark();on(b,'click',async()=>{await api('done',{childId:kid.id,task,done:true});mark()})});
  $$('.filter-chip').forEach(b=>b.onclick=()=>{$$('.filter-chip').forEach(x=>x.classList.toggle('active',x===b));$$('.activity-card').forEach(c=>c.style.display=b.dataset.filter==='all'||c.dataset.category===b.dataset.filter?'':'none')});
  $$('#printPlan,#printReport').forEach(b=>b.onclick=()=>print());

  const form=$('#assessmentForm');
  if(form){
    const weeklyIndexes=[0,3,6,9,12,15,18,21,24,27];
    const activeIndexes=prog.initialDone?weeklyIndexes:QUESTIONS.map((_,i)=>i);
    const activeQuestions=activeIndexes.map(n=>QUESTIONS[n]);
    const history=$('#assessmentHistory');
    if(history){history.innerHTML=`<section class="card"><h3>سجل تقييمات ${esc(kid.name)}</h3><p class="muted">التقييم التأسيسي مرة واحدة، وبعده متابعة أسبوعية من 10 أسئلة. أعلى درجة تعني تحسنًا في المؤشر.</p><div class="assessment-history-list">${prog.scores.map((r,i)=>`<article class="assessment-history-item"><strong>${i===0?'التقييم التأسيسي':'متابعة '+i}</strong><span>${new Date(r.created.replace(' ','T')+'Z').toLocaleDateString('ar-EG')}</span><b>${r.score}/100</b></article>`).join('')||'<p>لا توجد تقييمات محفوظة لهذا الطفل.</p>'}</div>${prog.initialDone?(prog.weeklyDue?'<p class="pill pill-green">التقييم الأسبوعي متاح الآن</p>':'<p class="tip-box">التقييم الأسبوعي التالي لم يحن موعده بعد. يظهر بعد مرور 7 أيام على آخر تقييم.</p>'):'<p class="pill pill-green">التقييم التأسيسي متاح</p>'}</section>`;}
    if(prog.initialDone&&!prog.weeklyDue){form.classList.add('hidden');}else{
    $('#questions').innerHTML=activeQuestions.map((q,i)=>`<fieldset class="question-step"><legend>${i+1}. ${q.text}</legend><div class="radio-options">${q.options.map((o,n)=>`<label><input type="${q.type==='multi'?'checkbox':'radio'}" name="q${i}" value="${n}"><span>${o}</span></label>`).join('')}</div>${q.type==='other'?'<input id="other" placeholder="لو اخترت شيء آخر، اكتبه هنا" maxlength="200">':''}</fieldset>`).join('');
    const steps=$$('.question-step'),next=$('#nextQuestion'),prev=$('#prevQuestion'),end=$('#finishAssessment'),last=steps.length-1;
    let i=0;
    const show=()=>{steps.forEach((s,n)=>s.classList.toggle('active',n===i));$('#questionCounter').textContent=`السؤال ${i+1} من ${last+1}`;$('#questionProgress').style.width=(i+1)/(last+1)*100+'%';prev.disabled=!i;next.classList.toggle('hidden',i===last);end.classList.toggle('hidden',i!==last)};
    const picked=()=>steps[i].querySelector('input:checked')||toast('اختر إجابة للمتابعة');
    next.onclick=()=>{if(picked()){i++;show()}};prev.onclick=()=>{i--;show()};
    on(form,'submit',async e=>{e.preventDefault();if(i<last){next.click();return}if(!picked())return;
      const answers=steps.map((s,n)=>{const v=[...s.querySelectorAll('input:checked')].map(c=>+c.value);return activeQuestions[n].type==='multi'?v:v[0]});
      const {score}=await api('assessments',{childId:kid.id,answers,other:$('#other').value});
      end.disabled=true;const box=$('#assessmentResult');box.classList.remove('hidden');box.innerHTML=`<strong>تم حفظ التقييم: ${score}/100</strong><p>هذا المؤشر ليس تشخيصًا طبيًا.</p><a class="text-link" href="dashboard.html">عرض الرسومات</a>`});
    show();
    }
  }
}
start().catch(e=>toast(e.message));
