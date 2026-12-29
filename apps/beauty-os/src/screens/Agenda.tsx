import { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'motion/react';
import { Avatar, Modal, Button, Input, Textarea, Cabecalho, BotaoIcone } from '../components/UI';
import { Dias } from '../components/agenda/Dias';
import { GradeDoDia } from '../components/agenda/GradeDoDia';
import { Plus, ChevronLeft, ChevronRight, ChevronDown, MessageCircle, Download } from 'lucide-react';
import { cn, dataLocal, emMinutos, escapeICS, fimDoEventoICS, formatarTelefoneBR, reais } from '../lib/utils';
import { diaPorExtenso, emHora, janelaDoDia } from '../lib/dia';
import { somarDias, somarMeses } from '../lib/financeiro';
import { useAgora } from '../hooks/useAgora';
import { useStore, Appointment } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';

export default function Agenda() {
  const { appointments, clients, addAppointment, updateAppointment, updateAppointmentStatus, completeAppointment, isSlotAvailable, deleteAppointment, addTransaction, modalToOpen, modalData, setToast, setModalToOpen, automationTemplates } = useStore();
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);
  const agora = useAgora();
  // Mês mostrado no topo e na grade ("AAAA-MM"). Anda junto com o dia
  // escolhido, menos quando a pessoa folheia o mês aberto.
  const [mesVisto, setMesVisto] = useState(dataLocal().slice(0, 7));
  const [mesAberto, setMesAberto] = useState(false);
  const regua = useRef<HTMLDivElement>(null);
  const [selectedFullDate, setSelectedFullDate] = useState(dataLocal());
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);

  useEffect(() => {
    if (modalToOpen === 'appointment') {
      if (modalData) {
        setNewAppt(prev => ({ ...prev, ...modalData }));
      }
      setIsAddModalOpen(true);
      setModalToOpen(null);
    }
  }, [modalToOpen, modalData, setModalToOpen]);

  // New Appointment Form State
  const [newAppt, setNewAppt] = useState({
    clientId: '',
    service: '',
    time: '',
    date: selectedFullDate,
    duration: 60,
    price: 0,
    notes: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [concluindo, setConcluindo] = useState(false);
  const [whatsappPrompt, setWhatsappPrompt] = useState<{ phone: string, message: string, title?: string } | null>(null);

  const triggerAutomation = (type: string, appt: any) => {
    const template = automationTemplates.find(t => t.type === type && t.isActive);
    if (!template) return;

    const client = clients.find(c => c.id === appt.clientId);
    const phone = client?.phone || appt.clientPhone;
    if (!phone) return;

    const [year, month, day] = appt.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    const message = resolveMessage(template.message, {
      nome: client?.name || appt.clientName || 'Cliente',
      servico: appt.service,
      data: formattedDate,
      hora: appt.time,
      empresa: settings.studioName || 'Meu Negócio'
    });

    setWhatsappPrompt({ phone, message, title: template.title });
  };

  const handleAddAppointment = async () => {
    if (!newAppt.clientId || !newAppt.service || !newAppt.time || !newAppt.date) {
      setToast({ message: "Por favor, preencha todos os campos obrigatórios.", type: 'error' });
      return;
    }

    const now = new Date();
    const appointmentDateTime = new Date(`${newAppt.date}T${newAppt.time}:00`);
    
    // 1. Duration validation
    if (newAppt.duration <= 0) {
      setToast({ message: "A duração deve ser de pelo menos 1 minuto.", type: 'error' });
      return;
    }

    // 2. Past date validation (only for new appointments)
    if (!editingAppointment && appointmentDateTime < now) {
      setToast({ message: "Não é possível agendar para uma data ou hora no passado.", type: 'error' });
      return;
    }

    // 3. Duplicate check (same client, date, service)
    const isDuplicate = appointments.some(a => 
      a.clientId === newAppt.clientId && 
      a.date === newAppt.date && 
      a.service.toLowerCase() === newAppt.service.toLowerCase() &&
      a.id !== editingAppointment?.id &&
      a.status !== 'Cancelado'
    );

    if (isDuplicate) {
      if (!confirm("Já existe um agendamento desse serviço para essa pessoa no mesmo dia. Deseja continuar?")) {
        return;
      }
    }

    // O agendamento criado aqui saía sem client_name nem client_phone. A
    // receita da conclusão virava "Conclusão: Corte - Cliente" e o
    // cancelamento por voz não o encontrava pelo nome.
    const clienteEscolhido = clients.find(c => c.id === newAppt.clientId);
    const identificacao = clienteEscolhido
      ? { clientName: clienteEscolhido.name, clientPhone: clienteEscolhido.phone }
      : {};

    setIsSubmitting(true);
    try {
      if (editingAppointment) {
        // Conflict check for update (handled also in store now, but good to have here for UI control)
        if (!isSlotAvailable(newAppt.date, newAppt.time, newAppt.duration, editingAppointment.id)) {
          setToast({ message: "Conflito de horário! Verifique se já existe algo neste período.", type: 'error' });
          setIsSubmitting(false);
          return;
        }
        await updateAppointment(editingAppointment.id, { ...newAppt, ...identificacao, price: Number(newAppt.price) });
        setToast({ message: "Agendamento atualizado", type: 'success' });
      } else {
        // Conflict check for new
        if (!isSlotAvailable(newAppt.date, newAppt.time, newAppt.duration)) {
          setToast({ message: "Conflito de horário! Este slot já está ocupado por outro agendamento.", type: 'error' });
          setIsSubmitting(false);
          return;
        }

        await addAppointment({
          ...newAppt,
          ...identificacao,
          price: Number(newAppt.price),
          status: 'Confirmado'
        });
        triggerAutomation('confirmation', { ...newAppt, price: Number(newAppt.price) });
      }
      setIsAddModalOpen(false);
      setEditingAppointment(null);
      setNewAppt({
        clientId: '',
        service: '',
        time: '',
        date: selectedFullDate,
        duration: 60,
        price: 0,
        notes: ''
      });
    } catch (error) {
      if (error instanceof Error && error.message === "Horário ocupado") {
        return;
      }
      console.error(error);
      setToast({ message: "Erro ao salvar agendamento", type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const irPara = (dia: string) => {
    setSelectedFullDate(dia);
    setMesVisto(dia.slice(0, 7));
  };
  const folhear = (passo: 1 | -1) => {
    if (mesAberto) setMesVisto(somarMeses(mesVisto, passo));
    else irPara(somarDias(selectedFullDate, 7 * passo));
  };

  const diaDaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
  const semana = Array.from({ length: 7 }, (_, i) => somarDias(selectedFullDate, i - diaDaSemana(selectedFullDate)));
  const primeiro = `${mesVisto}-01`;
  const doMes = [
    ...Array<null>(diaDaSemana(primeiro)).fill(null),
    ...Array.from({ length: 31 }, (_, i) => somarDias(primeiro, i)).filter(d => d.startsWith(mesVisto)),
  ];
  const nomeDoMes = new Date(`${primeiro}T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });

  const doDia = appointments.filter(a => a.date === selectedFullDate);
  // Cancelado não ocupa a régua: aquele horário está livre de novo.
  const ativos = doDia.filter(a => a.status !== 'Cancelado');
  const cancelados = doDia.filter(a => a.status === 'Cancelado');
  const previsto = ativos.reduce((n, a) => n + (a.price || 0), 0);

  const novoEm = (hora = '') => {
    setNewAppt(prev => ({ ...prev, date: selectedFullDate, time: hora }));
    setIsAddModalOpen(true);
  };

  // Abre a régua no que interessa: a hora atual, ou o primeiro atendimento.
  useEffect(() => {
    const caixa = regua.current;
    if (!caixa) return;
    const { inicio, fim } = janelaDoDia(ativos);
    const alvo = selectedFullDate === agora.hoje
      ? Math.max(inicio, agora.minutos - 60)
      : ativos.length ? Math.min(...ativos.map(a => emMinutos(a.time))) - 30 : inicio;
    const grade = caixa.querySelector<HTMLElement>('[data-grade]');
    if (grade) caixa.scrollTop = alvo <= inicio ? 0 : ((alvo - inicio) / (fim - inicio)) * grade.offsetHeight;
  }, [selectedFullDate, appointments.length > 0]);

  const getClientName = (appt: Appointment) => {
    if (appt.clientId === 'public-booking') {
      return appt.clientName || 'Cliente Externo';
    }
    const client = clients.find(c => c.id === appt.clientId);
    return client?.name || appt.clientName || 'Cliente excluído';
  };

  const exportICS = (appt: Appointment) => {
    const [y, m, d] = appt.date.split('-');
    const [h, min] = appt.time.split(':');
    const padded = (n: string) => n.padStart(2, '0');
    const dtStart = `${y}${padded(m)}${padded(d)}T${padded(h)}${padded(min)}00`;
    const dtEnd = fimDoEventoICS(appt.date, appt.time, appt.duration || 60);
    const clientName = getClientName(appt);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Leshanot OS//Agenda//PT',
      'BEGIN:VEVENT',
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeICS(appt.service)} - ${escapeICS(clientName)}`,
      `DESCRIPTION:Serviço: ${escapeICS(appt.service)}\\nCliente: ${escapeICS(clientName)}\\nValor: R$ ${appt.price?.toFixed(2) || '0,00'}${appt.notes ? '\\nObs: ' + escapeICS(appt.notes) : ''}`,
      `LOCATION:${escapeICS(settings.studioName || '')}`,
      `STATUS:${appt.status === 'Cancelado' ? 'CANCELLED' : 'CONFIRMED'}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agendamento-${appt.date}-${appt.service.replace(/\s/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusDito: Record<string, string> = { Pendente: 'A confirmar', Confirmado: 'Confirmado', 'Concluído': 'Concluído', Cancelado: 'Cancelado' };

  return (
    <div className="relative h-full mx-auto max-w-2xl">
    <div className="flex flex-col h-full overflow-x-hidden overflow-y-auto hide-scrollbar mx-auto max-w-2xl">
      <div className="px-5 shrink-0">
        <Cabecalho
          titulo={
            <button type="button" onClick={() => { setMesAberto(v => !v); setMesVisto(selectedFullDate.slice(0, 7)); }} aria-expanded={mesAberto} className="flex items-center gap-1.5 text-left">
              <span className="first-letter:uppercase">{nomeDoMes}</span>
              {mesVisto.slice(0, 4) !== agora.hoje.slice(0, 4) && <span className="text-ios-text-secondary font-medium">{mesVisto.slice(0, 4)}</span>}
              <ChevronDown size={22} className={cn('shrink-0 text-ios-text-secondary transition-transform', mesAberto && 'rotate-180')} aria-label={mesAberto ? 'Fechar o mês' : 'Ver o mês inteiro'} />
            </button>
          }
        >
          {selectedFullDate !== agora.hoje && (
            <button type="button" onClick={() => irPara(agora.hoje)} className="min-h-11 px-3 text-[15px] font-semibold text-ios-gold">Hoje</button>
          )}
          <BotaoIcone rotulo={mesAberto ? 'Mês anterior' : 'Semana anterior'} onClick={() => folhear(-1)} className="text-ios-text-secondary"><ChevronLeft size={22} /></BotaoIcone>
          <BotaoIcone rotulo={mesAberto ? 'Próximo mês' : 'Próxima semana'} onClick={() => folhear(1)} className="text-ios-text-secondary -mr-2"><ChevronRight size={22} /></BotaoIcone>
        </Cabecalho>

        <Dias
          dias={mesAberto ? doMes : semana}
          horarios={appointments}
          escolhido={selectedFullDate}
          hoje={agora.hoje}
          aoEscolher={dia => { irPara(dia); setMesAberto(false); }}
        />

        <div className="flex flex-wrap items-baseline justify-between gap-x-3 mt-4 pb-3 border-b border-ios-border">
          <h2 className="text-[17px] font-semibold text-ios-text-primary">{selectedFullDate === agora.hoje ? 'Hoje' : diaPorExtenso(selectedFullDate)}</h2>
          <p className="text-[14px] text-ios-text-secondary tabular-nums">
            {ativos.length === 0 ? 'Dia livre' : ativos.length === 1 ? '1 horário' : `${ativos.length} horários`}
            {previsto > 0 && ` · ${reais(previsto)}`}
          </p>
        </div>
      </div>

      <div ref={regua} className="relative flex-1 min-h-[240px] overflow-y-auto px-5 pt-5 pb-24 hide-scrollbar">
        <div data-grade>
          <GradeDoDia
            horarios={ativos}
            ehHoje={selectedFullDate === agora.hoje}
            passado={selectedFullDate < agora.hoje}
            agora={agora.minutos}
            nomeDe={getClientName}
            aoAbrir={setSelectedAppointment}
            aoMarcar={novoEm}
            aoAvisar={a => triggerAutomation('custom', a)}
          />
        </div>
        {cancelados.length > 0 && (
          <div className="mt-6">
            <h3 className="text-[14px] font-medium text-ios-text-secondary">{cancelados.length === 1 ? '1 cancelado' : `${cancelados.length} cancelados`}</h3>
            {cancelados.map(a => (
              <button key={a.id} type="button" onClick={() => setSelectedAppointment(a)} className="w-full min-h-11 py-2 flex items-center gap-3 text-left text-[15px] text-ios-text-secondary border-b border-ios-border last:border-0">
                <span className="tabular-nums">{a.time.slice(0, 5)}</span>
                <span className="min-w-0 truncate line-through">{getClientName(a)}, {a.service}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>

      {/* Um toque abre o formulário. Mensagem e exclusão ficam no próprio
          atendimento: no menu daqui não dava para saber de qual deles era. */}
      <button
        type="button"
        onClick={() => novoEm()}
        aria-label="Marcar horário"
        className="absolute bottom-4 right-4 w-14 h-14 rounded-full bg-ios-gold text-sobre-destaque shadow-lg flex items-center justify-center active:scale-95 transition-transform z-30"
      >
        <Plus size={26} strokeWidth={2.4} />
      </button>

      {/* Appointment Detail Modal */}
      <AnimatePresence>
        {selectedAppointment && (
          <Modal 
            isOpen={!!selectedAppointment} 
            onClose={() => setSelectedAppointment(null)} 
            title="Atendimento"
            footer={
              <div className="flex flex-col gap-3">
                {selectedAppointment.status === 'Pendente' && (
                  <Button 
                    className="w-full min-h-14 py-1.5"
                    onClick={async () => {
                      try {
                        await updateAppointmentStatus(selectedAppointment.id, 'Confirmado');
                        setSelectedAppointment(null);
                        setToast({ message: "Agendamento confirmado!", type: 'success' });
                      } catch (err) {
                        setToast({ message: "Erro ao confirmar", type: 'error' });
                      }
                    }}
                  >
                    Confirmar horário
                  </Button>
                )}
                {selectedAppointment.status === 'Confirmado' && (
                  <Button
                    className="w-full min-h-14 py-1.5"
                    loading={concluindo}
                    disabled={concluindo}
                    onClick={async () => {
                      // Sem estado de carregamento, o segundo toque durante as
                      // quatro requisições lançava a receita duas vezes.
                      setConcluindo(true);
                      try {
                        await completeAppointment(selectedAppointment.id);
                        setSelectedAppointment(null);
                        triggerAutomation('post_attendance', selectedAppointment);
                      } catch (err) {
                        setToast({ message: "Erro ao concluir", type: 'error' });
                      } finally {
                        setConcluindo(false);
                      }
                    }}
                  >
                    Concluir atendimento
                  </Button>
                )}
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    className="min-h-14 py-1.5 px-4"
                    onClick={() => exportICS(selectedAppointment)}
                    title="Exportar para Calendário"
                  >
                    <Download size={18} />
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1 px-3 min-h-14 py-1.5"
                    onClick={() => {
                      setNewAppt({
                        clientId: selectedAppointment.clientId,
                        service: selectedAppointment.service,
                        time: selectedAppointment.time,
                        date: selectedAppointment.date,
                        duration: selectedAppointment.duration,
                        price: selectedAppointment.price || 0,
                        notes: selectedAppointment.notes || ''
                      });
                      setEditingAppointment(selectedAppointment);
                      setSelectedAppointment(null);
                      setIsAddModalOpen(true);
                    }}
                  >
                    Editar
                  </Button>
                  {/* Cancelar marca como Cancelado em vez de apagar. Apagando,
                      o segmento de campanha "quem cancelou" ficava sempre
                      vazio, o histórico do cliente sumia, e um atendimento já
                      Concluído podia ser removido com a receita dele ainda
                      lançada no Financeiro. */}
                  {/* Cancelado lançado por engano precisa de um jeito de sair
                      da agenda. Concluído não: tem receita lançada. */}
                  {selectedAppointment.status === 'Cancelado' && (
                    <Button
                      variant="secondary"
                      className="flex-1 px-3 min-h-14 py-1.5 text-perigo"
                      onClick={async () => {
                        if (!confirm('Excluir este agendamento da agenda?')) return;
                        try {
                          await deleteAppointment(selectedAppointment.id);
                          setSelectedAppointment(null);
                          setToast({ message: 'Agendamento excluído', type: 'success' });
                        } catch {
                          setToast({ message: 'Erro ao excluir agendamento', type: 'error' });
                        }
                      }}
                    >
                      Excluir
                    </Button>
                  )}
                  {(selectedAppointment.status === 'Confirmado' || selectedAppointment.status === 'Pendente') && (
                    <Button
                      variant="secondary"
                      className="flex-1 px-3 min-h-14 py-1.5 text-perigo"
                      onClick={async () => {
                        if (confirm('Cancelar este agendamento?')) {
                          try {
                            await updateAppointmentStatus(selectedAppointment.id, 'Cancelado');
                            setSelectedAppointment(null);
                            setToast({ message: "Agendamento cancelado", type: 'success' });
                          } catch (err) {
                            setToast({ message: "Erro ao cancelar agendamento", type: 'error' });
                          }
                        }
                      }}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <Avatar fallback={getClientName(selectedAppointment).charAt(0)} size="lg" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-[20px] leading-[1.20] font-bold text-ios-text-primary">{getClientName(selectedAppointment)}</h3>
                  <p className="text-[16px] text-ios-text-secondary mt-0.5">{selectedAppointment.service}</p>
                </div>
              </div>
              <dl className="text-[16px] divide-y divide-ios-border">
                {[
                  ['Quando', `${diaPorExtenso(selectedAppointment.date)}, das ${selectedAppointment.time.slice(0, 5)} às ${emHora(emMinutos(selectedAppointment.time) + (selectedAppointment.duration || 60))}`],
                  ['Valor', reais(selectedAppointment.price)],
                  ['Situação', `${statusDito[selectedAppointment.status]}${selectedAppointment.clientId === 'public-booking' ? ', reservado pelo link' : ''}`],
                  ['Telefone', formatarTelefoneBR(clients.find(c => c.id === selectedAppointment.clientId)?.phone || selectedAppointment.clientPhone || '')],
                  ['Observações', selectedAppointment.notes || ''],
                ].filter(([, valor]) => valor).map(([rotulo, valor]) => (
                  <div key={rotulo} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                    <dt className="text-ios-text-secondary">{rotulo}</dt>
                    <dd className="text-ios-text-primary font-medium text-right ml-auto whitespace-pre-line">{valor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Modal>
        )}

        {isAddModalOpen && (
          <Modal 
            isOpen={isAddModalOpen} 
            onClose={() => {
              setIsAddModalOpen(false);
              setEditingAppointment(null);
              // Sem limpar, "Adicionar" abria com os dados do agendamento
              // cuja edição tinha sido cancelada.
              setNewAppt({
        clientId: '',
        service: '',
        time: '',
        date: selectedFullDate,
        duration: 60,
        price: 0,
        notes: ''
      });
            }}  
            title={editingAppointment ? "Editar horário" : "Marcar horário"}
            footer={
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingAppointment(null);
                  setNewAppt({
        clientId: '',
        service: '',
        time: '',
        date: selectedFullDate,
        duration: 60,
        price: 0,
        notes: ''
      });
                }}>
                  Cancelar
                </Button>
                <Button 
                  onClick={handleAddAppointment} 
                  loading={isSubmitting}
                  disabled={!newAppt.clientId || !newAppt.service || !newAppt.time}
                >
                  {editingAppointment ? "Atualizar" : "Salvar"}
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Cliente</label>
                <select 
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none focus:border-ios-gold/50 appearance-none w-full"
                  value={newAppt.clientId}
                  onChange={e => setNewAppt({ ...newAppt, clientId: e.target.value })}
                >
                  <option value="" className="bg-ios-surface text-ios-text-primary">Selecione {vertical.clientGender === 'f' ? 'uma' : 'um'} {vertical.clientNoun.toLowerCase()}...</option>
                  {clients.map(c => <option key={c.id} value={c.id} className="bg-ios-surface text-ios-text-primary">{c.name}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium text-ios-text-secondary px-1">Serviço</label>
                  <Input 
                    placeholder={`Nome do ${vertical.serviceNoun.toLowerCase()}`} 
                    value={newAppt.service}
                    onChange={e => setNewAppt({ ...newAppt, service: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium text-ios-text-secondary px-1">Duração (min)</label>
                  <input 
                    type="number"
                    placeholder="60" 
                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none" 
                    value={newAppt.duration || ''}
                    onChange={e => setNewAppt({ ...newAppt, duration: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium text-ios-text-secondary px-1">Valor (R$)</label>
                  <input 
                    type="number"
                    placeholder="0,00" 
                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none" 
                    value={newAppt.price || ''}
                    onChange={e => setNewAppt({ ...newAppt, price: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="flex flex-col gap-1">
                   <label className="text-[13px] font-medium text-ios-text-secondary px-1">Horário</label>
                   <input 
                     type="time" 
                     className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none" 
                     value={newAppt.time}
                     onChange={e => setNewAppt({ ...newAppt, time: e.target.value })}
                   />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                 <label className="text-[13px] font-medium text-ios-text-secondary px-1">Data</label>
                 <input 
                   type="date" 
                   className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none" 
                   value={newAppt.date}
                   min={dataLocal()}
                   onChange={e => setNewAppt({ ...newAppt, date: e.target.value })}
                 />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Observações</label>
                <Textarea 
                  placeholder="Detalhes opcionais..." 
                  value={newAppt.notes}
                  onChange={e => setNewAppt({ ...newAppt, notes: e.target.value })}
                />
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {whatsappPrompt && (
          <Modal
            isOpen={!!whatsappPrompt}
            onClose={() => setWhatsappPrompt(null)}
            title="Automação WhatsApp"
          >
            <div className="flex flex-col gap-6">
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="w-16 h-16 rounded-full bg-ios-gold/10 flex items-center justify-center text-ios-gold">
                   <MessageCircle size={32} />
                </div>
                <div>
                   <h3 className="text-[20px] font-bold text-white tracking-tight">Enviar {whatsappPrompt.title}?</h3>
                   <p className="text-[14px] text-ios-text-secondary mt-1">
                     Enviando para o número {whatsappPrompt.phone}
                   </p>
                </div>
              </div>

              <div className="p-5 bg-white/5 border border-white/5 rounded-2xl">
                 <p className="text-[14px] text-white/80 italic leading-relaxed whitespace-pre-wrap">
                   "{whatsappPrompt.message}"
                 </p>
              </div>

              <div className="flex flex-col gap-3">
                 <Button className="min-h-14 py-1.5 bg-[#25D366] hover:bg-[#25D366]/90 border-none text-[#052E16]" onClick={() => {
                   if (!openWhatsApp(whatsappPrompt.phone, whatsappPrompt.message)) {
                     setToast({ message: 'Telefone inválido no cadastro. Corrija o número para enviar.', type: 'error' });
                   }
                   setWhatsappPrompt(null);
                 }}>
                    <MessageCircle size={20} className="mr-2" />
                    Abrir no WhatsApp
                 </Button>
                 <div className="grid grid-cols-2 gap-3">
                    <Button variant="secondary" className="min-h-12 py-1.5 border-white/5 bg-white/5" onClick={() => {
                        navigator.clipboard.writeText(whatsappPrompt.message);
                        setToast({ message: "Mensagem copiada!", type: 'success' });
                    }}>
                       Copiar Texto
                    </Button>
                    <Button variant="secondary" className="min-h-12 py-1.5 border-none" onClick={() => setWhatsappPrompt(null)}>
                       Cancelar
                    </Button>
                 </div>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
