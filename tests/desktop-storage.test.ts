import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {Storage,component}=createRequire(import.meta.url)('../desktop/storage.cjs');
test('portable storage restricts roots and verifies immutable copies', async()=>{
 const root=await mkdtemp(join(tmpdir(),'gikus-test-'));
 try{
 const storage=new Storage();
 const locations=['patientsRoot','dailyRegister','generalArchive'];
 for(const key of locations){const dir=join(root,key);await mkdir(dir);await storage.authorize(key,dir);}
 await assert.rejects(storage.authorize('dailyRegister',join(root,'patientsRoot')));
 const bytes=Buffer.from('%PDF-1.7 synthetic');const hash=createHash('sha256').update(bytes).digest('hex');
 for(const key of locations){
   const sub=key==='generalArchive'?undefined:'000123 - PRUEBA';
   assert.equal((await storage.write(key,sub,'BIHOTZ CIC 000123.pdf',bytes,hash)).success,true);
   assert.equal((await storage.write(key,sub,'BIHOTZ CIC 000123.pdf',bytes,hash)).success,true);
   assert.deepEqual(await readFile(join(root,key,...(sub?[sub]:[]),'BIHOTZ CIC 000123.pdf')),bytes);
   const other=Buffer.from('%PDF-1.7 different');
   assert.equal((await storage.write(key,sub,'BIHOTZ CIC 000123.pdf',other,createHash('sha256').update(other).digest('hex'))).alreadyExists,true);
 }
 await assert.rejects(storage.write('downloads',undefined,'test.pdf',bytes,hash));
 await assert.rejects(storage.write('patientsRoot','../escape','test.pdf',bytes,hash));
 await assert.rejects(storage.write('patientsRoot',undefined,'test.pdf',bytes,'invalid'));
 for(const name of ['..','CON.pdf','a/b','a\\b','foo:bar','foo.']) assert.throws(()=>component(name));
 if(process.platform!=='win32'){
   await symlink(join(root,'dailyRegister'),join(root,'patientsRoot','link'),'dir');
   await assert.rejects(storage.write('patientsRoot','link','test.pdf',bytes,hash));
 }
 }finally{await rm(root,{recursive:true,force:true});}
});
