// بيانات تجريبية وهمية لمشروع Taafy — لا تستخدم هذه الحسابات في الإنتاج.
// التشغيل: node seed-demo.js
// الدخول: demo-taafy.db ثم DB_FILE=demo-taafy.db node server.js (على Windows: set DB_FILE=demo-taafy.db && node server.js)
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const { QUESTIONS, SECTIONS } = require('./public/js/questions.js');
const file = path.join(__dirname, 'demo-taafy.db');
if (fs.existsSync(file)) fs.unlinkSync(file);
const db = new DatabaseSync(file);
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,pass TEXT NOT NULL,phone TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);
CREATE TABLE children(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,name TEXT,age INTEGER,notes TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE assessments(id INTEGER PRIMARY KEY,child_id INTEGER REFERENCES children(id) ON DELETE CASCADE,answers TEXT,score INTEGER,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE done(child_id INTEGER REFERENCES children(id) ON DELETE CASCADE,task TEXT,day TEXT DEFAULT (date('now','localtime')),UNIQUE(child_id,task,day));`);
const salt='taafy-demo-salt';
const pass='TaafyDemo2026!';
const hash=salt+':'+crypto.scryptSync(pass,salt,64).toString('hex');
const users=[
 {name:'مريم أحمد',email:'mariam.parent@example.com',phone:'+20 100 000 0001',kids:[['آدم',9],['ليلى',12],['يوسف',7]]},
 {name:'أحمد محمود',email:'ahmed.parent@example.com',phone:'+20 100 000 0002',kids:[['سلمى',10],['عمر',13],['نور',8]]}
];
const insertUser=db.prepare('INSERT INTO users(name,email,pass,phone,created) VALUES(?,?,?,?,?)');
const insertChild=db.prepare('INSERT INTO children(user_id,name,age,notes,created) VALUES(?,?,?,?,?)');
const insertAssessment=db.prepare('INSERT INTO assessments(child_id,answers,score,created) VALUES(?,?,?,?)');
const sections=Object.values(SECTIONS);
// قيم بداية/نهاية مختلفة لكل طفل؛ الإجابات تتحسن تدريجيًا مع تفاوت طبيعي.
const profiles=[
 {start:3.6,end:1.5},{start:3.1,end:1.2},{start:4.0,end:2.4},
 {start:3.8,end:1.8},{start:2.9,end:1.4},{start:4.2,end:2.7}
];
function makeAnswers(avg,variation,week,childIndex){
 return QUESTIONS.map((q,i)=>{
   const max=q.options.length-1;
   if(q.type==='multi') return [Math.min(max,Math.max(0,Math.round(avg/2))),Math.min(max,Math.max(0,Math.round(avg/2)+1))];
   // نمط ثابت نسبيًا لكل طفل، مع اختلافات بين الأسئلة والأسابيع
   const delta=((i*7+childIndex*3+week*5)%5-2)*variation;
   return Math.max(0,Math.min(max,Math.round(avg+delta)));
 });
}
function scoreAnswers(a){
 const scores=sections.map(ids=>Math.round(100-ids.reduce((sum,n)=>sum+a[n-1]/(QUESTIONS[n-1].options.length-1),0)/ids.length*100));
 return Math.round(scores.reduce((x,y)=>x+y,0)/scores.length);
}
const now=new Date();
const dateDaysAgo=n=>{const d=new Date(now);d.setDate(d.getDate()-n);return d.toISOString().slice(0,19).replace('T',' ')};
db.exec("BEGIN");
try {
 users.forEach((u,ui)=>{
   const uid=Number(insertUser.run(u.name,u.email,hash,u.phone,dateDaysAgo(60)).lastInsertRowid);
   u.kids.forEach((kid,ki)=>{
     const ci=ui*3+ki, profile=profiles[ci], childId=Number(insertChild.run(uid,kid[0],kid[1],'حساب تجريبي — بيانات وهمية للاختبار.',dateDaysAgo(60)).lastInsertRowid);
     // تقييم تأسيسي قبل شهرين ثم تقييم أسبوعي حتى الأسبوع الحالي (9 سجلات)
     for(let week=0;week<=8;week++){
       const progress=week/8, avg=profile.start+(profile.end-profile.start)*progress;
       const answers=makeAnswers(avg,0.65,week,ci);
       insertAssessment.run(childId,JSON.stringify(answers),scoreAnswers(answers),dateDaysAgo(60-week*7));
     }
     // أنشطة تجريبية موزعة على الأسابيع الماضية
     for(let day=59;day>=0;day--){
       if((day+ci)%3===0) db.prepare('INSERT OR IGNORE INTO done(child_id,task,day) VALUES(?,?,?)').run(childId,'قراءة أو نشاط بعيد عن الشاشة',dateDaysAgo(day).slice(0,10));
       if((day+ci)%4===0) db.prepare('INSERT OR IGNORE INTO done(child_id,task,day) VALUES(?,?,?)').run(childId,'وقت مذاكرة بدون هاتف',dateDaysAgo(day).slice(0,10));
     }
   });
 });
  db.exec("COMMIT");
} catch(e) { db.exec("ROLLBACK"); throw e; }
db.close();
console.log('تم إنشاء قاعدة البيانات التجريبية:',file);
console.log('كلمة المرور المشتركة:',pass);
console.log('الحسابات: mariam.parent@example.com / ahmed.parent@example.com');
console.log('أرقام التواصل الوهمية: +20 100 000 0001 / +20 100 000 0002');
