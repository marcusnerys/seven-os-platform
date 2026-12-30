// Regras de horário e de receita, e os telefones que chegam colados ou importados.
import assert from 'node:assert/strict';
import { horarioLivre, receitaJaLancada } from '../node_modules/.tmp/horarios/agenda.mjs';
import { digitosTelefoneBR, formatarTelefoneBR, mostrarTelefone } from '../node_modules/.tmp/horarios/utils.mjs';
import { lerVCard, escolherContatosDoCelular } from '../node_modules/.tmp/horarios/contatos.mjs';
import { openWhatsApp } from '../node_modules/.tmp/horarios/whatsapp.mjs';

// ── Conflito de horário ──
const ag = (id, date, time, duration = 60, status = 'Confirmado') => ({ id, date, time, duration, status });
const noite = [ag('1', '2027-01-01', '23:00', 120)];
assert.equal(horarioLivre(noite, '2027-01-02', '00:30', 30), false, 'invade a madrugada seguinte');
assert.equal(horarioLivre(noite, '2027-01-02', '01:00', 30), true, 'encostado não conflita');
assert.equal(horarioLivre(noite, '2027-01-01', '22:00', 60), true);
assert.equal(horarioLivre(noite, '2027-01-01', '22:30', 60), false);
assert.equal(horarioLivre(noite, '2027-01-01', '23:00', 60, '1'), true, 'editar não conflita consigo');
assert.equal(horarioLivre([ag('1', '2027-01-01', '10:00', 60, 'Cancelado')], '2027-01-01', '10:00', 60), true);

// ── Receita da conclusão ──
const filho = (id, status) => ({ id, clientId: 'c', clientName: 'Ana', service: 'Corte', date: '2027-01-01', time: '10:00', duration: 30, price: 40, status });
const receita = { id: 't', type: 'revenue', category: 'Serviço', date: '2027-01-01', amount: 40, description: 'Conclusão: Corte - Ana' };
const d = receita.description;
const nada = new Set();
assert.equal(receitaJaLancada(filho('b', 'Confirmado'), d, [receita], [filho('a', 'Concluído'), filho('b', 'Confirmado')], nada), false, 'segundo filho também entra');
assert.equal(receitaJaLancada(filho('b', 'Confirmado'), d, [receita], [filho('a', 'Confirmado'), filho('b', 'Confirmado')], new Set(['a'])), false, 'o status do primeiro ainda não voltou do banco');
assert.equal(receitaJaLancada(filho('a', 'Confirmado'), d, [receita], [filho('a', 'Confirmado')], nada), true, 'tentativa anterior falhou depois da receita');
assert.equal(receitaJaLancada(filho('a', 'Confirmado'), d, [], [filho('a', 'Confirmado')], nada), false);

// ── Telefone ──
for (const colado of ['+55 11 99999-8888', '+5511999998888', '5511999998888', '011 99999-8888', '015 11 99999-8888']) {
  assert.equal(formatarTelefoneBR(colado), '(11) 99999-8888', colado);
}
// Digitado tecla a tecla, com o +55 na frente
let campo = '';
for (const tecla of '+5511999998888') campo = formatarTelefoneBR(campo + tecla);
assert.equal(campo, '(11) 99999-8888');
// Tecla a tecla no Rio Grande do Sul: 55 é o DDD
campo = '';
for (const tecla of '55999998888') campo = formatarTelefoneBR(campo + tecla);
assert.equal(campo, '(55) 99999-8888');
assert.equal(formatarTelefoneBR('+1 415 555 0100'), '+1 415 555 0100');
assert.equal(mostrarTelefone('+1 415 555 0100'), '+1 415 555 0100');
assert.equal(mostrarTelefone('11999998888'), '(11) 99999-8888');
assert.equal(mostrarTelefone('99998888'), '99998888', 'incompleto não ganha DDD inventado');
assert.equal(digitosTelefoneBR('015 11 3333-4444'), '1133334444');

// ── Para onde a conversa abre ──
let aberto = '';
globalThis.window = { open: url => { aberto = url.split('?')[0].replace('https://wa.me/', ''); } };
const abre = tel => { aberto = ''; return openWhatsApp(tel, 'oi') ? aberto : false; };
assert.equal(abre('(11) 99999-8888'), '5511999998888');
assert.equal(abre('+55 11 99999-8888'), '5511999998888');
assert.equal(abre('011 99999-8888'), '5511999998888');
assert.equal(abre('+51 987 654 321'), '51987654321', 'Peru não vira DDD 51');
assert.equal(abre('+34 612 345 678'), '34612345678');
assert.equal(abre('00351 912 345 678'), '351912345678');
assert.equal(abre('99998888'), false);
assert.equal(abre(''), false);

// ── Contatos ──
const antigo = 'BEGIN:VCARD\r\nVERSION:2.1\r\nFN;CHARSET=ISO-8859-1;ENCODING=QUOTED-PRINTABLE:Jos=E9 Antigo\r\nTEL;CELL:11999998888\r\nEND:VCARD';
assert.equal(lerVCard(antigo)[0].nome, 'José Antigo');
assert.equal(lerVCard(antigo.replace('=E9', '=C3=A9').replace('ISO-8859-1', 'UTF-8'))[0].nome, 'José Antigo');
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { contacts: { select: async () => [{ name: ['Bia'], tel: ['11 3333-4444', '+55 11 98888-7777'] }, { name: ['Loja'], tel: ['11 3333-4444'] }] } } });
assert.deepEqual((await escolherContatosDoCelular()).map(c => c.telefone), ['+55 11 98888-7777', '11 3333-4444']);

console.log('horarios e telefones: ok');
