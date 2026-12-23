export type Status='Planuojama'|'Laukiama dalių'|'Remontuojama'|'Testuojama'|'Baigta';
export const statuses:Status[]=['Planuojama','Laukiama dalių','Remontuojama','Testuojama','Baigta'];
export type Category='Telefonas'|'Kompiuteris'|'Konsolė'|'Kita';
export const categories:Category[]=['Telefonas','Kompiuteris','Konsolė','Kita'];
export type Task={id:string;text:string;done:boolean};
export type Part={id:string;name:string;price:number;qty:number;state:'Reikia'|'Užsakyta'|'Gauta'|'Sumontuota';url:string};
export type Project={id:string;name:string;model:string;category:Category;status:Status;issue:string;work:string;solution:string;created:string;updated:string;tasks:Task[];parts:Part[]};
export type ToolItem={id:string;name:string;category:string;price:number;qty:number;state:'Planuojama'|'Turima';notes:string};
export type Knowledge={id:string;title:string;device:string;symptom:string;solution:string;created:string};
export type Photo={id:string;projectId:string;name:string;phase:'Prieš'|'Proceso metu'|'Po';data:string;created:string};
export type Data={projects:Project[];tools:ToolItem[];knowledge:Knowledge[];photos:Photo[]};
export type Kind=keyof Data;
export const uid=()=>crypto.randomUUID();
export const now=()=>new Date().toISOString();
export const money=(n:number)=>new Intl.NumberFormat('lt-LT',{style:'currency',currency:'EUR'}).format(n);
export const totalParts=(p:Project)=>p.parts.reduce((sum,x)=>sum+x.price*x.qty,0);
export const completed=(p:Project)=>p.tasks.filter(t=>t.done).length;
export function makeProject():Project {return {id:uid(),name:'',model:'',category:'Telefonas',status:'Planuojama',issue:'',work:'',solution:'',created:now(),updated:now(),tasks:[],parts:[]}}
export function makeTool():ToolItem{return {id:uid(),name:'',category:'Įrankis',price:0,qty:1,state:'Planuojama',notes:''}}
export function makeKnowledge():Knowledge{return {id:uid(),title:'',device:'',symptom:'',solution:'',created:now()}}
const task=(text:string):Task=>({id:uid(),text,done:false});
const part=(name:string,price:number,url:string):Part=>({id:uid(),name,price,qty:1,state:'Reikia',url});
export function seed():Data {
 const p=makeProject();
 Object.assign(p,{name:'Samsung Galaxy S9',model:'SM-G960F · Midnight Black',status:'Planuojama',issue:'Baterijos keitimas. Įskilęs priekinis stikliukas, tačiau AMOLED ekranas rodo gerai. Ekrano pirmame etape nekeisti.',work:'Pirmas praktinis projektas. Bateriją keisti atjungus maitinimą. Prieš užklijuojant dangtelį patikrinti telefoną.',tasks:[
 task('Patikrinti vaizdą, lietimą, kameras ir įkrovimą prieš remontą'),
 task('Pasidaryti atsarginę kopiją; iškrauti bateriją žemiau 25 %'),
 task('Išjungti telefoną ir atidaryti galinį dangtelį'),
 task('Atjungti bateriją; išimti seną bateriją jos nelenkiant'),
 task('Nuvalyti likučius, įdėti ir pritvirtinti naują bateriją'),
 task('Prijungti ir patikrinti įkrovimą, kameras bei jutiklius'),
 task('Užklijuoti galinį dangtelį ir atlikti galutinį testą')
 ],parts:[
 part('BlueStar Premium EB-BG960ABE 3000 mAh',10.73,'https://www.varle.lt/telefonu-baterijos-ikrovikliai/bluestar-blue-star-melynas-star-premium-baterija--31225897.html'),
 part('Samsung GH82-15971A dangtelio klijų komplektas',13.99,'https://www.varle.lt/nesiojamu-kompiuteriu-kiti-komponentai/samsung-galaxy-s9-as-perdirbimo-rinkinys-sm-g960f--33702845.html'),
 ]});
 const tools:ToolItem[]=[
 {name:'iFixit Pro Tech Toolkit',price:67.34,category:'Įrankis'},
 {name:'BLOW silikoninis kilimėlis 45×30',price:13.99,category:'Darbo vieta'},
 {name:'ESD šepetėlis 23 mm',price:4.99,category:'Valymas'},
 {name:'AG Termopasty IPA+ 100 ml',price:6.99,category:'Chemija'},
 {name:'TESA 61395 2 mm × 25 m',price:8.59,category:'Klijavimo medžiaga'},
 ].map(x=>({...makeTool(),...x}));
 return {projects:[p],tools,knowledge:[],photos:[]};
}
export function normalizedNumber(raw:string){const n=Number(raw.replace(',','.'));return Number.isFinite(n)&&n>=0?n:0}
export function safeUrl(raw:string):string|null {try{const u=new URL(raw);return ['https:','http:'].includes(u.protocol)?u.toString():null}catch{return null}}
export function isBackup(value:unknown):value is {format:'RepairOS';version:1;data:Data}{
 if(!value||typeof value!=='object')return false;
 const x=value as Record<string,unknown>; if(x.format!=='RepairOS'||x.version!==1||!x.data||typeof x.data!=='object')return false;
 const d=x.data as Record<string,unknown>;
 const str=(v:unknown)=>typeof v==='string';
 const id=(o:Record<string,unknown>)=>str(o.id)&&String(o.id).length>0;
 const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 const list=(k:Kind,check:(o:Record<string,unknown>)=>boolean)=>Array.isArray(d[k])&&(d[k] as unknown[]).every(v=>!!v&&typeof v==='object'&&check(v as Record<string,unknown>));
 return list('projects',o=>id(o)&&['name','model','issue','work','solution','created','updated'].every(k=>str(o[k]))&&statuses.includes(o.status as Status)&&categories.includes(o.category as Category)&&Array.isArray(o.tasks)&&o.tasks.every(t=>t&&id(t)&&str(t.text)&&typeof t.done==='boolean')&&Array.isArray(o.parts)&&o.parts.every(p=>p&&id(p)&&str(p.name)&&str(p.url)&&num(p.price)&&num(p.qty)&&['Reikia','Užsakyta','Gauta','Sumontuota'].includes(p.state)))&&
 list('tools',o=>id(o)&&['name','category','notes'].every(k=>str(o[k]))&&num(o.price)&&num(o.qty)&&['Planuojama','Turima'].includes(String(o.state)))&&
 list('knowledge',o=>id(o)&&['title','device','symptom','solution','created'].every(k=>str(o[k])))&&
 list('photos',o=>id(o)&&['projectId','name','created'].every(k=>str(o[k]))&&['Prieš','Proceso metu','Po'].includes(String(o.phase))&&typeof o.data==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(o.data));
}
