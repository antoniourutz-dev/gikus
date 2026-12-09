import { mkdirSync, copyFileSync, cpSync } from 'node:fs';
import { resolve } from 'node:path';
const target = resolve('public/local-assets');
mkdirSync(target, {recursive:true});
const copy = (source, name) => copyFileSync(resolve('node_modules',source),resolve(target,name));
copy('tesseract.js/dist/worker.min.js','worker.min.js');
copy('tesseract.js/dist/worker.min.js.LICENSE.txt','worker.LICENSE.txt');
copy('tesseract.js-core/tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js');
copy('tesseract.js-core/tesseract-core-lstm.wasm','tesseract-core-lstm.wasm');
copy('tesseract.js-core/LICENSE','tesseract-core.LICENSE');
for (const lang of ['spa','eus']) {
  copy(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,`${lang}.traineddata.gz`);
}
for (const dir of ['cmaps','standard_fonts','wasm','iccs']) {
  cpSync(resolve('node_modules/pdfjs-dist',dir),resolve(target,dir),{recursive:true});
}
copy('pdfjs-dist/LICENSE','pdfjs.LICENSE');
console.log('Recursos locales PDF y OCR preparados (castellano y euskera).');
