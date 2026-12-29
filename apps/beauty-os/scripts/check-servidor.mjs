// Roda as funcoes de servidor de verdade, com Google, Gemini e banco simulados.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'
const B = path.resolve('node_modules/.tmp/servidor')
const env = { SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', GEMINI_API_KEY: 'gk' }
const espera = []
globalThis.EdgeRuntime = { waitUntil: p => espera.push(p) }
const fim = async () => { while (espera.length) await espera.shift() }
async function carregar(nome) {
  let h; globalThis.Deno = { env: { get: k => env[k] }, serve: f => { h = f } }
  const src = fs.readFileSync(`${B}/${nome}/index.js`, 'utf8').replace(/^import "jsr:.*$/m, '').replace(/\[0, 2e3, 5e3\]/, '[0, 5, 5]')
  const alvo = path.join(B, `_${nome}.mjs`); fs.writeFileSync(alvo, src)
  await import(pathToFileURL(alvo)); return h
}
const J = (o, s = 200) => new Response(s === 204 ? null : JSON.stringify(o), { status: s })
let falhas = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok   ' : 'FALHA', n, c ? '' : JSON.stringify(x)); if (!c) falhas++ }
console.error = () => {}
const logs = console.log; console.log = (...a) => { if (!String(a[0]).startsWith('Leitura')) logs(...a) }

// banco e Google falsos
const E = '11111111-1111-4111-8111-111111111111', A = n => `aaaaaaaa-0000-4000-8000-00000000000${n}`
const db = { beautyos_google: [], beautyos_google_estados: [], beautyos_appointments: [], beautyos_clients: [{ id: A(9), empresa_id: E, name: 'Ana' }], beautyos_settings: [{ empresa_id: E, studio_name: 'Estudio' }], beautyos_membros: [{ user_id: 'dono', empresa_id: E, papel: 'dono' }, { user_id: 'func', empresa_id: E, papel: 'membro' }], beautyos_importacoes: [] }
const agendas = new Map(); let criadas = 0, gFalha = null, antesDeCriar = null, revogado = 0
function banco(u, o) {
  const t = u.pathname.split('/').pop(); if (u.pathname.includes('/rpc/')) return J(true)
  const filtro = (l, k, v) => v.startsWith('eq.') ? String(l[k]) === v.slice(3) : v.startsWith('neq.') ? l[k] !== v.slice(4) : v.startsWith('gte.') ? l[k] >= v.slice(4) : v.startsWith('lte.') ? l[k] <= v.slice(4) : v === 'not.is.null' ? l[k] != null : true
  const casa = l => [...u.searchParams].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || filtro(l, k, v))
  const m = o.method ?? 'GET', c = o.body ? JSON.parse(o.body) : null
  if (m === 'GET') return J(db[t].filter(casa))
  if (m === 'DELETE') { db[t] = db[t].filter(l => !casa(l)); return J(null, 204) }
  if (m === 'PATCH') { const a = db[t].filter(casa); a.forEach(l => Object.assign(l, c)); return J(a) }
  const l = { criado_em: new Date().toISOString(), id: crypto.randomUUID(), ...c }
  if (t === 'beautyos_google') db[t] = db[t].filter(x => x.empresa_id !== c.empresa_id)
  db[t].push(l); return J([l], 201)
}
let gemini = () => J({}, 500)
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url)
  if (u.host === 'db') {
    if (u.pathname === '/auth/v1/user') { const t = o.headers.Authorization.slice(7); return ['dono', 'func'].includes(t) ? J({ id: t }) : J({}, 401) }
    return banco(u, o)
  }
  if (u.host === 'oauth2.googleapis.com') {
    if (u.pathname === '/revoke') { revogado++; return J({}) }
    const p = new URLSearchParams(o.body)
    if (p.get('grant_type') === 'refresh_token') return gFalha === 'token' ? J({ error: 'invalid_grant' }, 400) : J({ access_token: 'at' })
    return p.get('code') === 'bom' ? J({ access_token: 'at', refresh_token: 'rt', id_token: 'x.' + btoa('{"email":"a@b.c"}') + '.y' }) : J({ error: 'invalid_grant' }, 400)
  }
  if (u.host === 'generativelanguage.googleapis.com') return gemini(u, o)
  const p = u.pathname.replace('/calendar/v3/', '').split('/').map(decodeURIComponent), m = o.method, c = o.body ? JSON.parse(o.body) : null
  if (gFalha === 'limite') return J({ error: 'rateLimitExceeded' }, 403)
  if (p.length === 1) { const id = 'cal' + criadas++; agendas.set(id, new Map()); return J({ id }) }
  const ag = agendas.get(p[1]); if (!ag) return J({}, 404)
  if (p.length === 2 && m === 'DELETE') { agendas.delete(p[1]); return J(null, 204) }
  if (p.length === 2) return J({ id: p[1] })
  if (c?.summary?.includes('Ruim')) return J({}, 400)
  if (m === 'POST') { if (antesDeCriar) antesDeCriar(); if (ag.has(c.id)) return J({}, 409); ag.set(c.id, { ...c }); return J(c) }
  if (m === 'GET' && p.length === 3) return J({ items: [...ag.values()].filter(e => e.status !== 'cancelled') })
  const e = ag.get(p[3]); if (!e) return J({}, 404)
  if (m === 'DELETE') { if (e.status === 'cancelled') return J({}, 410); e.status = 'cancelled'; return J(null, 204) }
  if (m === 'PATCH') { Object.assign(e, c); return J(e) }
  return J(e)
}
const vivos = () => [...(agendas.get(db.beautyos_google[0]?.calendario_id) ?? new Map()).values()].filter(e => e.status !== 'cancelled')
const doAg = a => vivos().filter(e => e.extendedProperties.private.leshanotId === a.id)

