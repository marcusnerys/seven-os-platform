import { MessageCircle } from 'lucide-react';
import { Button, Modal } from './UI';
import { useStore } from '../lib/store';
import { mostrarTelefone } from '../lib/utils';
import { openWhatsApp } from '../lib/whatsapp';

export interface Mensagem { phone: string; message: string; title?: string }

/** Confere a mensagem antes de abrir o WhatsApp. Nada é enviado sem o toque da pessoa. */
export function MensagemPronta({ mensagem, aoFechar }: { mensagem: Mensagem; aoFechar: () => void }) {
  const setToast = useStore(state => state.setToast);
  return (
    <Modal
      isOpen
      onClose={aoFechar}
      title={mensagem.title || 'Mensagem'}
      footer={
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => navigator.clipboard.writeText(mensagem.message)
              .then(() => setToast({ message: 'Mensagem copiada', type: 'success' }))
              .catch(() => setToast({ message: 'Não foi possível copiar', type: 'error' }))}
          >
            Copiar
          </Button>
          <Button
            className="flex-[2] whitespace-nowrap bg-[#25D366] text-[#052E16]"
            onClick={() => {
              if (!openWhatsApp(mensagem.phone, mensagem.message)) {
                setToast({ message: 'Telefone inválido no cadastro. Corrija o número para enviar.', type: 'error' });
              }
              aoFechar();
            }}
          >
            <MessageCircle size={20} /> Abrir no WhatsApp
          </Button>
        </div>
      }
    >
      <p className="text-[15px] text-ios-text-secondary">Para {mostrarTelefone(mensagem.phone)}</p>
      <p className="mt-3 rounded-2xl rounded-tl-md bg-white/8 px-4 py-3 text-[16px] leading-[1.5] text-ios-text-primary whitespace-pre-wrap">{mensagem.message}</p>
    </Modal>
  );
}
