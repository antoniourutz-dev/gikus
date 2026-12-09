import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorker, PSM } from 'tesseract.js';
import { resolve } from 'node:path';
import { PatientExtractionService as E } from '../src/services/PatientExtractionService';
import { ocrPageToGeometry } from '../src/services/OcrGeometry';
import { needsOcr, reconcileExtractions } from '../src/services/ExtractionReconciliation';
import type { PositionedTextItem, PdfTextExtractionPayload } from '../src/services/PdfViewerService';

const word=(text:string,x:number,width:number,y=.2,confidence=96):PositionedTextItem=>({page:1,text,x,y,width,height:.025,confidence});
const items=[word('Nombre y apellidos:',.04,.21),word('MAITE-ANE O’NEILL ETXEBERRÍA',.26,.33),word('CIC',.61,.035),word('001234567',.66,.105),word('TIS',.79,.035),word('999888777',.84,.12),word('N.A.S.S.',.4,.09,.26),word('111222333',.51,.12,.26),word('Entidad de derivación:',.04,.23,.4),word('Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca',.04,.62,.45)];
const payload=(words:PositionedTextItem[]):PdfTextExtractionPayload=>({pageCount:1,pages:[{page:1,items:words,lines:[],fullText:''}],combinedText:'',totalMeaningfulChars:200});
test('zonas por etiquetas: nombre compuesto Unicode, CIC y rectángulos exclusivos',()=>{
  const r=E.extract(payload(items),'local_ocr');
  assert.equal(r.nombreApellidos,'MAITE-ANE O’NEILL ETXEBERRÍA');
  assert.equal(r.cic,'001234567');assert.equal(r.isBihotzEntity,true);
  const box=r.highlights.find(h=>h.label==='cic')!; assert.equal(box.x,.66); assert.ok(Math.abs(box.width-.105)<1e-8);
});
test('CIC vacío: nunca tomar TIS o NASS incluso si OCR pierde etiqueta TIS',()=>{
  const blank=items.filter(w=>w.text!=='001234567'&&w.text!=='TIS');
  assert.equal(E.extract(payload(blank),'local_ocr').cic,'');
  assert.equal(E.extract(payload(items.filter(w=>w.text!=='001234567')),'local_ocr').cic,'');
});
test('OCR de baja confianza exige revisión y no fabrica certeza',()=>{
  const r=E.extract(payload(items.map(w=>w.text==='001234567'?{...w,confidence:42}:w)),'local_ocr');
  assert.equal(r.cic,'001234567');assert.equal(r.cicStatus,'review_needed');
  assert.ok(r.warnings.some(w=>w.includes('confianza insuficiente')));
});
test('PDF con texto parcial requiere OCR; conflictos no se resuelven por sustitución',()=>{
  const full=E.extract(payload(items),'pdf_text');
  const incomplete=E.extract(payload(items.filter(w=>w.text!=='001234567')),'pdf_text');
  assert.equal(needsOcr(incomplete,500),true);
  assert.equal(needsOcr(full,500),false);
  assert.equal(reconcileExtractions(incomplete,full).cic,'001234567');
  const disagree={...full,cic:'002345678'};
  const r=reconcileExtractions(full,disagree);
  assert.equal(r.cic,'');assert.equal(r.cicStatus,'review_needed');
  assert.equal(reconcileExtractions({...full,cic:'',cicStatus:'review_needed'},full).cic,'');
});
test('OCR real de cabecera ficticia con modelos locales spa+eus y coordenadas',async()=>{
  const worker=await createWorker('spa+eus',1,{langPath:resolve('public/local-assets'),cacheMethod:'none',gzip:true, errorHandler:()=>{}});
  // this test uses packaged resource directory (both languages).
  try {
    await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'1'});
    const {data}=await worker.recognize(resolve('tests/fixtures/ocr01-synthetic.png'),{}, {text:true,blocks:true});
    const p=ocrPageToGeometry(data,1800,1200,1);
    const r=E.extract({...payload(p.items),combinedText:data.text},'local_ocr');
    assert.equal(r.nombreApellidos,'MAITE OLAIZOLA ETXEBERRIA');
    assert.equal(r.cic,'001234567');assert.equal(r.cicStatus,'identified');
    assert.equal(r.isBihotzEntity,true);
    const cic=r.highlights.find(h=>h.label==='cic')!;
    assert.ok(cic.x>.59&&cic.x+cic.width<.72);
  }finally{await worker.terminate();}
});
