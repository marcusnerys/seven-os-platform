import { useStore } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { supabase } from '../lib/supabase';
import { dataLocal, acharPorNome, semAcento, digitosTelefoneBR, formatarTelefoneBR } from '../lib/utils';
import { linkWhatsApp } from '../lib/whatsapp';
import { chavePixValida, lerValorEmReais } from '../lib/pix';
import { areasDaAcao, podeFazer, NOME_DA_AREA } from '../lib/permissoes';

const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * fetch com prazo. Sem isto, um servidor que trava deixa o `await` pendurado
 * para sempre: o catch nunca dispara, a resposta alternativa nunca aparece, e
 * o assistente fica girando na tela do usuário sem nunca desistir.
 */
// O servidor leva de 6 a 10 s por comando no nível gratuito do Gemini, e
// repete em caso de fila cheia. Com 15 s o app desistia antes da resposta.
const TEMPO_LIMITE_MS = 30_000;

async function fetchComPrazo(url: string, init: RequestInit): Promise<Response> {
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
  // O servidor exige o token de quem está logado: sem isso qualquer pessoa
  // gastava a cota gratuita do Gemini, que é compartilhada por todos.
  const { data: sessao } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (sessao.session?.access_token) headers.set('Authorization', `Bearer ${sessao.session.access_token}`);
  try {
    return await fetch(url, { ...init, headers, signal: controle.signal });
  } finally {
    clearTimeout(prazo);
  }
}

export interface VoiceCommandResult {
  action: 'create_appointment' | 'cancel_appointment' | 'create_client' | 'create_revenue' | 'create_expense' | 'search_client' | 'send_whatsapp' | 'show_dashboard_summary' | 'update_client_notes' | 'update_client_vip' | 'create_service' | 'get_daily_summary' | 'show_financial_summary' | 'list_inactive_clients' | 'delete_client' | 'delete_transaction' | 'charge_pix' | 'unknown';
  data?: any;
  message: string;
  status: 'complete' | 'incomplete';
}

/**
 * Nomes que vão para a IA. O servidor recusa pedidos grandes demais: quem
 * importou a agenda inteira do celular ficava sem assistente. Acima de mil,
 * só os que têm alguma palavra da frase.
 */
const nomesParaContexto = (nomes: string[], fala: string): string[] => {
  if (nomes.length <= 1000) return nomes;
  const palavras = semAcento(fala).split(/[^a-z0-9]+/).filter(p => p.length >= 3);
  return nomes.filter(n => palavras.some(p => semAcento(n).includes(p))).slice(0, 200);
};

/** O que o comando realmente fez, quando difere do que o Gemini anunciou. */
export type ResultadoExecucao = {
  mensagem: string;
  pergunta: boolean;
  /** O comando não pôde ser feito (falta configuração, por exemplo). */
  falhou?: boolean;
  /** Conversa para abrir num toque: aberta sozinha, o navegador bloqueia. */
  link?: string;
  /** Exclusão: só roda depois de a pessoa tocar em "Excluir". Devolve a frase final. */
  confirmar?: () => Promise<string>;
} | null;

