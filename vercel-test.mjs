import assert from 'node:assert/strict';
import {dispatch,makeD1} from './.vercel/output/functions/bot.func/serve.mjs';
import {DatabaseSync} from 'node:sqlite';
import schema from './.vercel/output/functions/bot.func/schema.mjs';
const empty={};
let r=await dispatch(new Request('https://example.vercel.app/'),empty);
assert.equal(r.status,200);assert.match(await r.text(),/Deployment setup required/);
r=await dispatch(new Request('https://example.vercel.app/api/health'),empty);
assert.equal((await r.json()).status,'setup_required');
r=await dispatch(new Request('https://example.vercel.app/api/admin',{headers:{'oai-authenticated-user-id':'fake'}}),empty);
assert.equal(r.status,503);
const sql=new DatabaseSync(':memory:');
const fetcher=async(u,opts)=>{
 const b=JSON.parse(opts.body),out=[];
 for(const q of b.batch||[b]){
  if(q.params?.length===0||!q.params){if(q.sql.includes(';')){sql.exec(q.sql);out.push({results:[],meta:{changes:0},success:true});continue;}}
  const s=sql.prepare(q.sql);
  if(/^\s*(SELECT|PRAGMA)/i.test(q.sql))out.push({results:s.all(...q.params),meta:{},success:true});
  else out.push({results:[],meta:{changes:Number(s.run(...q.params).changes)},success:true});
 }
 return Response.json({result:out,success:true});
};
const db=makeD1({CF_ACCOUNT_ID:'test',CF_D1_DATABASE_ID:'test',CF_D1_TOKEN:'mock'},fetcher);
await db.exec(schema);
assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM saas_accounts').first()).n,0);
await db.prepare('INSERT INTO saas_accounts(id, email, name, created, updated) VALUES(?,?,?,?,?)').bind('u','u@example.test','User','now','now').run();
assert.equal((await db.prepare('SELECT email FROM saas_accounts WHERE id=?').bind('u').first()).email,'u@example.test');
await db.batch([db.prepare('UPDATE saas_accounts SET name=? WHERE id=?').bind('New','u')]);
assert.equal((await db.prepare('SELECT name FROM saas_accounts WHERE id=?').bind('u').first()).name,'New');
console.log('PASS: setup page, health endpoint, missing-config lock, real SQLite schema via mock D1 HTTP, prepared reads/writes, batch and no default admin.');
