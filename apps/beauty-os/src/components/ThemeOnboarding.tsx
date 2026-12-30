import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useStore, TAMANHO_MAXIMO_FOTO, ERRO_FORMATO_FOTO } from '../lib/store';
import { Check, ArrowLeft, Camera, X } from 'lucide-react';
import { cn, reais } from '../lib/utils';
import { BUSINESS_TYPES, VERTICALS, type BusinessType } from '../lib/vertical';
import { ImportarContatos } from './ImportarContatos';
import { SincronizarCalendario } from './SincronizarCalendario';
import { GoogleAgenda } from './GoogleAgenda';
import { lerPreco } from '../lib/pix';
import { EntrarComCodigo } from './EquipeAcesso';

const ACCENT_COLORS = [
  { name: 'Dourado', value: '#D4AF37', label: 'Dourado' },
  { name: 'Rosa', value: '#FF6B9D', label: 'Rosa' },
  { name: 'Ciano', value: '#00E6FF', label: 'Azul' },
  { name: 'Laranja', value: '#FF7043', label: 'Laranja' },
  { name: 'Roxo', value: '#9B59B6', label: 'Roxo' },
];

const MAX_NAME_LENGTH = 60;
const DURACOES = [30, 45, 60, 90, 120];

// Serviços, contatos e calendário só existem para quem tem agenda. Finanças
// Pessoais termina na cor.
const PASSOS_BASE = ['type', 'name', 'bg', 'color'] as const;
const PASSOS_COM_AGENDA = [...PASSOS_BASE, 'servicos', 'conectar'] as const;
type Step = typeof PASSOS_COM_AGENDA[number];

