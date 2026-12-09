const {app,BrowserWindow,dialog,ipcMain,protocol,session,shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const {Storage}=require('./storage.cjs');
const storage=new Storage();
const origin='gikus://app';
protocol.registerSchemesAsPrivileged([{scheme:'gikus',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,codeCache:true}}]);
app.setName('GIKUS');
app.setPath('userData',path.join(process.env.LOCALAPPDATA || app.getPath('appData'),'GIKUS'));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.gz':'application/octet-stream'};
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-src 'none'";
let win;
function handle(name,fn){
 ipcMain.handle('gikus:'+name,async(event,...args)=>{
   if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame || !event.senderFrame.url.startsWith(origin+'/')) throw Error('Origen no autorizado');
   return fn(...args);
 });
}
app.whenReady().then(async()=>{
 const dist=path.resolve(__dirname,'../dist');
 protocol.handle('gikus',async request=>{
  try{
   const url=new URL(request.url);
   if(url.host!=='app') return new Response(null,{status:403});
   const file=path.resolve(dist,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
   const relative=path.relative(dist,file);
   if(relative.startsWith('..')||path.isAbsolute(relative)) return new Response(null,{status:403});
   return new Response(await fs.readFile(file),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp}});
  }catch{return new Response(null,{status:404});}
 });
 session.defaultSession.webRequest.onBeforeRequest((details,cb)=>cb({cancel:!(details.url.startsWith(origin+'/')||/^(blob:|data:)/.test(details.url))}));
 session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 session.defaultSession.setPermissionCheckHandler(()=>false);
 handle('authorize',async key=>{
   const result=await dialog.showOpenDialog(win,{properties:['openDirectory'],title:'Seleccionar carpeta de GIKUS'});
   return result.canceled?null:storage.authorize(key,result.filePaths[0]);
 });
 handle('revoke',key=>storage.revoke(key));
 handle('list',(key,sub)=>storage.list(key,sub));
 handle('directory',async(key,sub,create)=>{await storage.dir(key,sub,create===true);return true;});
 handle('read',(key,sub,name)=>storage.read(key,sub,name));
 handle('write',(key,sub,name,bytes,hash)=>storage.write(key,sub,name,bytes,hash));
 win=new BrowserWindow({width:1200,height:850,minWidth:800,minHeight:600,autoHideMenuBar:true,title:'GIKUS',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.setWindowOpenHandler(({url})=>{
   try {const u=new URL(url);if(u.protocol==='https:'&&!u.username&&!u.password) void shell.openExternal(u.href).catch(()=>{});}catch{}
   return {action:'deny'};
 });
 await win.loadURL(origin+'/');
});
app.on('window-all-closed',()=>app.quit());
