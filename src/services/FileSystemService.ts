import type {
  AppConfiguration,
  FolderAuthorizationState,
  FolderConflictInfo,
} from '../types/bihotz';
import { computeSha256 } from './IntegrityService';
import { desktopBridge, desktopDirectory } from './DesktopStorage';
import { ValidationService } from './ValidationService';

export type AuthorizedFolderKey = keyof FolderAuthorizationState;

interface FileSystemDirectoryHandleLike {
  name: string;
  entries(): AsyncIterableIterator<[string, FileSystemHandleLike]>;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemDirectoryHandleLike>;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemFileHandleLike>;
}

interface FileSystemHandleLike {
  kind: 'file' | 'directory';
  name: string;
}

interface FileSystemFileHandleLike extends FileSystemHandleLike {
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(data: Uint8Array | Blob): Promise<void>;
    close(): Promise<void>;
  }>;
}

interface WindowWithFsApi extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandleLike>;
}

export interface WriteFileResult {
  success: boolean;
  alreadyExists?: boolean;
  verifiedSha256?: string;
  storageAdapter: 'file_system_api' | 'demo_sandbox';
  errorMessage?: string;
  fullVirtualPath: string;
}

interface VirtualFileRecord {
  name: string;
  bytes: Uint8Array;
  sha256: string;
  savedAt: string;
}

/**
 * Dual-mode FileSystemService:
 * 1) Uses the browser's real File System Access API when authorized by the user
 *    (prepared to swap cleanly to Electron IPC / Node fs on desktop).
 * 2) Uses an explicitly labeled in-memory Demo Sandbox adapter when in Demo Mode
 *    only; real mode always fails closed if authorization is unavailable.
 */
class FileSystemServiceImpl {
  private realHandles: Partial<Record<AuthorizedFolderKey, FileSystemDirectoryHandleLike>> = {};

  // Demo sandbox virtual tree: rootKey -> folderPath -> fileName -> VirtualFileRecord
  private virtualFolders = new Map<string, Map<string, VirtualFileRecord>>();

  // Pre-seeded realistic demo folders to test existing CIC conflict detection!
  private seededDemoInitialized = false;

  // Demo fault-injection toggles for testing partial archive failure & recovery
  private simulatedFailures = new Set<'patient_folder' | 'daily_folder' | 'general_archive'>();

  constructor() {
    this.ensureDemoSeed();
  }

  private ensureDemoSeed() {
    if (this.seededDemoInitialized) return;
    this.seededDemoInitialized = true;
    // Pre-existing synthetic folder for CIC 000123456 so user can experience conflict detection if desired
    this.virtualFolders.set('patientsRoot/000123456 - ANA MARTÍNEZ GARCÍA', new Map());
    // Pre-existing folder with different name on CIC 004892103 to test identity mismatch if desired
    this.virtualFolders.set('patientsRoot/000007419 - MARÍA DEL CARMEN LÓPEZ DE LA FUENTE', new Map());
  }

  isFileSystemApiSupported(): boolean {
    return Boolean(desktopBridge()) || (typeof window !== 'undefined' && typeof (window as WindowWithFsApi).showDirectoryPicker === 'function');
  }

  getAuthorizationState(): FolderAuthorizationState {
    return {
      patientsRoot: Boolean(this.realHandles.patientsRoot),
      dailyRegister: Boolean(this.realHandles.dailyRegister),
      generalArchive: Boolean(this.realHandles.generalArchive),
      downloads: Boolean(this.realHandles.downloads),
      tempPending: Boolean(this.realHandles.tempPending),
    };
  }

  getAuthorizedFolderName(key: AuthorizedFolderKey): string | null {
    return this.realHandles[key]?.name ?? null;
  }

