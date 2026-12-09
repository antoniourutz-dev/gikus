import type { PositionedTextItem, ExtractedPageContent } from './PdfViewerService';
import type { Page } from 'tesseract.js';

export function ocrPageToGeometry(data: Page, width: number, height: number, page: number): ExtractedPageContent {
  const items: PositionedTextItem[] = [];
  for (const block of data.blocks ?? []) for (const para of block.paragraphs) for (const line of para.lines) for (const word of line.words) {
    const text=word.text.trim();
    if (!text || !word.bbox) continue;
    const clamp=(n:number)=>Math.max(0,Math.min(1,n));
    const x=clamp(word.bbox.x0/width), y=clamp(word.bbox.y0/height);
    const w=clamp(word.bbox.x1/width)-x, h=clamp(word.bbox.y1/height)-y;
    if(w<=0||h<=0) continue;
    items.push({page,text,x,y,width:w,height:h,confidence:word.confidence});
  }
  return {page,fullText:data.text??'',lines:[],items};
}
