import type { PatientExtractionResult, FieldRecognitionStatus, NormalizedBox } from '../types/bihotz';

/** Never overwrite a conflict from digital text, nor use OCR to silently change a known value. */
export function needsOcr(result: PatientExtractionResult, meaningfulChars: number): boolean {
  return meaningfulChars < 45 || result.nameStatus === 'not_found' ||
    result.cicStatus === 'not_found' || result.entityStatus === 'not_found';
}
export function reconcileExtractions(digital: PatientExtractionResult, ocr: PatientExtractionResult): PatientExtractionResult {
  const result = {...digital, method:'local_ocr' as const, highlights: [] as NormalizedBox[], warnings: [] as string[]};
  const fields = [
    ['nombreApellidos','nameStatus','name'],
    ['cic','cicStatus','cic'],
    ['entidadDerivacion','entityStatus','entity'],
  ] as const;
  const conflicts: string[]=[];
  for(const [value,status,label] of fields) {
    const a=digital[value], b=ocr[value];
    let choice=digital;
    if (digital[status]==='review_needed' && !a || a && b && a.normalize('NFC').toUpperCase()!==b.normalize('NFC').toUpperCase()) {
      result[value]=''; result[status]='review_needed';
      conflicts.push(label==='name'?'nombre y apellidos':label==='cic'?'CIC':'entidad de derivación');
      continue;
    }
    if (!a && digital[status]==='not_found') choice=ocr;
    result[value]=choice[value];
    result[status]=choice[status] as FieldRecognitionStatus;
    result.highlights.push(...choice.highlights.filter(h=>h.label===label));
  }
  result.isBihotzEntity=result.entityStatus==='identified' &&
    /^Bihotz(?:[\s.,–-]|$)/i.test(result.entidadDerivacion);
  if (conflicts.length) result.warnings.push('Lecturas discrepantes: '+conflicts.join(', ')+'. Comprueba los campos en la cabecera; no se ha elegido ningún valor.');
  if(result.nameStatus!=='identified') result.warnings.push('Comprueba o introduce el nombre completo consultando la cabecera.');
  if(result.cicStatus!=='identified') result.warnings.push('Comprueba o introduce el CIC (no TIS ni N.A.S.S.), conservando los ceros.');
  if(!result.isBihotzEntity) result.warnings.push('No se ha comprobado BIHOTZ como entidad de derivación.');
  if(ocr.warnings.length && fields.some(([,status])=>result[status]!=='identified'))
    result.warnings.push('La lectura de la imagen es incompleta o de confianza insuficiente. Solicita otra copia si no se distingue el dato.');
  return result;
}
