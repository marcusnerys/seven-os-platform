import React, { useState, useEffect, ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar, StatusBadge, Modal, Button, Toast, Input, Cabecalho, BotaoIcone } from '../components/UI';
import { ImportarContatos } from '../components/ImportarContatos';
import { CobrarPix } from '../components/CobrarPix';
import { podeUsar } from '../lib/permissoes';
import { Search, Plus, Contact, Heart, MessageCircle, Copy, CalendarCheck, QrCode } from 'lucide-react';
import { cn, dataLocal, escapeICS, formatarTelefoneBR, digitosTelefoneBR, reais } from '../lib/utils';
import { haQuantoTempo } from '../lib/dia';
import { useStore, Client } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';

export default function Clients() {
  const { clients, toggleFavorite, addClient, updateClient, deleteClient, modalToOpen, modalData, setModalToOpen, automationTemplates } = useStore();
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);
  // O app falava sempre no feminino ("Nenhuma cliente", "Favoritas"), o que
  // soa como salão numa oficina. A vertical diz o gênero de quem é atendido.
  const fem = vertical.clientGender === 'f';
  const nenhum = fem ? 'Nenhuma' : 'Nenhum';
  const primeiro = fem ? 'primeira' : 'primeiro';
  const cliente = vertical.clientNoun.toLowerCase();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'favorite' | 'vip'>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportarOpen, setIsImportarOpen] = useState(false);
  const [cobrando, setCobrando] = useState<{ name: string; phone: string } | null>(null);
  const papel = useStore(state => state.papel);
  const areasDaEquipe = useStore(state => state.areas);
  const podeCobrar = podeUsar({ papel, areas: areasDaEquipe }, 'cobranca');
  const podeEditar = podeUsar({ papel, areas: areasDaEquipe }, 'clientes') || podeUsar({ papel, areas: areasDaEquipe }, 'agenda');
  const podeExcluir = podeUsar({ papel, areas: areasDaEquipe }, 'clientes');
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  
  useEffect(() => {
    if (modalToOpen === 'client') {
      if (modalData) {
        setNewClient(prev => ({ ...prev, ...modalData }));
      }
      setIsAddModalOpen(true);
      setModalToOpen(null);
    }
  }, [modalToOpen, modalData, setModalToOpen]);
  
  // New Client Form State
  const [newClient, setNewClient] = useState({ name: '', phone: '', email: '', tags: '', birthDate: '' });
  const [phoneError, setPhoneError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [whatsappPrompt, setWhatsappPrompt] = useState<{ phone: string, message: string, title?: string } | null>(null);

  const syncBirthdayToCalendar = (client: Client) => {
    if (!client.birthDate) {
      setToast({ message: "Aniversário não cadastrado", type: 'error' });
      return;
    }

    const [year, month, day] = client.birthDate.split('-');
    const dtstart = `${year}${month}${day}`;
    const uid = `birthday-${client.id}@leshanot`;
    const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Leshanot OS//PT',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dtstart}`,
      `RRULE:FREQ=YEARLY`,
      `SUMMARY:🎂 Aniversário - ${escapeICS(client.name)}`,
      `DESCRIPTION:${escapeICS(vertical.clientNoun)} de ${escapeICS(settings.studioName || '')}\\nTelefone: ${escapeICS(client.phone || '')}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT0S',
      'ACTION:DISPLAY',
      `DESCRIPTION:🎂 Hoje é aniversário de ${escapeICS(client.name)}!`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aniversario-${client.name.toLowerCase().replace(/\s+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);

    setToast({ message: `Aniversário de ${client.name} exportado!`, type: 'success' });
  };

  const triggerAutomation = (type: string, clientData: any) => {
    const template = automationTemplates.find(t => t.type === type && t.isActive);
    if (!template) return;

    const message = resolveMessage(template.message, {
      nome: clientData.name,
      empresa: settings.studioName || 'Meu Negócio'
    });

    setWhatsappPrompt({ phone: clientData.phone, message, title: template.title });
  };

  // Get all unique tags from clients
  const allTags = Array.from(new Set(clients.flatMap(c => c.tags || [])));
  const clientFallback = (name: string) => name.split(' ').map(n => n[0]).join('').substring(0, 2);

  // Número colado com +55 era lido com o 55 como DDD e perdia o último
  // dígito, passando na validação com um número que não existe.
  const formatPhone = formatarTelefoneBR;

  const isPhoneValid = (phone: string) => {
    const regex = /^\(\d{2}\) \d{4,5}-\d{4}$/;
    return regex.test(phone);
  };

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhone(e.target.value);
    setNewClient({ ...newClient, phone: formatted });
    if (formatted.length > 0) {
      setPhoneError(!isPhoneValid(formatted));
    } else {
      setPhoneError(false);
    }
  };

  const handleAddClient = async () => {
    if (!newClient.name || !newClient.phone) return;
    
    if (!isPhoneValid(newClient.phone)) {
      setPhoneError(true);
      setToast({ message: "Formato de telefone inválido", type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, {
          name: newClient.name,
          phone: newClient.phone,
          email: newClient.email || '',
          birthDate: newClient.birthDate || '',
          tags: newClient.tags ? newClient.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        });
        setToast({ message: `${vertical.clientNoun} atualizad${fem ? 'a' : 'o'}`, type: 'success' });
      } else {
        await addClient({
          name: newClient.name,
          phone: newClient.phone,
          email: newClient.email || '',
          birthDate: newClient.birthDate || '',
          tags: newClient.tags ? newClient.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
          isVIP: false,
          isFavorite: false
        });
        setToast({ message: `${vertical.clientNoun} salv${fem ? 'a' : 'o'} com sucesso`, type: 'success' });
        triggerAutomation('welcome', newClient);
      }
      setIsAddModalOpen(false);
      setEditingClient(null);
      setNewClient({ name: '', phone: '', email: '', tags: '', birthDate: '' });

      // A promoção a VIP saiu daqui. Salvar um cliente varria a base inteira
      // com forEach(async) sem await: a falha virava rejeição não tratada, o
      // catch abaixo nunca via, e cada promovido disparava um toast por cima
      // do anterior — cinco promoções, um nome na tela. Pior, o gatilho era o
      // evento errado: quem gasta passa do limite ao concluir atendimento,
      // não ao alguém editar um cadastro qualquer. Agora é decidido em
      // completeAppointment, onde visitas e gasto de fato mudam.
    } catch (error) {
      console.error(error);
      setToast({ message: `Erro ao salvar ${cliente}`, type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // O perfil guardava uma cópia do cliente: favoritar mudava o banco mas o
  // botão continuava igual, e o segundo toque desfazia. Lê do estado vivo.
  const favoritoAtual = selectedClient
    ? (clients.find(c => c.id === selectedClient.id)?.isFavorite ?? selectedClient.isFavorite)
    : false;

  const filteredClients = clients.filter(c => {
    // Telefone compara só dígitos: quem digitava "11999998888" não achava
    // "(11) 99999-8888".
    const digitosBusca = search.replace(/\D/g, '');
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
      (digitosBusca.length >= 3 && digitosTelefoneBR(c.phone).includes(digitosTelefoneBR(digitosBusca)));
    const matchesFilter = 
      filterType === 'all' ? true :
      filterType === 'favorite' ? c.isFavorite :
      filterType === 'vip' ? c.isVIP : true;
    
    const matchesTag = selectedTag ? c.tags?.includes(selectedTag) : true;
    
    return matchesSearch && matchesFilter && matchesTag;
  });

  return (
    <div className="relative h-full mx-auto max-w-2xl">
    <div className="flex flex-col h-full overflow-x-hidden overflow-y-auto hide-scrollbar mx-auto max-w-2xl">
      <div className="px-5 shrink-0">
        <Cabecalho titulo={vertical.clientNounPlural} apoio={clients.length > 0 ? `${clients.length} ${clients.length === 1 ? 'pessoa' : 'pessoas'}` : undefined}>
          {podeEditar && (
            <button type="button" onClick={() => setIsImportarOpen(true)} aria-label="Importar contatos do celular" className="min-h-11 px-3 rounded-xl bg-white/8 text-[15px] font-medium text-ios-text-primary flex items-center gap-2">
              <Contact size={18} className="text-ios-text-secondary" /> Importar
            </button>
          )}
        </Cabecalho>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ios-text-secondary z-10" size={18} />
          <Input
            type="search"
            placeholder="Nome ou telefone"
            aria-label={`Buscar ${vertical.clientNounPlural.toLowerCase()}`}
            className="pl-11 border-transparent"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2 py-3 overflow-x-auto hide-scrollbar -mx-5 px-5">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'favorite', label: fem ? 'Favoritas' : 'Favoritos' },
            { id: 'vip', label: 'VIP' },
          ].map(f => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filterType === f.id}
              onClick={() => setFilterType(f.id as any)}
              className={cn('min-h-10 px-4 rounded-full text-[15px] font-medium whitespace-nowrap', filterType === f.id ? 'bg-ios-text-primary text-ios-bg' : 'bg-white/8 text-ios-text-secondary')}
            >
              {f.id === 'all' && fem ? 'Todas' : f.label}
            </button>
          ))}
          {allTags.map(tag => (
            <button
              key={tag}
              type="button"
              aria-pressed={selectedTag === tag}
              onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
              className={cn('min-h-10 px-4 rounded-full text-[15px] font-medium whitespace-nowrap', selectedTag === tag ? 'bg-ios-text-primary text-ios-bg' : 'bg-white/8 text-ios-text-secondary')}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-[240px] overflow-y-auto px-5 pb-28 hide-scrollbar">
        <div className="flex flex-col">
          {filteredClients.map(client => {
            const visita = haQuantoTempo(client.lastVisit, dataLocal());
            return (
              <div key={client.id} className="flex items-center border-b border-ios-border last:border-0">
                <button type="button" onClick={() => setSelectedClient(client)} className="flex-1 min-w-0 flex items-center gap-3 py-3 text-left active:opacity-70">
                  <Avatar fallback={clientFallback(client.name)} size="md" />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[16px] font-semibold text-ios-text-primary truncate">{client.name}</span>
                      {client.isVIP && <StatusBadge label="VIP" variant="vip" />}
                    </span>
                    <span className="block text-[14px] text-ios-text-secondary truncate">
                      {visita ? `Veio ${visita.includes('/') ? `em ${visita}` : visita}` : 'Ainda não veio'}
                      {client.tags?.length ? ` · ${client.tags.slice(0, 2).join(', ')}` : ''}
                    </span>
                  </span>
                </button>
                {podeEditar && (
                  <BotaoIcone
                    rotulo={client.isFavorite ? `Tirar ${client.name} dos favoritos` : `Favoritar ${client.name}`}
                    aria-pressed={client.isFavorite}
                    onClick={() => toggleFavorite(client.id).catch(() => {
                      setToast({ message: 'Não foi possível favoritar. Verifique a conexão.', type: 'error' });
                    })}
                    className="-mr-2.5"
                  >
                    <Heart size={19} className={client.isFavorite ? 'text-ios-gold fill-current' : 'text-ios-text-secondary'} />
                  </BotaoIcone>
                )}
              </div>
            );
          })}
          {filteredClients.length === 0 && (
            clients.length === 0 ? (
              <div className="py-8 flex flex-col items-start gap-4">
                <p className="text-[17px] leading-[1.41] text-ios-text-primary max-w-[34ch]">{nenhum} {cliente} ainda. Traga os contatos do celular ou toque no + para cadastrar {fem ? 'a primeira' : 'o primeiro'}.</p>
                {podeEditar && <Button onClick={() => setIsImportarOpen(true)}><Contact size={18} /> Trazer da agenda do celular</Button>}
              </div>
            ) : (
              <p className="py-8 text-[16px] text-ios-text-secondary">{nenhum} {cliente} {search ? `com "${search}"` : 'neste filtro'}.</p>
            )
          )}
        </div>
      </div>
    </div>

      {podeEditar && <button
        type="button"
        aria-label={`Cadastrar ${cliente}`}
        onClick={() => {
          // Cancelar uma edição deixava o formulário preenchido: o "+"
          // abria "Novo cliente" com o nome e o telefone de outra pessoa.
          setEditingClient(null);
          setNewClient({ name: '', phone: '', email: '', tags: '', birthDate: '' });
          setIsAddModalOpen(true);
        }}
        className="absolute bottom-4 right-4 w-14 h-14 rounded-full bg-ios-gold flex items-center justify-center text-sobre-destaque shadow-lg active:scale-95 transition-transform z-30"
      >
        <Plus size={26} strokeWidth={2.4} />
      </button>}

      {cobrando && <CobrarPix cliente={cobrando} aoFechar={() => setCobrando(null)} />}

      <AnimatePresence>
        {isImportarOpen && (
          <Modal isOpen={isImportarOpen} onClose={() => setIsImportarOpen(false)} title="Importar contatos">
            <ImportarContatos aoConcluir={() => setIsImportarOpen(false)} />
          </Modal>
        )}
      </AnimatePresence>

      {/* Client Profile Modal */}
      <AnimatePresence>
        {selectedClient && (
          <Modal 
            isOpen={!!selectedClient} 
            onClose={() => setSelectedClient(null)} 
            title={`Perfil ${fem ? 'da' : 'do'} ${vertical.clientNoun}`}
            footer={
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-3">
                  <Button variant="secondary" className="flex-1 flex-col gap-1 px-2 text-[13px] min-h-14 py-1.5" onClick={() => {
                    // Montava wa.me/55 + dígitos por conta própria: número já
                    // com 55 virava 5555..., e cadastro sem telefone abria o
                    // WhatsApp sem destinatário.
                    if (!openWhatsApp(selectedClient.phone, '')) {
                      setToast({ message: `${selectedClient.name} não tem um telefone válido.`, type: 'error' });
                    }
                  }}>
                    <MessageCircle size={20} />
                    WhatsApp
                  </Button>
                  {podeEditar && <Button
                    variant={favoritoAtual ? 'primary' : 'secondary'}
                    className="flex-1 flex-col gap-1 px-2 text-[13px] min-h-14 py-1.5"
                    onClick={() => toggleFavorite(selectedClient.id).catch(() => {
                      setToast({ message: 'Não foi possível favoritar. Verifique a conexão.', type: 'error' });
                    })}
                  >
                    <Heart size={20} fill={favoritoAtual ? "currentColor" : "none"} />
                    {favoritoAtual ? (fem ? 'Favorita' : 'Favorito') : 'Favoritar'}
                  </Button>}
                  {/* Na mesma linha: uma linha a mais de botões cobria o fim do
                      perfil. O perfil fecha para a cobrança não abrir por baixo dele. */}
                  {podeCobrar && <Button variant="secondary" className="flex-1 flex-col gap-1 px-2 text-[13px] min-h-14 py-1.5" onClick={() => {
                    setCobrando({ name: selectedClient.name, phone: selectedClient.phone });
                    setSelectedClient(null);
                  }}>
                    <QrCode size={20} />
                    Cobrar
                  </Button>}
                </div>
                {(podeEditar || podeExcluir) && <div className="flex flex-wrap gap-3">
                  {podeEditar && <Button variant="secondary" className="flex-1 min-h-14 py-1.5" onClick={() => {
                    setNewClient({
                      name: selectedClient.name,
                      phone: selectedClient.phone,
                      email: selectedClient.email || '',
                      tags: selectedClient.tags?.join(', ') || '',
                      birthDate: selectedClient.birthDate || ''
                    });
                    setEditingClient(selectedClient);
                    setSelectedClient(null);
                    setIsAddModalOpen(true);
                  }}>
                    Editar
                  </Button>}
                  {podeExcluir && <Button
                    variant="secondary" 
                    className="flex-1 text-perigo min-h-14 py-1.5"
                    onClick={async () => {
                      if (!confirm(`Excluir ${selectedClient.name}?`)) return;
                      // Sem await a falha sumia: o perfil fechava e a pessoa
                      // continuava na lista sem explicação.
                      try {
                        await deleteClient(selectedClient.id);
                        setSelectedClient(null);
                        setToast({ message: `${selectedClient.name} excluíd${fem ? 'a' : 'o'}`, type: 'success' });
                      } catch {
                        setToast({ message: 'Não foi possível excluir. Tente de novo.', type: 'error' });
                      }
                    }}
                  >
                    Excluir
                  </Button>}
                </div>}
              </div>
            }
          >
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-4">
                <Avatar fallback={clientFallback(selectedClient.name)} size="lg" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-[20px] leading-[1.20] font-bold text-ios-text-primary">{selectedClient.name}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedClient.phone);
                      setToast({ message: 'Número copiado', type: 'success' });
                    }}
                    aria-label={`Copiar o número ${selectedClient.phone}`}
                    className="min-h-11 -my-1.5 flex items-center gap-2 text-[16px] tabular-nums text-ios-text-secondary"
                  >
                    {selectedClient.phone ? formatarTelefoneBR(selectedClient.phone) : 'Sem telefone'} {selectedClient.phone && <Copy size={15} />}
                  </button>
                </div>
                {selectedClient.isVIP && <StatusBadge label="VIP" variant="vip" />}
              </div>

              <dl className="flex flex-wrap gap-x-8 gap-y-3">
                {([['Já gastou', reais(selectedClient.spent)], ['Visitas', String(selectedClient.visits || 0)], ['Última', haQuantoTempo(selectedClient.lastVisit, dataLocal()) || 'nenhuma']] as const).map(([rotulo, valor]) => (
                  <div key={rotulo}>
                    <dt className="text-[14px] text-ios-text-secondary">{rotulo}</dt>
                    <dd className="text-[20px] font-semibold tabular-nums text-ios-text-primary">{valor}</dd>
                  </div>
                ))}
              </dl>

              <dl className="text-[16px] divide-y divide-ios-border">
                {([
                  ['E-mail', selectedClient.email],
                  ['Aniversário', selectedClient.birthDate?.split('-').reverse().join('/')],
                  ['Etiquetas', selectedClient.tags?.join(', ')],
                ] as const).filter(([, v]) => v).map(([rotulo, valor]) => (
                  <div key={rotulo} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                    <dt className="text-ios-text-secondary">{rotulo}</dt>
                    <dd className="text-ios-text-primary font-medium ml-auto text-right">{valor}</dd>
                  </div>
                ))}
              </dl>

              <Button variant="secondary" onClick={() => triggerAutomation('welcome', selectedClient)}>Mandar boas-vindas</Button>

              {selectedClient.birthDate && (
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => syncBirthdayToCalendar(selectedClient)}
                >
                  <CalendarCheck size={18} />
                  Pôr aniversário no calendário
                </Button>
              )}
            </div>
          </Modal>
        )}

        {isAddModalOpen && (
          <Modal 
            isOpen={isAddModalOpen} 
            onClose={() => {
              setIsAddModalOpen(false);
              setEditingClient(null);
              setNewClient({ name: '', phone: '', email: '', tags: '', birthDate: '' });
            }}  
            title={editingClient ? `Editar ${vertical.clientNoun}` : `${fem ? 'Nova' : 'Novo'} ${vertical.clientNoun}`}
            footer={
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingClient(null);
                  setNewClient({ name: '', phone: '', email: '', tags: '', birthDate: '' });
                }}>
                  Cancelar
                </Button>
                <Button 
                  onClick={handleAddClient} 
                  loading={isSubmitting}
                  disabled={!newClient.name || !newClient.phone}
                >
                  {editingClient ? "Atualizar" : "Salvar"}
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Nome completo</label>
                <Input 
                  placeholder="Ex: Mariana Costa"
                  value={newClient.name}
                  onChange={e => setNewClient({ ...newClient, name: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between px-1">
                  <label className="text-[13px] font-medium text-ios-text-secondary">Telefone</label>
                  {phoneError && <span className="text-[13px] text-red-400 font-medium">Formato inválido</span>}
                </div>
                <input 
                  placeholder="(11) 99999-9999"
                  className={cn(
                    "bg-white/5 border rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none transition-colors",
                    phoneError ? "border-red-500/50 focus:border-red-500" : "border-white/10 focus:border-ios-gold/50"
                  )}
                  value={newClient.phone}
                  onChange={handlePhoneChange}
                  maxLength={15}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">E-mail (opcional)</label>
                <input 
                  placeholder="mariana@email.com"
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none focus:border-ios-gold/50"
                  value={newClient.email}
                  onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Data de nascimento</label>
                <input 
                  type="date"
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none focus:border-ios-gold/50 appearance-none"
                  value={newClient.birthDate}
                  onChange={e => setNewClient({ ...newClient, birthDate: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Etiquetas, separadas por vírgula</label>
                <Input 
                  placeholder="Ex: Frequente, Indicação"
                  value={newClient.tags}
                  onChange={e => setNewClient({ ...newClient, tags: e.target.value })}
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
                 <Button className="min-h-14 py-1.5 bg-[#25D366] hover:bg-[#25D366]/90 border-none text-[#052E16] font-bold" onClick={() => {
                   openWhatsApp(whatsappPrompt.phone, whatsappPrompt.message);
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

      <Toast 
        isVisible={!!toast} 
        message={toast?.message || ''} 
        type={toast?.type} 
        onClose={() => setToast(null)} 
      />
    </div>
  );
}
