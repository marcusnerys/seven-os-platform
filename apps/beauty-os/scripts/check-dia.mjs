import assert from 'node:assert/strict';
import { janelaDoDia, encaixar, emHora, haQuantoTempo, diaPorExtenso } from '../node_modules/.tmp/dia.mjs';
import { reais } from '../node_modules/.tmp/utils.mjs';

const h = (time, duration = 60) => ({ time, duration });

// Janela do dia
assert.deepEqual(janelaDoDia([]), { inicio: 480, fim: 1140 });
assert.deepEqual(janelaDoDia([h('06:30', 30), h('20:15', 60)]), { inicio: 360, fim: 1320 });
assert.equal(janelaDoDia([h('23:30', 120)]).fim, 1440, 'não passa da meia-noite');

// Encaixe: sem sobreposição, um por linha
const solto = encaixar([h('10:00'), h('08:00')], 480);
assert.deepEqual(solto.map(c => [c.linha, c.linhas, c.coluna, c.colunas]), [[0, 4, 0, 1], [8, 4, 0, 1]]);
// Encostados não dividem a coluna
assert.ok(encaixar([h('08:00'), h('09:00')], 480).every(c => c.colunas === 1));
// Sobrepostos ficam lado a lado, e o seguinte volta à largura inteira
const junto = encaixar([h('08:00', 120), h('09:00'), h('11:00')], 480);
assert.deepEqual(junto.map(c => [c.coluna, c.colunas]), [[0, 2], [1, 2], [0, 1]]);
// Curto ocupa duas linhas e não cobre o vizinho
const curto = encaixar([h('08:00', 10), h('08:15', 30)], 480);
assert.deepEqual(curto.map(c => [c.linhas, c.colunas]), [[2, 2], [2, 2]]);
// Duração zero ou ausente não some da grade
assert.equal(encaixar([h('08:00', 0)], 480)[0].linhas, 4);

assert.equal(emHora(870), '14:30');
assert.equal(emHora(0), '00:00');

assert.equal(haQuantoTempo('2026-12-29', '2026-12-29'), 'hoje');
assert.equal(haQuantoTempo('2026-12-28', '2026-12-29'), 'ontem');
assert.equal(haQuantoTempo('2026-11-25', '2026-12-29'), 'há 34 dias');
assert.equal(haQuantoTempo('2026-03-14', '2026-12-29'), '14/03/2026');
assert.equal(haQuantoTempo('', '2026-12-29'), '');
assert.equal(diaPorExtenso('2026-12-29'), 'Terça, 29 de dezembro');

// Dinheiro
const s = t => t.replace(/\u00a0/g, ' ');
assert.equal(s(reais(4850.5)), 'R$ 4.850,50');
assert.equal(s(reais(80)), 'R$ 80');
assert.equal(s(reais(1250)), 'R$ 1.250');
assert.equal(s(reais(-30.9)), '-R$ 30,90');
assert.equal(s(reais(80, true)), 'R$ 80,00');
assert.equal(s(reais(undefined)), 'R$ 0');

console.log('dia: ok');
