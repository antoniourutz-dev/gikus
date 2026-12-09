import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  FolderOpen,
  X,
} from 'lucide-react';
import { FileSystemService } from '../services/FileSystemService';

export interface FolderExplorerData {
  title: string;
  folderName: string;
  fullPath: string;
  storageAdapter: 'file_system_api' | 'demo_sandbox';
  files: Array<{
    name: string;
    sizeBytes: number;
    sha256?: string;
    savedAt?: string;
    bytes?: Uint8Array;
  }>;
}

interface FolderExplorerModalProps {
  data: FolderExplorerData;
  onClose: () => void;
}

export function FolderExplorerModal({ data, onClose }: FolderExplorerModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(data.fullPath);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111D21]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Carpeta ${data.folderName}`}
    >
      <div className="bg-white border border-[#DCE4E7] rounded-xl max-w-[760px] w-full shadow-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#F8FAFB] border-b border-[#DCE4E7] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#EFF7F7] text-[#0F5E63] flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold text-[#111D21] truncate">
                {data.title}: {data.folderName}
              </h2>
              <p className="text-[13px] font-mono text-[#5B6E75] break-all mt-0.5">
                {data.fullPath}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#5B6E75] hover:bg-[#EAF0F2] shrink-0"
            aria-label="Cerrar visor de carpeta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <span className="text-[#4B5E65]">
              Origen:{' '}
              <strong className="font-medium text-[#111D21]">
                {data.storageAdapter === 'file_system_api'
                  ? 'Carpeta real autorizada en tu disco'
                  : 'Carpeta en entorno de demostración (navegador)'}
              </strong>
            </span>

            <button
              type="button"
              onClick={() => void handleCopyPath()}
              className="h-9 px-3.5 rounded-lg border border-[#CBD5DA] bg-white hover:bg-[#F3F7F8] text-[#111D21] text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#15803D]" />
                  <span>Ruta copiada</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#0F5E63]" />
                  <span>Copiar ruta</span>
                </>
              )}
            </button>
          </div>

          {/* Files List */}
          {data.files.length === 0 ? (
            <div className="p-8 rounded-lg border border-dashed border-[#C2D1D6] bg-[#FAFDFD] text-center space-y-1">
              <p className="text-[15px] font-medium text-[#111D21]">
                Carpeta creada y lista para recibir documentos
              </p>
              <p className="text-[13px] text-[#5B6E75]">
                Todavía no hay archivos archivados dentro de esta carpeta.
              </p>
            </div>
          ) : (
            <div className="border border-[#DCE4E7] rounded-lg divide-y divide-[#E6ECEE] max-h-[340px] overflow-auto">
              {data.files.map((file) => (
                <div
                  key={file.name}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFDFD]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-[#0F5E63] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-mono text-[14px] font-medium text-[#111D21] truncate">
                        {file.name}
                      </p>
                      <p className="text-[12px] font-mono text-[#5B6E75] tabular-nums">
                        {(file.sizeBytes / 1024).toFixed(1)} KB
                        {file.sha256 ? ` · SHA-256 ${file.sha256.slice(0, 14)}…` : ''}
                      </p>
                    </div>
                  </div>

                  {file.bytes && (
                    <button
                      type="button"
                      onClick={() => FileSystemService.downloadPdfLocally(file.bytes!, file.name)}
                      className="h-9 px-3 rounded-md border border-[#0F5E63] text-[#0F5E63] hover:bg-[#EFF7F7] text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Abrir / Descargar</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {data.storageAdapter === 'file_system_api' && (
            <p className="text-[12px] text-[#5B6E75]">
              Por seguridad del navegador web no es posible abrir directamente el Explorador de Windows; puedes pegar la ruta copiada en el Explorador o usar la futura aplicación de escritorio Electron.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#F8FAFB] border-t border-[#DCE4E7] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-lg bg-[#0F5E63] hover:bg-[#0B4A4E] text-white text-[14px] font-semibold"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
