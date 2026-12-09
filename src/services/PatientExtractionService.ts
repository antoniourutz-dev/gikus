import type { ExtractionMethod, FieldRecognitionStatus, NormalizedBox, PatientExtractionResult } from '../types/bihotz';
import type { PdfTextExtractionPayload, PositionedTextItem } from './PdfViewerService';

type Field = 'name' | 'cic' | 'entity';
interface Span { start: number; end: number; item: PositionedTextItem }
interface Row { text: string; spans: Span[]; page: number; y: number; }
interface Candidate { value: string; status: FieldRecognitionStatus; box?: NormalizedBox }
const EMPTY: Candidate = { value: '', status: 'not_found' };
const pattern = /(?<name>\bNombre[ \t]+y[ \t]+apellidos?\b|\bIzen[ \t-]+abizenak\b)|(?<cic>\bC\s*\.?\s*I\s*\.?\s*C\b\.?)|(?<entity>\bEntidad[ \t]+de[ \t]+derivaci[oó]n\b|\bDeribazio[ \t-]+erakundea\b)|(?<other>\bT\s*\.?\s*I\s*\.?\s*S\b\.?|\bN\s*\.?\s*A\s*\.?\s*S\s*\.?\s*S\b\.?|\bFecha(?: de nacimiento)?\b|\bTel[eé]fono\b|\bObservaciones\b|\bMotivo\b|\bData\b|\bJaioteguna\b|\bTelefonoa\b)/giu;
// OCR often drops the narrow I in TIS or reads it as 1/l. These are only
// boundaries, never alternative CIC labels or sources of identity.
const ocrBoundary = /\b(?:TS|T[1l]S)\b/giu;
const labels = (text: string, method: ExtractionMethod) => {
  const matches = [...text.matchAll(pattern)];
  if (method === 'local_ocr') matches.push(...text.matchAll(ocrBoundary));
  return matches.sort((a,b)=>a.index!-b.index!);
};
const trimValue = (value: string) => value.replace(/^[\s:–—-]+|\s+$/gu, '');
const normalize = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').trim();

function positionedRows(payload: PdfTextExtractionPayload): Row[] {
  return payload.pages.flatMap(page => {
    if (!page.items.length) return page.fullText.split(/\r?\n/).map((text, i) => ({text, spans: [], page: page.page, y:i}));
    // Group by vertical overlap/centre, not a fixed percentage of page height.
    const groups: PositionedTextItem[][] = [];
    for (const item of [...page.items].sort((a,b) => a.y+a.height/2-b.y-b.height/2 || a.x-b.x)) {
      const row = groups.find(g => {
        const a=g[0];
        return Math.abs(a.y+a.height/2-item.y-item.height/2) <= Math.min(a.height,item.height)*0.55;
      });
      if (row) row.push(item); else groups.push([item]);
    }
    return groups.map(group => {
      let text = '';
      const spans: Span[] = [];
      for (const item of group.sort((a,b)=>a.x-b.x)) {
        const value = item.text.normalize('NFC').trim();
        if (!value) continue;
        if (text) text += ' ';
        const start = text.length; text += value;
        spans.push({start,end:text.length,item});
      }
      return {text,spans,page:page.page,y:group[0].y};
    }).sort((a,b)=>a.y-b.y);
  });
}

function valueBox(row: Row, start: number, end: number, field: Field): NormalizedBox | undefined {
  const relevant = row.spans.filter(s => s.start < end && s.end > start);
  if (!relevant.length) return undefined;
  // Do not paint unrelated text when PDF.js supplied an entire line as a single text item.
  if (relevant.some(s => s.start < start || s.end > end)) return undefined;
  const items = relevant.map(s=>s.item);
  const x = Math.min(...items.map(i=>i.x)), y = Math.min(...items.map(i=>i.y));
  const right=Math.max(...items.map(i=>i.x+i.width)), bottom=Math.max(...items.map(i=>i.y+i.height));
  return {page:row.page,label:field,x,y,width:Math.min(1-x,right-x),height:Math.min(1-y,bottom-y)};
}

function nearLabel(row: Row, labelEnd: number, valueStart: number, field: Field): boolean {
  const anchor = row.spans.find(s=>s.start < labelEnd && s.end >= labelEnd);
  const value = row.spans.find(s=>s.end > valueStart);
  if (!anchor || !value || anchor === value) return true;
  // Large unexplained blank space is not evidence that a distant identifier is the CIC.
  return value.item.x-(anchor.item.x+anchor.item.width) <= (field === 'cic' ? .075 : .12);
}

function confidentlyRead(row: Row, from: number, to: number, method: ExtractionMethod): boolean {
  if (method !== 'local_ocr') return true;
  const words = row.spans.filter(s=>s.start<to && s.end>from);
  return words.length > 0 && words.every(s=>typeof s.item.confidence === 'number' && s.item.confidence >= 75);
}

