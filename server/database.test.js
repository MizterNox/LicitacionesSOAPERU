import test from 'node:test';
import assert from 'node:assert/strict';
import {hydrate,records,persist,connectDatabase} from './database.js';
test('production refuses memory-only storage',()=>assert.throws(()=>connectDatabase({NODE_ENV:'production'}),/DATABASE_URL/));
test('empty database has no demo records and no fake ETL',()=>{
 const state=hydrate([]); assert.equal(state.users.length,0); assert.equal(state.tenders.length,0);
 assert.equal(state.savedFilters.length,0); assert.equal(state.ultimoEstadoEtl.status,'not_configured');
});
test('hydration preserves records and generates IDs above existing values',()=>{
 const state=hydrate([{collection:'users',id:'9',data:{id:9,email:'a@example.com'}},
 {collection:'savedFilters',id:'14',data:{id:14,user_id:9}}]);
 assert.equal(state.nextUserId(),10); assert.equal(state.nextFilterId(),15);
 assert.equal(state.users[0].email,'a@example.com');
});
test('persistence writes only changes and deletions with parameterized values',async()=>{
 const state=hydrate([{collection:'users',id:'1',data:{id:1,email:'old@example.com'}}]);
 const before=records(state); state.users=[]; state.savedFilters.push({id:1,user_id:1,nombre:"x' OR 1=1"});
 const queries=[]; await persist({query:async(...args)=>queries.push(args)},before,state);
 assert.equal(queries.length,2); assert.match(queries[0][0],/^delete/);
 assert.match(queries[1][0],/^insert/); assert.equal(queries[1][1][0],'savedFilters');
 assert.equal(JSON.parse(queries[1][1][2]).nombre,"x' OR 1=1");
});
