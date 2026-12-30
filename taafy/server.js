const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const {QUESTIONS,SECTIONS}=require('./public/js/questions.js');
const db=new DatabaseSync(process.env.DB_FILE||path.join(__dirname,'taafy.db'));
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,pass TEXT NOT NULL,phone TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);
CREATE TABLE IF NOT EXISTS children(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,name TEXT,age INTEGER,notes TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS assessments(id INTEGER PRIMARY KEY,child_id INTEGER REFERENCES children(id) ON DELETE CASCADE,answers TEXT,score INTEGER,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS done(child_id INTEGER REFERENCES children(id) ON DELETE CASCADE,task TEXT,day TEXT DEFAULT (date('now','localtime')),UNIQUE(child_id,task,day));`);

const q=(s,...a)=>db.prepare(s).all(...a), one=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);
// ترحيل تلقائي بسيط لقواعد البيانات القديمة لإضافة الهاتف وتاريخ إضافة الطفل.
for(const [table,column,definition] of [['users','phone','TEXT'],['children','created','TEXT DEFAULT CURRENT_TIMESTAMP']]){
  const cols=db.prepare('PRAGMA table_info('+table+')').all().map(x=>x.name);
  if(!cols.includes(column))db.exec('ALTER TABLE '+table+' ADD COLUMN '+column+' '+definition);
}
const fail=(status,msg)=>{throw Object.assign(new Error(msg),{status})};
const hash=(p,salt=crypto.randomBytes(16).toString('hex'))=>salt+':'+crypto.scryptSync(p,salt,64).toString('hex');
const verify=(p,stored)=>crypto.timingSafeEqual(Buffer.from(hash(p,stored.split(':')[0])),Buffer.from(stored));
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const cookie=(t,age)=>`sid=${t}; HttpOnly; SameSite=Lax; Path=/${age===undefined?'':'; Max-Age='+age}${process.env.NODE_ENV==='production'?'; Secure':''}`;
function login(res,id,remember){
  const t=crypto.randomBytes(32).toString('hex'),days=remember?30:1;
  run('INSERT INTO sessions VALUES(?,?,?)',t,id,Date.now()+days*864e5);
  res.setHeader('Set-Cookie',cookie(t,remember?days*86400:undefined));
  return {ok:true};
}
const sections=a=>Object.fromEntries(Object.entries(SECTIONS).map(([k,ids])=>[k,Math.round(100-ids.reduce((t,n)=>t+a[n-1]/(QUESTIONS[n-1].options.length-1),0)/ids.length*100)]));
const tries=new Map();
function api(req,res,url,b){
  const route=req.method+' '+url.pathname, token=/(?:^|; )sid=(\w+)/.exec(req.headers.cookie||'')?.[1];
  if(route==='POST /api/register'||route==='POST /api/login'){
    const ip=req.socket.remoteAddress,now=Date.now(),list=(tries.get(ip)||[]).filter(x=>now-x<6e5);
    if(list.length>=20)fail(429,'محاولات كثيرة، حاول لاحقًا');
    tries.set(ip,[...list,now]);
    const email=str(b.email,200).toLowerCase(),pass=str(b.password,200);
    if(!/^\S+@\S+\.\S+$/.test(email)||pass.length<8)fail(400,'أدخل بريدًا صحيحًا وكلمة مرور من 8 أحرف على الأقل');
    const u=one('SELECT * FROM users WHERE email=?',email);
    if(route.endsWith('login')){
      if(!u||!verify(pass,u.pass))fail(401,'البريد أو كلمة المرور غير صحيحة');
      return login(res,u.id,b.remember);
    }
    const name=str(b.name,80); if(!name)fail(400,'أدخل الاسم');
    if(u)fail(409,'هذا البريد مسجل بالفعل');
    return login(res,run('INSERT INTO users(name,email,pass) VALUES(?,?,?)',name,email,hash(pass)).lastInsertRowid);
  }
  const me=token&&one('SELECT u.id,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?',token,Date.now());
  if(!me)fail(401,'سجل الدخول أولًا');
  if(route==='POST /api/logout'){run('DELETE FROM sessions WHERE token=?',token);res.setHeader('Set-Cookie',cookie('',0));return {ok:true}}
  if(route==='GET /api/me')return {name:me.name,children:q('SELECT id,name,age,notes FROM children WHERE user_id=? ORDER BY id',me.id)};
  if(route==='POST /api/children'){
    const name=str(b.name,80),age=Number(b.age);
    if(!name||!Number.isInteger(age)||age<5||age>15)fail(400,'تحقق من الاسم والعمر');
    return {id:Number(run('INSERT INTO children(user_id,name,age,notes) VALUES(?,?,?,?)',me.id,name,age,str(b.notes,500)).lastInsertRowid)};
  }
  const child=one('SELECT id FROM children WHERE id=? AND user_id=?',Number(b.childId||url.searchParams.get('childId')),me.id);
  if(!child)fail(404,'اختر طفلًا أولًا');
  if(route==='GET /api/progress'){
    const scores=q('SELECT answers,score,created FROM assessments WHERE child_id=? ORDER BY id',child.id).map(r=>{const a=JSON.parse(r.answers);return {score:r.score,created:r.created,sections:a.length===30?sections(a):{'متابعة أسبوعية':r.score}}});
    const records=q('SELECT answers,score,created FROM assessments WHERE child_id=? ORDER BY id',child.id);
    const initialDone=records.some(r=>JSON.parse(r.answers).length===30);
    const lastAssessment=records.at(-1)?.created||null;
    const weeklyDue=!initialDone||!lastAssessment||Date.now()-new Date(lastAssessment.replace(' ','T')+'Z').getTime()>=7*864e5;
    const weeklyCount=records.filter(r=>JSON.parse(r.answers).length===10).length;
    const first=scores[0]?.created;
    return {scores,initialDone,lastAssessment,weeklyDue,weeklyCount,
      after:first?one("SELECT COUNT(*) n FROM done WHERE child_id=? AND day>=date(?,'localtime')",child.id,first).n:0,
      week:q("WITH RECURSIVE d(day,i) AS (SELECT date('now','localtime','-6 days'),0 UNION ALL SELECT date(day,'+1 day'),i+1 FROM d WHERE i<6) SELECT d.day,COUNT(done.task) n FROM d LEFT JOIN done ON done.day=d.day AND child_id=? GROUP BY d.day ORDER BY d.day",child.id),
      today:q("SELECT task FROM done WHERE child_id=? AND day=date('now','localtime')",child.id).map(r=>r.task),
      ...one('SELECT COUNT(*) total,COUNT(DISTINCT day) days FROM done WHERE child_id=?',child.id)};
  }
  if(route==='POST /api/assessments'){
    const a=b.answers;
    const records=q('SELECT answers,created FROM assessments WHERE child_id=? ORDER BY id',child.id);
    const initialDone=records.some(r=>JSON.parse(r.answers).length===30);
    const last=records.at(-1)?.created;
    const weeklyDue=!last||Date.now()-new Date(last.replace(' ','T')+'Z').getTime()>=7*864e5;
    const weeklyIndexes=[0,3,6,9,12,15,18,21,24,27];
    const indexes=initialDone?weeklyIndexes:QUESTIONS.map((_,i)=>i);
    if(initialDone&&!weeklyDue)fail(403,'التقييم الأسبوعي القادم متاح بعد مرور 7 أيام من آخر تقييم');
    if(!Array.isArray(a)||a.length!==indexes.length)fail(400,initialDone?'أكمل أسئلة التقييم الأسبوعي العشرة':'أكمل الأسئلة الثلاثين');
    const ok=(v,j)=>{const {options,type}=QUESTIONS[indexes[j]],is=n=>Number.isInteger(n)&&n>=0&&n<options.length;return type==='multi'?Array.isArray(v)&&v.length>0&&v.every(is):is(v)};
    if(!a.every(ok))fail(400,'أكمل كل الأسئلة');
    let score;
    if(!initialDone){const s=Object.values(sections(a));score=Math.round(s.reduce((x,y)=>x+y)/s.length)}
    else score=Math.round(100-a.reduce((sum,v,j)=>{const idx=indexes[j],max=QUESTIONS[idx].options.length-1;const value=Array.isArray(v)?v.reduce((x,n)=>x+n,0)/v.length:v;return sum+value/max*100},0)/a.length);
    run('INSERT INTO assessments(child_id,answers,score) VALUES(?,?,?)',child.id,JSON.stringify([...a]),score);
    if(typeof b.other==='string'&&b.other.trim())run('UPDATE children SET notes=substr(COALESCE(notes,\'\')||?,1,500) WHERE id=?',' | '+str(b.other,200),child.id);
    return {score};
  }
  if(route==='POST /api/done'){
    const task=str(b.task,100); if(!task)fail(400,'مهمة غير صالحة');
    run(b.done?'INSERT OR IGNORE INTO done(child_id,task) VALUES(?,?)':"DELETE FROM done WHERE child_id=? AND task=? AND day=date('now','localtime')",child.id,task);
    return {ok:true};
  }
  fail(404,'غير موجود');
}
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'},root=path.join(__dirname,'public');
http.createServer(async(req,res)=>{
  const send=(code,body,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end(body)};
  try{
    const url=new URL(req.url,'http://x');
    if(url.pathname.startsWith('/api/')){
      let raw='';
      if(req.method==='POST'){
        if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'JSON فقط');
        for await(const c of req){raw+=c;if(raw.length>1e4)fail(413,'الطلب كبير')}
      }
      return send(200,JSON.stringify(api(req,res,url,JSON.parse(raw||'{}')||{})));
    }
    const file=path.join(root,url.pathname==='/'?'index.html':url.pathname);
    if(!file.startsWith(root+path.sep)||!types[path.extname(file)]||!fs.existsSync(file))return send(404,'Not found','text/plain');
    send(200,fs.readFileSync(file),types[path.extname(file)]);
  }catch(e){if(!e.status)console.error(e);send(e.status||500,JSON.stringify({error:e.status?e.message:'خطأ في الخادم'}))}
}).listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
