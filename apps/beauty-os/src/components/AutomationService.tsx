import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { dataLocal, ehAniversarioHoje } from '../lib/utils';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';
import { Button } from './UI';
import { MessageCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function AutomationService() {
  const { clients, automationTemplates, automationLogs, addAutomationLog, user } = useStore();
  const settings = useStore(state => state.settings);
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
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          aria-label="Aniversários de hoje"
          className="absolute bottom-24 inset-x-4 z-[60] mx-auto max-w-[420px] rounded-2xl bg-ios-surface border border-white/12 shadow-xl p-4"
        >
          <p className="text-[17px] leading-[1.35] text-ios-text-primary">
            <b className="font-semibold">{pendingBirthdays[0]?.name}</b> faz aniversário hoje.
            {pendingBirthdays.length > 1 && ` Depois, mais ${pendingBirthdays.length - 1}.`}
          </p>
          <div className="flex flex-wrap gap-3 mt-3">
            <Button onClick={handleSendAll} className="flex-1 whitespace-nowrap"><MessageCircle size={18} /> Mandar parabéns</Button>
            <Button variant="secondary" onClick={handleDismiss}>Hoje não</Button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
