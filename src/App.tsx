import {useEffect,useMemo,useRef,useState} from 'react';
import type {ChangeEvent, FormEvent, ReactNode} from 'react';
import {categories,completed,isBackup,makeKnowledge,makeProject,makeTool,money,normalizedNumber,now,safeUrl,statuses,totalParts,uid} from './model';
import type {Data,Knowledge,Kind,Part,Photo,Project,Status,ToolItem} from './model';
import {desktop,initialise,mergeBackup,put,remove} from './store';
import {save as saveDialog, confirm as confirmDialog} from '@tauri-apps/plugin-dialog';
import {writeTextFile} from '@tauri-apps/plugin-fs';
import {openUrl} from '@tauri-apps/plugin-opener';

type Page='overview'|'projects'|'inventory'|'knowledge'|'settings';
const navigation:{id:Page;label:string;icon:string}[]=[
 {id:'overview',label:'Apžvalga',icon:'◩'},{id:'projects',label:'Remontai',icon:'◈'},{id:'inventory',label:'Inventorius',icon:'▤'},{id:'knowledge',label:'Žinių bazė',icon:'◫'},{id:'settings',label:'Nustatymai',icon:'⚙'}
];
const empty:Data={projects:[],tools:[],knowledge:[],photos:[]};
function shortDate(s:string){return new Date(s).toLocaleDateString('lt-LT')}
async function confirmAction(message:string):Promise<boolean>{return desktop?confirmDialog(message,{title:'RepairOS',kind:'warning'}):window.confirm(message)}
function ExternalLink({url,children}:{url:string;children:ReactNode}){return <a href={url} target="_blank" rel="noreferrer" onClick={e=>{if(desktop){e.preventDefault();openUrl(url).catch(error=>window.alert(String(error)))}}}>{children}</a>}
function badge(s:string){return 'badge '+(s==='Baigta'||s==='Turima'||s==='Sumontuota'?'green':s==='Remontuojama'||s==='Testuojama'?'blue':s==='Laukiama dalių'||s==='Užsakyta'?'amber':'neutral')}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="field"><span>{label}</span>{children}</label>}
function Empty({icon='◇',title,description,action}:{icon?:string;title:string;description:string;action?:ReactNode}){return <div className="empty"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p>{action}</div>}
function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 useEffect(()=>{const handle=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle)},[onClose]);
 return <div className="overlay" onClick={onClose}><section className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()}><div className="modal-head"><h2>{title}</h2><button aria-label="Uždaryti" className="icon-btn" onClick={onClose}>×</button></div>{children}</section></div>
}

async function convertPhoto(file:File):Promise<string>{
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('Pasirink JPG, PNG arba WEBP nuotrauką.');
 if(file.size>20*1024*1024)throw new Error('Nuotrauka didesnė nei 20 MB.');
 const img=await createImageBitmap(file);
 try{
  const scale=Math.min(1,1600/Math.max(img.width,img.height)), c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(img.width*scale)); c.height=Math.max(1,Math.round(img.height*scale));
  const ctx=c.getContext('2d'); if(!ctx)throw new Error('Nepavyko apdoroti nuotraukos.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.82);
 }finally{img.close()}
}

