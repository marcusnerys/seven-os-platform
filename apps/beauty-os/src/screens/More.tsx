import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassCard, Avatar, StatusBadge, Button, Toast, Modal } from '../components/UI';
import { Logo } from '../components/Logo';
import {
  Settings,
  CreditCard,
  ChevronRight,
  LogOut,
  Save,
  Globe,
  MapPin,
  Plus as PlusIcon,
  Trash2,
  MessageCircle,
  Camera,
  RefreshCw,
  Tag,
  Users,
  CalendarDays
} from 'lucide-react';
import { cn } from '../lib/utils';
import { applyTheme } from '../components/ThemeOnboarding';
import { ImportarContatos } from '../components/ImportarContatos';
import { SincronizarCalendario } from '../components/SincronizarCalendario';
import { GoogleAgenda } from '../components/GoogleAgenda';
import { analisarChavePix, normalizarChavePix, type TipoChavePix } from '../lib/pix';

const NOME_DO_TIPO: Record<TipoChavePix, string> = {
  email: 'e-mail', telefone: 'celular', cpf: 'CPF', cnpj: 'CNPJ', aleatoria: 'chave aleatória',
};
import { EquipeAcesso } from '../components/EquipeAcesso';
import { podeUsar } from '../lib/permissoes';

import { supabase } from '../lib/supabase';
import { useStore, TAMANHO_MAXIMO_FOTO, ERRO_FORMATO_FOTO } from '../lib/store';
import { getVertical } from '../lib/vertical';

const ACCENT_COLORS = [
  { name: 'Dourado', value: '#D4AF37', neon: '#F5D062' },
  { name: 'Rosa',    value: '#FF6B9D', neon: '#FF2D78' },
  { name: 'Ciano',   value: '#00E6FF', neon: '#00C8FF' },
  { name: 'Laranja', value: '#FF7043', neon: '#FF4500' },
  { name: 'Roxo',    value: '#9B59B6', neon: '#A855F7' },
];

