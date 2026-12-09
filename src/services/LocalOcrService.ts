import { createWorker, PSM } from 'tesseract.js';
import { PdfViewerService, type ExtractedPageContent, type PdfTextExtractionPayload } from './PdfViewerService';
import { ocrPageToGeometry } from './OcrGeometry';

export class LocalOcrService {
  /** All recognition assets are shipped with the application. No network fallback. */
  static async extractViaLocalOcr(bytes: Uint8Array,pageCount: number,onProgress?: (percent:number)=>void): Promise<PdfTextExtractionPayload> {
    const pagesToScan=Math.min(Math.max(pageCount,1),3);
    const pages: ExtractedPageContent[]=[];
    const assetRoot=new URL(`${import.meta.env.BASE_URL}local-assets/`,window.location.href);
    let currentPage=0;
    let rejectFailure: (reason: unknown)=>void = ()=>{};
    const failed = new Promise<never>((_,reject)=>{rejectFailure=reject;});
    // Upstream worker initialization may otherwise remain pending on missing language files.
    const starting=createWorker('spa+eus',1,{
      workerPath:new URL('worker.min.js',assetRoot).href,
      corePath:new URL('tesseract-core-lstm.wasm.js',assetRoot).href,
      langPath:assetRoot.href,workerBlobURL:false,cacheMethod:'none',gzip:true,
      logger:msg=>{
        if(msg.status==='recognizing text' && typeof msg.progress==='number')
          onProgress?.(Math.round((currentPage+msg.progress)*100/pagesToScan));
      },
      errorHandler:reason=>rejectFailure(new Error(String(reason)))
    });
    let initializationTimer: ReturnType<typeof setTimeout> | undefined;
    let worker: Awaited<typeof starting>;
    try {
      worker=await Promise.race([starting,failed,new Promise<never>((_,reject)=>{
        initializationTimer=setTimeout(()=>reject(new Error('OCR_LOCAL_INIT_TIMEOUT')),30_000);
      })]);
    } catch (error) {
      void starting.then(late=>late.terminate()).catch(()=>{});
      throw error;
    } finally { clearTimeout(initializationTimer); }
    try {
      await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'1'});
      for(let page=1;page<=pagesToScan;page++){
        currentPage=page-1;
        const canvas=await PdfViewerService.renderPageForOcr(bytes,page,3);
        try {
          const result=await worker.recognize(canvas,{}, {text:true,blocks:true});
          pages.push(ocrPageToGeometry(result.data,canvas.width,canvas.height,page));
        } finally { canvas.width=0; canvas.height=0; }
      }
      const combinedText=pages.map(p=>p.fullText).join('\n');
      return {pageCount,pages,combinedText,totalMeaningfulChars:combinedText.replace(/[^\p{L}\p{N}]/gu,'').length};
    } finally { await worker.terminate(); }
  }
}
