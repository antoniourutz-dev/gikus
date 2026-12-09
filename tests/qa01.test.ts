import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PatientExtractionService as Extraction } from '../src/services/PatientExtractionService';
import { ValidationService as Validation } from '../src/services/ValidationService';
import { FileSystemService as FS } from '../src/services/FileSystemService';
import { ArchiveService } from '../src/services/ArchiveService';
import { computeSha256 } from '../src/services/IntegrityService';
import { NamingService } from '../src/services/NamingService';
import { DEFAULT_CONFIGURATION as config } from '../src/services/ConfigurationService';
import type { ActiveDossier, DocumentPayload } from '../src/types/bihotz';

const name = 'ANA MARTÍNEZ GARCÍA';
const cic = '000123456';
const entity = 'Entidad de derivación: Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca';
const header = `Nombre y apellidos: ${name} CIC ${cic} TIS 999999999`;
const extract = (text: string) => Extraction.extract({combinedText: text, pages: [], totalMeaningfulChars: text.length, pageCount: 1}, 'pdf_text');
const valid = extract(header + '\n' + entity);

test('cabecera realista: nombre, CIC y entidad, conserva ceros', () => {
  assert.equal(valid.nombreApellidos, name); assert.equal(valid.cic, cic); assert.equal(valid.isBihotzEntity, true);
  assert.equal(NamingService.buildOriginalPdfName(config, {cic, nombreApellidos: name}), 'BIHOTZ CIC 000123456.pdf');
});
test('CIC ausente jamás toma TIS', () => {
  for (const text of ['CIC TIS 999999999','CIC: TIS: 999999999','CIC:\nTIS 999999999','CIC ILEGIBLE TIS 999999999','CIC: Fecha 999999999']) {
    assert.equal(extract(text).cic, '', text);
  }
});
test('CIC conflictivos se dejan vacíos; repetición igual es válida', () => {
  assert.equal(extract(header + '\nCIC 000999999 TIS 888888888').cic, '');
  assert.equal(extract(header + '\nCIC ' + cic).cic, cic);
  assert.equal(extract('C.I.C.: ' + cic + ' TIS 999999999').cic, cic);
});
test('BIHOTZ en notas no valida otro destino ni un destino ausente', () => {
  assert.equal(extract(header + '\nEntidad de derivación: OTRO CENTRO\nObservaciones: antes visitó Bihotz').isBihotzEntity,false);
  assert.equal(extract(header + '\nObservaciones: Bihotz').isBihotzEntity,false);
  assert.equal(extract(header + '\n' + entity + '\nEntidad de derivación: OTRO CENTRO').isBihotzEntity,false);
});
test('etiqueta y entidad en líneas sucesivas; OCR ambiguo exige revisión', () => {
  const x = extract(`Nombre y apellidos: ${name}\nCIC O0012345l TIS 999999999\nENTIDAD DE DERIVACIÓN\n- Bihotz. Centro Diagnóstico y Rehabilitación Cardiaca`);
  assert.equal(x.cic,'000123451'); assert.equal(x.cicStatus,'review_needed'); assert.equal(x.isBihotzEntity,true);
});
test('nombres en conflicto no se eligen automáticamente', () => {
  assert.equal(extract(header+'\nNombre y apellidos: PEDRO PÉREZ CIC '+cic).nombreApellidos,'');
  assert.equal(Validation.areNamesEquivalent('ANA MARIA MARTINEZ GARCIA','ANA MARIA MARTINEZ PEREZ'),false);
});
const bytes = new TextEncoder().encode('%PDF-1.7 synthetic QA');
const payload = async (data: Uint8Array, demo = false): Promise<DocumentPayload> => ({
  id:'qa',originalFileName:'test.pdf',sizeBytes:data.length,sha256:await computeSha256(data),bytes:data,loadedAt:new Date().toISOString(),isSyntheticDemo:demo
});
const makeDossier = (originalDocument:DocumentPayload, isDemoMode=false) => ({
  originalDocument,confirmedCic:cic,confirmedNombreApellidos:name,isDemoMode,patientFolderName:'QA-TEST',signedFileName:'qa-signed.pdf',
  receivedAt:'2026-12-09T12:00:00Z',archiveResults:ArchiveService.createInitialArchiveState(config,'QA-TEST','qa-signed.pdf',{},isDemoMode)
} as ActiveDossier);
test('el original y otro PDF sin firma son rechazados', async () => {
  const original=await payload(bytes); const dossier=makeDossier(original);
  for (const candidate of [original,await payload(new TextEncoder().encode('%PDF-1.7 other'))]) {
    const v=Validation.assessSignedDocument(candidate,dossier,valid); assert.equal(v.signatureCandidate,false);
    assert.equal(Validation.canArchive({...dossier,signedDocument:candidate,signedVerification:v}),false);
  }
});
test('marcadores sueltos no bastan y firma estructural nunca equivale a firma validada', async () => {
  const original=await payload(bytes); const dossier=makeDossier(original);
  const marker=await payload(new TextEncoder().encode('%PDF-1.7 synthetic QA /Type /Sig /ByteRange'));
  assert.equal(Validation.assessSignedDocument(marker,dossier,valid).signatureCandidate,false);
  const v=Validation.assessSignedDocument(marker,dossier,valid); assert.equal(v.electronicSignatureValidated,false);
});
test('sin nombre, CIC ambiguo o entidad incorrecta se rechaza la correspondencia', async () => {
  const original=await payload(bytes,true); const dossier=makeDossier(original,true);
  const candidate=await payload(new TextEncoder().encode('%PDF-1.7 demo signed'),true);
  for (const extraction of [{...valid,nombreApellidos:''},{...valid,cicStatus:'review_needed' as const},{...valid,isBihotzEntity:false}]) {
    assert.equal(Validation.assessSignedDocument(candidate,dossier,extraction).matchesCurrentPatient,false);
  }
});
test('demo solo con documentos sintéticos', async () => {
  const original=await payload(bytes,true); const dossier=makeDossier(original,true);
  const candidate=await payload(new TextEncoder().encode('%PDF-1.7 demo signed'),true);
  const v=Validation.assessSignedDocument(candidate,dossier,valid);
  assert.equal(Validation.canArchive({...dossier,signedDocument:candidate,signedVerification:v}),true);
  assert.equal(Validation.canArchive({...dossier,signedDocument:{...candidate,isSyntheticDemo:false},signedVerification:v}),false);
});
test('modo real sin autorización falla sin escribir en sandbox', async () => {
  const doc=await payload(bytes);
  for (const rootKey of ['patientsRoot','dailyRegister','generalArchive'] as const) {
    const r=await FS.writeAndVerifyPdf({rootKey,fileName:'qa-no-perm.pdf',bytes,expectedSha256:doc.sha256,config,isDemoMode:false});
    assert.equal(r.success,false);assert.equal(r.storageAdapter,'file_system_api');
    assert.equal(FS.listVirtualFolderContents(rootKey).some(f=>f.name==='qa-no-perm.pdf'),false);
  }
  assert.equal((await FS.createTodayBihotzFolder(config,false)).success,false);
  await assert.rejects(FS.findExistingPatientFolderByCic(cic,name,false));
});
test('demo: copia exacta idempotente y conflicto de contenido sin sobrescribir', async () => {
  const doc=await payload(bytes,true);
  const params={rootKey:'patientsRoot' as const,subFolderName:'QA-TEST',fileName:'qa-idempotent.pdf',bytes,expectedSha256:doc.sha256,config,isDemoMode:true};
  assert.equal((await FS.writeAndVerifyPdf(params)).success,true);
  assert.equal((await FS.writeAndVerifyPdf(params)).success,true);
  const other=await payload(new TextEncoder().encode('other'),true);
  const conflict=await FS.writeAndVerifyPdf({...params,bytes:other.bytes,expectedSha256:other.sha256});
  assert.equal(conflict.success,false); assert.equal(conflict.alreadyExists,true);
  assert.equal(FS.listVirtualFolderContents('patientsRoot','QA-TEST').find(f=>f.name===params.fileName)?.sha256,doc.sha256);
});
test('archivado de tres destinos: fallo parcial, reintento y hash comprobado', async () => {
  const original=await payload(bytes,true);
  const signed=await payload(new TextEncoder().encode('%PDF-1.7 demo signed archive'),true);
  const dossier=makeDossier(original,true);
  dossier.signedDocument=signed; dossier.signedVerification=Validation.assessSignedDocument(signed,dossier,valid);
  FS.setSimulatedFailure('general_archive',true);
  const one=await ArchiveService.executePendingCopies(dossier,config,()=>{});
  assert.equal(one.allVerified,false); assert.equal(one.results.patient_folder.status,'verified');
  FS.setSimulatedFailure('general_archive',false);
  const two=await ArchiveService.executePendingCopies({...dossier,archiveResults:one.results},config,()=>{});
  assert.equal(two.allVerified,true);
  assert.ok(Object.values(two.results).every(r=>r.sha256===signed.sha256));
});