export default function App(){
 const [data,setData]=useState<Data>(empty),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [page,setPage]=useState<Page>('overview'),[selected,setSelected]=useState<string|null>(null),[filter,setFilter]=useState('Visi'),[search,setSearch]=useState('');
 const [projectModal,setProjectModal]=useState<Project|null>(null),[toolModal,setToolModal]=useState<ToolItem|null>(null),[noteModal,setNoteModal]=useState<Knowledge|null>(null);
 const [partModal,setPartModal]=useState<{project:Project;part:Part}|null>(null),[photoView,setPhotoView]=useState<Photo|null>(null);
 const [saving,setSaving]=useState(false);
 const importRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{initialise().then(setData).catch(e=>setError(String(e))).finally(()=>setLoading(false))},[]);
 useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(id)},[notice]);
 function navigate(next:Page){setPage(next);setSearch('');setFilter('Visi');if(next!=='projects')setSelected(null)}
 function openProject(p:Project){navigate('projects');setSelected(p.id)}
 async function save<K extends Kind>(kind:K,record:Data[K][number],msg='Išsaugota'){
  setSaving(true);setError('');
  try{await put(kind,record);setData(prev=>({...prev,[kind]:[...prev[kind].filter(x=>x.id!==record.id),record]}));setNotice(msg);return true}
  catch(e){setError('Nepavyko išsaugoti: '+String(e));return false}
  finally{setSaving(false)}
 }
 async function deleteRecord(kind:Kind,id:string,message:string){
  if(!await confirmAction(message))return;setSaving(true);setError('');
  try{await remove(kind,id);setData(prev=>({...prev,[kind]:prev[kind].filter(x=>x.id!==id),...(kind==='projects'?{photos:prev.photos.filter(p=>p.projectId!==id)}:{})}));setNotice('Pašalinta');if(kind==='projects')setSelected(null)}
  catch(e){setError(String(e))}finally{setSaving(false)}
 }
 async function projectSave(p:Project,msg?:string){return save('projects',{...p,updated:now()},msg)}
 const projects=useMemo(()=>[...data.projects].sort((a,b)=>b.updated.localeCompare(a.updated)),[data.projects]);
 const current=projects.find(p=>p.id===selected);
 const active=projects.filter(p=>p.status!=='Baigta').length;
 const finished=projects.length-active;
 const partsCost=projects.reduce((s,p)=>s+totalParts(p),0), toolsCost=data.tools.reduce((s,t)=>s+t.price*t.qty,0);
 const filtered=projects.filter(p=>(filter==='Visi'||p.status===filter)&&[p.name,p.model,p.issue].join(' ').toLowerCase().includes(search.toLowerCase()));
 function newProject(){setProjectModal(makeProject())}
 async function exportBackup(){
  const filename='RepairOS-atsargine-kopija-'+new Date().toISOString().slice(0,10)+'.json';
  const payload=JSON.stringify({format:'RepairOS',version:1,data},null,2);
  if(desktop){try{const path=await saveDialog({defaultPath:filename,filters:[{name:'RepairOS JSON',extensions:['json']}]});if(path){await writeTextFile(path,payload);setNotice('Atsarginė kopija išsaugota')}}catch(e){setError(String(e))}return}
  const blob=new Blob([payload],{type:'application/json'});
  const a=document.createElement('a'); const url=URL.createObjectURL(blob);a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);setNotice('Atsarginė kopija paruošta atsisiųsti');
 }
 async function importBackup(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{
   if(file.size>100*1024*1024)throw new Error('Failas per didelis (100 MB riba).');
   const value:unknown=JSON.parse(await file.text());
   if(!isBackup(value))throw new Error('Netinkamas RepairOS atsarginės kopijos formatas.');
   if(!await confirmAction('Importuoti kopiją? Sutampantys įrašai bus atnaujinti, kiti išliks.'))return;
   setSaving(true);await mergeBackup(value.data);setData(await initialise());setNotice('Atsarginė kopija importuota');
  }catch(e){setError(String(e))}finally{setSaving(false)}
 }

 function ProjectList({items}:{items:Project[]}){
  return <div className="project-list">{items.map(p=><button key={p.id} className="project-row" onClick={()=>openProject(p)}><div className="device-icon">{p.category==='Telefonas'?'▯':p.category==='Kompiuteris'?'▣':p.category==='Konsolė'?'✥':'◇'}</div><div className="project-title"><strong>{p.name}</strong><small>{p.model||p.category}</small></div><div className="row-status"><span className={badge(p.status)}>{p.status}</span><small>{completed(p)}/{p.tasks.length} žingsnių</small></div><div className="row-cost"><strong>{money(totalParts(p))}</strong><small>Dalių sąmata</small></div><span className="arrow">›</span></button>)}</div>
 }
 return <div className="app-shell">
  <aside className="sidebar">
   <div className="brand"><div className="brand-mark">R<span>↗</span></div><div><h1>Repair<span>OS</span></h1><p>ASMENINĖS DIRBTUVĖS</p></div></div>
   <div className="nav-caption">DARBO VIETA</div>
   <nav>{navigation.map(n=><button className={'nav-button '+(page===n.id?'active':'')} key={n.id} onClick={()=>navigate(n.id)}><span className="nav-icon">{n.icon}</span>{n.label}{n.id==='projects'&&<small>{active}</small>}</button>)}</nav>
   <div className="sidebar-foot"><div className="local-led"/><div><strong>{desktop?'Vietinė duomenų bazė':'Peržiūros režimas'}</strong><small>{desktop?'Offline · SQLite':'Šiame naršyklės įrenginyje'}</small></div></div>
  </aside>
  <main>
   <header className="topbar"><div className="breadcrumb"><span>Dirbtuvės</span><span className="slash">/</span><strong>{navigation.find(x=>x.id===page)?.label}</strong>{current&&page==='projects'&&<><span className="slash">/</span><strong>{current.name}</strong></>}</div><div className="top-right"><span className="version">V0.1</span><button className="primary" onClick={newProject}>＋ Naujas remontas</button></div></header>
   <div className="content">
    {error&&<div role="alert" className="alert">{error}<button onClick={()=>setError('')} aria-label="Uždaryti klaidą">×</button></div>}
    {loading?<div className="loading">Kraunamos dirbtuvės…</div>:<>
    {page==='overview'&&<>
     <div className="section-header"><div><h2>Tavo dirbtuvės<span className="green-dot">.</span></h2></div><div className="date-chip">{new Date().toLocaleDateString('lt-LT',{weekday:'long',month:'long',day:'numeric'})}</div></div>
     <div className="metrics"><article><span>AKTYVŪS REMONTAI</span><strong>{active.toString().padStart(2,'0')}</strong><small>Planuojami ir vykdomi</small></article><article><span>BAIGTI REMONTAI</span><strong>{finished.toString().padStart(2,'0')}</strong><small>Iš viso {projects.length} projektai</small></article><article><span>DALIŲ SĄMATA</span><strong>{money(partsCost)}</strong><small>Visų projektų dalys</small></article><article><span>INVENTORIAUS SĄMATA</span><strong>{money(toolsCost)}</strong><small>{data.tools.length} įrašai</small></article></div>
     <div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><h3>Naujausi remontai</h3></div><button className="ghost" onClick={()=>navigate('projects')}>Visi remontai →</button></div>{projects.length?<ProjectList items={projects.slice(0,6)}/>:<Empty title="Dar nėra remontų" description="Sukurk pirmąjį remonto projektą." action={<button className="primary" onClick={newProject}>Naujas remontas</button>}/>}</section></div>
    </>}
    {page==='projects'&&!current&&<>
     <div className="section-header"><div><h2>Remontai<span className="green-dot">.</span></h2></div><button className="primary" onClick={newProject}>＋ Projektas</button></div>
     <div className="filters"><input aria-label="Ieškoti remontų" placeholder="Ieškoti prietaiso, modelio, gedimo…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Būsena" value={filter} onChange={e=>setFilter(e.target.value)}>{['Visi',...statuses].map(s=><option key={s}>{s}</option>)}</select></div>
     <section className="panel"><div className="panel-head"><h3>Projektų sąrašas</h3><small>{filtered.length} įrašai</small></div>{filtered.length?<ProjectList items={filtered}/>:<Empty title="Nerasta projektų" description="Pakeisk paiešką arba sukurk naują remontą."/>}</section>
    </>}
    {page==='projects'&&current&&<ProjectDetail key={current.id} project={current} photos={data.photos.filter(p=>p.projectId===current.id)} saving={saving} onBack={()=>setSelected(null)} onEdit={()=>setProjectModal({...current})} onSave={projectSave} onDelete={()=>deleteRecord('projects',current.id,'Pašalinti remontą ir jo nuotraukas?')} onPart={(part)=>setPartModal({project:current,part:part??{id:uid(),name:'',price:0,qty:1,state:'Reikia',url:''}})} onPhoto={async(photo)=>save('photos',photo,'Nuotrauka išsaugota')} onRemovePhoto={id=>deleteRecord('photos',id,'Pašalinti nuotrauką?')} onViewPhoto={setPhotoView} onError={setError}/>}
    {page==='inventory'&&<>
     <div className="section-header"><div><h2>Inventorius<span className="green-dot">.</span></h2></div><button className="primary" onClick={()=>setToolModal(makeTool())}>＋ Pridėti</button></div>
     <div className="metrics two"><article><span>TURIMI</span><strong>{data.tools.filter(x=>x.state==='Turima').length}</strong></article><article><span>PLANUOJAMA / TURIMA SAVIKAINA</span><strong>{money(toolsCost)}</strong></article></div>
     <input className="search-full" aria-label="Ieškoti inventoriaus" placeholder="Ieškoti įrankio…" value={search} onChange={e=>setSearch(e.target.value)}/>
     <section className="panel table-panel"><table><thead><tr><th>Pavadinimas</th><th>Kategorija</th><th>Būsena</th><th>Kiekis</th><th>Kaina</th><th></th></tr></thead><tbody>{data.tools.filter(t=>(t.name+' '+t.category).toLowerCase().includes(search.toLowerCase())).map(t=><tr key={t.id}><td><strong>{t.name}</strong>{t.notes&&<small>{t.notes}</small>}</td><td>{t.category}</td><td><span className={badge(t.state)}>{t.state}</span></td><td>{t.qty}</td><td>{money(t.price*t.qty)}</td><td><button className="ghost" onClick={()=>setToolModal({...t})}>Keisti</button><button className="ghost danger" onClick={()=>deleteRecord('tools',t.id,'Pašalinti šį įrankį?')}>×</button></td></tr>)}</tbody></table>{!data.tools.length&&<Empty title="Tuščias inventorius" description="Įtrauk turimus įrankius ir medžiagas."/>}</section>
    </>}
    {page==='knowledge'&&<>
     <div className="section-header"><div><h2>Žinių bazė<span className="green-dot">.</span></h2></div><button className="primary" onClick={()=>setNoteModal(makeKnowledge())}>＋ Nauja pastaba</button></div>
     <input className="search-full" placeholder="Ieškoti gedimo ar sprendimo…" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Ieškoti žinių bazėje"/>
     {!data.knowledge.length?<section className="panel"><Empty title="Tuščia žinių bazė" description="Nėra pastabų." action={<button className="secondary" onClick={()=>setNoteModal(makeKnowledge())}>Pridėti pastabą</button>}/></section>:<div className="knowledge-grid">{data.knowledge.filter(n=>[n.title,n.device,n.symptom,n.solution].join(' ').toLowerCase().includes(search.toLowerCase())).map(n=><article className="panel knowledge-card" key={n.id}><div className="panel-head"><span className="badge neutral">{n.device||'Bendra'}</span><small>{shortDate(n.created)}</small></div><h3>{n.title}</h3><p className="eyebrow">GEDIMAS / SITUACIJA</p><p>{n.symptom||'—'}</p><p className="eyebrow">SPRENDIMAS</p><p className="preserve">{n.solution||'—'}</p><div className="actions"><button className="secondary" onClick={()=>setNoteModal({...n})}>Keisti</button><button className="ghost danger" onClick={()=>deleteRecord('knowledge',n.id,'Pašalinti pastabą?')}>Pašalinti</button></div></article>)}</div>}
    </>}
    {page==='settings'&&<>
     <div className="section-header"><div><h2>Nustatymai<span className="green-dot">.</span></h2></div></div>
     <section className="panel settings-panel"><h3>Duomenų saugojimas</h3><p>{desktop?'RepairOS saugo įrašus vietinėje SQLite duomenų bazėje. Nėra serverio ar paskyros.':'Naršyklės peržiūra naudoja vietinę naršyklės saugyklą. Desktop versija naudoja SQLite.'}</p><p className="muted">Saugyk atsarginę kopiją prieš perinstaliuodamas programą. Kopijoje yra ir pridėtos nuotraukos.</p><div className="actions"><button className="primary" onClick={exportBackup}>↓ Eksportuoti JSON</button><button className="secondary" onClick={()=>importRef.current?.click()}>↑ Importuoti kopiją</button><input ref={importRef} type="file" accept=".json,application/json" hidden onChange={importBackup}/></div></section>
     <section className="panel settings-panel"><h3>RepairOS 0.1</h3><p>Tauri 2 · Rust · React · TypeScript · SQLite</p><p className="muted">Asmeninis elektronikos remonto žurnalas. Jokios telemetrijos, išorinių API ar debesies.</p></section>
    </>}
    </>}
   </div>
   <footer className="footer"><span>{desktop?'● Lokalus režimas':'● Naršyklės peržiūra'}</span></footer>
  </main>
  {notice&&<div role="status" className="toast">✓ {notice}</div>}
  {projectModal&&<Modal title={data.projects.some(p=>p.id===projectModal.id)?'Keisti remonto informaciją':'Naujas remontas'} onClose={()=>setProjectModal(null)}><form onSubmit={async(e)=>{e.preventDefault();if(!projectModal.name.trim())return;const p={...projectModal,name:projectModal.name.trim()};if(await projectSave(p)){setProjectModal(null);openProject(p)}}}><Field label="Prietaiso pavadinimas"><input required autoFocus value={projectModal.name} onChange={e=>setProjectModal({...projectModal,name:e.target.value})} placeholder="Samsung Galaxy S9"/></Field><div className="form-grid"><Field label="Modelis / spalva"><input value={projectModal.model} onChange={e=>setProjectModal({...projectModal,model:e.target.value})}/></Field><Field label="Kategorija"><select value={projectModal.category} onChange={e=>setProjectModal({...projectModal,category:e.target.value as Project['category']})}>{categories.map(c=><option key={c}>{c}</option>)}</select></Field></div><Field label="Būsena"><select value={projectModal.status} onChange={e=>setProjectModal({...projectModal,status:e.target.value as Status})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Gedimas"><textarea value={projectModal.issue} onChange={e=>setProjectModal({...projectModal,issue:e.target.value})} rows={4}/></Field><Field label="Darbų planas"><textarea value={projectModal.work} onChange={e=>setProjectModal({...projectModal,work:e.target.value})} rows={3}/></Field><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setProjectModal(null)}>Atšaukti</button><button className="primary" disabled={saving}>Išsaugoti</button></div></form></Modal>}
  {partModal&&<Modal title="Remonto detalė" onClose={()=>setPartModal(null)}><form onSubmit={async(e)=>{e.preventDefault();const p=partModal.part;if(!p.name.trim())return;if(await projectSave({...partModal.project,parts:[...partModal.project.parts.filter(x=>x.id!==p.id),p]})){setPartModal(null)}}}><Field label="Detalės pavadinimas"><input autoFocus required value={partModal.part.name} onChange={e=>setPartModal({...partModal,part:{...partModal.part,name:e.target.value}})}/></Field><div className="form-grid"><Field label="Vieneto kaina (€)"><input type="number" min="0" step="0.01" value={partModal.part.price} onChange={e=>setPartModal({...partModal,part:{...partModal.part,price:normalizedNumber(e.target.value)}})}/></Field><Field label="Kiekis"><input type="number" min="1" step="1" value={partModal.part.qty} onChange={e=>setPartModal({...partModal,part:{...partModal.part,qty:Math.max(1,Math.floor(normalizedNumber(e.target.value)))}})}/></Field></div><Field label="Būsena"><select value={partModal.part.state} onChange={e=>setPartModal({...partModal,part:{...partModal.part,state:e.target.value as Part['state']}})}>{['Reikia','Užsakyta','Gauta','Sumontuota'].map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Prekės nuoroda (nebūtina)"><input value={partModal.part.url} placeholder="https://…" onChange={e=>setPartModal({...partModal,part:{...partModal.part,url:e.target.value}})}/></Field><div className="modal-actions"><button className="primary" disabled={saving}>Išsaugoti detalę</button></div></form></Modal>}
  {toolModal&&<Modal title="Inventoriaus įrašas" onClose={()=>setToolModal(null)}><form onSubmit={async(e)=>{e.preventDefault();if(toolModal.name.trim()&&await save('tools',toolModal))setToolModal(null)}}><Field label="Pavadinimas"><input required autoFocus value={toolModal.name} onChange={e=>setToolModal({...toolModal,name:e.target.value})}/></Field><div className="form-grid"><Field label="Kategorija"><input value={toolModal.category} onChange={e=>setToolModal({...toolModal,category:e.target.value})}/></Field><Field label="Būsena"><select value={toolModal.state} onChange={e=>setToolModal({...toolModal,state:e.target.value as ToolItem['state']})}><option>Planuojama</option><option>Turima</option></select></Field><Field label="Vieneto kaina (€)"><input type="number" min="0" step=".01" value={toolModal.price} onChange={e=>setToolModal({...toolModal,price:normalizedNumber(e.target.value)})}/></Field><Field label="Kiekis"><input type="number" min="1" step="1" value={toolModal.qty} onChange={e=>setToolModal({...toolModal,qty:Math.max(1,Math.floor(normalizedNumber(e.target.value)))})}/></Field></div><Field label="Pastabos"><textarea rows={3} value={toolModal.notes} onChange={e=>setToolModal({...toolModal,notes:e.target.value})}/></Field><div className="modal-actions"><button className="primary" disabled={saving}>Išsaugoti</button></div></form></Modal>}
  {noteModal&&<Modal title="Žinių bazės įrašas" onClose={()=>setNoteModal(null)}><form onSubmit={async(e)=>{e.preventDefault();if(noteModal.title.trim()&&await save('knowledge',noteModal))setNoteModal(null)}}><Field label="Pavadinimas"><input required autoFocus value={noteModal.title} onChange={e=>setNoteModal({...noteModal,title:e.target.value})}/></Field><Field label="Prietaisas / tema"><input value={noteModal.device} onChange={e=>setNoteModal({...noteModal,device:e.target.value})}/></Field><Field label="Gedimas arba situacija"><textarea rows={3} value={noteModal.symptom} onChange={e=>setNoteModal({...noteModal,symptom:e.target.value})}/></Field><Field label="Sprendimas, pamoka"><textarea rows={5} value={noteModal.solution} onChange={e=>setNoteModal({...noteModal,solution:e.target.value})}/></Field><div className="modal-actions"><button className="primary" disabled={saving}>Išsaugoti</button></div></form></Modal>}
  {photoView&&<Modal title={photoView.name} onClose={()=>setPhotoView(null)}><img className="full-photo" src={photoView.data} alt={photoView.name}/><p className="muted">{photoView.phase} · {shortDate(photoView.created)}</p></Modal>}
 </div>
}
type DetailProps={project:Project;photos:Photo[];saving:boolean;onBack:()=>void;onEdit:()=>void;onSave:(p:Project,msg?:string)=>Promise<boolean>;onDelete:()=>void;onPart:(p?:Part)=>void;onPhoto:(p:Photo)=>Promise<boolean>;onRemovePhoto:(id:string)=>void;onViewPhoto:(p:Photo)=>void;onError:(s:string)=>void};
function ProjectDetail({project:p,photos,saving,onBack,onEdit,onSave,onDelete,onPart,onPhoto,onRemovePhoto,onViewPhoto,onError}:DetailProps){
 const [task,setTask]=useState(''),[work,setWork]=useState(p.work),[solution,setSolution]=useState(p.solution),[phase,setPhase]=useState<Photo['phase']>('Prieš'),[uploading,setUploading]=useState(false);
 const file=useRef<HTMLInputElement>(null);
 useEffect(()=>{setWork(p.work);setSolution(p.solution)},[p.work,p.solution]);
 async function addTask(e:FormEvent){e.preventDefault();if(!task.trim())return;if(await onSave({...p,tasks:[...p.tasks,{id:uid(),text:task.trim(),done:false}]},'Žingsnis pridėtas'))setTask('')}
 async function addPhoto(e:ChangeEvent<HTMLInputElement>){
  const files=Array.from(e.target.files??[]);e.target.value='';setUploading(true);
  try{for(const f of files){const data=await convertPhoto(f);if(!await onPhoto({id:uid(),projectId:p.id,name:f.name,phase,data,created:now()}))break}}catch(e){onError(String(e))}finally{setUploading(false)}
 }
 return <>
  <button className="back" onClick={onBack}>‹ Visi remontai</button>
  <div className="section-header detail-header"><div><p className="eyebrow">{p.category.toUpperCase()} / {shortDate(p.created)}</p><h2>{p.name}<span className="green-dot">.</span></h2><p className="muted">{p.model||'Modelis nenurodytas'}</p></div><div className="actions"><select aria-label="Remonto būsena" disabled={saving} value={p.status} onChange={e=>onSave({...p,status:e.target.value as Status},'Būsena atnaujinta')}>{statuses.map(s=><option key={s}>{s}</option>)}</select><button className="secondary" onClick={onEdit}>Keisti informaciją</button></div></div>
  <div className="detail-grid">
   <section className="panel detail-panel"><div className="panel-head"><h3>Gedimas</h3><span className={badge(p.status)}>{p.status}</span></div><p className="preserve">{p.issue||'Gedimas dar neužrašytas.'}</p>{p.model.includes('SM-G960F')&&<ExternalLink url="https://www.ifixit.com/Guide/Samsung+Galaxy+S9+Battery+Replacement/116660">iFixit · S9 baterijos keitimo instrukcija ↗</ExternalLink>}</section>
   <section className="panel detail-panel"><div className="panel-head"><h3>Remonto progresas</h3><strong className="green-text">{completed(p)}/{p.tasks.length}</strong></div><div className="progress"><div style={{width:(p.tasks.length?completed(p)/p.tasks.length*100:0)+'%'}}/></div><p className="muted">{money(totalParts(p))} dalių sąmata</p><small>Atnaujinta {shortDate(p.updated)}</small></section>
  </div>
  <div className="detail-grid wide-left">
   <section className="panel detail-panel"><div className="panel-head"><h3>Žingsniai</h3></div>{!p.tasks.length&&<p className="muted">Pridėk remonto žingsnius.</p>}{p.tasks.map(t=><div className="task-row" key={t.id}><label><input disabled={saving} type="checkbox" checked={t.done} onChange={()=>onSave({...p,tasks:p.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)},'Žingsnis atnaujintas')}/><span className={t.done?'done':''}>{t.text}</span></label><button aria-label="Pašalinti žingsnį" disabled={saving} className="ghost danger" onClick={()=>onSave({...p,tasks:p.tasks.filter(x=>x.id!==t.id)})}>×</button></div>)}<form className="inline-form" onSubmit={addTask}><input placeholder="Naujas žingsnis…" value={task} onChange={e=>setTask(e.target.value)}/><button className="secondary" disabled={saving}>＋</button></form></section>
   <section className="panel detail-panel"><div className="panel-head"><h3>Darbo užrašai</h3></div><Field label="Darbų eiga / pastabos"><textarea rows={5} value={work} onChange={e=>setWork(e.target.value)}/></Field><Field label="Rezultatas / ką išmokau"><textarea rows={4} value={solution} onChange={e=>setSolution(e.target.value)}/></Field><button className="secondary" disabled={saving||work===p.work&&solution===p.solution} onClick={()=>onSave({...p,work,solution},'Užrašai išsaugoti')}>Išsaugoti užrašus</button></section>
  </div>
  <section className="panel table-panel"><div className="panel-head padded"><div><h3>Detalės ir išlaidos</h3></div><button className="secondary" onClick={()=>onPart()}>＋ Detalė</button></div>{!p.parts.length?<Empty title="Dalių dar nėra" description="Registruok kiekvieną detalę ir jos savikainą."/>:<table><thead><tr><th>Detalė</th><th>Būsena</th><th>Kiekis</th><th>Kaina</th><th></th></tr></thead><tbody>{p.parts.map(x=><tr key={x.id}><td><strong>{x.name}</strong>{safeUrl(x.url)&&<small><ExternalLink url={safeUrl(x.url)!}>Prekės nuoroda ↗</ExternalLink></small>}</td><td><span className={badge(x.state)}>{x.state}</span></td><td>{x.qty}</td><td>{money(x.price*x.qty)}</td><td><button className="ghost" onClick={()=>onPart(x)}>Keisti</button><button aria-label="Pašalinti detalę" disabled={saving} className="ghost danger" onClick={async()=>{if(await confirmAction('Pašalinti detalę?'))onSave({...p,parts:p.parts.filter(v=>v.id!==x.id)})}}>×</button></td></tr>)}</tbody><tfoot><tr><td colSpan={3}>Iš viso</td><td colSpan={2}>{money(totalParts(p))}</td></tr></tfoot></table>}</section>
  <section className="panel detail-panel"><div className="panel-head"><div><h3>Nuotraukos</h3></div><div className="actions"><select aria-label="Nuotraukos etapas" value={phase} onChange={e=>setPhase(e.target.value as Photo['phase'])}><option>Prieš</option><option>Proceso metu</option><option>Po</option></select><button className="secondary" disabled={uploading||saving} onClick={()=>file.current?.click()}>{uploading?'Keliama…':'＋ Nuotrauka'}</button><input type="file" multiple hidden ref={file} accept="image/jpeg,image/png,image/webp" onChange={addPhoto}/></div></div>{!photos.length?<Empty icon="▧" title="Dar nėra nuotraukų" description="Pridėk prietaiso būklę prieš remontą ir galutinį rezultatą."/>:<div className="photos">{photos.map(x=><article key={x.id}><button className="photo-image" onClick={()=>onViewPhoto(x)}><img alt={x.name} src={x.data} loading="lazy"/></button><div className="photo-info"><span className="badge neutral">{x.phase}</span><button className="ghost danger" aria-label="Pašalinti nuotrauką" onClick={()=>onRemovePhoto(x.id)}>×</button></div></article>)}</div>}</section>
  <div className="delete-row"><button className="ghost danger" onClick={onDelete}>Pašalinti remontą</button></div>
 </>
}
