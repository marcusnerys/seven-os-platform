import { useState } from 'react';
import { useStore } from '../lib/store';
import { chaveAniversario, ehAniversarioHoje } from '../lib/utils';
import { resolveMessage, openWhatsApp } from '../lib/whatsapp';
import { useAgora } from '../hooks/useAgora';
import { Button } from './UI';
import { MessageCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const HORA_DO_AVISO = 9 * 60;

/** Aviso de aniversário do dia, uma pessoa por vez: o navegador bloqueia várias conversas juntas. */
export function AutomationService() {
  const { clients, automationTemplates, automationLogs, addAutomationLog } = useStore();
  const settings = useStore(state => state.settings);
  // No Início a lista de aniversários já está na tela: o aviso a cobria.
  const noInicio = useStore(state => state.activeTab === 'dashboard');
  const { hoje, minutos } = useAgora();
  // Tratados nesta sessão, mesmo que a gravação do registro falhe.
  const [tratados, setTratados] = useState<string[]>([]);

  const modelo = automationTemplates.find(t => t.type === 'birthday' && t.isActive);
  // Sem telefone não há para onde mandar.
  const fila = automationLogs && modelo && minutos >= HORA_DO_AVISO
    ? clients.filter(c => {
        const chave = chaveAniversario(c.id, hoje);
        return ehAniversarioHoje(c.birthDate, hoje) && String(c.phone ?? '').replace(/\D/g, '').length >= 10
          && !tratados.includes(chave) && !automationLogs.includes(chave);
      })
    : [];

  const registrar = async (ids: string[]) => {
    const chaves = ids.map(id => chaveAniversario(id, hoje));
    setTratados(antes => [...antes, ...chaves]);
    try {
      await Promise.all(chaves.map(addAutomationLog));
    } catch {
      useStore.getState().setToast({ message: 'Sem conexão: o aviso de aniversário pode voltar mais tarde.', type: 'error' });
    }
  };

  const parabenizar = () => {
    const [cliente] = fila;
    if (!cliente || !modelo) return;
    openWhatsApp(cliente.phone, resolveMessage(modelo.message, { nome: cliente.name, empresa: settings.studioName || 'Meu Negócio' }));
    void registrar([cliente.id]);
  };

  return (
    <AnimatePresence>
      {!noInicio && fila.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          aria-label="Aniversários de hoje"
          className="absolute bottom-full mb-3 inset-x-4 mx-auto max-w-[420px] rounded-2xl bg-ios-surface border border-white/12 shadow-xl p-4"
        >
          <p className="text-[17px] leading-[1.35] text-ios-text-primary">
            <b className="font-semibold">{fila[0].name}</b> faz aniversário hoje.
            {fila.length > 1 && ` Depois, mais ${fila.length - 1}.`}
          </p>
          <div className="flex flex-wrap gap-3 mt-3">
            <Button onClick={parabenizar} className="flex-1 px-4 whitespace-nowrap"><MessageCircle size={18} /> Mandar parabéns</Button>
            <Button variant="secondary" className="px-4" onClick={() => void registrar(fila.map(c => c.id))}>Hoje não</Button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
