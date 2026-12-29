import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { dataLocal, ehAniversarioHoje } from '../lib/utils';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';
import { Modal, Button } from './UI';
import { Gift, MessageCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function AutomationService() {
  const { clients, automationTemplates, automationLogs, addAutomationLog, user } = useStore();
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);
  const [pendingBirthdays, setPendingBirthdays] = useState<any[]>([]);
  const [showPrompt, setShowPrompt] = useState(false);
  // Quem já recebeu os parabéns nesta sessão. Voltar do WhatsApp recarrega os
  // dados e reexecutava a verificação: a fila voltava para a primeira pessoa,
  // que recebia de novo, e as seguintes nunca eram chamadas.
  const enviados = useRef(new Set<string>());

  useEffect(() => {
    // Com o aviso aberto, a fila é dele: recalcular aqui a reiniciava.
    if (!user || showPrompt || clients.length === 0 || automationTemplates.length === 0) return;

    const checkBirthdays = () => {
      const now = new Date();
      const currentMonthDay = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const todayStr = dataLocal(now);
      const logKey = `birthday_${todayStr}`;

      // Check if already processed today
      if (automationLogs.includes(logKey)) return;

      // Check if it's after 09:00 AM
      if (now.getHours() < 9) return;

      const template = automationTemplates.find(t => t.type === 'birthday' && t.isActive);
      if (!template) return;

      // Sem telefone não há para onde mandar: aparecer na lista só gera um
      // link do WhatsApp sem destinatário.
      const birthdays = clients.filter(c => {
        if (String(c.phone ?? '').replace(/\D/g, '').length < 10) return false;
        return ehAniversarioHoje(c.birthDate, todayStr) && !enviados.current.has(c.id);
      });

      if (birthdays.length > 0) {
        setPendingBirthdays(birthdays);
        setShowPrompt(true);
      }
    };

    // Run initial check
    checkBirthdays();

    // Check periodically (every 15 minutes)
    const interval = setInterval(checkBirthdays, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, [user, clients, automationTemplates, automationLogs, showPrompt]);

  const handleSendAll = async () => {
    const template = automationTemplates.find(t => t.type === 'birthday' && t.isActive);
    if (!template) return;

    // We can't really "bulk send" in browser tabs easily without being blocked
    // So we'll open them one by one or just the first one and suggest the rest
    // For this simulation/UX, we'll open the first one and mark today as done
    
    pendingBirthdays.slice(0, 1).forEach((client) => {
      const message = resolveMessage(template.message, {
        nome: client.name,
        empresa: settings.studioName || 'Meu Negócio'
      });
      openWhatsApp(client.phone, message);
      enviados.current.add(client.id);
    });

    if (pendingBirthdays.length > 1) {
      setPendingBirthdays(prev => prev.slice(1));
      return; // Keep prompt open for next one
    }

    await encerrarDoDia();
  };

  // Fecha primeiro e grava depois. Sem conexão, a gravação falhava antes do
  // setShowPrompt(false) e o aviso não fechava por nada, sem explicar.
  const encerrarDoDia = async () => {
    setShowPrompt(false);
    try {
      await addAutomationLog(`birthday_${dataLocal()}`);
    } catch {
      useStore.getState().setToast({ message: 'Sem conexão: o aviso de aniversário pode voltar mais tarde.', type: 'error' });
    }
  };

  const handleDismiss = encerrarDoDia;

  return (
    <AnimatePresence>
      {showPrompt && (
        <motion.div 
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="absolute bottom-32 left-6 right-6 z-[60] pointer-events-none"
        >
          <div className="max-w-[400px] mx-auto pointer-events-auto">
            <div className="bg-ios-surface/95 backdrop-blur-2xl border border-ios-gold/20 rounded-[28px] p-5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] flex flex-col gap-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-ios-gold/10 flex items-center justify-center text-ios-gold">
                    <Gift size={24} />
                  </div>
                  <div className="flex flex-col">
                    <h3 className="text-[16px] font-bold text-white tracking-tight">Aniversários de Hoje 🎂</h3>
                    <p className="text-[12px] text-ios-text-secondary">
                      {pendingBirthdays.length} {pendingBirthdays.length === 1
                        ? `${vertical.clientNoun.toLowerCase()} faz`
                        : `${vertical.clientNounPlural.toLowerCase()} fazem`} aniversário.
                    </p>
                  </div>
                </div>
                <button onClick={handleDismiss} className="p-1 text-white/20 hover:text-white/50">
                   <X size={20} />
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {pendingBirthdays.slice(0, 2).map(c => (
                  <div key={c.id} className="flex items-center justify-between px-2 py-1">
                    <span className="text-[13px] text-white/80 font-medium">{c.name}</span>
                    <span className="text-[11px] text-ios-text-secondary">{c.phone}</span>
                  </div>
                ))}
                {pendingBirthdays.length > 2 && (
                  <p className="text-[11px] text-ios-gold font-medium px-2 italic">+ {pendingBirthdays.length - 2} {vertical.clientGender === 'f' ? 'outras' : 'outros'} {vertical.clientNounPlural.toLowerCase()}</p>
                )}
              </div>

              <div className="flex gap-3 mt-1">
                <Button onClick={handleSendAll} className="flex-1 min-h-12 py-1.5 shadow-lg shadow-ios-gold/20 font-bold">
                  <MessageCircle size={18} className="mr-2" />
                  {pendingBirthdays.length > 1 ? 'Próximo Parabéns' : 'Enviar Parabéns'}
                </Button>
                <Button variant="secondary" onClick={handleDismiss} className="min-h-12 py-1.5 border-none">
                  Ignorar
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
