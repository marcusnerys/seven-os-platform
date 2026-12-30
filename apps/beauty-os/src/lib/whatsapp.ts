import { digitosTelefoneBR, ehInternacional } from './utils';

export function resolveMessage(
  template: string, 
  data: { 
    nome?: string; 
    servico?: string; 
    data?: string; 
    hora?: string; 
    empresa?: string;
    saudacao?: string;
  }
): string {
  let message = template;
  
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  
  const finalSaudacao = data.saudacao || greeting;

  message = message.replace(/\{\{nome\}\}/g, data.nome || '');
  message = message.replace(/\{\{servico\}\}/g, data.servico || '');
  message = message.replace(/\{\{data\}\}/g, data.data || '');
  message = message.replace(/\{\{hora\}\}/g, data.hora || '');
  message = message.replace(/\{\{empresa\}\}/g, data.empresa || 'Meu Negócio');
  message = message.replace(/\{\{saudacao\}\}/g, finalSaudacao);
  return message;
}

/**
 * Endereço da conversa no WhatsApp, ou null quando o número não dá para discar.
 *
 * Sem a checagem, um cadastro sem telefone gerava "wa.me/?text=..." — que
 * abre o WhatsApp no seletor de contatos, sem destinatário e sem explicação.
 * Chegava por aí o aviso de aniversário de quem nunca informou o número.
 */
export function linkWhatsApp(phone: string, message: string): string | null {
  // Com código de outro país, os dígitos vão como estão. Contando só o
  // tamanho, "+51 987 654 321" (Peru) ganhava um 55 na frente e a cobrança
  // abria a conversa de um desconhecido em Porto Alegre.
  const deFora = ehInternacional(phone);
  const cleanPhone = deFora ? String(phone).replace(/\D/g, '').replace(/^0+/, '') : digitosTelefoneBR(phone);
  // Menos de 10 dígitos não é telefone brasileiro discável.
  if (cleanPhone.length < (deFora ? 8 : 10)) return null;

  // Número brasileiro sem código do país tem 10 dígitos (fixo e celular antigo)
  // ou 11 (celular com o 9). Antes só o de 11 recebia o 55, então um número de
  // 10 dígitos gerava um link do WhatsApp inválido.
  const semCodigoDoPais = !deFora && cleanPhone.length <= 11;
  const finalPhone = semCodigoDoPais ? `55${cleanPhone}` : cleanPhone;
  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
}

/** Abre a conversa. Devolve false quando o número não dá para discar, para quem chamou poder avisar. */
export function openWhatsApp(phone: string, message: string): boolean {
  const url = linkWhatsApp(phone, message);
  if (!url) return false;
  window.open(url, '_blank');
  return true;
}