export default function More() {
  const user = useStore(state => state.user);
  const updateUserAvatar = useStore(state => state.updateUserAvatar);
  const themeAccent = useStore(state => state.themeAccent);
  const themeBg = useStore(state => state.themeBg);
  const setTheme = useStore(state => state.setTheme);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const services = useStore(state => state.services);
  const addService = useStore(state => state.addService);
  const deleteService = useStore(state => state.deleteService);
  const settings = useStore(state => state.settings);
  const updateSettings = useStore(state => state.updateSettings);
  const papel = useStore(state => state.papel);
  const areasDaEquipe = useStore(state => state.areas);
  const empresaId = useStore(state => state.empresaId);
  const ehDono = papel === 'dono';
  const veAgenda = podeUsar({ papel, areas: areasDaEquipe }, 'agenda');
  const [isEquipeOpen, setIsEquipeOpen] = useState(false);
  
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  
  // A foto é o logo do negócio (página pública): só o dono troca.
  const handleAvatarClick = () => {
    if (ehDono) fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // HEIC é o formato padrão da câmera do iPhone e era recusado aqui. Alguns
    // navegadores entregam o HEIC sem tipo, então a extensão também vale.
    const ehImagem = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
    if (!ehImagem) {
      setToast({ message: 'Escolha um arquivo de imagem (foto do celular, JPG ou PNG).', type: 'error' });
      return;
    }

    if (file.size > TAMANHO_MAXIMO_FOTO) {
      setToast({ message: 'A imagem deve ter menos de 20 MB.', type: 'error' });
      return;
    }

    // O arquivo vai direto para o store, que reduz a imagem e sobe para o
    // Storage. A gravação relança em caso de erro; sem este try o aviso de
    // sucesso aparecia mesmo quando o logo não tinha subido.
    try {
      await updateUserAvatar(file);
      setToast({ message: 'Logo atualizado com sucesso', type: 'success' });
    } catch (erro) {
      const formato = erro instanceof Error && erro.message === ERRO_FORMATO_FOTO;
      setToast({ message: formato ? ERRO_FORMATO_FOTO : 'Não foi possível salvar o logo. Tente novamente.', type: 'error' });
    }
  };
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);
  const [isContatosOpen, setIsContatosOpen] = useState(false);
  const [isCalendarioOpen, setIsCalendarioOpen] = useState(false);
  const [isBrowserOpen, setIsBrowserOpen] = useState(false);
  const [browserUrl, setBrowserUrl] = useState('');
  const setHasOnboarded = useStore(state => state.setHasOnboarded);
  const vertical = getVertical(settings.businessType);
  const isLight = themeBg === 'light';
  const textPrimary = isLight ? '#1C1C1E' : '#F5F5F7';
  const inputBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)';
  const inputBorder = isLight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)';

  // Preço como texto: com número, campo vazio virava 0 e o serviço era
  // salvo a R$ 0 sem aviso — e a reserva online passava a gravar R$ 0.
  const [newService, setNewService] = useState({ name: '', price: '', duration: 60 });
  const [editSettings, setEditSettings] = useState(settings);

  // Só ao abrir o modal. Com [settings] como dependência, qualquer
  // releitura das configurações — que acontece ao voltar para o app, quando
  // o token é renovado — apagava o que a pessoa estava digitando.
  useEffect(() => {
    if (isSettingsOpen) setEditSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSettingsOpen]);
  
  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  // O link é da empresa, não do login: o mesmo para toda a equipe.
  const openInAppBrowser = () => {
    if (!user) return;
    const link = `${window.location.origin}/book/${empresaId ?? user.id}`;
    setBrowserUrl(link);
    setIsBrowserOpen(true);
  };

  const copyBookingLink = () => {
    if (!user) return;
    const link = `${window.location.origin}/book/${empresaId ?? user.id}`;
    navigator.clipboard.writeText(link);
    setToast({ message: "Link copiado para a área de transferência", type: 'success' });
  };

  const handleSaveSettings = async () => {
    // A chave vai salva já no formato do PIX (CPF sem pontos, celular com +55,
    // e-mail minúsculo). Salvar uma inválida deixava a cobrança dizendo para
    // "cadastrar a chave" sem explicar o que estava errado.
    const chaveDigitada = (editSettings.pixChave ?? '').trim();
    const chave = chaveDigitada ? normalizarChavePix(chaveDigitada) : '';
    if (chave === null) {
      setToast({ message: 'A chave PIX não está num formato válido. Corrija ou apague o campo.', type: 'error' });
      return;
    }
    setLoadingAction('save-settings');
    try {
      await updateSettings({ ...editSettings, pixChave: chave || undefined });
      setIsSettingsOpen(false);
      setToast({ message: "Configurações salvas com sucesso", type: 'success' });
    } catch (err) {
      setToast({ message: "Erro ao salvar", type: 'error' });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleAddService = async () => {
    // Retornava calado com nome ou preço vazio, e serviço gratuito
    // ("Avaliação") não podia ser cadastrado.
    if (!newService.name.trim()) {
      setToast({ message: 'Dê um nome ao serviço.', type: 'error' });
      return;
    }
    if (services.some(s => s.name.trim().toLowerCase() === newService.name.trim().toLowerCase())) {
      // A reserva pública acha o serviço pelo nome; dois iguais com preços
      // diferentes gravariam o errado (o banco também recusa, migration 0016).
      setToast({ message: 'Já existe um serviço com esse nome.', type: 'error' });
      return;
    }
    if (newService.price.trim() === '' || !Number.isFinite(Number(newService.price.replace(',', '.'))) || Number(newService.price.replace(',', '.')) < 0) {
      setToast({ message: 'Informe um preço válido (pode ser zero).', type: 'error' });
      return;
    }
    setLoadingAction('add-service');
    try {
      await addService({
        name: newService.name.trim(),
        price: Number(newService.price.replace(',', '.')),
        duration: newService.duration || 60,
      });
      setNewService({ name: '', price: '', duration: 60 });
      setToast({ message: "Serviço adicionado", type: 'success' });
    } catch (err) {
      setToast({ message: "Erro ao adicionar serviço", type: 'error' });
    } finally {
      setLoadingAction(null);
    }
  };

  const sections = [
    {
      title: 'Negócio',
      items: [
        // Serviços, contatos e agenda só existem com agendamento. Em Finanças
        // Pessoais o item virava "Categorias", pedia preço e minutos e não
        // tinha efeito nenhum; importar contatos gravava gente numa tela que
        // essa vertical esconde.
        ...(vertical.hasScheduling && veAgenda ? [
          { label: vertical.serviceNounPlural, icon: Tag, color: 'text-ios-gold', action: () => setIsServicesOpen(true), badge: services.length.toString() },
          { label: 'Link de Agendamento', icon: Globe, color: 'text-ios-cyan', action: openInAppBrowser },
        ] : []),
        ...(vertical.hasScheduling && ehDono ? [
          { label: 'Automação WhatsApp', icon: MessageCircle, color: 'text-ios-gold', action: () => useStore.getState().setActiveTab('automation') },
        ] : []),
        { label: ehDono ? 'Equipe e acessos' : 'Equipe', icon: Users, color: 'text-ios-gold', action: () => setIsEquipeOpen(true) },
      ]
    },
    {
      title: 'Ferramentas',
      items: [
        ...(vertical.hasScheduling && ehDono ? [
          { label: 'Importar Contatos do Celular', icon: Users, color: 'text-ios-cyan', action: () => setIsContatosOpen(true) },
          { label: 'Ligar Agenda ao Calendário do Celular', icon: CalendarDays, color: 'text-ios-gold', action: () => setIsCalendarioOpen(true) },
        ] : []),
      ]
    },
    {
      title: 'Conta',
      items: [
        ...(ehDono ? [
          { label: `Configurações ${vertical.businessArticle} ${vertical.businessNoun}`, icon: Settings, color: 'text-ios-text-secondary', action: () => setIsSettingsOpen(true) },
          { label: 'Refazer configuração inicial', icon: RefreshCw, color: 'text-ios-text-secondary', action: () => setHasOnboarded(false) },
        ] : []),
        { label: 'Plano Premium', icon: CreditCard, color: 'text-ios-gold', badge: 'Ativo' },
      ]
    },
  ];

  return (
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar pb-12">
      <div className="p-6 pb-2 mt-4">
        <div className="flex items-center justify-between mb-8">
          <Logo size="sm" />
          <div className="p-2 -mr-2 text-ios-gold">
            <Settings size={20} />
          </div>
        </div>

        {/* User Card */}
        <GlassCard className="p-5 flex items-center gap-4 bg-ios-surface border-none mb-8">
           <div className="relative group cursor-pointer" onClick={handleAvatarClick}>
             <Avatar 
               src={user?.user_metadata?.avatar_url || undefined}
               fallback={user?.user_metadata?.full_name?.charAt(0) || 'U'} 
               size="lg" 
             />
             <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
               <Camera size={16} className="text-white" />
             </div>
             <input 
               type="file" 
               ref={fileInputRef} 
               className="hidden" 
               accept="image/*" 
               onChange={handleFileChange} 
             />
           </div>
           <div className="flex-1 min-w-0">
             <h3 className="text-[18px] font-bold text-ios-text-primary tracking-tightest">
               {user?.user_metadata?.full_name || 'Usuário'}
             </h3>
             <p className="text-[12px] text-ios-text-secondary font-medium">
               {user?.email || 'studio@leshanot.com'}
             </p>
             <div className="flex mt-2">
                <StatusBadge label="Assinante Pro" variant="vip" />
             </div>
           </div>
        </GlassCard>

        {/* Dynamic Sections */}
        <div className="flex flex-col gap-8">
          {sections.map((section, sidx) => (
            <div key={sidx} className="flex flex-col gap-3">
              <h4 className="text-[11px] font-bold text-ios-text-secondary uppercase tracking-widest px-2">{section.title}</h4>
              <div className="flex flex-col gap-1">
                {section.items.map((item, iidx) => {
                  const isLoading = loadingAction === item.label;
                  return (
                    <GlassCard
                      key={iidx}
                      onClick={(item as any).action}
                      className="p-4 flex items-center justify-between border-none active:bg-white/5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-4">
                         <div className={cn("w-8 h-8 rounded-lg bg-white/[0.03] flex items-center justify-center", item.color)}>
                            {isLoading ? (
                              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <item.icon size={18} />
                            )}
                         </div>
                         <span className="text-[15px] font-medium text-ios-text-primary">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-3">
                         {item.badge && <StatusBadge label={item.badge} variant="ios" />}
                         <ChevronRight size={16} className="text-ios-text-secondary opacity-30" />
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Logout Section */}
          <div className="mt-4 px-2">
            <Button 
              variant="secondary" 
              className="w-full text-red-400 border-red-400/10 bg-red-400/5 active:scale-[0.98] transition-transform"
              onClick={handleLogout}
            >
              <LogOut size={18} />
              Sair da conta
            </Button>
            <p className="text-center text-[10px] text-ios-text-secondary mt-6 font-medium tracking-widest uppercase opacity-40">
              {settings.studioName || 'Leshanot OS'} · v3.2.1
            </p>
          </div>
        </div>
      </div>
      
      <AnimatePresence>
        {isEquipeOpen && (
          <Modal isOpen={isEquipeOpen} onClose={() => setIsEquipeOpen(false)} title="Equipe">
            <EquipeAcesso />
          </Modal>
        )}
        {isContatosOpen && (
          <Modal isOpen={isContatosOpen} onClose={() => setIsContatosOpen(false)} title="Importar contatos">
            <ImportarContatos aoConcluir={() => setIsContatosOpen(false)} />
          </Modal>
        )}
        {isCalendarioOpen && (
          <Modal isOpen={isCalendarioOpen} onClose={() => setIsCalendarioOpen(false)} title="Agenda no calendário">
            <div className="flex flex-col gap-6">
              <section className="flex flex-col gap-3">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-ios-text-secondary px-1">Google Agenda · atualiza na hora</h3>
                <GoogleAgenda />
              </section>
              <section className="flex flex-col gap-3">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-ios-text-secondary px-1">Ou assinar por link · iPhone e outros</h3>
                <SincronizarCalendario />
              </section>
            </div>
          </Modal>
        )}
        {isServicesOpen && (
          <Modal 
            isOpen={isServicesOpen} 
            onClose={() => setIsServicesOpen(false)} 
            title="Gestão de Serviços"
          >
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-4 p-4 bg-white/5 rounded-2xl border border-white/10">
                <h4 className="text-[12px] font-bold text-ios-gold uppercase tracking-wider">Novo Serviço</h4>
                <div className="flex flex-col gap-3">
                  <input 
                    placeholder="Nome do serviço" 
                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none"
                    style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                    value={newService.name}
                    onChange={e => setNewService({ ...newService, name: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input 
                      type="number"
                      placeholder="Preço (R$)"
                      className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none"
                      style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                      value={newService.price}
                      onChange={e => setNewService({ ...newService, price: e.target.value })}
                    />
                    <input 
                      type="number"
                      placeholder="Minutos"
                      className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none"
                      style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                      value={newService.duration || ''}
                      onChange={e => setNewService({ ...newService, duration: parseInt(e.target.value) })}
                    />
                  </div>
                  <Button onClick={handleAddService} loading={loadingAction === 'add-service'} className="min-h-14 py-1.5">
                    <PlusIcon size={18} />
                    Adicionar Serviço
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1 mb-1">
                  <h4 className="text-[12px] font-bold text-ios-text-secondary uppercase tracking-wider">Seus Serviços ({services.length})</h4>
                </div>
                <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto px-1 hide-scrollbar">
                  {services.map(s => (
                    <div key={s.id} className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-between">
                      <div>
                        <p className="font-bold leading-tight" style={{ color: textPrimary }}>{s.name}</p>
                        <p className="text-[12px] text-ios-text-secondary font-medium">R$ {s.price} • {s.duration} min</p>
                      </div>
                      <button
                        onClick={async () => {
                          if (!confirm(`Excluir o serviço "${s.name}"?`)) return;
                          try {
                            await deleteService(s.id);
                            setToast({ message: 'Serviço excluído', type: 'success' });
                          } catch {
                            setToast({ message: 'Não foi possível excluir. Tente de novo.', type: 'error' });
                          }
                        }}
                        aria-label={`Excluir ${s.name}`}
                        className="p-2 text-red-400/50 hover:text-red-400 transition-colors"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Modal>
        )}

        {isSettingsOpen && (
          <Modal 
            isOpen={isSettingsOpen} 
            onClose={() => setIsSettingsOpen(false)} 
            title="Configurações"
            footer={
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" className="min-h-14 py-1.5" onClick={() => setIsSettingsOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  className="min-h-14 py-1.5"
                  onClick={handleSaveSettings} 
                  loading={loadingAction === 'save-settings'}
                >
                  Salvar
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-ios-text-secondary uppercase px-1">{vertical.businessNameLabel}</label>
                  <div className="relative">
                    <Settings className="absolute left-4 top-1/2 -translate-y-1/2 text-ios-text-secondary opacity-40" size={16} />
                    <input 
                      type="text" 
                      className="w-full rounded-xl pl-11 pr-4 py-3 focus:outline-none"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      value={editSettings.studioName}
                      onChange={e => setEditSettings({ ...editSettings, studioName: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-ios-text-secondary uppercase px-1">Localização</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-ios-text-secondary opacity-40" size={16} />
                    <input 
                      type="text" 
                      className="w-full rounded-xl pl-11 pr-4 py-3 focus:outline-none"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      value={editSettings.location}
                      onChange={e => setEditSettings({ ...editSettings, location: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-ios-text-secondary uppercase px-1">Moeda / Região</label>
                  <div className="relative">
                    <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-ios-text-secondary opacity-40" size={16} />
                    <select
                      className="w-full rounded-xl pl-11 pr-4 py-3 focus:outline-none appearance-none"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      value={editSettings.currency}
                      onChange={e => setEditSettings({ ...editSettings, currency: e.target.value })}
                    >
                      <option value="BRL" className="bg-[#121214]">Real Brasileiro (BRL)</option>
                      <option value="USD" className="bg-[#121214]">Dólar Americano (USD)</option>
                      <option value="EUR" className="bg-[#121214]">Euro (EUR)</option>
                    </select>
                  </div>
                </div>

                {/* PIX copia e cola: a cobrança pelo app e pela voz usa estes dados. */}
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-ios-text-secondary uppercase px-1">PIX para cobranças</label>
                  <input
                    className="w-full rounded-xl px-4 py-3 focus:outline-none text-[16px]"
                    style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                    placeholder="Chave PIX (e-mail, CPF/CNPJ, celular ou aleatória)"
                    value={editSettings.pixChave ?? ''}
                    onChange={e => setEditSettings({ ...editSettings, pixChave: e.target.value })}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  {(editSettings.pixChave ?? '').trim() !== '' && (() => {
                    const chave = analisarChavePix(editSettings.pixChave ?? '');
                    return chave
                      ? <p className="text-[12px] px-1" style={{ color: textPrimary }}>Reconhecida como {NOME_DO_TIPO[chave.tipo]}: {chave.chave}</p>
                      : <p className="text-[12px] px-1 text-red-400">Não parece uma chave PIX. Confira o CPF/CNPJ, o celular com DDD ou o e-mail.</p>;
                  })()}
                  <div className="flex gap-2">
                    <input
                      className="flex-1 min-w-0 rounded-xl px-4 py-3 focus:outline-none text-[16px]"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      placeholder="Nome do recebedor"
                      value={editSettings.pixNome ?? ''}
                      onChange={e => setEditSettings({ ...editSettings, pixNome: e.target.value })}
                    />
                    <input
                      className="w-32 rounded-xl px-4 py-3 focus:outline-none text-[16px]"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      placeholder="Cidade"
                      value={editSettings.pixCidade ?? ''}
                      onChange={e => setEditSettings({ ...editSettings, pixCidade: e.target.value })}
                    />
                  </div>
                </div>

                {/* Dízimo: o cartão do Financeiro some quando desligado; volta daqui. */}
                <label className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 cursor-pointer" style={{ background: inputBg, border: `1px solid ${inputBorder}` }}>
                  <span className="flex flex-col">
                    <span className="text-[14px] font-semibold" style={{ color: textPrimary }}>Controle do dízimo</span>
                    <span className="text-[12px] text-ios-text-secondary">Mostra no Financeiro quanto devolver das receitas</span>
                  </span>
                  <input
                    type="checkbox"
                    className="w-5 h-5 accent-[var(--color-ios-gold)]"
                    checked={editSettings.dizimoAtivo !== false}
                    onChange={e => setEditSettings({ ...editSettings, dizimoAtivo: e.target.checked })}
                  />
                </label>

                {/* Theme section */}
                <div className="flex flex-col gap-3 pt-2 border-t border-white/5">
                  <label className="text-[10px] font-bold text-ios-text-secondary uppercase px-1">Tema do App</label>

                  {/* Background toggle */}
                  <div className="grid grid-cols-2 gap-2">
                    {(['dark', 'light'] as const).map(bg => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setTheme(themeAccent, bg)}
                        className={cn(
                          "min-h-10 py-1.5 rounded-xl text-[13px] font-bold border-2 transition-all",
                          themeBg === bg ? "border-ios-gold" : "border-white/10 opacity-50"
                        )}
                        style={{ background: bg === 'dark' ? '#0B0B0D' : '#F2F2F7', color: bg === 'dark' ? '#F5F5F7' : '#1C1C1E' }}
                      >
                        {bg === 'dark' ? '🌙 Escuro' : '☀️ Claro'}
                      </button>
                    ))}
                  </div>

                  {/* Accent color picker */}
                  <div className="flex gap-3 justify-center pt-1">
                    {ACCENT_COLORS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setTheme(c.value, themeBg)}
                        className={cn(
                          "w-9 h-9 rounded-full border-2 transition-all active:scale-90",
                          themeAccent === c.value ? "border-white scale-110" : "border-transparent"
                        )}
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${c.neon}, ${c.value})`,
                          boxShadow: themeAccent === c.value ? `0 0 14px ${c.value}80` : undefined,
                        }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </Modal>
        )}

        {isBrowserOpen && (
          <Modal 
            isOpen={isBrowserOpen} 
            onClose={() => setIsBrowserOpen(false)} 
            title="Sua Página de Agendamento"
            footer={
              <div className="flex gap-3">
                <Button 
                  variant="secondary" 
                  className="flex-1 min-h-14 py-1.5" 
                  onClick={copyBookingLink}
                >
                  <Save size={18} />
                  Copiar Link
                </Button>
                <Button 
                  className="flex-1 min-h-14 py-1.5" 
                  onClick={() => setIsBrowserOpen(false)}
                >
                  Fechar
                </Button>
              </div>
            }
          >
            {/* A altura precisa caber no espaço do modal, não na janela inteira.
                Com 60vh puro, em tela curta o iframe passava por baixo do rodapé
                do modal (que é absolute bottom-0) e escondia o botão de avançar
                da própria página de agendamento. Desconta cabeçalho e rodapé. */}
            <div className="w-full h-[min(60vh,calc(95vh-260px))] rounded-2xl overflow-hidden bg-white/5 border border-white/10">
              <iframe
                src={browserUrl}
                className="w-full h-full border-none"
                title="Booking Page"
                sandbox="allow-scripts allow-same-origin allow-forms"
              />
            </div>
          </Modal>
        )}
      </AnimatePresence>

      <Toast 
        isVisible={!!toast} 
        message={toast?.message || ''} 
        type={toast?.type} 
        onClose={() => setToast(null)} 
      />
    </div>
  );
}
