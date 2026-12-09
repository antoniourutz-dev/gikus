const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const keys = new Set(['patientsRoot','dailyRegister','generalArchive','downloads','tempPending']);
const archiveKeys = new Set(['patientsRoot','dailyRegister','generalArchive']);
function component(name) {
  if(typeof name !== 'string' || !name || name.length>240 || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw Error('Nombre no válido');
  return name;
}
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
class Storage {
  roots = new Map();
  async authorize(key, root) {
    if(!keys.has(key)) throw Error('Destino no válido');
    const actual=await fs.realpath(root);
    if(!(await fs.stat(actual)).isDirectory()) throw Error('Carpeta no válida');
    for(const [other,existing] of this.roots) {
      if(other!==key && archiveKeys.has(key) && archiveKeys.has(other) && path.relative(existing,actual)==='') throw Error('Selecciona tres destinos diferentes');
    }
    this.roots.set(key,actual);
    return actual;
  }
  revoke(key) { this.roots.delete(key); }
  async dir(key, sub, create=false) {
    if(!keys.has(key)||!this.roots.has(key)) throw Error('Autoriza la carpeta');
    const root=this.roots.get(key);
    if(await fs.realpath(root)!==root) throw Error('La carpeta ha cambiado');
    if(sub===undefined) return root;
    if(!archiveKeys.has(key)) throw Error('Subcarpeta no autorizada');
    const target=path.join(root,component(sub));
    if(create) await fs.mkdir(target).catch(e=>{if(e.code!=='EEXIST') throw e;});
    const info=await fs.lstat(target);
    if(!info.isDirectory()||info.isSymbolicLink()||await fs.realpath(target)!==target) throw Error('Subcarpeta no válida');
    return target;
  }
  async list(key,sub) {
    const dir=await this.dir(key,sub);
    return (await fs.readdir(dir,{withFileTypes:true})).filter(e=>!e.isSymbolicLink()&&(e.isDirectory()||e.isFile())).map(e=>({name:e.name,kind:e.isDirectory()?'directory':'file'}));
  }
  async read(key,sub,name) {
    if(!/\.pdf$/i.test(name)) throw Error('Solo PDF');
    const dir=await this.dir(key,sub), target=path.join(dir,component(name));
    const stat=await fs.lstat(target);
    if(!stat.isFile()||stat.isSymbolicLink()||await fs.realpath(target)!==target||stat.size>100*1024*1024) throw Error('PDF no válido');
    return {bytes:await fs.readFile(target),lastModified:stat.mtimeMs};
  }
  async write(key,sub,name,bytes,expected) {
    if(!archiveKeys.has(key)||!/\.pdf$/i.test(name)||!(bytes instanceof Uint8Array)||bytes.length>100*1024*1024||digest(bytes)!==expected) throw Error('PDF no válido');
    const dir=await this.dir(key,sub,true), target=path.join(dir,component(name));
    const verify=async()=>{
      const saved=await this.read(key,sub,name);
      const hash=digest(saved.bytes);
      return hash===expected&&saved.bytes.length===bytes.length?{success:true,verifiedSha256:hash}:{success:false,alreadyExists:true,errorMessage:'El documento ya existe. No hemos sobrescrito el archivo.'};
    };
    try { return await verify(); } catch(e) { if(e.code!=='ENOENT') throw e; }
    const tmp=path.join(dir,'.gikus-'+crypto.randomUUID()+'.tmp');
    try {
      await fs.writeFile(tmp,bytes,{flag:'wx'});
      // Hard link publishes a complete file exclusively, never replacing a concurrent file.
      await fs.link(tmp,target).catch(e=>{if(e.code!=='EEXIST') throw e;});
      return await verify();
    } finally { await fs.unlink(tmp).catch(()=>{}); }
  }
}
module.exports={Storage,component};
