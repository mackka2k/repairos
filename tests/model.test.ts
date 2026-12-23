import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,totalParts,completed,isBackup,safeUrl,normalizedNumber} from '../src/model.ts';
test('S9 plan contains actual chosen parts and planned tools',()=>{
 const d=seed();
 assert.equal(d.projects[0].model,'SM-G960F · Midnight Black');
 assert.equal(totalParts(d.projects[0]),24.72);
 assert.equal(completed(d.projects[0]),0);
 assert.equal(Math.round((totalParts(d.projects[0])+d.tools.reduce((sum,t)=>sum+t.price*t.qty,0))*100),12662);
 assert(d.tools.every(t=>t.state==='Planuojama'));
});
test('backup validation rejects malformed records and image URLs',()=>{
 const data=seed();
 assert(isBackup({format:'RepairOS',version:1,data}));
 assert(!isBackup({format:'RepairOS',version:2,data}));
 assert(!isBackup({format:'RepairOS',version:1,data:{...data,tools:[{id:'a'}]}}));
 assert(!isBackup({format:'RepairOS',version:1,data:{...data,photos:[{id:'a',projectId:'b',name:'x',phase:'Prieš',created:'x',data:'javascript:alert(1)'}]}}));
});
test('URL and price validation',()=>{
 assert.equal(safeUrl('javascript:alert(1)'),null);
 assert.equal(safeUrl('https://example.com/'),'https://example.com/');
 assert.equal(normalizedNumber('12,50'),12.5);
 assert.equal(normalizedNumber('-1'),0);
 assert.equal(normalizedNumber('abc'),0);
});
