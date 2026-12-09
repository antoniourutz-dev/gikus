import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StepReceiveDocument } from '../src/components/StepReceiveDocument';
import { TopBar } from '../src/components/TopBar';
import { getTranslations } from '../src/i18n/translations';
const t = getTranslations('es');
const noop = () => {};
const receive = (isDemoMode: boolean, needsSetup = false) => renderToStaticMarkup(createElement(StepReceiveDocument, {
  isAnalyzing: false, analysisProgress: null, errorMessage: null, isDemoMode, needsSetup,
  onOpenSettings: noop, onAbandonAnalysis: noop, onSelectFile: noop, onSelectDemoScenario: noop, onError: noop, t,
}));
test('inicio real: selector único sin pruebas ni preparación diaria manual', () => {
  const html = receive(false);
  assert.match(html, /Seleccionar PDF/);
  assert.doesNotMatch(html, /Empezar demostración|Crear carpeta|Otros casos de prueba/);
  assert.equal((html.match(/<button/g) || []).length, 1);
});
test('inicio sin permisos: explica configuración antes de permitir seleccionar', () => {
  const html = receive(false, true);
  assert.match(html, /Abrir configuración/);
  assert.match(html, /disabled=""/);
});
test('demo: no hay selector para datos reales, otros ejemplos plegados', () => {
  const html = receive(true);
  assert.match(html, /Empezar demostración/);
  assert.doesNotMatch(html, /type="file"/);
  assert.match(html, /<details/);
});
test('control de modo solo en configuración', () => {
  const bar = (activeSection: 'workflow' | 'settings') => renderToStaticMarkup(createElement(TopBar, { activeSection, onSelectSection: noop, isDemoMode: false, onToggleDemoMode: noop, hasActiveDossier: false, t }));
  assert.ok(!bar('workflow').includes(t.nav.demoMode));
  assert.ok(bar('settings').includes(t.nav.demoMode));
});
