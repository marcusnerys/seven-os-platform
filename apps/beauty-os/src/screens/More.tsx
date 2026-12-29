import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar, Button, Toast, Modal, Cabecalho } from '../components/UI';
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
import { cn, reais } from '../lib/utils';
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
import { lerPreco } from '../lib/pix';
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
  const updateService = useStore(state => state.updateService);
  const deleteService = useStore(state => state.deleteService);
  const configLoaded = useStore(state => state.configLoaded);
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
  const servicoVazio = { id: '', name: '', price: '', duration: 60 };
  const [newService, setNewService] = useState(servicoVazio);
  const nomeDoServicoRef = useRef<HTMLInputElement>(null);
  const [editSettings, setEditSettings] = useState(settings);

  // Só ao abrir o modal. Com [settings] como dependência, qualquer
  // releitura das configurações — que acontece ao voltar para o app, quando
  // o token é renovado — apagava o que a pessoa estava digitando.
  useEffect(() => {
    if (isSettingsOpen) setEditSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSettingsOpen, configLoaded]);
  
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
    if (!configLoaded) {
      setToast({ message: 'Ainda estou lendo suas configurações. Tente de novo em instantes.', type: 'error' });
      return;
    }
    const nome = editSettings.studioName.trim();
    if (!nome) {
      setToast({ message: vertical.hasScheduling ? 'Dê um nome ao negócio: ele aparece nas mensagens e na reserva.' : 'Escreva um nome.', type: 'error' });
      return;
    }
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
      await updateSettings({ ...editSettings, studioName: nome, pixChave: chave || undefined });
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
    if (services.some(s => s.id !== newService.id && s.name.trim().toLowerCase() === newService.name.trim().toLowerCase())) {
      // A reserva pública acha o serviço pelo nome; dois iguais com preços
      // diferentes gravariam o errado (o banco também recusa, migration 0016).
      setToast({ message: 'Já existe um serviço com esse nome.', type: 'error' });
      return;
    }
    const preco = lerPreco(newService.price);
    if (preco === null) {
      setToast({ message: 'Informe um preço válido (pode ser zero).', type: 'error' });
      return;
    }
    if (!(newService.duration > 0)) {
      setToast({ message: 'A duração precisa ser maior que zero.', type: 'error' });
      return;
    }
    setLoadingAction('add-service');
    try {
      const dados = { name: newService.name.trim(), price: preco, duration: newService.duration };
      await (newService.id ? updateService(newService.id, dados) : addService(dados));
      setNewService(servicoVazio);
      setToast({ message: newService.id ? 'Serviço atualizado' : 'Serviço adicionado', type: 'success' });
    } catch (err) {
      setToast({ message: 'Não foi possível salvar o serviço. Tente de novo.', type: 'error' });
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
          { label: vertical.serviceNounPlural, icon: Tag, action: () => setIsServicesOpen(true), badge: services.length.toString() },
          { label: 'Link de agendamento', icon: Globe, action: openInAppBrowser },
        ] : []),
        ...(vertical.hasScheduling && ehDono ? [
          { label: 'Mensagens automáticas', icon: MessageCircle, action: () => useStore.getState().setActiveTab('automation') },
        ] : []),
        { label: ehDono ? 'Equipe e acessos' : 'Equipe', icon: Users, action: () => setIsEquipeOpen(true) },
      ]
    },
    {
      title: 'Ferramentas',
      items: [
        ...(vertical.hasScheduling && ehDono ? [
          { label: 'Importar contatos do celular', icon: Users, action: () => setIsContatosOpen(true) },
          { label: 'Ligar ao calendário do celular', icon: CalendarDays, action: () => setIsCalendarioOpen(true) },
        ] : []),
      ]
    },
    {
      title: 'Conta',
      items: [
        ...(ehDono ? [
          { label: `Configurações ${vertical.businessArticle} ${vertical.businessNoun}`, icon: Settings, action: () => setIsSettingsOpen(true) },
          { label: 'Refazer configuração inicial', icon: RefreshCw, action: () => setHasOnboarded(false) },
        ] : []),
        { label: 'Plano', icon: CreditCard, badge: 'Premium, ativo' },
      ]
    },
  ];

  return (
    <div className="h-full overflow-y-auto hide-scrollbar">
      <div className="mx-auto max-w-xl px-5 pb-10">
        <Cabecalho titulo="Mais" />

        <div className="flex items-center gap-4">
          <button type="button" onClick={handleAvatarClick} disabled={!ehDono} aria-label={ehDono ? 'Trocar a foto do negócio' : 'Sua conta'} className="relative rounded-full">
            <Avatar
              src={user?.user_metadata?.avatar_url || undefined}
              fallback={settings.studioName || user?.user_metadata?.full_name || 'U'}
              size="lg"
            />
            {ehDono && (
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-ios-surface border border-ios-border flex items-center justify-center text-ios-text-primary">
                <Camera size={13} />
              </span>
            )}
          </button>
          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
          <div className="flex-1 min-w-0">
            <p className="text-[19px] leading-[1.26] font-bold text-ios-text-primary">{settings.studioName || user?.user_metadata?.full_name || 'Usuário'}</p>
            <p className="text-[15px] text-ios-text-secondary break-words">{user?.email}</p>
          </div>
        </div>

        <div className="flex flex-col gap-6 mt-6">
          {sections.filter(s => s.items.length > 0).map(section => (
            <section key={section.title}>
              <h2 className="text-[14px] font-medium text-ios-text-secondary tracking-normal pb-2">{section.title}</h2>
              <div className="card-immersive divide-y divide-ios-border">
                {section.items.map(item => {
                  const acao = (item as { action?: () => void }).action;
                  const conteudo = (
                    <>
                      {loadingAction === item.label
                        ? <span className="w-5 h-5 shrink-0 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        : <item.icon size={20} className="shrink-0 text-ios-text-secondary" />}
                      <span className="flex-1 min-w-0 text-[16px] font-medium text-ios-text-primary">{item.label}</span>
                      {item.badge && <span className="text-[15px] text-ios-text-secondary tabular-nums">{item.badge}</span>}
                      {acao && <ChevronRight size={18} className="shrink-0 text-ios-text-secondary" />}
                    </>
                  );
                  const classe = 'w-full min-h-13 px-4 py-2.5 flex items-center gap-3.5 text-left';
                  return acao
                    ? <button key={item.label} type="button" onClick={acao} className={cn(classe, 'active:bg-white/8')}>{conteudo}</button>
                    : <div key={item.label} className={classe}>{conteudo}</div>;
                })}
              </div>
            </section>
          ))}

          <button type="button" onClick={handleLogout} className="card-immersive min-h-13 px-4 flex items-center gap-3.5 text-[16px] font-medium text-perigo active:opacity-70">
            <LogOut size={20} /> Sair da conta
          </button>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
            <Logo size="sm" />
            <p className="text-[13px] text-ios-text-secondary">Leshanot OS v3.2.1</p>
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
                <h3 className="text-[13px] font-medium text-ios-text-secondary px-1">Google Agenda · atualiza na hora</h3>
                <GoogleAgenda />
              </section>
              <section className="flex flex-col gap-3">
                <h3 className="text-[13px] font-medium text-ios-text-secondary px-1">Ou assinar por link · iPhone e outros</h3>
                <SincronizarCalendario />
              </section>
            </div>
          </Modal>
        )}
        {isServicesOpen && (
          <Modal 
            isOpen={isServicesOpen} 
            onClose={() => { setIsServicesOpen(false); setNewService(servicoVazio); }} 
            title={vertical.serviceNounPlural}
            alterado={!!(newService.id || newService.name || newService.price)}
          >
            <div className="flex flex-col gap-6">
              <div>
                <div className="flex flex-col gap-3">
                  <input
                    ref={nomeDoServicoRef}
                    placeholder="Nome do serviço"
                    aria-label="Nome do serviço"
                    className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 -outline-offset-1"
                    style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                    value={newService.name}
                    onChange={e => setNewService({ ...newService, name: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input 
                      type="text"
                      inputMode="decimal"
                      placeholder="Preço (R$)"
                      aria-label="Preço em reais"
                      className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 -outline-offset-1"
                      style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                      value={newService.price}
                      onChange={e => setNewService({ ...newService, price: e.target.value })}
                    />
                    <input 
                      type="number"
                      placeholder="Minutos"
                      aria-label="Duração em minutos"
                      className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 -outline-offset-1"
                      style={{ color: textPrimary, background: inputBg, borderColor: inputBorder }}
                      value={newService.duration || ''}
                      onChange={e => setNewService({ ...newService, duration: parseInt(e.target.value) })}
                    />
                  </div>
                  <div className="flex gap-3">
                    {newService.id && (
                      <Button variant="secondary" onClick={() => setNewService(servicoVazio)} disabled={loadingAction === 'add-service'} className="flex-1 min-h-14 py-1.5">Cancelar</Button>
                    )}
                    <Button onClick={handleAddService} loading={loadingAction === 'add-service'} className="flex-1 min-h-14 py-1.5">
                      {newService.id ? 'Salvar' : <><PlusIcon size={18} /> Adicionar</>}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-[14px] font-medium tracking-normal text-ios-text-secondary">{services.length === 0 ? 'Nada cadastrado ainda' : services.length === 1 ? '1 cadastrado' : `${services.length} cadastrados`}</h3>
                <div className="flex flex-col divide-y divide-ios-border">
                  {services.map(s => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        aria-label={`Editar ${s.name}`}
                        onClick={() => {
                          setNewService({ id: s.id, name: s.name, price: s.price.toFixed(2).replace('.', ','), duration: s.duration });
                          nomeDoServicoRef.current?.focus();
                        }}
                        className="min-w-0 flex-1 text-left active:opacity-70"
                      >
                        <span className="block text-[16px] font-semibold leading-[1.25] break-words" style={{ color: textPrimary }}>{s.name}</span>
                        <span className="block text-[14px] text-ios-text-secondary">{reais(s.price)} · {s.duration} min</span>
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm(`Excluir o serviço "${s.name}"?`)) return;
                          try {
                            await deleteService(s.id);
                            if (newService.id === s.id) setNewService(servicoVazio);
                            setToast({ message: 'Serviço excluído', type: 'success' });
                          } catch {
                            setToast({ message: 'Não foi possível excluir. Tente de novo.', type: 'error' });
                          }
                        }}
                        aria-label={`Excluir ${s.name}`}
                        className="w-11 h-11 -mr-2 shrink-0 flex items-center justify-center text-ios-text-secondary active:text-perigo"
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
                  <label htmlFor="cfg-nome" className="text-[13px] font-medium text-ios-text-secondary px-1">{vertical.businessNameLabel}</label>
                  <div className="relative">
                    <Settings className="absolute left-4 top-1/2 -translate-y-1/2 text-ios-text-secondary opacity-40" size={16} />
                    <input 
                      type="text" 
                      className="w-full rounded-xl pl-11 pr-4 py-3 -outline-offset-1"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      id="cfg-nome"
                      value={editSettings.studioName}
                      onChange={e => setEditSettings({ ...editSettings, studioName: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="cfg-local" className="text-[13px] font-medium text-ios-text-secondary px-1">Localização</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-ios-text-secondary opacity-40" size={16} />
                    <input 
                      type="text" 
                      className="w-full rounded-xl pl-11 pr-4 py-3 -outline-offset-1"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      id="cfg-local"
                      value={editSettings.location}
                      onChange={e => setEditSettings({ ...editSettings, location: e.target.value })}
                    />
                  </div>
                </div>

                {/* PIX copia e cola: a cobrança pelo app e pela voz usa estes dados. */}
                <div className="flex flex-col gap-2">
                  <h3 className="text-[13px] font-medium text-ios-text-secondary px-1">PIX para cobranças</h3>
                  <input
                    className="w-full rounded-xl px-4 py-3 -outline-offset-1 text-[16px]"
                    style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                    aria-label="Chave PIX"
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
                      : <p className="text-[14px] text-perigo">Não parece uma chave PIX. Confira o CPF/CNPJ, o celular com DDD ou o e-mail.</p>;
                  })()}
                  <div className="flex gap-2">
                    <input
                      className="flex-1 min-w-0 rounded-xl px-4 py-3 -outline-offset-1 text-[16px]"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      aria-label="Nome do recebedor"
                      placeholder="Nome do recebedor"
                      value={editSettings.pixNome ?? ''}
                      onChange={e => setEditSettings({ ...editSettings, pixNome: e.target.value })}
                    />
                    <input
                      className="w-32 rounded-xl px-4 py-3 -outline-offset-1 text-[16px]"
                      style={{ color: textPrimary, background: inputBg, border: `1px solid ${inputBorder}` }}
                      aria-label="Cidade do recebedor"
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
                  <h3 className="text-[13px] font-medium text-ios-text-secondary px-1">Tema do app</h3>

                  {/* Background toggle */}
                  <div className="grid grid-cols-2 gap-2">
                    {(['dark', 'light'] as const).map(bg => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setTheme(themeAccent, bg)}
                        aria-pressed={themeBg === bg}
                        className={cn(
                          "min-h-12 rounded-xl text-[15px] font-semibold border-2",
                          themeBg === bg ? "border-ios-gold" : "border-white/15"
                        )}
                        style={{ background: bg === 'dark' ? '#0B0B0D' : '#F2F2F7', color: bg === 'dark' ? '#F5F5F7' : '#1C1C1E' }}
                      >
                        {bg === 'dark' ? 'Escuro' : 'Claro'}
                      </button>
                    ))}
                  </div>

                  {/* Accent color picker */}
                  <div className="flex gap-3 pt-1">
                    {ACCENT_COLORS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setTheme(c.value, themeBg)}
                        className={cn(
                          "w-11 h-11 rounded-full border-[3px]",
                          themeAccent === c.value ? "border-ios-text-primary" : "border-transparent"
                        )}
                        style={{
                          background: c.value,
                        }}
                        title={c.name}
                        aria-label={`Cor ${c.name}`}
                        aria-pressed={themeAccent === c.value}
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
            title="Sua página de agendamento"
            footer={
              <div className="flex gap-3">
                <Button 
                  variant="secondary" 
                  className="flex-1 min-h-14 py-1.5" 
                  onClick={copyBookingLink}
                >
                  <Save size={18} />
                  Copiar link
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
