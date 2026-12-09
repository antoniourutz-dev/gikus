const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('gikusDesktop',{
  authorize:key=>ipcRenderer.invoke('gikus:authorize',key),
  revoke:key=>ipcRenderer.invoke('gikus:revoke',key),
  list:(key,sub)=>ipcRenderer.invoke('gikus:list',key,sub),
  directory:(key,sub,create)=>ipcRenderer.invoke('gikus:directory',key,sub,create),
  read:(key,sub,name)=>ipcRenderer.invoke('gikus:read',key,sub,name),
  write:(key,sub,name,bytes,hash)=>ipcRenderer.invoke('gikus:write',key,sub,name,bytes,hash)
});