function resolve(candidates: Candidate[]): Candidate {
  const values = new Set(candidates.map(c=>c.value));
  if (values.size !== 1) return values.size ? {value:'',status:'review_needed'} : EMPTY;
  return {...candidates[0],status:candidates.some(c=>c.status!=='identified')?'review_needed':'identified'};
}

export class PatientExtractionService {
  static extract(payload: PdfTextExtractionPayload, method: ExtractionMethod): PatientExtractionResult {
    const rows = payload.pages.length ? positionedRows(payload) :
      payload.combinedText.split(/\r?\n/).map((text,i)=>({text,spans:[],page:1,y:i}));
    const found: Record<Field,Candidate[]> = {name:[],cic:[],entity:[]};
    for (let i=0;i<rows.length;i++) {
      const row=rows[i];
      const matches=labels(row.text,method);
      for (let j=0;j<matches.length;j++) {
        const m=matches[j];
        const field=(['name','cic','entity'] as const).find(k=>m.groups?.[k]);
        if (!field) continue;
        const start=m.index!+m[0].length, end=matches[j+1]?.index ?? row.text.length;
        let valueRow=row;
        let raw=trimValue(row.text.slice(start,end));
        let from=start+row.text.slice(start,end).indexOf(raw);
        if (!raw && j===matches.length-1) {
          const next=rows[i+1];
          // Entity normally lives on the next line. CIC/name only support an isolated
          // below-label value in unpositioned legacy input; on PDFs never borrow next row IDs.
          if (next && next.page===row.page && !labels(next.text,method).length &&
            (field==='entity' || !row.spans.length) &&
            (!row.spans.length || next.y-row.y <= .10)) {
            valueRow=next; raw=trimValue(next.text); from=next.text.indexOf(raw);
          }
        }
        if (!raw || (valueRow===row && !nearLabel(row,start,from,field))) continue;
        if (field==='cic') {
          const digitsSpans=valueRow.spans.filter(s=>s.start<from+raw.length && s.end>from);
          if (digitsSpans.some((s,k)=>k>0 && s.item.x-(digitsSpans[k-1].item.x+digitsSpans[k-1].item.width)>.025)) continue;
        }
        let value=normalize(raw);
        let status: FieldRecognitionStatus=confidentlyRead(valueRow,from,from+raw.length,method) &&
          confidentlyRead(row,m.index!,start,method) ? 'identified':'review_needed';
        if (field==='name') {
          if (!/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(value) ||
            /^(?:ilegible|sin datos|n\/a)$/i.test(value)) continue;
          if (value.split(/\s+/).length<2) status='review_needed';
        } else if (field==='cic') {
          if (!/^[0-9OoIl][0-9OoIl \t-]{2,21}[0-9OoIl]$/.test(value)) continue;
          const digits=value.replace(/[Oo]/g,'0').replace(/[Il]/g,'1').replace(/[^0-9]/g,'');
          if (digits.length<4 || digits.length>15) continue;
          if (/[OoIl]/.test(value)||digits.length<6||digits.length>12) status='review_needed';
          value=digits;
        } else {
          if (value.length>160) continue;
          if (!/^Bihotz(?:[\s.,–-]|$)/i.test(value) || /\b(?:no|excepto|distint[oa])\b/i.test(value)) status='review_needed';
        }
        found[field].push({value,status,box:valueBox(valueRow,from,from+raw.length,field)});
      }
    }
    const name=resolve(found.name), cic=resolve(found.cic), entity=resolve(found.entity);
    const isBihotzEntity=entity.status==='identified' && /^Bihotz(?:[\s.,–-]|$)/i.test(entity.value);
    const warnings:string[]=[];
    if(name.status!=='identified') warnings.push(name.value?'Comprueba el nombre detectado con la cabecera.':'No se ha podido identificar un nombre único. Escríbelo consultando la cabecera.');
    if(cic.status!=='identified') warnings.push(cic.value?'Comprueba el CIC dígito a dígito, incluidos los ceros iniciales.':'No se ha podido identificar un CIC único. Escríbelo consultando la cabecera, no el TIS ni el N.A.S.S.');
    if(!isBihotzEntity) warnings.push('No se ha comprobado BIHOTZ como entidad de derivación. Revisa el volante.');
    if(method==='local_ocr' && [name,cic,entity].some(x=>x.status!=='identified')) warnings.push('La lectura de la imagen es incompleta o de confianza insuficiente. Si no se distingue el dato, solicita una copia más legible.');
    return {nombreApellidos:name.value,cic:cic.value,entidadDerivacion:entity.value,isBihotzEntity,nameStatus:name.status,cicStatus:cic.status,entityStatus:entity.status,method,pageCount:payload.pageCount,highlights:[name.box,cic.box,entity.box].filter((b):b is NormalizedBox=>Boolean(b)),warnings};
  }
}
