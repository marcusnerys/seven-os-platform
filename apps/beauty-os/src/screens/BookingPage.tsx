import { useState, useEffect, useRef, ChangeEvent, useMemo } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Clock, ChevronLeft, CheckCircle2, User, Phone, MessageSquare, MessageCircle, Search, MapPin, ShieldCheck } from 'lucide-react';
import { Button, Toast } from '../components/UI';
import { dataLocal, formatarTelefoneBR, horarioIndisponivel, agoraEmSaoPaulo, reais, semAcento } from '../lib/utils';
import { supabase } from '../lib/supabase';

// ─── Types ───────────────────────────────────────────────
interface StudioInfo {
  studioName: string;
  location: string;
  avatarUrl: string;
  themeAccent: string;
  themeBg: 'dark' | 'light';
}


const TIME_SLOTS = ['08:00','09:00','10:00','11:00','13:00','14:00','15:00','16:00','17:00','18:00'];

function getNextDays(count: number): Date[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
}

function isPhoneValid(phone: string): boolean {
  return /^\(\d{2}\) \d{4,5}-\d{4}$/.test(phone);
}

// ─── Themed Colors Helper ─────────────────────────────────
function makeColors(accent: string, bg: 'dark' | 'light') {
  const isDark = bg === 'dark';
  return {
    pageBg: isDark ? '#0B0B0D' : '#F2F2F7',
    surface: isDark ? '#151518' : '#FFFFFF',
    surfaceAlt: isDark ? '#1C1C1E' : '#F0F0F5',
    textPrimary: isDark ? '#F5F5F7' : '#1C1C1E',
    textSecondary: isDark ? '#8E8E93' : '#5E5E63',
    border: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)',
    accent,
    // Dourado ou ciano como letra sobre branco não se lê: escurece no claro.
    accentInk: isDark ? accent : `color-mix(in oklab, ${accent} 52%, black)`,
    accentText: '#000000',
  };
}

