import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { NormalizedBox } from '../types/bihotz';
import { FileSystemService } from '../services/FileSystemService';
import { PdfViewerService, type RenderHandle } from '../services/PdfViewerService';

interface PdfViewerProps {
  bytes: Uint8Array;
  fileName: string;
  highlights?: NormalizedBox[];
  compact?: boolean;
  titleLabel?: string;
}

export function PdfViewer({
  bytes,
  fileName,
  highlights = [],
  compact = false,
  titleLabel,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderHandleRef = useRef<RenderHandle | null>(null);

  const [docReadyVersion, setDocReadyVersion] = useState(0);
  const [numPages, setNumPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [naturalWidth, setNaturalWidth] = useState(595);
  const [renderedSize, setRenderedSize] = useState({ width: 0, height: 0 });
  const [showHighlights, setShowHighlights] = useState(true);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computeFitScale = useCallback((pageNaturalWidth: number) => {
    const container = containerRef.current;
    const available = container ? Math.max(300, container.clientWidth - 44) : 640;
    if (pageNaturalWidth <= 0) return 1.1;
    return Math.max(0.55, Math.min(2.0, Number((available / pageNaturalWidth).toFixed(2))));
  }, []);

  const fitToWidth = useCallback(() => {
    setScale(computeFitScale(naturalWidth));
  }, [computeFitScale, naturalWidth]);

  // Load PDF document whenever bytes change
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRenderedSize({ width: 0, height: 0 });

    const load = async () => {
      try {
        renderHandleRef.current?.cancel();
        renderHandleRef.current = null;

        if (pdfDocRef.current) {
          await PdfViewerService.releaseDocument(pdfDocRef.current);
          pdfDocRef.current = null;
        }

        const doc = await PdfViewerService.loadDocument(bytes);
        if (cancelled) {
          await PdfViewerService.releaseDocument(doc);
          return;
        }

        const firstPage = await doc.getPage(1);
        if (cancelled) {
          await PdfViewerService.releaseDocument(doc);
          return;
        }

        const vp = firstPage.getViewport({ scale: 1 });
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setNaturalWidth(vp.width);
        setScale(computeFitScale(vp.width));
        setLoading(false);
        setDocReadyVersion((v) => v + 1);
      } catch {
        if (!cancelled) {
          setError(
            'No se ha podido mostrar el documento PDF en el visor. Puedes descargarlo para comprobar que no está dañado o protegido.'
          );
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      renderHandleRef.current?.cancel();
      renderHandleRef.current = null;
      if (pdfDocRef.current) {
        void PdfViewerService.releaseDocument(pdfDocRef.current);
        pdfDocRef.current = null;
      }
    };
  }, [bytes, computeFitScale]);

  // Render active page when document is ready or page/scale changes
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || loading || docReadyVersion === 0) return;

    renderHandleRef.current?.cancel();
    let cancelled = false;
    setRendering(true);

    const handle = PdfViewerService.startRenderPageToCanvas(doc, currentPage, canvas, scale);
    renderHandleRef.current = handle;

    handle.promise
      .then((dims) => {
        if (!cancelled) {
          setRenderedSize({ width: dims.width, height: dims.height });
          setError(null);
          setRendering(false);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        const name = err instanceof Error ? err.name : '';
        if (msg === 'RENDER_CANCELLED' || name === 'RenderingCancelledException') {
          return;
        }
        setError('Error al renderizar la página del documento.');
        setRendering(false);
      });

    return () => {
      cancelled = true;
      handle.cancel();
    };
  }, [currentPage, scale, loading, docReadyVersion]);

  const scrollToHeader = () => {
    if (currentPage !== 1) setCurrentPage(1);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const pageHighlights = highlights.filter((h) => h.page === currentPage);

  const highlightStyle = (label: NormalizedBox['label']) => {
    if (label === 'name') {
      return 'border-[#0F5E63] bg-[#0F5E63]/15';
    }
    if (label === 'cic') {
      return 'border-[#B45309] bg-[#F59E0B]/20';
    }
    return 'border-[#15803D] bg-[#16A34A]/15';
  };

  const highlightTitle = (label: NormalizedBox['label']) => {
    if (label === 'name') return 'Nombre identificado';
    if (label === 'cic') return 'CIC identificado';
    return 'Entidad detectada';
  };

  return (
    <div className="flex flex-col h-full bg-white border border-[#DCE4E7] rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F8FAFB] border-b border-[#DCE4E7] flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {titleLabel && (
            <span className="text-[13px] font-semibold text-[#111D21] whitespace-nowrap">
              {titleLabel}
            </span>
          )}
          <span className="text-[13px] text-[#5B6E75] truncate max-w-[220px]" title={fileName}>
            {fileName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Page navigation */}
          <div className="flex items-center gap-1 mr-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#DCE4E7] bg-white text-[#23373E] hover:bg-[#EFF4F6] disabled:opacity-40"
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-[13px] font-mono text-[#23373E] tabular-nums whitespace-nowrap">
              {currentPage} / {numPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              disabled={currentPage >= numPages}
              className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#DCE4E7] bg-white text-[#23373E] hover:bg-[#EFF4F6] disabled:opacity-40"
              aria-label="Página siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Zoom controls */}
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#DCE4E7] bg-white text-[#23373E] hover:bg-[#EFF4F6]"
            aria-label="Reducir zoom"
            title="Reducir zoom"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-[12px] font-mono text-[#4B5E65] tabular-nums whitespace-nowrap">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#DCE4E7] bg-white text-[#23373E] hover:bg-[#EFF4F6]"
            aria-label="Ampliar zoom"
            title="Ampliar zoom"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={fitToWidth}
            className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#DCE4E7] bg-white text-[12px] font-medium text-[#23373E] hover:bg-[#EFF4F6] whitespace-nowrap shrink-0"
            title="Ajustar al ancho"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            {!compact && <span>Ajustar ancho</span>}
          </button>

          <button
            type="button"
            onClick={scrollToHeader}
            className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#DCE4E7] bg-white text-[12px] font-medium text-[#23373E] hover:bg-[#EFF4F6] whitespace-nowrap shrink-0"
            title="Ver cabecera del documento"
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
            {!compact && <span>Cabecera</span>}
          </button>

          {highlights.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHighlights((prev) => !prev)}
              className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                showHighlights
                  ? 'border-[#0F5E63] bg-[#EFF7F7] text-[#0F5E63]'
                  : 'border-[#DCE4E7] bg-white text-[#4B5E65] hover:bg-[#EFF4F6]'
              }`}
              title="Mostrar u ocultar resaltado no destructivo"
            >
              {showHighlights ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {!compact && <span>Resaltado</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => FileSystemService.downloadPdfLocally(bytes, fileName)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#DCE4E7] bg-white text-[#23373E] hover:bg-[#EFF4F6]"
            title="Descargar copia del PDF"
            aria-label="Descargar copia del PDF"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        className={`flex-1 overflow-auto bg-[#E9EFF2] p-5 flex justify-start sm:justify-center items-start ${
          compact ? 'min-h-[360px] max-h-[520px]' : 'min-h-[560px] max-h-[720px]'
        }`}
      >
        {error ? (
          <div className="my-auto p-6 bg-white border border-[#FECACA] rounded-lg text-[14px] text-[#B91C1C] max-w-[460px] text-center space-y-3">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => FileSystemService.downloadPdfLocally(bytes, fileName)}
              className="h-9 px-4 rounded-md border border-[#CBD5DA] bg-white text-[#111D21] text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[#0F5E63]" />
              <span>Descargar PDF</span>
            </button>
          </div>
        ) : (
          <div
            className="relative bg-white shadow-sm shrink-0 border border-[#CBD5DA]"
            style={{
              width: renderedSize.width ? `${renderedSize.width}px` : '560px',
              minHeight: renderedSize.height ? `${renderedSize.height}px` : '680px',
            }}
          >
            {(loading || (rendering && renderedSize.width === 0)) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[14px] text-[#5B6E75] bg-white z-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#0F5E63]" />
                <span>Cargando vista del documento…</span>
              </div>
            )}

            <canvas
              ref={canvasRef}
              className={`block transition-opacity duration-150 ${
                loading ? 'opacity-0' : 'opacity-100'
              }`}
            />

            {/* Non-destructive visual highlight overlays */}
            {!loading &&
              showHighlights &&
              renderedSize.width > 0 &&
              pageHighlights.map((box, idx) => (
                <div
                  key={`${box.label}_${idx}`}
                  title={highlightTitle(box.label)}
                  className={`absolute pointer-events-none border-2 rounded-sm transition-opacity ${highlightStyle(
                    box.label
                  )}`}
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                  }}
                />
              ))}
          </div>
        )}
      </div>

      {/* Subtle highlight legend when highlights exist */}
      {highlights.length > 0 && showHighlights && (
        <div className="px-4 py-2 bg-[#F8FAFB] border-t border-[#DCE4E7] flex items-center gap-5 text-[12px] text-[#5B6E75] flex-wrap">
          <span>Resaltado visual sobre copia en pantalla (no modifica el PDF original):</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#0F5E63]/20 border border-[#0F5E63]" />
            Nombre
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#F59E0B]/25 border border-[#B45309]" />
            CIC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#16A34A]/20 border border-[#15803D]" />
            Entidad
          </span>
        </div>
      )}
    </div>
  );
}