  async authorizeDirectory(key: AuthorizedFolderKey): Promise<{ ok: boolean; folderName?: string; error?: string }> {
    const bridge = desktopBridge();
    if (bridge) {
      try {
        const path = await bridge.authorize(key);
        if (!path) return { ok: false };
        this.realHandles[key] = desktopDirectory(key, path);
        return { ok: true, folderName: path };
      } catch {
        return { ok: false, error: 'No se pudo autorizar la carpeta. Comprueba los permisos y elige destinos distintos.' };
      }
    }
    const win = window as WindowWithFsApi;
    if (!win.showDirectoryPicker) {
      return {
        ok: false,
        error:
          'Este navegador no permite vincular carpetas directamente. La función completa estará disponible en Chrome/Edge o en la versión de escritorio.',
      };
    }

    try {
      const handle = await win.showDirectoryPicker({
        id: `bihotz_${key}`,
        mode: key === 'downloads' ? 'read' : 'readwrite',
      });
      this.realHandles[key] = handle;
      return { ok: true, folderName: handle.name };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        return { ok: false };
      }
      return {
        ok: false,
        error:
          'No se pudo autorizar la carpeta en esta ventana. Si estás en una vista embebida, utiliza el modo demostración o abre la aplicación en una pestaña independiente.',
      };
    }
  }

  revokeDirectory(key: AuthorizedFolderKey): void {
    delete this.realHandles[key];
    void desktopBridge()?.revoke(key);
  }

  // Demo failure simulation controls
  setSimulatedFailure(
    dest: 'patient_folder' | 'daily_folder' | 'general_archive',
    shouldFail: boolean
  ): void {
    if (shouldFail) this.simulatedFailures.add(dest);
    else this.simulatedFailures.delete(dest);
  }

  hasSimulatedFailure(dest: 'patient_folder' | 'daily_folder' | 'general_archive'): boolean {
    return this.simulatedFailures.has(dest);
  }

  /**
   * Checks whether a folder starting with or containing the same CIC already exists
   * in the patients root directory, to prevent duplicates and detect identity conflicts.
   */
  async findExistingPatientFolderByCic(
    cic: string,
    expectedName: string,
    isDemoMode: boolean
  ): Promise<FolderConflictInfo | null> {
    const cleanCic = cic.trim();
    if (!cleanCic) return null;

    const folderNames: string[] = [];

    if (!isDemoMode && !this.realHandles.patientsRoot) throw new Error("Autoriza la carpeta de pacientes.");
    if (!isDemoMode && this.realHandles.patientsRoot) {
      try {
        for await (const [name, handle] of this.realHandles.patientsRoot.entries()) {
          if (handle.kind === 'directory') {
            folderNames.push(name);
          }
        }
      } catch {
        throw new Error("No se pudo comprobar la carpeta de pacientes.");
      }
    } else {
      for (const fullKey of this.virtualFolders.keys()) {
        if (fullKey.startsWith('patientsRoot/')) {
          folderNames.push(fullKey.slice('patientsRoot/'.length));
        }
      }
    }

    // Look for an exact CIC token match (avoiding partial substring matches like 123 inside 000123456)
    const cicRegex = new RegExp(`(^|[^0-9])${cleanCic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^0-9]|$)`);
    const matches = folderNames.filter((name) => cicRegex.test(name));
    if (matches.length > 1) throw new Error("Hay varias carpetas con el mismo CIC.");
    const match = matches[0];

    if (!match) return null;

    const extractedExistingName = match
      .replace(cleanCic, '')
      .replace(/^[\s\-–_]+/, '')
      .replace(/[\s\-–_]+$/, '')
      .trim();

    const isSamePatientName = ValidationService.areNamesEquivalent(
      extractedExistingName,
      expectedName
    );

    return {
      existingFolderName: match,
      existingCic: cleanCic,
      existingPatientName: extractedExistingName || match,
      isSamePatientName,
      confirmedReuse: false,
    };
  }

  /**
   * Creates (or reuses) a subdirectory and writes exact unmodified PDF bytes,
   * never overwriting silently, then reads back and verifies SHA-256 integrity.
   */
  async writeAndVerifyPdf(params: {
    rootKey: 'patientsRoot' | 'dailyRegister' | 'generalArchive';
    subFolderName?: string;
    fileName: string;
    bytes: Uint8Array;
    expectedSha256: string;
    config: AppConfiguration;
    isDemoMode: boolean;
    destinationTag?: 'patient_folder' | 'daily_folder' | 'general_archive';
  }): Promise<WriteFileResult> {
    const {
      rootKey,
      subFolderName,
      fileName,
      bytes,
      expectedSha256,
      config,
      isDemoMode,
      destinationTag,
    } = params;

    const basePath = desktopBridge() && !isDemoMode ? (this.realHandles[rootKey]?.name ?? config.folders[rootKey]) : config.folders[rootKey];
    const fullDisplayPath = subFolderName ? `${basePath}\\${subFolderName}` : basePath;

    // Demo simulated failure hook (so user can verify partial preservation + single retry)
    if (isDemoMode && destinationTag && this.simulatedFailures.has(destinationTag)) {
      return {
        success: false,
        storageAdapter: 'demo_sandbox',
        fullVirtualPath: fullDisplayPath,
        errorMessage:
          'No podemos acceder a una de las carpetas de destino. Comprueba la conexión y pulsa Reintentar.',
      };
    }

    if (!isDemoMode && !this.realHandles[rootKey]) return { success: false, storageAdapter: "file_system_api", fullVirtualPath: fullDisplayPath, errorMessage: "Autoriza la carpeta de destino en Configuración." };
    const useRealFs = !isDemoMode && Boolean(this.realHandles[rootKey]);

    if (useRealFs && this.realHandles[rootKey]) {
      try {
        const bridge = desktopBridge();
        if (bridge) return { ...(await bridge.write(rootKey, subFolderName, fileName, bytes, expectedSha256)), storageAdapter: 'file_system_api', fullVirtualPath: fullDisplayPath };
        let targetDir = this.realHandles[rootKey]!;
        if (subFolderName) {
          targetDir = await targetDir.getDirectoryHandle(subFolderName, { create: true });
        }

        // Prevent silent overwrite: check if file already exists
        let exists = false;
        try {
          await targetDir.getFileHandle(fileName, { create: false });
          exists = true;
        } catch (error) {
          if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
          exists = false;
        }

        if (exists) {
          const existing = await (await targetDir.getFileHandle(fileName)).getFile();
          const digest = await computeSha256(new Uint8Array(await existing.arrayBuffer()));
          if (digest === expectedSha256 && existing.size === bytes.byteLength) return {
            success: true, verifiedSha256: digest, storageAdapter: 'file_system_api', fullVirtualPath: fullDisplayPath
          };
          return {
            success: false,
            alreadyExists: true,
            storageAdapter: 'file_system_api',
            fullVirtualPath: fullDisplayPath,
            errorMessage: 'Este documento ya existe. No hemos sobrescrito el archivo.',
          };
        }

        // Write immutable original bytes
        const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        const exactCopy = new Uint8Array(bytes.byteLength);
        exactCopy.set(bytes);
        await writable.write(exactCopy);
        await writable.close();

        // Read back and verify integrity via SHA-256
        const savedFile = await fileHandle.getFile();
        const savedBuf = new Uint8Array(await savedFile.arrayBuffer());
        const verifiedSha256 = await computeSha256(savedBuf);

        if (verifiedSha256 !== expectedSha256 || savedBuf.byteLength !== bytes.byteLength) {
          return {
            success: false,
            storageAdapter: 'file_system_api',
            fullVirtualPath: fullDisplayPath,
            errorMessage:
              'La comprobación de integridad del archivo copiado no coincide. Pulsa Reintentar.',
          };
        }

        return {
          success: true,
          verifiedSha256,
          storageAdapter: 'file_system_api',
          fullVirtualPath: fullDisplayPath,
        };
      } catch {
        return {
          success: false,
          storageAdapter: 'file_system_api',
          fullVirtualPath: fullDisplayPath,
          errorMessage:
            'No podemos acceder a una de las carpetas de destino. Comprueba los permisos y pulsa Reintentar.',
        };
      }
    }

    // Virtual / Demo Sandbox Adapter (clearly identified to the user)
    const folderKey = subFolderName ? `${rootKey}/${subFolderName}` : rootKey;
    if (!this.virtualFolders.has(folderKey)) {
      this.virtualFolders.set(folderKey, new Map());
    }
    const folder = this.virtualFolders.get(folderKey)!;

    if (folder.has(fileName)) {
      const existing = folder.get(fileName)!;
      if (existing.sha256 === expectedSha256 && existing.bytes.byteLength === bytes.byteLength) return {
        success: true, verifiedSha256: existing.sha256, storageAdapter: 'demo_sandbox', fullVirtualPath: fullDisplayPath
      };
      return {
        success: false,
        alreadyExists: true,
        storageAdapter: 'demo_sandbox',
        fullVirtualPath: fullDisplayPath,
        errorMessage: 'Este documento ya existe. No hemos sobrescrito el archivo.',
      };
    }

    const storedCopy = new Uint8Array(bytes.byteLength);
    storedCopy.set(bytes);
    const verifiedSha256 = await computeSha256(storedCopy);

    if (verifiedSha256 !== expectedSha256) {
      return {
        success: false,
        storageAdapter: 'demo_sandbox',
        fullVirtualPath: fullDisplayPath,
        errorMessage: 'No se pudo verificar la integridad de la copia. Pulsa Reintentar.',
      };
    }

    folder.set(fileName, {
      name: fileName,
      bytes: storedCopy,
      sha256: verifiedSha256,
      savedAt: new Date().toISOString(),
    });

    return {
      success: true,
      verifiedSha256,
      storageAdapter: 'demo_sandbox',
      fullVirtualPath: fullDisplayPath,
    };
  }

  /**
   * Creates (or reuses if already present) the daily folder using "BIHOTZ DD-MM-AAAA"
   * (or the configured daily folder template) for the current day.
   */
  async createTodayBihotzFolder(
    config: AppConfiguration,
    isDemoMode: boolean,
    customFolderName?: string
  ): Promise<{
    success: boolean;
    alreadyExisted: boolean;
    folderName: string;
    fullPath: string;
    storageAdapter: 'file_system_api' | 'demo_sandbox';
    errorMessage?: string;
  }> {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = String(now.getFullYear());
    const folderName = customFolderName || `BIHOTZ ${dd}-${mm}-${yyyy}`;
    const fullPath = `${config.folders.dailyRegister}\\${folderName}`;

    if (!isDemoMode && !this.realHandles.dailyRegister) return { success: false, alreadyExisted: false, folderName, fullPath, storageAdapter: "file_system_api", errorMessage: "Autoriza la carpeta diaria en Configuración." };
    const useRealFs = !isDemoMode && Boolean(this.realHandles.dailyRegister);

    if (useRealFs && this.realHandles.dailyRegister) {
      try {
        let alreadyExisted = false;
        try {
          await this.realHandles.dailyRegister.getDirectoryHandle(folderName, { create: false });
          alreadyExisted = true;
        } catch {
          alreadyExisted = false;
        }
        await this.realHandles.dailyRegister.getDirectoryHandle(folderName, { create: true });
        return {
          success: true,
          alreadyExisted,
          folderName,
          fullPath,
          storageAdapter: 'file_system_api',
        };
      } catch {
        return {
          success: false,
          alreadyExisted: false,
          folderName,
          fullPath,
          storageAdapter: 'file_system_api',
          errorMessage:
            'No se pudo crear la carpeta diaria en el directorio autorizado. Comprueba los permisos en Configuración.',
        };
      }
    }

    const folderKey = `dailyRegister/${folderName}`;
    const alreadyExisted = this.virtualFolders.has(folderKey);
    if (!alreadyExisted) {
      this.virtualFolders.set(folderKey, new Map());
    }

    return {
      success: true,
      alreadyExisted,
      folderName,
      fullPath,
      storageAdapter: 'demo_sandbox',
    };
  }

  /**
   * Lists files stored in a created folder, reading from the real File System Access API
   * directory when authorized or from the demo sandbox otherwise.
   */
  async listFolderContents(
    rootKey: 'patientsRoot' | 'dailyRegister' | 'generalArchive',
    subFolderName: string | undefined,
    isDemoMode: boolean
  ): Promise<{
    storageAdapter: 'file_system_api' | 'demo_sandbox';
    files: Array<{
      name: string;
      sizeBytes: number;
      sha256?: string;
      savedAt?: string;
      bytes?: Uint8Array;
    }>;
  }> {
    if (!isDemoMode && !this.realHandles[rootKey]) return { storageAdapter: "file_system_api", files: [] };
    const useRealFs = !isDemoMode && Boolean(this.realHandles[rootKey]);

    if (useRealFs && this.realHandles[rootKey]) {
      try {
        let targetDir = this.realHandles[rootKey]!;
        if (subFolderName) {
          targetDir = await targetDir.getDirectoryHandle(subFolderName, { create: false });
        }

        const files: Array<{
          name: string;
          sizeBytes: number;
          savedAt?: string;
          bytes?: Uint8Array;
        }> = [];

        for await (const [name, entry] of targetDir.entries()) {
          if (entry.kind === 'file') {
            const fh = await targetDir.getFileHandle(name);
            const file = await fh.getFile();
            const buf = new Uint8Array(await file.arrayBuffer());
            files.push({
              name,
              sizeBytes: file.size,
              savedAt: new Date(file.lastModified).toISOString(),
              bytes: buf,
            });
          }
        }

        return { storageAdapter: 'file_system_api', files };
      } catch {
        return { storageAdapter: 'file_system_api', files: [] };
      }
    }

    const folderKey = subFolderName ? `${rootKey}/${subFolderName}` : rootKey;
    const folder = this.virtualFolders.get(folderKey);
    if (!folder) {
      return { storageAdapter: 'demo_sandbox', files: [] };
    }

    return {
      storageAdapter: 'demo_sandbox',
      files: Array.from(folder.values()).map((rec) => ({
        name: rec.name,
        sizeBytes: rec.bytes.byteLength,
        sha256: rec.sha256,
        savedAt: rec.savedAt,
        bytes: rec.bytes,
      })),
    };
  }

  /**
   * Lists files stored in the demo virtual sandbox synchronously.
   */
  listVirtualFolderContents(
    rootKey: 'patientsRoot' | 'dailyRegister' | 'generalArchive',
    subFolderName?: string
  ): Array<{ name: string; sizeBytes: number; sha256: string; savedAt: string }> {
    const folderKey = subFolderName ? `${rootKey}/${subFolderName}` : rootKey;
    const folder = this.virtualFolders.get(folderKey);
    if (!folder) return [];
    return Array.from(folder.values()).map((rec) => ({
      name: rec.name,
      sizeBytes: rec.bytes.byteLength,
      sha256: rec.sha256,
      savedAt: rec.savedAt,
    }));
  }

  /**
   * Helper for assisted handoff: downloads a copy of a prepared PDF to the user's computer
   * with the exact configured filename (never alters the PDF bytes).
   */
  downloadPdfLocally(bytes: Uint8Array, fileName: string): void {
    const safeBytes = new Uint8Array(bytes.byteLength);
    safeBytes.set(bytes);
    const blob = new Blob([safeBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Attempts to scan an authorized Downloads folder for recently downloaded PDFs
   * matching the active CIC (when user authorized Downloads via File System Access API).
   */
  async scanDownloadsForSignedPdf(
    cic: string
  ): Promise<Array<{ name: string; lastModified: number; file: File }>> {
    const handle = this.realHandles.downloads;
    if (!handle) return [];

    const matches: Array<{ name: string; lastModified: number; file: File }> = [];
    try {
      for await (const [name, entry] of handle.entries()) {
        if (entry.kind === 'file' && name.toLowerCase().endsWith('.pdf')) {
          const fileHandle = await handle.getFileHandle(name);
          const file = await fileHandle.getFile();
          // Prioritize PDFs containing the CIC or "FIRMADO"
          if (name.includes(cic) || /firmado|bihotz/i.test(name)) {
            matches.push({ name, lastModified: file.lastModified, file });
          }
        }
      }
      matches.sort((a, b) => b.lastModified - a.lastModified);
    } catch {
      return [];
    }
    return matches.slice(0, 5);
  }
}

export const FileSystemService = new FileSystemServiceImpl();
