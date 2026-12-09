import type { AuthorizedFolderKey, WriteFileResult } from './FileSystemService';

interface DesktopBridge {
  authorize(key: AuthorizedFolderKey): Promise<string | null>;
  revoke(key: AuthorizedFolderKey): Promise<void>;
  list(key: AuthorizedFolderKey, sub?: string): Promise<Array<{name:string;kind:'file'|'directory'}>>;
  directory(key: AuthorizedFolderKey, sub: string, create: boolean): Promise<boolean>;
  read(key: AuthorizedFolderKey, sub: string | undefined, name: string): Promise<{bytes:Uint8Array;lastModified:number}>;
  write(key: AuthorizedFolderKey, sub: string | undefined, name: string, bytes: Uint8Array, hash: string): Promise<Pick<WriteFileResult,'success'|'alreadyExists'|'verifiedSha256'|'errorMessage'>>;
}
export const desktopBridge = (): DesktopBridge|undefined => typeof window==='undefined'?undefined:(window as Window & {gikusDesktop?:DesktopBridge}).gikusDesktop;

export function desktopDirectory(key: AuthorizedFolderKey, name: string, sub?: string) {
  const bridge=desktopBridge()!;
  return {
    name,
    async *entries(): AsyncIterableIterator<[string,{name:string;kind:'file'|'directory'}]> {
      for(const entry of await bridge.list(key,sub)) {
        if(entry.kind==='directory'||/\.pdf$/i.test(entry.name)) yield [entry.name,entry];
      }
    },
    async getDirectoryHandle(child:string, options?:{create?:boolean}) {
      if(sub!==undefined) throw new Error('No se permiten subcarpetas anidadas');
      await bridge.directory(key,child,options?.create===true);
      return desktopDirectory(key,child,child);
    },
    async getFileHandle(fileName:string) {
      return {
        name:fileName,kind:'file' as const,
        async getFile() {
          const {bytes,lastModified}=await bridge.read(key,sub,fileName);
          return new File([new Uint8Array(bytes)],fileName,{type:'application/pdf',lastModified});
        },
        async createWritable(): Promise<never> { throw new Error('Utiliza la escritura verificada'); }
      };
    }
  };
}