// Google Agenda
const g = await carregar('google-agenda')
const chama = (rota, quem, corpo = {}) => g(new Request(`http://x/google-agenda/${rota}`, { method: 'POST', headers: quem ? { Authorization: `Bearer ${quem}` } : {}, body: JSON.stringify(corpo) }))
const evento = (id, x = {}) => chama('evento', null, { id, empresa_id: E, ...x })
const status = async () => (await chama('status', 'dono')).json()
const amanha = new Date(Date.now() + 864e5).toISOString().slice(0, 10)
const ag = (n, x = {}) => { const a = { id: A(n), empresa_id: E, client_id: null, client_name: 'Bia', service: 'Corte', date: amanha, time: '14:00', duration: 45, status: 'Confirmado', notes: null, google_evento_id: null, ...x }; db.beautyos_appointments.push(a); return a }
ok('sem login recusa', (await chama('status', 'x')).status === 401)
ok('funcionario nao conecta', (await chama('iniciar', 'func')).status === 403)
const { url } = await (await chama('iniciar', 'dono')).json(); const est = new URL(url).searchParams.get('state')
const a1 = ag(1); ag(2, { client_id: A(9), status: 'Pendente' }); ag(3, { status: 'Cancelado' }); ag(4, { date: '2020-01-01' })
const volta = async (c, s) => (await g(new Request(`http://x/google-agenda/callback?code=${c}&state=${s}`))).headers.get('location')
ok('estado inventado recusado', (await volta('bom', 'zzz')).endsWith('expirado'))
ok('conecta', (await volta('bom', est)).endsWith('conectado')); await fim()
ok('manda so os futuros validos', vivos().length === 2, vivos())
const e1 = doAg(a1)[0]; ok('hora e fim certos', e1?.start.dateTime === `${amanha}T14:00:00` && e1?.end.dateTime === `${amanha}T14:45:00`, e1)
ok('nome do cadastro e pendente', vivos().some(e => e.summary.includes('Ana') && e.status === 'tentative'))
ok('estado usado uma vez', (await volta('bom', est)).endsWith('expirado'))
a1.time = '16:30'; await evento(a1.id); ok('remarcou', doAg(a1)[0]?.start.dateTime.endsWith('16:30:00'))
a1.status = 'Cancelado'; await evento(a1.id); ok('cancelou some', doAg(a1).length === 0 && a1.google_evento_id === null)
a1.status = 'Confirmado'; await evento(a1.id); ok('reativou volta', doAg(a1).length === 1, [vivos(), a1])
const a5 = ag(5); await Promise.all([evento(a5.id), evento(a5.id)]); ok('duas chamadas um evento', doAg(a5).length === 1)
const a6 = ag(6); antesDeCriar = () => { a6.status = 'Cancelado' }; await evento(a6.id); antesDeCriar = null; ok('cancelado durante a criacao', doAg(a6).length === 0)
const ev5 = a5.google_evento_id; await evento(a5.id, { apagado: true, evento: ev5 }); ok('nao apaga o que existe', doAg(a5).length === 1)
db.beautyos_appointments = db.beautyos_appointments.filter(x => x !== a5); await evento(a5.id, { apagado: true, evento: ev5 }); ok('excluido some', doAg(a5).length === 0)
agendas.get('cal0').get(a1.google_evento_id).status = 'cancelled'; a1.time = '17:00'; await evento(a1.id); ok('apagado a mao no Google volta ao editar', doAg(a1).length === 1)
gFalha = 'limite'; a1.time = '18:00'; await evento(a1.id); gFalha = null
ok('falha fica registrada', !!(await status()).erro)
const r1 = await chama('sincronizar', 'dono'); ok('enviar agora recupera', r1.status === 200 && doAg(a1)[0]?.start.dateTime.endsWith('18:00:00'))
ok('erro limpo', (await status()).erro === null)
gFalha = 'limite'; a1.time = '18:30'; await evento(a1.id); gFalha = null; a1.time = '18:45'; await evento(a1.id); await fim(); ok('erro antigo some quando volta a funcionar', (await status()).erro === null, await status())
gFalha = 'limite'; a1.status = 'Cancelado'; await evento(a1.id); gFalha = null; await chama('sincronizar', 'dono'); ok('cancelado com Google fora: enviar agora tira', doAg(a1).length === 0, vivos())
const a7 = ag(7); await evento(a7.id); db.beautyos_appointments = db.beautyos_appointments.filter(x => x !== a7); await chama('sincronizar', 'dono'); ok('excluido com Google fora: enviar agora tira', doAg(a7).length === 0)
// Um agendamento que o Google recusa nao segura os outros.
const ruim = ag(8, { service: 'Ruim', time: '08:00' }); a1.status = 'Confirmado'; a1.google_evento_id = null
const r0 = await chama('sincronizar', 'dono'); ok('um ruim nao segura os outros', r0.status === 502 && doAg(a1).length === 1 && !!(await status()).erro)
db.beautyos_appointments = db.beautyos_appointments.filter(x => x !== ruim); await chama('sincronizar', 'dono')
// Cancelado no meio da sincronizacao nao volta.
const orig = globalThis.fetch; let mexeu = false
globalThis.fetch = async (u, o) => { const r = await orig(u, o); if (!mexeu && String(u).includes('limit=300')) { mexeu = true; a1.status = 'Cancelado' } return r }
await chama('sincronizar', 'dono'); globalThis.fetch = orig; ok('cancelado durante a sincronizacao nao volta', mexeu && doAg(a1).length === 0)
// Agenda apagada no Google: um horario novo recria sozinho, e varios juntos criam uma so.
a1.status = 'Confirmado'; agendas.clear(); const n0 = [ag(5), ag(8), ag(7)]
await Promise.all(n0.map(x => evento(x.id))); await fim(); await fim()
ok('agenda apagada recria sozinha', n0.every(x => doAg(x).length === 1) && doAg(a1).length === 1, [vivos().length, await status()])
ok('uma agenda so', agendas.size === 1, [...agendas.keys()])
agendas.clear(); const r2 = await chama('sincronizar', 'dono'); ok('agenda apagada: enviar agora recria', r2.status === 200 && doAg(a1).length === 1, await r2.json())
// Rota publica com id inventado nao dispara sincronizacao.
db.beautyos_google[0].ultimo_erro = 'x'; await evento(A(0)); ok('id inventado nao sincroniza', espera.length === 0 && (await status()).erro === 'x')
await Promise.all(n0.map(x => evento(x.id))); ok('recuperacao uma vez so', espera.length === 1, espera.length); await fim()
gFalha = 'token'; await evento(a1.id); const st2 = await status(); console.log('     permissao retirada ->', st2.erro); gFalha = null
await chama('desconectar', 'dono'); ok('desconectar limpa', db.beautyos_google.length === 0 && revogado === 1 && db.beautyos_appointments.every(x => !x.google_evento_id))

