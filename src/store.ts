import Database from '@tauri-apps/plugin-sql';
import { isTauri } from '@tauri-apps/api/core';
import type {Data, Kind} from './model';
import { seed } from './model';

export const desktop=isTauri();
const key='repairos-preview-v1';
type Row={kind:Kind;id:string;payload:string};
const kinds:Kind[]=['projects','tools','knowledge','photos'];
const empty=():Data=>({projects:[],tools:[],knowledge:[],photos:[]});
let db:Database|undefined;
let preview:Data;
let writeQueue:Promise<unknown>=Promise.resolve();
function queue<T>(task:()=>Promise<T>):Promise<T>{
 const result=writeQueue.then(task);
 writeQueue=result.catch(()=>undefined);
 return result;
}
async function connection(){return db??=await Database.load('sqlite:repairos.db')}
export async function initialise():Promise<Data>{
 if(!desktop){
  const existing=localStorage.getItem(key);
  preview=existing?JSON.parse(existing) as Data:seed();
  localStorage.setItem(key,JSON.stringify(preview));
  return structuredClone(preview);
 }
 const sql=await connection();
 const marker=await sql.select<{value:string}[]>("SELECT value FROM settings WHERE key='seeded'");
 if(!marker.length){
  const data=seed();
  for(const kind of kinds)for(const record of data[kind])await sql.execute("INSERT OR IGNORE INTO records(kind,id,payload) VALUES ($1,$2,$3)",[kind,record.id,JSON.stringify(record)]);
  await sql.execute("INSERT OR IGNORE INTO settings(key,value) VALUES ('seeded','1')");
 }
 const rows=await sql.select<Row[]>("SELECT kind,id,payload FROM records ORDER BY rowid");
 const data=empty();
 for(const row of rows)if(kinds.includes(row.kind))(data[row.kind] as unknown[]).push(JSON.parse(row.payload));
 return data;
}
export function put<K extends Kind>(kind:K,record:Data[K][number]):Promise<void>{
 return queue(async()=>{
  if(!desktop){
   const next=structuredClone(preview);
   const arr=next[kind] as {id:string}[];
   const i=arr.findIndex(x=>x.id===record.id);
   if(i<0)arr.push(structuredClone(record));else arr[i]=structuredClone(record);
   localStorage.setItem(key,JSON.stringify(next));preview=next;
  } else {
   const sql=await connection();
   await sql.execute("INSERT INTO records(kind,id,payload) VALUES ($1,$2,$3) ON CONFLICT(kind,id) DO UPDATE SET payload=excluded.payload",[kind,record.id,JSON.stringify(record)]);
  }
 });
}
export function remove(kind:Kind,id:string):Promise<void>{
 return queue(async()=>{
  if(!desktop){
   const next=structuredClone(preview);
   (next[kind] as {id:string}[])=next[kind].filter(x=>x.id!==id);
   if(kind==='projects')next.photos=next.photos.filter(p=>p.projectId!==id);
   localStorage.setItem(key,JSON.stringify(next));preview=next;
  }else{
   const sql=await connection();
   if(kind==='projects')await sql.execute("DELETE FROM records WHERE kind='photos' AND json_extract(payload,'$.projectId')=$1",[id]);
   await sql.execute("DELETE FROM records WHERE kind=$1 AND id=$2",[kind,id]);
  }
 });
}
// Import merges unique ids; never deletes an existing record.
export async function mergeBackup(data:Data):Promise<void>{
 for(const kind of kinds)for(const record of data[kind])await put(kind,record);
}
