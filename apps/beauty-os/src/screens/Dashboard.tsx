import React, { useState, useRef } from 'react';
import { Avatar, Modal, Button, Toast, BotaoIcone } from '../components/UI';
import { Logo } from '../components/Logo';
import { FitaDoDia } from '../components/agenda/FitaDoDia';
import { MessageCircle, Bell, Camera, RotateCw, CalendarPlus, UserPlus, ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import { resolveMessage, openWhatsApp, linkWhatsApp } from '../lib/whatsapp';
import { chaveAniversario, cn, dataLocal, ehAniversarioHoje, emMinutos, reais } from '../lib/utils';
import { diaPorExtenso } from '../lib/dia';
import { noPeriodo, periodo } from '../lib/financeiro';
import { useAgora } from '../hooks/useAgora';
import { useStore, TAMANHO_MAXIMO_FOTO, ERRO_FORMATO_FOTO, type Appointment } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { podeUsar, podeAbrirAba } from '../lib/permissoes';
import { useWeather } from '../hooks/useWeather';

export default function Dashboard() {
  const { setActiveTab, setModalToOpen, updateUserAvatar, getRevenueForecast, clients, appointments, transactions, user, notifications, markNotificationAsRead, automationTemplates, automationLogs, addAutomationLog, setShowDevTools, settings } = useStore();
  // Esta tela era a única que ignorava a vertical: falava sempre em cliente e
  // agendamento. Em Finanças Pessoais a navegação já esconde Agenda e
  // Clientes, mas o início continuava oferecendo os dois — e os atalhos
  // levavam a uma aba que o App devolve no mesmo instante.
  const vertical = getVertical(settings.businessType);
  const agenda = vertical.hasScheduling;
  const papel = useStore(state => state.papel);
  const areasDaEquipe = useStore(state => state.areas);
  const acesso = { papel, areas: areasDaEquipe };
  const veFinanceiro = podeUsar(acesso, 'financeiro');
  const veAgenda = agenda && podeUsar(acesso, 'agenda');
  const veClientes = agenda && podeAbrirAba(acesso, 'clients');
  const gravaClientes = agenda && (podeUsar(acesso, 'clientes') || podeUsar(acesso, 'agenda'));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [localToast, setLocalToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.location.reload();
  };
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);

  const startLongPress = () => {
    longPressTimer.current = setTimeout(() => {
      setShowDevTools(true);
      if (navigator.vibrate) navigator.vibrate(50);
    }, 2000); // 2 seconds long press
  };

  const endLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
    }
  };

  const { weather } = useWeather();
  const agora = useAgora();
  const unreadCount = notifications.filter(n => !n.read).length;

  // A foto é o logo do negócio (página pública): só o dono troca.
  const handleAvatarClick = () => {
    if (papel === 'dono') fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > TAMANHO_MAXIMO_FOTO) {
      setLocalToast({ message: 'A imagem deve ter menos de 20 MB.', type: 'error' });
      return;
    }

    // Aqui não havia aviso nenhum, nem de sucesso nem de falha: trocar a foto
    // e não ver nada acontecer era indistinguível de um erro de gravação.
    try {
      await updateUserAvatar(file);
      setLocalToast({ message: 'Foto atualizada', type: 'success' });
    } catch (erro) {
      const formato = erro instanceof Error && erro.message === ERRO_FORMATO_FOTO;
      setLocalToast({ message: formato ? ERRO_FORMATO_FOTO : 'Não foi possível salvar a foto. Tente novamente.', type: 'error' });
    }
  };

  const getBibleVerse = () => {
    const verses = [
      { text: "O Senhor é o meu pastor; nada me faltará.", ref: "Salmo 23:1" },
      { text: "Tudo posso naquele que me fortalece.", ref: "Filipenses 4:13" },
      { text: "Seja forte e corajoso! O Senhor, seu Deus, estará com você.", ref: "Josué 1:9" },
      { text: "O Senhor é a minha luz e a minha salvação; de quem terei medo?", ref: "Salmo 27:1" },
      { text: "Entrega o teu caminho ao Senhor; confia nele, e ele o fará.", ref: "Salmo 37:5" },
      { text: "Pois eu sei os planos que tenho para vocês; planos de paz.", ref: "Jeremias 29:11" },
      { text: "Alegrem-se na esperança, sejam pacientes na tribulação.", ref: "Romanos 12:12" },
      { text: "O que é impossível para os homens é possível para Deus.", ref: "Lucas 18:27" },
      { text: "Mil cairão ao teu lado, mas o mal não chegará a ti.", ref: "Salmo 91:7" },
      { text: "O Senhor te abençoe e te guarde.", ref: "Números 6:24" },
      { text: "Deem graças ao Senhor, porque ele é bom.", ref: "Salmo 136:1" },
      { text: "A paz de Deus, que excede todo o entendimento, guardará você.", ref: "Filipenses 4:7" },
      { text: "Espera no Senhor, anima-te, e ele fortalecerá o teu coração.", ref: "Salmo 27:14" },
      { text: "O amor é sofredor, é benigno; o amor tudo suporta.", ref: "1 Coríntios 13:4" },
      { text: "Busquem, pois, em primeiro lugar o Reino de Deus.", ref: "Mateus 6:33" },
      { text: "Lâmpada para os meus pés é tua palavra e luz, para o meu caminho.", ref: "Salmo 119:105" },
      { text: "Guardei no coração a tua palavra para não pecar contra ti.", ref: "Salmo 119:11" },
      { text: "Grandes coisas fez o Senhor por nós, por isso estamos alegres.", ref: "Salmo 126:3" },
      { text: "O coração alegre aformoseia o rosto.", ref: "Provérbios 15:13" },
      { text: "Onde o Espírito do Senhor está, aí há liberdade.", ref: "2 Coríntios 3:17" }
    ];
    
    // Pick based on day of the year
    const dayOfYear = Math.floor((new Date().getTime() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
    return verses[dayOfYear % verses.length];
  };

  const verse = getBibleVerse();
  const now = new Date();
  const today = agora.hoje;

  // Cancelados não contam como atendimento do dia.
  const doDia = appointments
    .filter(a => a.date === today && a.status !== 'Cancelado')
    .sort((a, b) => a.time.localeCompare(b.time));
  const faltam = doDia.filter(a => a.status !== 'Concluído' && emMinutos(a.time) + (a.duration || 60) > agora.minutos);
  const previstoHoje = doDia.reduce((n, a) => n + (a.price || 0), 0);
  const nomeDe = (a: Appointment) => clients.find(c => c.id === a.clientId)?.name || a.clientName || vertical.clientNoun;

  // O mês corrente, e não tudo desde o primeiro lançamento: um acumulado que
  // só cresce não diz se o negócio vai bem agora.
  const mes = periodo('mes', today);
  const doMes = veFinanceiro ? noPeriodo(transactions, mes) : [];
  const soma = (tipo: 'revenue' | 'expense') => doMes.filter(x => x.type === tipo).reduce((n, x) => n + x.amount, 0);
  const entrou = soma('revenue');
  const saiu = soma('expense');
  const sobrou = entrou - saiu;
  const nomeDoMes = mes.rotulo.split(' ')[0].toLowerCase();
  // A projeção soma os horários do mês: só faz sentido para quem também vê a agenda.
  const projecao = veFinanceiro && agenda && (podeUsar(acesso, 'agenda') || podeUsar(acesso, 'clientes')) ? getRevenueForecast() : 0;

  // O que já foi mandado sai da lista, também depois de fechar o app.
  const [mandados, setMandados] = useState<string[]>([]);
  const jaMandou = (chave: string) => mandados.includes(chave) || !!automationLogs?.includes(chave);
  const marcarMandado = (chave: string) => {
    setMandados(antes => [...antes, chave]);
    addAutomationLog(chave).catch(() => setLocalToast({ message: 'Sem conexão: não consegui guardar que essa mensagem já foi.', type: 'error' }));
  };

  const birthdaysToday = clients.filter(c => ehAniversarioHoje(c.birthDate, today) && !jaMandou(chaveAniversario(c.id, today)));

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = dataLocal(tomorrow);
  // Só quem ainda vem: o lembrete ia também para quem tinha cancelado.
  const tomorrowAppointments = appointments.filter(a =>
    a.date === tomorrowStr && (a.status === 'Confirmado' || a.status === 'Pendente')
  );
  const chaveLembrete = (a: Appointment) => `reminder_${a.id}_${tomorrowStr}`;
  const telefoneDe = (a: Appointment) => clients.find(c => c.id === a.clientId)?.phone || a.clientPhone || '';
  // Quem não tem telefone nunca conta como lembrado.
  const lembraveis = tomorrowAppointments.filter(a => linkWhatsApp(telefoneDe(a), ''));
  const semTelefone = tomorrowAppointments.length - lembraveis.length;
  const porLembrar = lembraveis.filter(a => !jaMandou(chaveLembrete(a)));

  const handleSendBirthday = (client: any) => {
    const template = automationTemplates.find(t => t.type === 'birthday' && t.isActive);
    if (!template) {
      setLocalToast({ message: 'Ative a mensagem de aniversário em Automação para enviar os parabéns.', type: 'error' });
      return;
    }

    const message = resolveMessage(template.message, {
      nome: client.name,
      empresa: settings.studioName || 'Meu Negócio'
    });

    if (!openWhatsApp(client.phone, message)) {
      setLocalToast({ message: `${client.name} não tem telefone cadastrado.`, type: 'error' });
      return;
    }
    marcarMandado(chaveAniversario(client.id, today));
  };

  // Um lembrete por toque, avançando na lista. O botão abria sempre o
  // WhatsApp do primeiro agendamento de amanhã: com cinco agendamentos, os
  // outros quatro nunca eram lembrados — e o card dizia "Lembrar Clientes".
  // Abrir várias conversas de uma vez o navegador bloqueia.
  const handleBulkReminders = () => {
    const template = automationTemplates.find(t => t.type === 'reminder' && t.isActive);
    if (!template) {
      setLocalToast({ message: 'Ative a mensagem de lembrete em Automação para enviar.', type: 'error' });
      return;
    }
    const [appt] = porLembrar;
    if (!appt) return;
    const client = clients.find(c => c.id === appt.clientId);

    const message = resolveMessage(template.message, {
      nome: client?.name || appt.clientName,
      servico: appt.service,
      data: 'amanhã',
      hora: appt.time,
      empresa: settings.studioName || 'Meu Negócio'
    });

    if (openWhatsApp(telefoneDe(appt), message)) marcarMandado(chaveLembrete(appt));
  };

  const avisarSobre = (a: Appointment) => {
    const nome = nomeDe(a);
    if (!openWhatsApp(telefoneDe(a), `Olá, ${nome}! Confirmando seu horário: ${a.service} às ${a.time.slice(0, 5)}.`)) {
      setLocalToast({ message: `${nome} não tem telefone válido.`, type: 'error' });
    }
  };

  const tituloDoDia = doDia.length === 0 ? 'Nenhum horário hoje'
    : faltam.length === 0 ? `${doDia.length === 1 ? 'O horário' : `Os ${doDia.length} horários`} de hoje já ${doDia.length === 1 ? 'passou' : 'passaram'}`
    : faltam.length === doDia.length ? `${doDia.length} ${doDia.length === 1 ? 'horário' : 'horários'} hoje`
    : `${faltam.length === 1 ? 'Falta 1 horário' : `Faltam ${faltam.length} horários`} hoje`;

  const abrir = (tab: string, modal?: 'appointment' | 'client' | 'revenue' | 'expense') => {
    setActiveTab(tab);
    if (modal) setModalToOpen(modal);
  };

  // Parcelas futuras já lançadas empurravam o gasto de hoje para fora da lista.
  const ultimos = transactions.filter(x => x.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  const atalhos = [
    // Com o dia vazio, marcar já é o botão grande lá em cima.
    ...(veAgenda && faltam.length > 0 ? [{ rotulo: 'Marcar horário', icone: CalendarPlus, acao: () => abrir('agenda', 'appointment') }] : []),
    ...(gravaClientes ? [{ rotulo: `Nov${vertical.clientGender === 'f' ? 'a' : 'o'} ${vertical.clientNoun.toLowerCase()}`, icone: UserPlus, acao: () => abrir('clients', 'client') }] : []),
    ...(veFinanceiro ? [
      { rotulo: agenda ? 'Lançar venda' : 'Lançar entrada', icone: ArrowDownLeft, acao: () => abrir('financial', 'revenue') },
      { rotulo: 'Lançar despesa', icone: ArrowUpRight, acao: () => abrir('financial', 'expense') },
    ] : []),
  ];

  return (
    <div className="overflow-y-auto h-full hide-scrollbar">
      <div className="mx-auto max-w-xl px-5 pb-8 flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 pt-4 pb-5">
        <div
          className="select-none"
          onMouseDown={startLongPress}
          onMouseUp={endLongPress}
          onMouseLeave={endLongPress}
          onTouchStart={startLongPress}
          onTouchEnd={endLongPress}
        >
          <Logo size="sm" />
        </div>
        <div className="flex items-center -mr-1">
          <BotaoIcone rotulo="Atualizar" onClick={handleRefresh} className="text-ios-text-secondary">
            <RotateCw size={19} className={isRefreshing ? 'animate-spin' : undefined} />
          </BotaoIcone>
          <BotaoIcone rotulo={unreadCount ? `Notificações, ${unreadCount} sem ler` : 'Notificações'} onClick={() => setIsNotificationsOpen(true)} className="text-ios-text-secondary">
            <Bell size={20} />
            {unreadCount > 0 && <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-ios-gold rounded-full border-2 border-ios-bg" />}
          </BotaoIcone>
          <button
            type="button"
            onClick={handleAvatarClick}
            disabled={papel !== 'dono'}
            aria-label={papel === 'dono' ? 'Trocar a foto do negócio' : 'Sua conta'}
            className="relative group ml-1 rounded-full"
          >
            <Avatar
              size="md"
              src={user?.user_metadata?.avatar_url || undefined}
              fallback={settings.studioName || user?.user_metadata?.full_name || 'U'}
            />
            {papel === 'dono' && (
              <span className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={14} className="text-[#fff]" />
              </span>
            )}
          </button>
          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
        </div>
      </header>

      {/* O dia. É a primeira pergunta de quem abre o app entre um cliente e outro. */}
      {veAgenda ? (
        <section className="flex flex-col">
          <p className="text-[14px] text-ios-text-secondary">{diaPorExtenso(today)}</p>
          <h1 className="text-[30px] leading-[1.20] font-bold text-ios-text-primary mt-0.5">{tituloDoDia}</h1>
          {veFinanceiro && previstoHoje > 0 && (
            <p className="text-[15px] text-ios-text-secondary mt-1">{reais(previstoHoje)} em atendimentos marcados</p>
          )}
          <div className="mt-5">
            <FitaDoDia horarios={doDia} agora={agora.minutos} proximoId={faltam[0]?.id} aoTocar={() => abrir('agenda')} />
          </div>

          {faltam.length > 0 ? (
            <ul className="mt-3 flex flex-col">
              {faltam.slice(0, 3).map((a, i) => (
                <li key={a.id} className="flex items-center gap-1 border-b border-ios-border last:border-0">
                  <button type="button" onClick={() => abrir('agenda')} className="flex-1 min-w-0 flex items-center gap-4 py-3 text-left">
                    <span className={cn('min-w-12 shrink-0 whitespace-nowrap text-[17px] font-semibold tabular-nums', i === 0 ? 'text-ios-gold' : 'text-ios-text-primary')}>{a.time.slice(0, 5)}</span>
                    <span className="min-w-0 flex flex-col">
                      <span className="text-[16px] font-semibold text-ios-text-primary truncate">{nomeDe(a)}</span>
                      <span className="text-[14px] text-ios-text-secondary truncate">{a.service}{a.status === 'Pendente' && ' · a confirmar'}</span>
                    </span>
                  </button>
                  <BotaoIcone rotulo={`Mandar mensagem para ${nomeDe(a)}`} onClick={() => avisarSobre(a)} className="text-ios-text-secondary">
                    <MessageCircle size={20} />
                  </BotaoIcone>
                </li>
              ))}
              {faltam.length > 3 && (
                <li>
                  <button type="button" onClick={() => abrir('agenda')} className="min-h-11 text-[15px] font-medium text-ios-gold">
                    {faltam.length === 4 ? 'Mais 1 na agenda' : `Mais ${faltam.length - 3} na agenda`}
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <Button className="mt-4 self-start" onClick={() => abrir('agenda', 'appointment')}>
              <CalendarPlus size={19} /> Marcar horário
            </Button>
          )}
        </section>
      ) : (
        <section>
          <p className="text-[14px] text-ios-text-secondary">{diaPorExtenso(today)}</p>
          <h1 className="text-[30px] leading-[1.20] font-bold text-ios-text-primary mt-0.5">{settings.studioName || 'Meu Negócio'}</h1>
        </section>
      )}

      {/* O que pede uma mensagem agora. */}
      {((veClientes && birthdaysToday.length > 0) || (veAgenda && tomorrowAppointments.length > 0)) && (
        <section className="mt-6 card-immersive px-4 divide-y divide-ios-border">
          {veAgenda && tomorrowAppointments.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-[min-content]">
                <p className="text-[16px] font-semibold text-ios-text-primary">Lembrar quem vem amanhã</p>
                <p className="text-[14px] text-ios-text-secondary">{tomorrowAppointments.length === 1 ? '1 horário marcado' : `${tomorrowAppointments.length} horários marcados`}{semTelefone > 0 && `, ${semTelefone} sem telefone`}</p>
              </div>
              {porLembrar.length > 0 ? (
                <Button variant="secondary" onClick={handleBulkReminders} className="min-h-11 px-4 text-[15px]">
                  {lembraveis.length > 1
                    ? `Lembrar ${lembraveis.length - porLembrar.length + 1} de ${lembraveis.length}`
                    : 'Lembrar'}
                </Button>
              ) : lembraveis.length > 0 && (
                <p className="text-[15px] font-medium text-ios-text-secondary">{lembraveis.length > 1 ? 'Todos lembrados' : 'Já lembrado'}</p>
              )}
            </div>
          )}
          {veClientes && birthdaysToday.map(c => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-[min-content]">
                <p className="text-[16px] font-semibold text-ios-text-primary">{c.name}</p>
                <p className="text-[14px] text-ios-text-secondary">Faz aniversário hoje</p>
              </div>
              <Button variant="secondary" onClick={() => handleSendBirthday(c)} className="min-h-11 px-4 text-[15px]">Parabenizar</Button>
            </div>
          ))}
        </section>
      )}

      {veFinanceiro && (
        <button type="button" onClick={() => abrir('financial')} className="mt-6 card-immersive p-4 text-left active:opacity-80">
          <span className="flex items-center justify-between gap-2">
            <span className="text-[15px] text-ios-text-secondary">{sobrou < 0 ? 'Faltou' : 'Sobrou'} em {nomeDoMes}</span>
            <ChevronRight size={18} className="text-ios-text-secondary" />
          </span>
          <span className={cn('block text-[28px] leading-[1.29] font-bold tabular-nums mt-0.5', sobrou < 0 ? 'text-perigo' : 'text-ios-text-primary')}>{reais(Math.abs(sobrou), true)}</span>
          <span className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px] tabular-nums">
            <span className="text-ios-text-secondary">Entrou <span className="font-semibold text-entrou">{reais(entrou)}</span></span>
            <span className="text-ios-text-secondary">Saiu <span className="font-semibold text-ios-text-primary">{reais(saiu)}</span></span>
          </span>
          {projecao > 0 && (
            <span className="block mt-2 text-[14px] text-ios-text-secondary">Ainda há {reais(projecao)} marcados até o fim do mês</span>
          )}
        </button>
      )}

      {atalhos.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-2">
          {atalhos.map(a => (
            <button key={a.rotulo} type="button" onClick={a.acao} className="min-h-13 px-3.5 py-2 rounded-[14px] bg-white/6 flex items-center gap-2.5 text-left text-[15px] font-medium leading-[1.33] text-ios-text-primary active:bg-white/10">
              <a.icone size={19} className="shrink-0 text-ios-text-secondary" />
              <span className="min-w-0">{a.rotulo}</span>
            </button>
          ))}
        </div>
      )}

      {/* Sem agenda, o que interessa no dia a dia é o último dinheiro que andou. */}
      {veFinanceiro && !veAgenda && ultimos.length > 0 && (
        <section className="mt-6">
          <h2 className="text-[17px] font-semibold text-ios-text-primary pb-1">Últimos lançamentos</h2>
          <ul className="divide-y divide-ios-border">
            {ultimos.map(t => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-[16px] text-ios-text-primary truncate">{t.description || t.category}</span>
                  <span className="block text-[14px] text-ios-text-secondary">{t.date.slice(8, 10)}/{t.date.slice(5, 7)}</span>
                </span>
                <span className={cn('shrink-0 text-[16px] font-semibold tabular-nums', t.type === 'revenue' ? 'text-entrou' : 'text-ios-text-primary')}>{reais(t.type === 'revenue' ? t.amount : -t.amount, true)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <figure className="mt-8">
        <blockquote className="text-[17px] leading-[1.65] text-ios-text-primary text-pretty">{verse.text}</blockquote>
        <figcaption className="text-[14px] text-ios-text-secondary mt-1">{verse.ref}</figcaption>
      </figure>

      {weather && (
        <p className="mt-6 text-[14px] leading-[1.43] text-ios-text-secondary">
          <span className="font-semibold text-ios-text-primary">{weather.temp}° em {weather.city}</span>, {weather.condition.toLowerCase()}. {weather.tip}
        </p>
      )}
      </div>

      <Modal 
        isOpen={isNotificationsOpen} 
        onClose={() => setIsNotificationsOpen(false)} 
        title="Notificações"
      >
        <div className="flex flex-col divide-y divide-ios-border">
          {notifications.length > 0 ? (
            [...notifications].reverse().map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => markNotificationAsRead(n.id)}
                className="py-3 flex flex-col gap-0.5 text-left"
              >
                <span className="flex items-center gap-2">
                  {!n.read && <span className="w-2 h-2 shrink-0 rounded-full bg-ios-gold" aria-label="Sem ler" />}
                  <span className={cn('text-[16px]', n.read ? 'text-ios-text-secondary' : 'font-semibold text-ios-text-primary')}>{n.title}</span>
                </span>
                <span className="text-[15px] leading-snug whitespace-pre-line text-ios-text-secondary">{n.message}</span>
                <span className="text-[13px] text-ios-text-secondary">{new Date(n.createdAt).toLocaleDateString('pt-BR')} às {new Date(n.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
              </button>
            ))
          ) : (
            <p className="py-10 text-[15px] text-ios-text-secondary">{agenda ? 'Nada por aqui. Quando alguém reservar pelo seu link, o aviso chega nesta lista.' : 'Nada por aqui.'}</p>
          )}
        </div>
      </Modal>

      <Toast
        isVisible={!!localToast}
        message={localToast?.message || ''}
        type={localToast?.type}
        onClose={() => setLocalToast(null)}
      />
    </div>
  );
}