test('candidato incremental estructural exige confirmación expresa y no valida criptografía', async () => {
  const original=await payload(bytes);
  const dossier=makeDossier(original);
  const enc=new TextEncoder();
  const build=(len:number)=>enc.encode(new TextDecoder().decode(bytes)+` /Type /Sig /ByteRange [0 ${bytes.length+5} ${bytes.length+10} ${len}] /Contents <abcd> %%EOF`);
  let len=0; for(let i=0;i<5;i++)len=build(len).length-(bytes.length+10);
  const candidate=await payload(build(len));
  const v=Validation.assessSignedDocument(candidate,dossier,valid);
  assert.equal(v.signatureCandidate,true);
  assert.equal(v.electronicSignatureValidated,false);
  assert.equal(Validation.canArchive({...dossier,signedDocument:candidate,signedVerification:v}),false);
  assert.equal(Validation.canArchive({...dossier,signedDocument:candidate,signedVerification:{...v,confirmedByOperator:true}}),true);
});

test('modo real con tres permisos ausentes nunca da completado aunque el expediente esté confirmado', async () => {
  const original=await payload(bytes); const signed=await payload(new TextEncoder().encode('%PDF-1.7 separate test'));
  const dossier=makeDossier(original);
  dossier.signedDocument=signed;
  // Simula un expediente previamente comprobado por el operador: prueba exclusiva del archivador.
  dossier.signedVerification={...Validation.assessSignedDocument(signed,dossier,valid),signatureCandidate:true,confirmedByOperator:true};
  const r=await ArchiveService.executePendingCopies(dossier,config,()=>{});
  assert.equal(r.allVerified,false);
  assert.ok(Object.values(r.results).every(x=>x.status==='failed' && x.storageAdapter==='file_system_api'));
});