// Extrato
const p = await carregar('parse-statement'); const usados = []
const sse = (t, fr = 'STOP') => new Response((t.match(/[\s\S]{1,17}/g) ?? []).map(x => 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: x }] } }] }) + '\n\n').join('') + 'data: ' + JSON.stringify({ candidates: [{ finishReason: fr, content: { parts: [] } }] }) + '\n\n')
const le = async (f, mime = 'application/pdf', b64 = 'AAAA') => {
  usados.length = 0; gemini = (u, o) => { usados.push([u.pathname, JSON.parse(o.body)]); return f(usados.length) }
  const r = await p(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer dono' }, body: JSON.stringify({ fileBase64: b64, mimeType: mime, nome: 'e', segundoPlano: true }) }))
  const { id } = await r.json(); await fim(); return { s: r.status, ...db.beautyos_importacoes.find(x => x.id === id) }
}
const L = '["2026-12-01","PIX Maria",150.00,"r","Vendas"]\n["2026-12-02","Luz",89.9,"d","Contas"]'
let r = await le(() => sse(L)); ok('le duas linhas', r.status === 'pronto' && r.transacoes.length === 2 && r.transacoes[1].type === 'expense', r)
r = await le(n => n === 1 ? J({}, 429) : sse(L)); ok('modelo cheio usa o outro', r.status === 'pronto')
r = await le(() => J({}, 503)); ok('os dois cheios explica', r.status === 'erro' && /ocupada/.test(r.erro))
r = await le(() => J({}, 400)); ok('pdf com senha explica', /senha/.test(r.erro))
r = await le(() => sse(L + '\n["2026-12-03","Cor', 'MAX_TOKENS')); ok('extrato cortado avisa', r.status === 'pronto' && /antes do fim/.test(r.erro))
r = await le(() => sse('```json\n[' + L.split('\n').join(',\n') + ']\n```')); ok('formato em lista', r.transacoes?.length === 2, r)
r = await le(() => sse('["2026-12-01","Aluguel","1.234,56","d","Aluguel"]\n["2026-12-01","Pix","R$ 50,00","r","Vendas"]\n["2026-12-01","Taxa","-3.50","d","Tarifas"]')); ok('valor escrito em reais', r.transacoes?.map(x => x.amount).join() === '1234.56,50,3.5', r)
r = await le(() => sse(L + '\n["2026-12-03","Rabisco","??","d","Outros"]')); ok('linha ilegivel avisa', r.transacoes?.length === 2 && !!r.erro, r)
r = await le(() => sse('[' + [L, L].join('\n').split('\n').join(',\n') + ']')); ok('lista de listas nao perde a primeira nem a ultima', r.transacoes?.length === 4 && !r.erro, r)
r = await le(() => sse('[' + L.split('\n').join(',') + ']')); ok('tudo numa linha so', r.transacoes?.length === 2 && !r.erro, r)
r = await le(() => sse(L + '\n["2026-12-03","PIX",150,50,"r","Vendas"]')); ok('virgula sem aspas nao vira despesa', r.transacoes?.length === 2 && !!r.erro, r)
for (const v of ['1.234', '1.500', '150,00', '150,0', '1.234,56', '1,234.56']) { r = await le(() => sse(L + `\n["2026-12-03","PIX",${v},"r","Vendas"]`)); ok(`valor ${v} sem aspas avisa`, r.transacoes?.length === 2 && !!r.erro, r) }
for (const [v, n] of [['1500', 1500], ['1500.5', 1500.5], ['0.99', 0.99], ['"1.500"', 1500], ['"1.500,00"', 1500], ['"R$ 0,50"', 0.5]]) { r = await le(() => sse(`["2026-12-03","PIX",${v},"r","Vendas"]`)); ok(`valor ${v} certo`, r.transacoes?.[0]?.amount === n && !r.erro, r) }
r = await le(() => sse('["AAAA-MM-DD","Descrição curta",valor,"r","Categoria"]\n' + L + '\n["2026-12-03","Taxa isenta",0.00,"d","Tarifas"]')); ok('taxa zerada nao assusta', r.transacoes?.length === 2 && !r.erro, r)
r = await le(() => sse('Nada aqui')); ok('sem transacao', r.status === 'erro')
r = await le(n => n === 1 ? sse('') : sse(L)); ok('resposta vazia tenta o outro modelo', r.status === 'pronto', r)
r = await le(() => sse(L), 'image/heic'); ok('foto de iPhone vai como heic', usados[0][1].contents[0].parts[1].inline_data.mime_type === 'image/heic')
for (const [b, m] of [['JVBERi0xLjQ', 'application/pdf'], ['/9j/4AAQ', 'image/jpeg'], [Buffer.from([0, 0, 0, 24, ...Buffer.from('ftypheic')]).toString('base64'), 'image/heic']]) { await le(() => sse(L), 'application/octet-stream', b); ok('tipo pelo conteudo ' + m, usados[0][1].contents[0].parts[1].inline_data.mime_type === m, usados[0][1].contents[0].parts[1].inline_data.mime_type) }
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nOK — funções de servidor passaram em todos os casos')
process.exit(falhas ? 1 : 0)