// ─── Component ───────────────────────────────────────────
export default function BookingPage() {
  // App.tsx renderiza esta tela fora de um <Route path="/book/:userId">, então
  // useParams vem vazio e o id precisa sair do próprio caminho da URL.
  const { userId: routeUserId } = useParams();
  const { pathname } = useLocation();
  const userId = routeUserId ?? pathname.split('/book/')[1]?.split(/[/?#]/)[0];
  const [step, setStep] = useState(1); // 1=Serviço, 2=Data, 3=Horário, 4=Dados
  const [studio, setStudio] = useState<StudioInfo>({
    studioName: '',
    location: '',
    avatarUrl: '',
    themeAccent: '#D4AF37',
    themeBg: 'dark',
  });
  // null = ainda carregando. Antes o estado inicial era um catálogo fixo de
  // 14 serviços de beleza, então um negócio sem serviços cadastrados — ou um
  // link com id inválido — exibia esse cardápio falso e o cliente conseguia
  // reservar por ele, criando agendamento de algo que ninguém oferece.
  const [services, setServices] = useState<any[] | null>(null);
  const [selectedService, setSelectedService] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState('');
  // Força nova leitura dos horários depois de uma recusa por conflito.
  const [versaoHorarios, setVersaoHorarios] = useState(0);
  const [clientInfo, setClientInfo] = useState({ name: '', phone: '', notes: '' });
  const [honeypot, setHoneypot] = useState('');
  const [phoneError, setPhoneError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const step4EnteredAt = useRef<number>(0);
  const [isSuccess, setIsSuccess] = useState(false);
  // Cada etapa abre do topo: a página rola inteira e guardava a posição da anterior.
  const topo = useRef<HTMLDivElement>(null);
  useEffect(() => { topo.current?.scrollIntoView(); }, [step, isSuccess]);
  // null = ainda lendo. Lista vazia queria dizer "lendo", "falhou" e "nada
  // ocupado" ao mesmo tempo, e a falha oferecia todos os horários como livres.
  const [occupiedSlots, setOccupiedSlots] = useState<Array<{ time: string; duration: number }> | null | 'falhou'>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const colors = makeColors(studio.themeAccent, studio.themeBg);
  const availableDays = getNextDays(14);

  const agora = agoraEmSaoPaulo();
  const ehHoje = selectedDate !== null && dataLocal(selectedDate) === agora.dia;
  const agoraEmMinutos = agora.minutos;

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // ── Fetch studio info ──
  useEffect(() => {
    if (!userId || !UUID_REGEX.test(userId)) { setServices([]); return; }
    supabase.rpc('beautyos_public_settings', { p_empresa_id: userId }).then(({ data }) => {
      const s = data?.[0];
      if (s) {
        setStudio({
          studioName: s.studio_name || 'Agendamento online',
          location: s.location || '',
          avatarUrl: s.avatar_url || '',
          themeAccent: s.theme_accent || '#D4AF37',
          themeBg: s.theme_bg || 'dark',
        });
      }
    });
    supabase.rpc('beautyos_public_services', { p_empresa_id: userId }).then(({ data, error }) => {
      if (error) {
        setServices([]);
        setToast({ message: 'Não foi possível carregar os serviços. Recarregue a página.', type: 'error' });
        return;
      }
      setServices((data ?? []).map((r: any) => ({ id: r.id, name: r.name, price: Number(r.price) || 0, duration: r.duration, })));
    });
  }, [userId]);

  // ── Fetch occupied slots ──
  useEffect(() => {
    if (!selectedDate || !userId) return;
    const dateStr = dataLocal(selectedDate);
    // Guarda a duração junto: só o horário de início não basta para saber que
    // um atendimento de 120 min às 08:00 também ocupa as 09:00.
    setOccupiedSlots(null);
    // Resposta de uma data já trocada é descartada. No 4G, tocar em segunda e
    // logo em terça podia terminar com terça mostrando a ocupação de segunda.
    let ativo = true;
    supabase.rpc('beautyos_public_slots', { p_empresa_id: userId, p_date: dateStr }).then(({ data, error }) => {
      if (!ativo) return;
      if (error) {
        setOccupiedSlots('falhou');
        return;
      }
      setOccupiedSlots((data ?? []).map((r: any) => ({ time: r.time, duration: Number(r.duration) || 60 })));
    });
    return () => { ativo = false; };
  }, [selectedDate, userId, versaoHorarios]);

  // Trocar a data ou o serviço invalida o horário escolhido. Antes ele
  // ficava marcado: um horário livre na quarta seguia selecionado depois de
  // mudar para a quinta, onde estava ocupado, e só o envio acusava.
  useEffect(() => {
    setSelectedTime('');
  }, [selectedDate, selectedService]);

  const filteredServices = useMemo(() => (services ?? []).filter(s => {
    const matchSearch = semAcento(s.name).includes(semAcento(searchQuery));
    return matchSearch;
  }), [services, searchQuery]);

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    const formatted = formatarTelefoneBR(e.target.value);
    setClientInfo(prev => ({ ...prev, phone: formatted }));
    if (formatted.length > 0) setPhoneError(!isPhoneValid(formatted));
    else setPhoneError(false);
  };

  const handleBooking = async () => {
    // honeypot: bots preenchem o campo oculto, humanos não
    if (honeypot) return;

    // Tempo mínimo de 2s na etapa de confirmação. Sem o aviso, o clique
    // simplesmente não fazia nada e o visitante ficava sem saber se enviou.
    if (Date.now() - step4EnteredAt.current < 2000) {
      setToast({ message: 'Só um instante, confirmando seus dados...', type: 'error' });
      return;
    }

    // cooldown: bloqueia nova tentativa por 60s após envio
    const COOLDOWN_KEY = `booking_cooldown_${userId}`;
    const lastSent = parseInt(localStorage.getItem(COOLDOWN_KEY) ?? '0', 10);
    if (Date.now() - lastSent < 60_000) {
      setToast({ message: 'Aguarde um momento antes de tentar novamente.', type: 'error' });
      return;
    }

    if (!userId || !selectedService || !selectedDate || !selectedTime) {
      setToast({ message: 'Preencha todos os campos.', type: 'error' });
      return;
    }
    if (!clientInfo.name.trim()) {
      setToast({ message: 'Por favor, informe seu nome.', type: 'error' });
      return;
    }
    if (clientInfo.phone && !isPhoneValid(clientInfo.phone)) { setPhoneError(true); return; }
    setIsSubmitting(true);
    try {
      const dateStr = dataLocal(selectedDate);
      const { data: rpcResult, error: apptError } = await supabase.rpc(
        'beautyos_create_appointment_ratelimited',
        {
          p_empresa_id:   userId,
          p_client_name:  clientInfo.name,
          p_client_phone: clientInfo.phone || null,
          p_service:      selectedService.name,
          p_date:         dateStr,
          p_time:         selectedTime,
          p_price:        selectedService.price,
          p_duration:     selectedService.duration,
          p_notes:        clientInfo.notes || null,
        }
      );
      if (apptError) throw apptError;
      const falha = (rpcResult as any)?.error as string | undefined;
      if (falha) {
        const recados: Record<string, string> = {
          rate_limit_phone: 'Muitas tentativas. Aguarde um pouco e tente novamente.',
          rate_limit_studio: 'Muitas tentativas. Aguarde um pouco e tente novamente.',
          horario_ocupado: 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.',
          horario_no_passado: 'Esse horário já passou. Escolha uma data ou hora à frente.',
          estudio_inexistente: 'Link de agendamento inválido. Peça o endereço novamente.',
          duracao_invalida: 'Não foi possível agendar esse serviço. Fale com o estabelecimento.',
          servico_inexistente: 'Esse serviço não está mais disponível. Recarregue a página e escolha de novo.',
          horario_invalido: 'Horário inválido. Escolha um dos horários da lista.',
          data_invalida: 'Escolha uma data dentro dos próximos dias.',
          nome_invalido: 'Informe seu nome para reservar.',
          telefone_invalido: 'Confira o telefone: ele está longo demais.',
        };
        setToast({ message: recados[falha] ?? 'Não foi possível concluir a reserva. Tente novamente.', type: 'error' });
        // Volta para a escolha de horário: insistir no mesmo slot ocupado
        // recairia no mesmo erro.
        if (falha === 'horario_ocupado' || falha === 'horario_no_passado') {
          // Relê os horários: sem isso a lista continuava mostrando como
          // livre o horário que acabou de ser recusado.
          setVersaoHorarios(v => v + 1);
          setSelectedTime('');
          setStep(3);
        }
        return;
      }
      // A notificação ao dono é criada dentro da própria RPC. Fazê-la aqui
      // exigiria dar escrita anônima em beautyos_notifications, que era
      // justamente a brecha fechada na migration 0009.
      localStorage.setItem(`booking_cooldown_${userId}`, String(Date.now()));
      setIsSuccess(true);
    } catch {
      setToast({ message: 'Erro ao realizar agendamento. Tente novamente.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Success screen ──
  if (isSuccess) {
    const msg = `Olá, ${studio.studioName}!\n\nAcabei de fazer uma reserva:\n\n*${selectedService?.name}*\n${selectedDate?.toLocaleDateString('pt-BR')} às ${selectedTime}\n\nPor favor, confirme meu horário!`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;

    return (
      <div ref={topo} className="flex flex-col items-center justify-center min-h-[100dvh] p-8 text-center" style={{ background: colors.pageBg }}>
        <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300 }}
          className="w-24 h-24 rounded-full flex items-center justify-center mb-6"
          style={{ background: `${colors.accent}20` }}
        >
          <CheckCircle2 size={52} style={{ color: colors.accentInk }} />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <h1 className="text-[28px] font-bold tracking-tight mb-2" style={{ color: colors.textPrimary }}>Reserva enviada</h1>
          <p className="text-[15px] leading-relaxed mb-2" style={{ color: colors.textSecondary }}>
            Sua solicitação para <strong style={{ color: colors.textPrimary }}>{selectedService?.name}</strong> foi recebida.
          </p>
          <p className="text-[13px] mb-8" style={{ color: colors.textSecondary }}>
            Aguarde a confirmação de <strong style={{ color: colors.accentInk }}>{studio.studioName}</strong>.
          </p>
        </motion.div>

        <div className="w-full max-w-xs flex flex-col gap-3">
          <div className="p-4 rounded-2xl mb-2" style={{ background: colors.surface }}>
            <p className="text-[13px] font-medium mb-3" style={{ color: colors.accentInk }}>Resumo</p>
            <div className="flex flex-col gap-2 text-left">
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }} className="text-[13px]">Serviço</span>
                <span className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>{selectedService?.name}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }} className="text-[13px]">Data</span>
                <span className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>{selectedDate?.toLocaleDateString('pt-BR')}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }} className="text-[13px]">Horário</span>
                <span className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>{selectedTime}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }} className="text-[13px]">Valor</span>
                <span className="text-[13px] font-bold" style={{ color: colors.accentInk }}>{reais(selectedService?.price)}</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => window.open(waUrl, '_blank')}
            className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2"
            style={{ background: '#25D366', color: '#052E16' }}
          >
            <MessageCircle size={20} />
            Mandar pelo WhatsApp
          </button>
          <button
            onClick={() => window.location.reload()}
            className="w-full min-h-12 py-1.5 rounded-2xl text-[14px] font-medium"
            style={{ color: colors.textSecondary, background: colors.surface }}
          >
            Fazer outro agendamento
          </button>
        </div>
      </div>
    );
  }

  // ── Page shell ──
  return (
    <div ref={topo} className="max-w-xl mx-auto w-full min-h-[100dvh] flex flex-col overflow-x-clip" style={{ background: colors.pageBg, color: colors.textPrimary }}>

      {/* Header */}
      <header className="px-5 py-4 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-30 backdrop-blur-xl border-b"
        style={{ background: `${colors.pageBg}CC`, borderColor: colors.border }}
      >
        <div className="flex items-center gap-3">
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)} aria-label="Voltar" className="w-11 h-11 -ml-2 shrink-0 flex items-center justify-center rounded-full"
              style={{ background: colors.surface }}
            >
              <ChevronLeft size={18} style={{ color: colors.textPrimary }} />
            </button>
          )}
          <div className="flex items-center gap-2.5">
            {studio.avatarUrl ? (
              <img src={studio.avatarUrl} alt={studio.studioName} className="w-8 h-8 shrink-0 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[13px] font-bold" style={{ background: colors.accent, color: colors.accentText }}>
                {studio.studioName.charAt(0)}
              </div>
            )}
            <div>
              <p className="text-[16px] font-bold leading-tight" style={{ color: colors.textPrimary }}>{studio.studioName}</p>
              {studio.location && (
                <p className="text-[12px] flex items-center gap-1" style={{ color: colors.textSecondary }}>
                  <MapPin size={9} /> {studio.location}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center gap-1.5 shrink-0" role="img" aria-label={`Etapa ${step} de 4`}>
          {[1, 2, 3, 4].map(s => (
            <div key={s} className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: step === s ? 20 : 6,
                background: step >= s ? colors.accent : colors.border,
              }}
            />
          ))}
        </div>
      </header>

      <main className="flex-1 px-5 pt-6 pb-10">
        <AnimatePresence mode="wait" initial={false}>

          {/* ── Step 1: Serviços ── */}
          {step === 1 && (
            <motion.div key="s1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-5">
              <div>
                <h1 className="text-[26px] font-bold tracking-tight" style={{ color: colors.textPrimary }}>Que serviço você quer?</h1>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2" size={18} style={{ color: colors.textSecondary }} />
                <input
                  type="text"
                  placeholder="Buscar serviço..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full rounded-2xl pl-11 pr-4 py-3.5 text-[15px] border focus:outline-none"
                  style={{ background: colors.surface, borderColor: colors.border, color: colors.textPrimary }}
                />
              </div>

              {/* A barra de categorias saiu daqui. beautyos_services não tem
                  coluna category, então todo serviço caía no rótulo padrão
                  "unhas" e escolher qualquer outra aba devolvia lista vazia
                  para todo mundo. Fora que a lista era de salão: uma oficina
                  publicava a própria página oferecendo Cílios e Depilação.
                  A busca por nome já cobre catálogos desse tamanho. */}

              {/* Service list */}
              {services === null && (
                <div className="py-16 flex justify-center">
                  <div className="w-8 h-8 border-2 rounded-full animate-spin"
                    style={{ borderColor: `${colors.accent}30`, borderTopColor: colors.accent }} />
                </div>
              )}

              {services !== null && services.length === 0 && (
                <div className="py-14 text-center px-6">
                  <p className="text-[15px] font-bold" style={{ color: colors.textPrimary }}>
                    Este estabelecimento ainda não publicou os serviços
                  </p>
                  <p className="text-[13px] mt-2 leading-relaxed" style={{ color: colors.textSecondary }}>
                    Entre em contato direto para marcar seu horário.
                  </p>
                </div>
              )}

              {services !== null && services.length > 0 && filteredServices.length === 0 && (
                <div className="py-14 text-center px-6">
                  <p className="text-[14px]" style={{ color: colors.textSecondary }}>
                    Nenhum serviço encontrado para essa busca.
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-3">
                {filteredServices.map(service => {
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => { setSelectedService(service); setStep(2); }}
                      className="w-full text-left p-4 rounded-2xl border flex flex-wrap items-center gap-4 active:scale-[0.98] transition-transform"
                      style={{ background: colors.surface, borderColor: colors.border }}
                    >
                      <div className="flex-1 basis-[min-content]">
                        <p className="text-[16px] font-semibold break-words" style={{ color: colors.textPrimary }}>{service.name}</p>
                        <p className="text-[14px] mt-0.5" style={{ color: colors.textSecondary }}>{service.duration} min</p>
                      </div>
                      <p className="ml-auto shrink-0 text-[16px] font-bold tabular-nums" style={{ color: colors.textPrimary }}>{reais(service.price)}</p>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ── Step 2: Data ── */}
          {step === 2 && (
            <motion.div key="s2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-5">
              {/* Selected service reminder */}
              <div className="px-4 py-3 rounded-2xl" style={{ background: colors.surface }}>
                <div>
                  <p className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>{selectedService?.name}</p>
                  <p className="text-[12px]" style={{ color: colors.textSecondary }}>{selectedService?.duration} min · {reais(selectedService?.price)}</p>
                </div>
              </div>

              <div>
                <h1 className="text-[26px] font-bold tracking-tight" style={{ color: colors.textPrimary }}>Qual o melhor dia?</h1>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {availableDays.map(date => {
                  const isSelected = selectedDate?.toDateString() === date.toDateString();
                  const isToday = date.toDateString() === new Date().toDateString();
                  return (
                    <button
                      key={date.toISOString()}
                      onClick={() => setSelectedDate(date)}
                      className="flex flex-col items-center justify-center gap-0.5 py-3 rounded-2xl border transition-all active:scale-90"
                      style={{
                        background: isSelected ? colors.accent : colors.surface,
                        borderColor: isSelected ? colors.accent : isToday ? `${colors.accent}50` : colors.border,
                      }}
                    >
                      <span className="text-[13px] font-medium"
                        style={{ color: isSelected ? colors.accentText : colors.textSecondary }}>
                        {date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                      </span>
                      <span className="text-[20px] font-bold leading-tight" style={{ color: isSelected ? colors.accentText : colors.textPrimary }}>
                        {date.getDate()}
                      </span>
                      <span className="text-[13px] font-medium" style={{ color: isSelected ? colors.accentText : colors.textSecondary }}>
                        {date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                      </span>
                      {isToday && !isSelected && <div className="w-1 h-1 rounded-full mt-0.5" style={{ background: colors.accent }} />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ── Step 3: Horário ── */}
          {step === 3 && (
            <motion.div key="s3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-5">
              {/* Reminder */}
              <div className="px-4 py-3 rounded-2xl" style={{ background: colors.surface }}>
                <div>
                  <p className="text-[13px] font-bold" style={{ color: colors.textPrimary }}>{selectedService?.name}</p>
                  <p className="text-[12px]" style={{ color: colors.textSecondary }}>{selectedDate?.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                </div>
              </div>

              <div>
                <h1 className="text-[26px] font-bold tracking-tight" style={{ color: colors.textPrimary }}>Escolha o horário</h1>
              </div>

              {occupiedSlots === null && <p role="status" className="text-[15px]" style={{ color: colors.textSecondary }}>Vendo os horários livres...</p>}
              {occupiedSlots === 'falhou' && (
                <div role="alert" className="flex flex-col items-start gap-3">
                  <p className="text-[15px]" style={{ color: colors.textPrimary }}>Não consegui ver os horários livres. Confira a internet.</p>
                  <button onClick={() => setVersaoHorarios(v => v + 1)} className="min-h-12 px-5 rounded-2xl font-bold text-[15px]" style={{ background: colors.accent, color: colors.accentText }}>Tentar de novo</button>
                </div>
              )}
              {Array.isArray(occupiedSlots) && <div className="grid grid-cols-3 gap-3">
                {TIME_SLOTS.map(slot => {
                  // Um atendimento de 120 min às 08:00 também ocupa as 09:00.
                  // Antes só o horário de início ficava bloqueado, então a
                  // pessoa escolhia 09:00, preenchia tudo e só no envio ouvia
                  // que o horário estava tomado — voltando para uma tela que
                  // continuava mostrando 09:00 livre.
                  const occupied = horarioIndisponivel(
                    slot,
                    selectedService?.duration ?? 60,
                    occupiedSlots,
                    ehHoje,
                    agoraEmMinutos
                  );
                  const selected = selectedTime === slot;
                  return (
                    <button
                      key={slot}
                      disabled={occupied}
                      onClick={() => setSelectedTime(slot)}
                      className="min-h-14 py-1.5 rounded-2xl border font-bold text-[15px] tracking-tight transition-all active:scale-95"
                      style={{
                        background: occupied ? colors.border : selected ? colors.accent : colors.surface,
                        borderColor: occupied ? 'transparent' : selected ? colors.accent : colors.border,
                        color: occupied ? colors.textSecondary : selected ? colors.accentText : colors.textPrimary,
                        cursor: occupied ? 'not-allowed' : 'pointer',
                        textDecoration: occupied ? 'line-through' : undefined,
                      }}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>}
            </motion.div>
          )}

          {/* ── Step 4: Dados ── */}
          {step === 4 && (
            <motion.div key="s4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-5">
              <div>
                <h1 className="text-[26px] font-bold tracking-tight" style={{ color: colors.textPrimary }}>Seus dados</h1>
              </div>

              {/* Booking summary */}
              <div className="p-4 rounded-2xl border" style={{ background: colors.surface, borderColor: colors.border }}>
                <p className="text-[13px] font-medium mb-3 flex items-center gap-1.5" style={{ color: colors.accentInk }}>
                  Resumo da reserva
                </p>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[16px] font-bold" style={{ color: colors.textPrimary }}>{selectedService?.name}</span>
                  <span className="text-[16px] font-bold" style={{ color: colors.accentInk }}>{reais(selectedService?.price)}</span>
                </div>
                <div className="flex items-center gap-4 text-[13px]" style={{ color: colors.textSecondary }}>
                  <span className="flex items-center gap-1.5"><Calendar size={13} style={{ color: colors.accentInk }} /> {selectedDate?.toLocaleDateString('pt-BR')}</span>
                  <span className="flex items-center gap-1.5"><Clock size={13} style={{ color: colors.accentInk }} /> {selectedTime}</span>
                </div>
              </div>

              {/* honeypot — invisível para humanos, bots preenchem */}
              <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
                <input type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={e => setHoneypot(e.target.value)} />
              </div>

              <div className="flex flex-col gap-4">
                {/* Name */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[13px] font-medium px-1" style={{ color: colors.textSecondary }}>Seu nome</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2" size={18} style={{ color: colors.textSecondary }} />
                    <input
                      type="text"
                      placeholder="Ex: Mariana Costa"
                      autoFocus
                      value={clientInfo.name}
                      onChange={e => setClientInfo(p => ({ ...p, name: e.target.value }))}
                      maxLength={100}
                      className="w-full rounded-2xl pl-11 pr-4 py-4 text-[16px] border focus:outline-none"
                      style={{ background: colors.surface, borderColor: colors.border, color: colors.textPrimary }}
                    />
                  </div>
                </div>

                {/* Phone */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-[13px] font-medium" style={{ color: colors.textSecondary }}>WhatsApp (opcional)</label>
                    {phoneError && <span className="text-[13px] text-red-500 font-medium">Número inválido</span>}
                  </div>
                  <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2" size={18} style={{ color: phoneError ? '#EF4444' : colors.textSecondary }} />
                    <input
                      type="tel"
                      placeholder="(11) 99999-9999"
                      value={clientInfo.phone}
                      onChange={handlePhoneChange}
                      autoComplete="tel"
                      className="w-full rounded-2xl pl-11 pr-4 py-4 text-[16px] border focus:outline-none"
                      style={{ background: colors.surface, borderColor: phoneError ? '#EF4444' : colors.border, color: colors.textPrimary }}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[13px] font-medium px-1" style={{ color: colors.textSecondary }}>Observações (opcional)</label>
                  <div className="relative">
                    <MessageSquare className="absolute left-4 top-4" size={18} style={{ color: colors.textSecondary }} />
                    <textarea
                      placeholder="Alguma preferência ou dúvida..."
                      value={clientInfo.notes}
                      onChange={e => setClientInfo(p => ({ ...p, notes: e.target.value }))}
                      maxLength={500}
                      className="w-full rounded-2xl pl-11 pr-4 py-4 text-[15px] border focus:outline-none min-h-[90px] resize-none"
                      style={{ background: colors.surface, borderColor: colors.border, color: colors.textPrimary }}
                    />
                  </div>
                </div>
              </div>

              {/* Trust badge */}
              <div className="flex items-center gap-2 px-1" style={{ color: colors.textSecondary }}>
                <ShieldCheck size={14} style={{ color: colors.accentInk }} />
                <p className="text-[12px]">Seus dados são usados apenas para confirmar o agendamento</p>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Sticky CTA */}
      {((step === 2 && selectedDate) || (step === 3 && selectedTime) || step === 4) && <div className="fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl border-t"
        style={{ background: `${colors.pageBg}DD`, borderColor: colors.border }}
      >
        <div className="max-w-xl mx-auto px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {step === 2 && selectedDate && (
            <button onClick={() => setStep(3)} className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[16px] active:scale-[0.98] transition-transform"
              style={{ background: colors.accent, color: colors.accentText }}
            >
              Ver horários
            </button>
          )}
          {step === 3 && selectedTime && (
            <button onClick={() => { setStep(4); step4EnteredAt.current = Date.now(); }} className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[16px] active:scale-[0.98] transition-transform"
              style={{ background: colors.accent, color: colors.accentText }}
            >
              Continuar
            </button>
          )}
          {step === 4 && (
            <button
              onClick={handleBooking}
              disabled={!clientInfo.name.trim() || isSubmitting}
              className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[16px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              style={{
                background: !clientInfo.name.trim() ? colors.border : colors.accent,
                color: !clientInfo.name.trim() ? colors.textSecondary : colors.accentText,
              }}
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                'Reservar horário'
              )}
            </button>
          )}
        </div>
      </div>}
      <div className="pb-28" />

      {toast && <Toast message={toast.message} type={toast.type} isVisible={!!toast} onClose={() => setToast(null)} />}
    </div>
  );
}