test('archivado real con permisos simulados: no sobrescribe y revalida el hash en cada intento', async () => {
  const map=new Map<string,Uint8Array>();
  const root={
    name:'QA-TEST',
    async getFileHandle(name:string,opts?:{create?:boolean}){
      if(!map.has(name) && !opts?.create) throw new DOMException('missing','NotFoundError');
      if(!map.has(name))map.set(name,new Uint8Array());
      return {
        async getFile(){return new File([new Uint8Array(map.get(name)!)],name);},
        async createWritable(){return {async write(data:Uint8Array){map.set(name,new Uint8Array(data));},async close(){}};}
      };
    }
  };
  Object.defineProperty(globalThis,'window',{configurable:true,value:{showDirectoryPicker:async()=>root}});
  try{
    assert.equal((await FS.authorizeDirectory('generalArchive')).ok,true);
    const doc=await payload(bytes);
    const opts={rootKey:'generalArchive' as const,fileName:'qa-real.pdf',bytes,expectedSha256:doc.sha256,config,isDemoMode:false};
    const first=await FS.writeAndVerifyPdf(opts);
    assert.equal(first.success,true);assert.equal(first.storageAdapter,'file_system_api');
    assert.equal((await FS.writeAndVerifyPdf(opts)).success,true);
    map.set(opts.fileName,new TextEncoder().encode('different'));
    assert.equal((await FS.writeAndVerifyPdf(opts)).alreadyExists,true);
    assert.equal(new TextDecoder().decode(map.get(opts.fileName)),'different');
  } finally {FS.revokeDirectory('generalArchive');Reflect.deleteProperty(globalThis,'window');}
});