export function useVoiceAssistant() {
  const parseCommand = async (text: string): Promise<VoiceCommandResult> => {
    const store = useStore.getState();
    try {
      const context = {
        currentTab: store.activeTab,
        clientNames: nomesParaContexto(store.clients.map(c => c.name), text),
        serviceNames: store.services.map(s => s.name),
        today: dataLocal(),
      };

      const response = await fetchComPrazo("/api/voice/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, context }),
      });

      if (!response.ok) {
        // 503 é o assistente ocupado no nível gratuito do Gemini, e o
        // servidor manda uma frase própria para isso. Antes toda falha virava
        // "problema técnico", inclusive a que se resolve tentando de novo.
        const erro = await response.json().catch(() => ({}));
        // Só as frases próprias do servidor (ocupado, sessão expirada, limite
        // de uso, pedido grande demais). O 500 é erro interno.
        const doServidor = [401, 413, 429, 503].includes(response.status) ? erro?.error : null;
        return {
          action: 'unknown',
          message: doServidor || 'Não consegui entender agora. Tente de novo.',
          status: 'complete',
        };
      }
      return await response.json();
    } catch (error) {
      console.error("Voice Parser Error:", error);
      return {
        action: 'unknown',
        message: error instanceof DOMException && error.name === 'AbortError'
          ? 'O assistente demorou demais. Tente de novo.'
          : 'Sem conexão com o assistente. Verifique a internet e tente de novo.',
        status: 'complete'
      };
    }
  };

  /**
   * Executa o comando e devolve o que de fato aconteceu.
   *
   * Devolve uma frase quando o resultado difere do que o Gemini anunciou — o
   * cliente não foi encontrado, havia mais de um com o nome, o horário estava
   * ocupado — ou null quando a frase do modelo vale. Antes todo caso que não
   * achava o que procurava simplesmente dava `break`, e a tela continuava
   * mostrando "Agendamento cancelado com sucesso" sem nada ter mudado.
   */
  const executeCommand = async (result: VoiceCommandResult): Promise<ResultadoExecucao> => {
    const store = useStore.getState();
    if (result.status === 'incomplete') return null;

    // Pergunta mantém a conversa aberta para a pessoa responder; informação
    // só é mostrada e o assistente fecha.
    const perguntar = (mensagem: string): ResultadoExecucao => ({ mensagem, pergunta: true });
    const informar = (mensagem: string): ResultadoExecucao => ({ mensagem, pergunta: false });
    // Não deu para fazer: aparece como erro, sem "Feito".
    const falhar = (mensagem: string): ResultadoExecucao => ({ mensagem, pergunta: false, falhou: true });

    const data = result.data || {};

    // Finanças Pessoais não tem agenda nem clientes: o comando era gravado e
    // o app mandava para uma aba que essa vertical esconde, com o assistente
    // dizendo que tinha dado certo.
    const SO_COM_AGENDA = ['create_appointment', 'cancel_appointment', 'create_client', 'update_client_notes',
      'update_client_vip', 'create_service', 'search_client', 'send_whatsapp', 'list_inactive_clients', 'delete_client', 'charge_pix'];
    if (!getVertical(store.settings.businessType).hasScheduling && SO_COM_AGENDA.includes(result.action)) {
      return falhar('No controle de finanças pessoais não há agenda nem clientes. Posso registrar gastos, receitas ou mostrar o resumo do mês.');
    }
    // Conta compartilhada: o banco já recusaria, mas a resposta seria um erro
    // genérico. Aqui a pessoa fica sabendo o porquê.
    if (!podeFazer({ papel: store.papel, areas: store.areas }, result.action)) {
      const areas = (areasDaAcao(result.action) ?? []).map(a => NOME_DA_AREA[a]).join(' ou ');
      return falhar(`Você não tem acesso a ${areas}. Peça para quem é dono do negócio liberar em Mais → Equipe.`);
    }
    const hoje = dataLocal();
    // 31/02 passa na forma e é recusado pelo banco: confere no calendário.
    const dataValida = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      new Date(`${d}T12:00:00Z`).getUTCDate() === Number(d.slice(8));
    const horaValida = (h: unknown) => typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

    // Um nome, uma pessoa. Com mais de uma candidata, pergunta em vez de
    // escolher: agir na cliente errada é pior que pedir o sobrenome.
    const acharCliente = (nome: string) => {
      const { item, ambiguo } = acharPorNome(store.clients, nome);
      if (ambiguo) return { cliente: null, aviso: perguntar(`Tenho mais de um cadastro com o nome ${nome}. Pode dizer o nome completo?`) };
      if (!item) return { cliente: null, aviso: perguntar(`Não encontrei ${nome} no cadastro. Pode repetir o nome?`) };
      return { cliente: item, aviso: null };
    };

    // "Dia 31" num mês de 30 chega como 31/11. Ignorar a data cancelava o
    // horário de outro dia; trocar por hoje lançava no dia errado.
    const USA_DATA = ['create_appointment', 'cancel_appointment', 'create_revenue', 'create_expense', 'delete_transaction'];
    if (data.date && !dataValida(data.date) && USA_DATA.includes(result.action)) {
      return perguntar('Essa data não existe. Pode repetir com o dia certo?');
    }

    switch (result.action) {
      case 'create_appointment': {
        const { clientName, date, time, service } = data;
        if (!clientName || !dataValida(date) || !horaValida(time)) {
          return perguntar('Faltou o nome, a data ou o horário. Pode repetir com tudo junto?');
        }

        const { item: client, ambiguo } = acharPorNome(store.clients, clientName);
        if (ambiguo) return perguntar(`Tenho mais de um cadastro com o nome ${clientName}. Pode dizer o nome completo?`);

        // Serviço só quando foi dito. Sem isso, includes('') casava com o
        // primeiro serviço do catálogo e o agendamento saía com o nome, o
        // preço e a duração de um serviço que ninguém pediu.
        // Com mais de um parecido ("Corte Feminino", "Corte Masculino"),
        // pergunta: gravar "Corte" sem preço lançava receita de R$ 0.
        let serviceTemplate: (typeof store.services)[number] | null = null;
        if (service) {
          const achado = acharPorNome(store.services, service);
          if (achado.ambiguo) {
            const alvo = semAcento(service);
            const opcoes = store.services.filter(s => semAcento(s.name).includes(alvo)).map(s => s.name).slice(0, 4);
            return perguntar(`Qual serviço: ${opcoes.join(', ')}?`);
          }
          serviceTemplate = achado.item;
        }
        const duracao = serviceTemplate ? serviceTemplate.duration : 60;

        if (!store.isSlotAvailable(date, time, duracao)) {
          return perguntar(`Às ${time} desse dia já existe um atendimento. Qual outro horário?`);
        }

        await store.addAppointment({
          clientId: client?.id || 'public-booking',
          clientName: client ? client.name : clientName,
          clientPhone: client ? client.phone : '',
          service: serviceTemplate ? serviceTemplate.name : (service || 'Atendimento'),
          date,
          time,
          duration: duracao,
          price: serviceTemplate ? serviceTemplate.price : 0,
          status: 'Confirmado'
        });
        if (service && !serviceTemplate) {
          return informar(`Agendado. "${service}" não está no catálogo, então ficou sem preço. Ajuste na Agenda se precisar.`);
        }
        return null;
      }

      case 'cancel_appointment': {
        const { clientName, date, time } = data;
        if (!clientName) return perguntar('De quem é o agendamento que devo cancelar?');

        const { cliente, aviso } = acharCliente(clientName);
        const alvo = semAcento(clientName);

        // Casa pelo cadastro e, para reservas sem cadastro, pelo nome gravado
        // no agendamento. Só atendimentos ainda em aberto: cancelar um
        // Concluído deixava a receita lançada e o atendimento sumia da conta.
        const candidatos = store.appointments.filter(a =>
          (a.status === 'Confirmado' || a.status === 'Pendente') &&
          ((cliente && a.clientId === cliente.id) || semAcento(a.clientName || '') === alvo) &&
          (!dataValida(date) || a.date === date) &&
          (!horaValida(time) || a.time === time) &&
          a.date >= hoje
        );

        if (candidatos.length === 0) return aviso ?? falhar(`Não encontrei agendamento em aberto de ${clientName}.`);
        if (candidatos.length > 1) {
          return perguntar(`${clientName} tem ${candidatos.length} agendamentos em aberto. Qual a data e o horário do que devo cancelar?`);
        }

        await store.updateAppointmentStatus(candidatos[0].id, 'Cancelado');
        return null;
      }

      case 'create_client': {
        const { name, phone } = data;
        if (!name) return perguntar('Qual é o nome da pessoa?');
        const telefone = digitosTelefoneBR(phone || '').length >= 10 ? formatarTelefoneBR(phone) : '';
        // "Cadastrar Ana Lima" e depois "Ana Lima, 11 98888-7777": completa o
        // cadastro que ficou sem telefone em vez de criar outro.
        const semFone = telefone ? store.clients.filter(c => semAcento(c.name) === semAcento(name) && !digitosTelefoneBR(c.phone)) : [];
        if (semFone.length === 1) {
          await store.updateClient(semFone[0].id, { phone: telefone });
          return informar(`Telefone de ${semFone[0].name} completado.`);
        }
        // Repetir o comando criava a mesma pessoa duas vezes.
        const jaExiste = store.clients.some(c => semAcento(c.name) === semAcento(name) &&
          (!telefone || digitosTelefoneBR(c.phone) === digitosTelefoneBR(telefone)));
        if (jaExiste) return falhar(`${name} já está no cadastro.`);
        await store.addClient({
          name,
          phone: telefone,
          email: '',
          tags: ['Cadastro por voz'],
          isVIP: false,
          isFavorite: false
        });
        return telefone ? null : informar(`${name} cadastrado sem telefone. Complete o número no cadastro para mandar mensagens.`);
      }

      case 'create_revenue':
      case 'create_expense': {
        const { amount, description, category } = data;
        const valor = Math.abs(Number(amount));
        if (!Number.isFinite(valor) || valor === 0) return perguntar('Qual foi o valor?');
        const receita = result.action === 'create_revenue';

        await store.addTransaction({
          amount: valor,
          type: receita ? 'revenue' : 'expense',
          category: category || (receita ? 'Venda' : 'Outros'),
          // "Recebi 100 ontem" chegava com a data certa e era gravado hoje.
          date: dataValida(data.date) ? data.date : hoje,
          description: description || (receita ? 'Registrado por voz' : 'Despesa registrada por voz')
        });
        return null;
      }

      case 'update_client_vip': {
        const { clientName, isVIP } = data;
        if (!clientName) return perguntar('De qual cliente?');
        const { cliente, aviso } = acharCliente(clientName);
        if (!cliente) return aviso;
        await store.updateClient(cliente.id, { isVIP: isVIP !== false });
        return informar(`${cliente.name} agora ${isVIP !== false ? 'é VIP' : 'não é mais VIP'}.`);
      }

      case 'create_service': {
        const { name, price, duration } = data;
        const preco = Number(price);
        if (!name) return perguntar('Qual é o nome do serviço?');
        if (price === undefined || price === null || price === '' || !Number.isFinite(preco) || preco < 0) {
          return perguntar(`Qual é o preço de ${name}?`);
        }
        if (store.services.some(s => semAcento(s.name) === semAcento(name))) {
          return falhar(`Já existe um serviço chamado ${name}.`);
        }
        await store.addService({
          name,
          price: preco,
          duration: Number(duration) || 60
        });
        return null;
      }

      case 'get_daily_summary': {
        if (!getVertical(store.settings.businessType).hasScheduling) {
          const somaDeHoje = (tipo: 'revenue' | 'expense') => store.transactions
            .filter(t => t.date === hoje && t.type === tipo).reduce((soma, t) => soma + t.amount, 0);
          return informar(`Hoje: entrou R$ ${reais(somaDeHoje('revenue'))}, saiu R$ ${reais(somaDeHoje('expense'))}.`);
        }
        const todayAppts = store.appointments.filter(a => a.date === hoje && a.status !== 'Cancelado');
        const revenue = store.transactions
          .filter(t => t.date === hoje && t.type === 'revenue')
          .reduce((sum, t) => sum + t.amount, 0);
        return informar(`Hoje: ${todayAppts.length} agendamento${todayAppts.length === 1 ? '' : 's'}. Total em vendas: R$ ${reais(revenue)}.`);
      }

      case 'show_dashboard_summary':
        store.setActiveTab('dashboard');
        return null;

      case 'search_client':
        if (data.clientName) store.setModalToOpen(null, { busca: String(data.clientName) });
        store.setActiveTab('clients');
        return null;

      case 'show_financial_summary': {
        // Só este mês: parcelas e contas futuras já lançadas entravam na soma.
        const mes = hoje.slice(0, 7);
        const monthRevenue = store.transactions
          .filter(t => t.type === 'revenue' && t.date.startsWith(mes))
          .reduce((sum, t) => sum + t.amount, 0);
        const monthExpenses = store.transactions
          .filter(t => t.type === 'expense' && t.date.startsWith(mes))
          .reduce((sum, t) => sum + t.amount, 0);
        return informar(`Este mês: receitas R$ ${reais(monthRevenue)}, despesas R$ ${reais(monthExpenses)}, resultado R$ ${reais(monthRevenue - monthExpenses)}.`);
      }

      case 'list_inactive_clients': {
        const thirtyDaysAgo = dataLocal(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
        const inactive = store.clients.filter(c => c.lastVisit && c.lastVisit < thirtyDaysAgo);
        return informar(inactive.length > 0
          ? `${inactive.length} sem visita há mais de 30 dias: ${inactive.slice(0, 3).map(c => c.name).join(', ')}${inactive.length > 3 ? '...' : ''}`
          : 'Ninguém está há mais de 30 dias sem visita.');
      }

      case 'update_client_notes': {
        const { clientName, notes } = data;
        if (!clientName || !notes) return perguntar('De quem é a observação, e o que devo anotar?');
        const { cliente, aviso } = acharCliente(clientName);
        if (!cliente) return aviso;
        await store.updateClient(cliente.id, {
          notes: cliente.notes ? `${cliente.notes}\n---\n${notes}` : notes
        });
        return informar(`Anotado no cadastro de ${cliente.name}.`);
      }

      case 'send_whatsapp': {
        const { clientName } = data;
        if (!clientName) return perguntar('Para quem devo abrir o WhatsApp?');
        const { cliente, aviso } = acharCliente(clientName);
        if (!cliente) return aviso;

        // Montava wa.me com os dígitos crus, sem o 55: "(11) 99999-8888"
        // virava wa.me/11999998888, que o WhatsApp lê como número dos EUA.
        const link = linkWhatsApp(cliente.phone, `Olá, ${cliente.name}! Passo para confirmar seu horário.`);
        if (!link) return falhar(`${cliente.name} não tem um telefone válido no cadastro.`);
        return { mensagem: `A mensagem para ${cliente.name} está pronta.`, pergunta: false, link };
      }

      // Excluir nunca acontece direto da fala: um nome mal ouvido apagaria a
      // pessoa errada. A folha mostra o que vai sair e espera o toque.
      case 'delete_client': {
        const { clientName } = data;
        if (!clientName) return perguntar('Qual cadastro devo excluir?');
        const { cliente, aviso } = acharCliente(clientName);
        if (!cliente) return aviso;
        return {
          mensagem: `Excluir o cadastro de ${cliente.name}? Os agendamentos continuam na agenda, e isso não pode ser desfeito.`,
          pergunta: false,
          confirmar: async () => {
            await store.deleteClient(cliente.id);
            return `Cadastro de ${cliente.name} excluído.`;
          },
        };
      }

      case 'delete_transaction': {
        const { type, amount, description, date } = data;
        const valor = Math.abs(Number(amount));
        const temValor = Number.isFinite(valor) && valor > 0;
        // Palavras que identificam o lançamento ("gasolina", "aluguel"). As
        // genéricas saem: "despesa de gasolina" tem que achar "Gasolina".
        const GENERICAS = ['despesa', 'receita', 'gasto', 'venda', 'lancamento', 'reais', 'pagamento', 'entrada', 'saida'];
        const palavras = semAcento(String(description ?? ''))
          .split(/[^a-z0-9]+/)
          .filter(p => p.length >= 3 && !GENERICAS.includes(p));
        if (!temValor && palavras.length === 0 && !dataValida(date)) {
          return perguntar('Qual lançamento devo excluir? Diga o valor ou a descrição.');
        }

        const candidatos = store.transactions.filter(t =>
          (type !== 'revenue' && type !== 'expense' ? true : t.type === type) &&
          (!temValor || Math.abs(t.amount - valor) < 0.005) &&
          palavras.every(p => semAcento(`${t.description} ${t.category}`).includes(p)) &&
          (!dataValida(date) || t.date === date)
        );
        if (candidatos.length === 0) return falhar('Não encontrei esse lançamento no financeiro.');
        if (candidatos.length > 1) {
          return perguntar(`Encontrei ${candidatos.length} lançamentos assim. Diga a data ou a descrição para eu achar o certo.`);
        }

        const t = candidatos[0];
        const [, mes, dia] = t.date.split('-');
        return {
          mensagem: `Excluir ${t.type === 'revenue' ? 'a receita' : 'a despesa'} "${t.description}" de R$ ${reais(t.amount)}, do dia ${dia}/${mes}? Isso não pode ser desfeito.`,
          pergunta: false,
          confirmar: async () => {
            await store.deleteTransaction(t.id);
            return `${t.type === 'revenue' ? 'Receita' : 'Despesa'} de R$ ${reais(t.amount)} excluída.`;
          },
        };
      }

      // Cobrança: abre a tela de cobrança com cliente e valor preenchidos. A
      // pessoa confere e toca em Enviar. Abrir o WhatsApp direto daqui, sem
      // toque, era bloqueado pelo navegador, e um nome entendido errado
      // mandava a cobrança para outra pessoa.
      case 'charge_pix': {
        const { clientName, amount } = data;
        const valor = typeof amount === 'number' ? Math.round(Math.abs(amount) * 100) / 100 : lerValorEmReais(String(amount ?? ''));
        if (!clientName) return perguntar('Quem devo cobrar?');
        if (!valor) return perguntar(`Qual o valor da cobrança de ${clientName}?`);
        if (!chavePixValida(store.settings.pixChave ?? '')) {
          return falhar(store.papel === 'dono'
            ? 'Cadastre sua chave PIX em Mais → Configurações para eu poder cobrar.'
            : 'Peça ao dono do negócio para cadastrar a chave PIX em Mais → Configurações.');
        }
        const { cliente, aviso } = acharCliente(clientName);
        if (!cliente) return aviso;
        store.setCobrancaPendente({ cliente: { name: cliente.name, phone: cliente.phone }, valor });
        return informar(`Confira a cobrança de R$ ${reais(valor)} para ${cliente.name} e toque em Enviar.`);
      }

      // A IA devolveu uma ação que o app não faz: dizia "Feito" sem nada ter mudado.
      default:
        return falhar('Não entendi. Diga um comando por vez.');
    }
  };

  return { parseCommand, executeCommand };
}
