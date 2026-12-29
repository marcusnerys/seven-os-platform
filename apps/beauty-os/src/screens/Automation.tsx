import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassCard, Button, Toast, Modal, Cabecalho, BotaoIcone } from '../components/UI';
import { ChevronLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { cn, dataLocal } from '../lib/utils';
import { useStore, AutomationTemplate } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';

export default function Automation() {
  const setActiveTab = useStore(state => state.setActiveTab);
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);
  const fem = vertical.clientGender === 'f';
  const clientesTxt = vertical.clientNounPlural.toLowerCase();
  const services = useStore(state => state.services);
  const templates = useStore(state => state.automationTemplates);
  const updateTemplate = useStore(state => state.updateAutomationTemplate);
  const clients = useStore(state => state.clients);
  const appointments = useStore(state => state.appointments);

  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewContent, setPreviewContent] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});

  // Campaign state
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaignSegment, setCampaignSegment] = useState<'all' | 'today' | 'tomorrow' | 'noshow'>('all');
  const [campaignMessage, setCampaignMessage] = useState('Olá {{nome}}! 💛 Temos uma promoção especial para você. Entre em contato para saber mais! — {{empresa}}');
  const [campaignRecipients, setCampaignRecipients] = useState<Array<{ name: string; phone: string }>>([]);
  const [campaignStep, setCampaignStep] = useState<'compose' | 'recipients'>('compose');

  const todayStr = dataLocal();
  const tomorrowStr = dataLocal(new Date(Date.now() + 86400000));

  const buildRecipients = () => {
    let phones = new Map<string, string>();
    if (campaignSegment === 'all') {
      clients.forEach(c => { if (c.phone) phones.set(c.phone, c.name); });
    } else if (campaignSegment === 'today') {
      appointments.filter(a => a.date === todayStr && a.status !== 'Cancelado').forEach(a => {
        const phone = clients.find(c => c.id === a.clientId)?.phone || a.clientPhone;
        const name = clients.find(c => c.id === a.clientId)?.name || a.clientName || 'Cliente';
        if (phone) phones.set(phone, name);
      });
    } else if (campaignSegment === 'tomorrow') {
      appointments.filter(a => a.date === tomorrowStr && a.status !== 'Cancelado').forEach(a => {
        const phone = clients.find(c => c.id === a.clientId)?.phone || a.clientPhone;
        const name = clients.find(c => c.id === a.clientId)?.name || a.clientName || 'Cliente';
        if (phone) phones.set(phone, name);
      });
    } else if (campaignSegment === 'noshow') {
      appointments.filter(a => a.status === 'Cancelado').forEach(a => {
        const phone = clients.find(c => c.id === a.clientId)?.phone || a.clientPhone;
        const name = clients.find(c => c.id === a.clientId)?.name || a.clientName || 'Cliente';
        if (phone) phones.set(phone, name);
      });
    }
    return Array.from(phones.entries()).map(([phone, name]) => ({ phone, name }));
  };

  const handlePrepareCampaign = () => {
    const recipients = buildRecipients();
    if (!recipients.length) {
      setToast({ message: 'Nenhum contato com telefone neste segmento', type: 'error' });
      return;
    }
    setCampaignRecipients(recipients);
    setCampaignStep('recipients');
  };

  const sendToContact = (name: string, phone: string) => {
    // Só {{nome}} era trocado: a mensagem padrão da campanha diz "promoção
    // especial para você na {{empresa}}", e era isso, literalmente, que o
    // cliente recebia.
    const msg = resolveMessage(campaignMessage, {
      nome: name.split(' ')[0],
      empresa: settings.studioName || 'Meu Negócio',
    });
    if (!openWhatsApp(phone, msg)) {
      setToast({ message: `${name} não tem um telefone válido cadastrado.`, type: 'error' });
    }
  };

  const handleToggle = async (template: AutomationTemplate) => {
    try {
      await updateTemplate(template.id, { isActive: !template.isActive });
      setToast({ 
        message: `${template.title} ${!template.isActive ? 'ativado' : 'desativado'}`, 
        type: 'success' 
      });
    } catch (err) {
      setToast({ message: "Erro ao atualizar automação", type: 'error' });
    }
  };

  const handleSave = async (id: string, message: string) => {
    setLoadingId(id);
    try {
      await updateTemplate(id, { message });
      setRascunhos(r => {
        // Continuou escrevendo enquanto salvava: o texto novo fica.
        if (r[id] !== undefined && r[id] !== message) return r;
        const { [id]: _salvo, ...resto } = r;
        return resto;
      });
      setToast({ message: "Mensagem salva com sucesso", type: 'success' });
    } catch (err) {
      setToast({ message: "Erro ao salvar mensagem", type: 'error' });
    } finally {
      setLoadingId(null);
    }
  };

  const showPreview = (template: AutomationTemplate) => {
    const resolved = resolveMessage(rascunhos[template.id] ?? template.message, {
      nome: 'Juliana Silva',
      servico: services[0]?.name ?? vertical.serviceNoun,
      data: '15/05/2026',
      hora: '14:00',
      empresa: settings.studioName || 'Meu Negócio'
    });
    setPreviewContent(resolved);
    setIsPreviewOpen(true);
  };

  return (
    <div className="h-full overflow-y-auto hide-scrollbar"><div className="mx-auto max-w-xl flex flex-col pb-12">
      <div className="px-3 pr-5 flex items-start">
        <BotaoIcone rotulo="Voltar" onClick={() => setActiveTab('more')} className="mt-3.5 text-ios-text-secondary"><ChevronLeft size={24} /></BotaoIcone>
        <div className="flex-1 min-w-0">
          <Cabecalho titulo="Mensagens" apoio={`Os textos prontos que você manda para ${fem ? 'suas' : 'seus'} ${clientesTxt} pelo WhatsApp.`} />
        </div>
      </div>

      <div className="px-5 flex flex-col gap-4">
        <p className="text-[14px] leading-[1.43] text-ios-text-secondary">O que está entre chaves o app troca sozinho: {'{{nome}}, {{servico}}, {{data}}, {{hora}}, {{empresa}} e {{saudacao}}'}.</p>
        {[...templates].sort((a, b) => {
            const order = ['welcome', 'confirmation', 'reminder', 'post_attendance', 'birthday', 'custom'];
            return order.indexOf(a.type) - order.indexOf(b.type);
        }).map((template) => (
          <div key={template.id}>
            <GlassCard className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-[16px] text-ios-text-primary tracking-tight">{template.title}</h3>
                </div>
                <div className="flex items-center gap-4">
                  {template.type === 'birthday' && (
                    <span className="text-[14px] text-ios-text-secondary">às 9h</span>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={template.isActive}
                    aria-label={template.title}
                    onClick={() => handleToggle(template)}
                    className="h-11 w-13 flex items-center justify-center"
                  >
                    <span className={cn("w-12 h-7 rounded-full relative transition-colors duration-200", template.isActive ? "bg-ios-gold" : "bg-white/15")}>
                      <span className={cn("absolute top-1 w-5 h-5 rounded-full bg-[#fff] shadow-sm transition-[left] duration-200", template.isActive ? "left-6" : "left-1")} />
                    </span>
                  </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
                <textarea
                  aria-label={`Texto de ${template.title}`}
                  className="w-full bg-white/6 border border-white/10 rounded-xl p-4 text-[16px] text-ios-text-primary min-h-[138px] field-sizing-content focus:outline-none focus:border-ios-gold/30 transition-colors leading-relaxed"
                  value={rascunhos[template.id] ?? template.message}
                  onChange={(e) => {
                    // Rascunho local. Antes a edição ia direto para o estado
                    // global: ligar ou desligar qualquer modelo refazia a
                    // leitura do banco e apagava o que não tinha sido salvo, e
                    // o aviso automático de aniversário já usava o texto
                    // pela metade.
                    const valor = e.target.value;
                    setRascunhos(r => ({ ...r, [template.id]: valor }));
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <Button 
                  variant="secondary" 
                  className="flex-1 min-h-12 px-4 whitespace-nowrap"
                  onClick={() => showPreview(template)}
                >
                  Ver pronta
                </Button>
                <Button 
                  className="flex-1 min-h-12 py-1.5"
                  onClick={() => handleSave(template.id, rascunhos[template.id] ?? template.message)}
                  loading={loadingId === template.id}
                >
                  Salvar
                </Button>
              </div>
            </GlassCard>
          </div>
        ))}

        {/* Campaigns Section */}
        <div className="mt-2">
          <button
            onClick={() => setCampaignOpen(v => !v)}
            aria-expanded={campaignOpen}
            className="card-immersive w-full flex items-center justify-between p-4 active:opacity-80"
          >
            <div className="flex items-center gap-3">
              <div className="text-left">
                <h3 className="font-bold text-[16px] text-ios-text-primary">Campanhas</h3>
                <p className="text-[14px] text-ios-text-secondary mt-0.5">Uma mensagem para um grupo, enviada uma a uma por você</p>
              </div>
            </div>
            {campaignOpen ? <ChevronUp size={18} className="text-ios-text-secondary" /> : <ChevronDown size={18} className="text-ios-text-secondary" />}
          </button>

          <AnimatePresence>
            {campaignOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="pt-3 flex flex-col gap-4">
                  {campaignStep === 'compose' ? (
                    <>
                      {/* Segment selector */}
                      <div className="flex flex-col gap-2">
                        <span className="text-[13px] font-medium text-ios-text-secondary px-1">Destinatários</span>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'all', label: `${fem ? 'Todas as' : 'Todos os'} ${clientesTxt}` },
                            { id: 'today', label: 'Agendamentos de hoje' },
                            { id: 'tomorrow', label: 'Agendamentos de amanhã' },
                            { id: 'noshow', label: 'Cancelamentos' },
                          ].map(seg => (
                            <button
                              key={seg.id}
                              onClick={() => setCampaignSegment(seg.id as any)}
                              aria-pressed={campaignSegment === seg.id}
                              className={cn(
                                "flex items-center min-h-12 px-3 py-2 rounded-xl border text-left",
                                campaignSegment === seg.id
                                  ? "bg-ios-gold/12 border-ios-gold text-ios-text-primary"
                                  : "bg-white/6 border-transparent text-ios-text-secondary"
                              )}
                            >
                              <span className="text-[14px] font-medium leading-[1.43]">{seg.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Message */}
                      <div className="flex flex-col gap-2">
                        <p className="text-[13px] leading-[1.45] text-ios-text-secondary px-1">Mensagem. Aqui valem {'{{nome}}, {{empresa}} e {{saudacao}}'}.</p>
                        <textarea
                          aria-label="Mensagem da campanha"
                          className="w-full bg-white/6 border border-white/10 rounded-xl p-4 text-[16px] text-ios-text-primary min-h-[100px] field-sizing-content focus:outline-none focus:border-ios-gold/30 transition-colors leading-relaxed"
                          value={campaignMessage}
                          onChange={e => setCampaignMessage(e.target.value)}
                        />
                      </div>

                      <Button className="w-full min-h-12 py-1.5" onClick={handlePrepareCampaign}>
                        Ver quem recebe
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[13px] font-bold text-ios-text-primary">{campaignRecipients.length} contato{campaignRecipients.length !== 1 ? 's' : ''}</span>
                        <button onClick={() => setCampaignStep('compose')} className="min-h-11 px-2 text-[15px] text-ios-gold font-semibold">Voltar</button>
                      </div>
                      <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto hide-scrollbar">
                        {campaignRecipients.map((r, i) => (
                          <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-white/3 border border-white/5">
                            <div>
                              <p className="text-[16px] font-semibold text-ios-text-primary">{r.name}</p>
                              <p className="text-[14px] text-ios-text-secondary tabular-nums">{r.phone}</p>
                            </div>
                            <button
                              onClick={() => sendToContact(r.name, r.phone)}
                              className="min-h-11 px-4 rounded-xl bg-white/8 text-[15px] font-semibold text-ios-text-primary active:bg-white/15"
                            >
                              Enviar
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="text-[14px] leading-[1.43] text-ios-text-secondary">
                        Enviar abre o WhatsApp com a mensagem pronta. Quem manda é você.
                      </p>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>
      </div>

      <AnimatePresence>
        {isPreviewOpen && (
          <Modal
            isOpen={isPreviewOpen}
            onClose={() => setIsPreviewOpen(false)}
            title="Como a mensagem chega"
          >
             <div className="flex flex-col gap-5">
                <p className="p-4 rounded-2xl rounded-tl-md bg-white/8 text-[16px] text-ios-text-primary leading-[1.50] whitespace-pre-wrap">{previewContent}</p>
                <Button variant="secondary" onClick={() => setIsPreviewOpen(false)} className="w-full">Fechar</Button>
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