function applyTheme(accent: string, bg: 'dark' | 'light') {
  const root = document.documentElement;
  // Texto dentro do botão: tinta em quase toda cor, branco nas escuras (roxo).
  const [r, g, b] = [1, 3, 5].map(n => { const v = parseInt(accent.slice(n, n + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  root.style.setProperty('--color-sobre-destaque', 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18 ? '#FFFFFF' : '#0B0B0D');
  root.style.setProperty('--color-ios-gold', accent);

  if (bg === 'dark') {
    root.style.setProperty('--color-ios-bg', '#0B0B0D');
    root.style.setProperty('--color-ios-surface', '#151518');
    root.style.setProperty('--color-ios-text-primary', '#F5F5F7');
    root.style.setProperty('--color-ios-text-secondary', '#8E8E93');
    root.style.setProperty('--color-ios-border', 'rgba(255,255,255,0.08)');
    root.style.setProperty('--color-ios-glass', 'rgba(255,255,255,0.04)');
    // Calendário e relógio nativos: sem isto o ícone sai preto no fundo preto.
    root.style.colorScheme = 'dark';
    root.style.setProperty('--color-white', '#FFFFFF');
    root.style.setProperty('--color-entrou', '#4CC38A');
    root.style.setProperty('--color-perigo', '#FF7B7B');
    root.style.setProperty('--color-destaque-texto', `color-mix(in oklab, ${accent} 82%, white)`);
  } else {
    root.style.setProperty('--color-ios-bg', '#F2F2F7');
    root.style.setProperty('--color-ios-surface', '#FFFFFF');
    root.style.setProperty('--color-ios-text-primary', '#1C1C1E');
    root.style.setProperty('--color-ios-text-secondary', '#5E5E63');
    root.style.setProperty('--color-ios-border', 'rgba(0,0,0,0.08)');
    root.style.setProperty('--color-ios-glass', 'rgba(0,0,0,0.03)');
    // O app inteiro usa text-white, bg-white/5 e border-white/10. No tema claro
    // isso era branco sobre branco: títulos de janela e campos sumiam. Virando
    // tinta aqui, o véu clareia no escuro e escurece no claro. Onde o branco é
    // branco mesmo (texto sobre botão vermelho ou verde), o código usa #fff.
    root.style.colorScheme = 'light';
    root.style.setProperty('--color-white', '#1C1C1E');
    root.style.setProperty('--color-entrou', '#1A7A48');
    root.style.setProperty('--color-perigo', '#C4302B');
    root.style.setProperty('--color-destaque-texto', `color-mix(in oklab, ${accent} 52%, black)`);
  }
}

const STEP_TITLES: Record<Step, string> = {
  type: 'Que tipo de negócio você toca?',
  name: 'Como ele se chama?',
  bg: 'Escolha o fundo',
  color: 'Escolha sua cor',
  servicos: 'O que você oferece?',
  conectar: 'Traga sua agenda',
};

export function Onboarding() {
  const setTheme = useStore(state => state.setTheme);
  const setHasChosenTheme = useStore(state => state.setHasChosenTheme);
  const setHasOnboarded = useStore(state => state.setHasOnboarded);
  const updateSettings = useStore(state => state.updateSettings);
  const updateUserAvatar = useStore(state => state.updateUserAvatar);
  const addService = useStore(state => state.addService);
  const deleteService = useStore(state => state.deleteService);
  const services = useStore(state => state.services);
  const setToast = useStore(state => state.setToast);
  const settings = useStore(state => state.settings);
  const avatarAtual = useStore(state => state.user?.user_metadata?.avatar_url as string | undefined);

  const [stepIndex, setStepIndex] = useState(0);
  // Quem foi convidado para a equipe de alguém não monta negócio próprio.
  const [temConvite, setTemConvite] = useState(false);
  const [businessType, setBusinessType] = useState<BusinessType>(settings.businessType ?? 'generic');
  const [businessName, setBusinessName] = useState(
    settings.studioName && settings.studioName !== 'Meu Negócio' ? settings.studioName : ''
  );
  // Refazer a configuração parte do que já está escolhido: começar do padrão
  // trocava o tema de quem só queria mudar o nome.
  const themeAccent = useStore(state => state.themeAccent);
  const themeBg = useStore(state => state.themeBg);
  const [refazendo] = useState(() => useStore.getState().hasChosenTheme);
  const [selectedAccent, setSelectedAccent] = useState(themeAccent);
  const [selectedBg, setSelectedBg] = useState<'dark' | 'light'>(themeBg);
  const [saving, setSaving] = useState(false);
  // Foto escolhida no passo do nome. Sobe junto com o nome e o tipo, quando
  // o perfil é salvo, e não de novo se a pessoa voltar e avançar.
  const [foto, setFoto] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [fotoEnviada, setFotoEnviada] = useState<File | null>(null);
  const [novoServico, setNovoServico] = useState({ nome: '', preco: '', duracao: 60 });
  const [salvandoServico, setSalvandoServico] = useState(false);
  // Com a lista de contatos do arquivo aberta, "Começar a usar" descartaria
  // a seleção sem importar.
  const [revisandoContatos, setRevisandoContatos] = useState(false);

  const vertical = VERTICALS[businessType];
  const STEPS: readonly Step[] = vertical.hasScheduling ? PASSOS_COM_AGENDA : PASSOS_BASE;
  const step = STEPS[Math.min(stepIndex, STEPS.length - 1)];
  const ultimo = stepIndex >= STEPS.length - 1;

  const textPrimary = selectedBg === 'dark' ? '#F5F5F7' : '#1C1C1E';
  const textSecondary = selectedBg === 'dark' ? '#8E8E93' : '#5E5E63';
  const surface = selectedBg === 'dark' ? '#151518' : '#FFFFFF';

  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);

  const handleSelectBg = (bg: 'dark' | 'light') => {
    setSelectedBg(bg);
    applyTheme(selectedAccent, bg);
  };

  const handleSelectAccent = (color: string) => {
    setSelectedAccent(color);
    applyTheme(color, selectedBg);
  };

  const escolherFoto = (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (arquivo.size > TAMANHO_MAXIMO_FOTO) {
      setToast({ message: 'A imagem deve ter menos de 20 MB.', type: 'error' });
      return;
    }
    setFoto(arquivo);
    setPrevia(URL.createObjectURL(arquivo));
  };

  const canAdvance = step === 'name' ? businessName.trim().length > 0 : true;

  /**
   * Grava nome, tipo, tema e foto. Roda ao sair da cor, antes dos passos de
   * serviços e agenda: o calendário assinado ali já recebe o nome certo do
   * negócio, e não o padrão.
   */
  const salvarPerfil = async (): Promise<boolean> => {
    try {
      setTheme(selectedAccent, selectedBg);
      await updateSettings({ studioName: businessName.trim(), businessType });
      setHasChosenTheme(true);
    } catch (error) {
      // Concluir mesmo com a falha parecia gentil, mas a próxima leitura do
      // banco trazia de volta "Meu Negócio" e o tipo genérico, e o onboarding
      // não reaparecia: uma oficina virava negócio genérico sem aviso e sem
      // caminho óbvio para corrigir. Fica na tela para tentar de novo.
      console.error('Onboarding: falha ao salvar configurações', error);
      setToast({ message: 'Sem conexão para salvar. Verifique a internet e tente de novo.', type: 'error' });
      return false;
    }
    // A foto não segura o resto: sem ela o app funciona, e dá para trocar em Mais.
    if (foto && foto !== fotoEnviada) {
      try {
        await updateUserAvatar(foto);
        setFotoEnviada(foto);
      } catch (erro) {
        const formato = erro instanceof Error && erro.message === ERRO_FORMATO_FOTO;
        setToast({ message: formato ? ERRO_FORMATO_FOTO : 'A foto não foi enviada. Troque depois em Mais.', type: 'error' });
      }
    }
    return true;
  };

  // O segundo toque de um toque duplo caía no passo seguinte.
  const ultimoToque = useRef(0);
  const toqueRepetido = () => {
    const agora = Date.now();
    const repetido = agora - ultimoToque.current < 400;
    ultimoToque.current = agora;
    return repetido;
  };

  const cancelar = () => {
    applyTheme(themeAccent, themeBg);
    setHasOnboarded(true);
  };

  const avancar = async () => {
    if (toqueRepetido()) return;
    if (step === 'color') {
      setSaving(true);
      const ok = await salvarPerfil();
      setSaving(false);
      if (!ok) return;
    }
    setStepIndex(stepIndex + 1);
  };

  const handleFinish = async () => {
    if (toqueRepetido()) return;
    setSaving(true);
    try {
      if (step === 'color' && !(await salvarPerfil())) return;
      setHasOnboarded(true);
    } finally {
      setSaving(false);
    }
  };

  const adicionarServico = async () => {
    const nome = novoServico.nome.trim();
    // Serviço pode ser gratuito ("Avaliação"); "80.50" não pode virar 8050.
    const preco = lerPreco(novoServico.preco);
    if (!nome) return;
    if (preco === null) {
      setToast({ message: `Informe o preço de ${nome}.`, type: 'error' });
      return;
    }
    if (services.some(s => s.name.trim().toLowerCase() === nome.toLowerCase())) {
      setToast({ message: `${nome} já está na lista.`, type: 'error' });
      return;
    }
    setSalvandoServico(true);
    try {
      await addService({ name: nome, price: preco, duration: novoServico.duracao });
      setNovoServico({ nome: '', preco: '', duracao: novoServico.duracao });
    } catch {
      setToast({ message: 'Não consegui salvar. Verifique a internet.', type: 'error' });
    } finally {
      setSalvandoServico(false);
    }
  };

  const titulo = stepIndex === 0
    ? 'Vamos configurar'
    : step === 'name' && !vertical.hasScheduling ? 'Como você se chama?'
    : step === 'servicos' ? `${vertical.serviceNounPlural}: o que você oferece?`
    : STEP_TITLES[step];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[200] flex flex-col items-center p-6 pt-10 pb-8 overflow-y-auto"
      style={{ background: selectedBg === 'dark' ? '#0B0B0D' : '#F2F2F7' }}
    >
      {/* Cabeçalho */}
      <div className="w-full max-w-sm">
        <div className="flex gap-1.5 mb-7" role="img" aria-label={`Passo ${stepIndex + 1} de ${STEPS.length}`}>
          {STEPS.map((s, i) => <div key={s} className={cn('h-1 flex-1 rounded-full', i <= stepIndex ? 'bg-ios-gold' : 'bg-white/12')} />)}
        </div>
        <h1 className="text-[28px] font-bold tracking-tight leading-[1.18] text-balance" style={{ color: textPrimary }}>
          {titulo}
        </h1>
        {stepIndex === 0 && <p className="text-[16px] mt-2" style={{ color: textSecondary }}>{STEP_TITLES.type}</p>}
      </div>

      <div className="w-full max-w-sm flex flex-col gap-6 my-7">
        <AnimatePresence mode="wait">
          {step === 'type' && (
            <motion.div key="type" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-3">
              {BUSINESS_TYPES.map(type => {
                const config = VERTICALS[type];
                const isSelected = businessType === type;
                return (
                  <button
                    key={type}
                    onClick={() => setBusinessType(type)}
                    aria-pressed={isSelected}
                    className={cn('flex items-center gap-4 p-4 rounded-2xl border-2 text-left active:bg-white/8', isSelected ? 'border-ios-gold' : 'border-transparent')}
                    style={{ background: surface }}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-[17px] font-semibold leading-tight" style={{ color: textPrimary }}>{config.label}</p>
                      <p className="text-[14px] mt-1 leading-snug" style={{ color: textSecondary }}>{config.tagline}</p>
                    </div>
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 bg-ios-gold text-sobre-destaque">
                        <Check size={13} strokeWidth={3} />
                      </div>
                    )}
                  </button>
                );
              })}
              {temConvite ? (
                <div className="p-4 rounded-2xl flex flex-col gap-2" style={{ background: surface }}>
                  <p className="text-[13px]" style={{ color: textSecondary }}>Digite o código que você recebeu para entrar na equipe.</p>
                  <EntrarComCodigo />
                </div>
              ) : (
                <button onClick={() => setTemConvite(true)} className="self-start min-h-11 text-left text-[15px] underline underline-offset-2" style={{ color: textSecondary }}>
                  Recebi um convite para a equipe de alguém
                </button>
              )}
            </motion.div>
          )}

          {step === 'name' && (
            <motion.div key="name" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-3">
              {/* Foto de perfil: aparece no app e na página pública de agendamento. */}
              <label className="relative self-start flex items-center gap-4 cursor-pointer mb-2 rounded-2xl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-destaque-texto">
                <span
                  className="relative w-24 h-24 rounded-full overflow-hidden flex items-center justify-center border-2"
                  style={{ background: surface, borderColor: previa || avatarAtual ? selectedAccent : 'transparent' }}
                >
                  {previa || avatarAtual
                    ? <img src={previa ?? avatarAtual} alt="" className="w-full h-full object-cover" />
                    : <Camera size={30} style={{ color: textSecondary }} />}
                </span>
                <span className="text-[16px] font-semibold text-destaque-texto">
                  {previa || avatarAtual ? 'Trocar foto' : 'Adicionar foto'}
                </span>
                <input type="file" accept="image/*" className="sr-only" onChange={e => { escolherFoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>

              <label htmlFor="nome-do-negocio" className="text-[13px] font-medium px-1" style={{ color: textSecondary }}>
                {vertical.businessNameLabel}
              </label>
              <input
                id="nome-do-negocio"
                type="text"
                maxLength={MAX_NAME_LENGTH}
                value={businessName}
                onChange={e => setBusinessName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && canAdvance) setStepIndex(stepIndex + 1); }}
                placeholder={vertical.businessNamePlaceholder}
                className="w-full rounded-2xl px-5 py-4 text-[17px] font-semibold focus:outline-none"
                style={{
                  background: surface,
                  color: textPrimary,
                  border: `2px solid ${businessName.trim() ? selectedAccent : 'transparent'}`,
                }}
              />
              <p className="text-[14px] px-1" style={{ color: textSecondary }}>
                {vertical.hasScheduling ? 'Nome e foto aparecem no app e no seu link público de agendamento.' : 'Aparece no app.'}
              </p>
            </motion.div>
          )}

          {step === 'bg' && (
            <motion.div key="bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { value: 'dark' as const, label: 'Escuro', bg: '#0B0B0D', folha: '#151518', text: '#F5F5F7' },
                  { value: 'light' as const, label: 'Claro', bg: '#F2F2F7', folha: '#FFFFFF', text: '#1C1C1E' },
                ].map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => handleSelectBg(opt.value)}
                    aria-pressed={selectedBg === opt.value}
                    className={cn('flex flex-col gap-4 p-4 rounded-2xl border-2 text-left', selectedBg === opt.value ? 'border-ios-gold' : 'border-white/12')}
                    style={{ background: opt.bg }}
                  >
                    {/* Miniatura da agenda no próprio tema, em vez de sol e lua. */}
                    <span className="flex flex-col gap-1.5 w-full" aria-hidden="true">
                      <span className="h-2 w-3/5 rounded-full" style={{ background: opt.text, opacity: 0.85 }} />
                      <span className="h-6 rounded-lg" style={{ background: opt.folha }} />
                      <span className="h-6 rounded-lg" style={{ background: `color-mix(in oklab, ${selectedAccent} 30%, ${opt.bg})` }} />
                      <span className="h-6 rounded-lg" style={{ background: opt.folha }} />
                    </span>
                    <span className="flex items-center justify-between w-full min-h-6 text-[16px] font-semibold" style={{ color: opt.text }}>
                      {opt.label}
                      {selectedBg === opt.value && <span className="w-6 h-6 rounded-full flex items-center justify-center bg-ios-gold text-sobre-destaque"><Check size={13} strokeWidth={3} /></span>}
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {step === 'color' && (
            <motion.div key="color" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-x-1 gap-y-4">
                {ACCENT_COLORS.map(c => (
                  <button
                    key={c.value}
                    onClick={() => handleSelectAccent(c.value)}
                    aria-pressed={selectedAccent === c.value}
                    className="flex flex-col items-center gap-2"
                  >
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-sobre-destaque"
                      style={{ background: c.value, boxShadow: selectedAccent === c.value ? `0 0 0 3px ${selectedBg === 'dark' ? '#0B0B0D' : '#F2F2F7'}, 0 0 0 5px ${textPrimary}` : undefined }}
                    >
                      {selectedAccent === c.value && <Check size={18} strokeWidth={3} />}
                    </div>
                    <span className="text-[13px] font-medium" style={{ color: textSecondary }}>
                      {c.label}
                    </span>
                  </button>
                ))}
              </div>

              {/* Prévia com os dados reais escolhidos */}
              <div className="mt-6 p-4 rounded-2xl flex items-center gap-3" style={{ background: surface }}>
                <div className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-ios-gold text-sobre-destaque">
                  {previa || avatarAtual
                    ? <img src={previa ?? avatarAtual} alt="" className="w-full h-full object-cover" />
                    : <span className="text-[18px] font-bold">{[...(businessName.trim() || vertical.label)][0].toUpperCase()}</span>}
                </div>
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold truncate" style={{ color: textPrimary }}>
                    {businessName.trim() || vertical.businessNamePlaceholder}
                  </p>
                  <p className="text-[14px] text-destaque-texto">
                    {vertical.label}
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {step === 'servicos' && (
            <motion.div key="servicos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-3">
              <p className="text-[13px]" style={{ color: textSecondary }}>
                Com preço e duração, a agenda e o link de agendamento já saem certos. Dá para mudar depois em Mais.
              </p>
              <form
                className="flex flex-col gap-2 p-4 rounded-2xl"
                style={{ background: surface }}
                onSubmit={e => { e.preventDefault(); adicionarServico(); }}
              >
                <input
                  value={novoServico.nome}
                  onChange={e => setNovoServico({ ...novoServico, nome: e.target.value })}
                  placeholder={`Nome (ex.: ${businessType === 'beauty' ? 'Corte' : businessType === 'auto' ? 'Troca de óleo' : 'Consulta'})`}
                  aria-label={`Nome do ${vertical.serviceNoun.toLowerCase()}`}
                  className="h-12 px-4 rounded-xl bg-ios-bg border border-ios-border text-ios-text-primary text-[16px] placeholder:text-ios-text-secondary focus:outline-none focus:border-ios-gold/50"
                />
                <div className="flex gap-2">
                  <input
                    value={novoServico.preco}
                    onChange={e => setNovoServico({ ...novoServico, preco: e.target.value })}
                    inputMode="decimal"
                    placeholder="Preço (R$)"
                    aria-label="Preço em reais"
                    className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-ios-bg border border-ios-border text-ios-text-primary text-[16px] placeholder:text-ios-text-secondary focus:outline-none focus:border-ios-gold/50"
                  />
                  <select
                    value={novoServico.duracao}
                    onChange={e => setNovoServico({ ...novoServico, duracao: Number(e.target.value) })}
                    aria-label="Duração"
                    className="h-12 px-3 rounded-xl bg-ios-bg border border-ios-border text-ios-text-primary text-[16px] focus:outline-none focus:border-ios-gold/50"
                  >
                    {DURACOES.map(d => <option key={d} value={d}>{d} min</option>)}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={!novoServico.nome.trim() || salvandoServico}
                  className="min-h-12 py-1.5 rounded-xl text-[15px] font-bold bg-ios-gold text-sobre-destaque disabled:bg-white/8 disabled:text-ios-text-secondary"
                >
                  {salvandoServico ? 'Salvando...' : 'Adicionar'}
                </button>
              </form>

              {services.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {services.map(s => (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-3 rounded-2xl" style={{ background: surface }}>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-semibold truncate" style={{ color: textPrimary }}>{s.name}</p>
                        <p className="text-[12px]" style={{ color: textSecondary }}>
                          {reais(s.price)} · {s.duration} min
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteService(s.id).catch(() => setToast({ message: 'Não consegui remover.', type: 'error' }))}
                        aria-label={`Remover ${s.name}`}
                        className="w-10 h-10 rounded-full flex items-center justify-center"
                        style={{ color: textSecondary }}
                      >
                        <X size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}

          {step === 'conectar' && (
            <motion.div key="conectar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-6">
              <section className="flex flex-col gap-3">
                <h2 className="text-[13px] font-medium px-1" style={{ color: textSecondary }}>
                  Contatos do celular
                </h2>
                <ImportarContatos aoRevisar={setRevisandoContatos} />
              </section>
              <section className="flex flex-col gap-3">
                <h2 className="text-[13px] font-medium px-1" style={{ color: textSecondary }}>
                  Calendário do celular
                </h2>
                <GoogleAgenda />
                <SincronizarCalendario />
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Ações */}
      <div className="w-full max-w-sm flex flex-col gap-2 mt-auto">
        {!ultimo ? (
          <button
            onClick={avancar}
            disabled={!canAdvance || saving}
            className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[16px] bg-ios-gold text-sobre-destaque active:scale-[0.98] transition-transform disabled:bg-white/8 disabled:text-ios-text-secondary"
          >
            {saving ? 'Salvando...' : step === 'servicos' && services.length === 0 ? 'Pular por agora' : 'Próximo'}
          </button>
        ) : (
          <button
            onClick={handleFinish}
            disabled={saving || revisandoContatos}
            className="w-full min-h-14 py-1.5 rounded-2xl font-bold text-[16px] bg-ios-gold text-sobre-destaque active:scale-[0.98] transition-transform disabled:bg-white/8 disabled:text-ios-text-secondary"
          >
            {saving ? 'Salvando...' : revisandoContatos ? 'Importe ou cancele os contatos acima' : 'Começar a usar'}
          </button>
        )}

        {/* O lugar fica reservado no primeiro passo: sem isso o Próximo muda de posição. */}
        <button
          type="button"
          onClick={stepIndex > 0 ? () => { if (!toqueRepetido()) setStepIndex(stepIndex - 1); } : cancelar}
          className={cn('w-full min-h-11 py-1.5 text-[15px] font-medium flex items-center justify-center gap-1.5', stepIndex === 0 && !refazendo && 'invisible')}
          style={{ color: textSecondary }}
        >
          {stepIndex > 0 ? <><ArrowLeft size={16} /> Voltar</> : 'Cancelar'}
        </button>
      </div>
    </motion.div>
  );
}

export { applyTheme };
