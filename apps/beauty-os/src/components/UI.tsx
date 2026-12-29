import * as React from 'react';
import { useStore } from '../lib/store';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';
import { lerPreco } from '../lib/pix';

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  key?: React.Key;
}

// Cada cartão subia e aparecia aos poucos toda vez que a tela abria. Quem abre
// o app vinte vezes por dia esperava a animação vinte vezes.
export function GlassCard({ children, className, ...props }: GlassCardProps) {
  return (
    <div className={cn("card-immersive overflow-hidden", className)} {...props}>
      {children}
    </div>
  );
}

/** Topo de toda tela: o nome dela à esquerda, as ações à direita. */
export function Cabecalho({ titulo, apoio, children }: { titulo: React.ReactNode, apoio?: React.ReactNode, children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-5 pb-4 shrink-0">
      <div className="min-w-0 basis-[min-content] flex-1">
        <h1 className="text-[28px] leading-[1.14] font-bold text-ios-text-primary">{titulo}</h1>
        {apoio && <p className="text-[14px] text-ios-text-secondary mt-0.5">{apoio}</p>}
      </div>
      {children && <div className="flex items-center gap-1 shrink-0">{children}</div>}
    </header>
  );
}

/** Botão só de ícone, com 44px de toque. */
export function BotaoIcone({ rotulo, className, children, ...props }: { rotulo: string, className?: string, children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      className={cn("relative w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-ios-text-primary active:bg-white/10 transition-colors", className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusBadge({ label, variant = 'default', key }: { label: string, variant?: 'default' | 'vip' | 'gold' | 'cyan' | 'ios', key?: React.Key }) {
  const variants = {
    default: "bg-white/8 text-ios-text-secondary",
    vip: "bg-ios-gold/15 text-ios-gold",
    ios: "bg-white/8 text-ios-text-primary",
    gold: "bg-ios-gold/15 text-ios-gold",
    cyan: "bg-white/8 text-ios-text-secondary",
  };
  
  return (
    <span className={cn("px-2 py-0.5 rounded-md text-[12px] font-medium whitespace-nowrap", variants[variant])}>
      {label}
    </span>
  );
}

/** Primeira letra dos dois primeiros nomes. Por caractere inteiro: emoji cortado ao meio vira "\uFFFD". */
const iniciais = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).map(p => [...p][0] ?? '').join('').toUpperCase();

export function Avatar({ src, fallback, size = 'md' }: { src?: string, fallback: string, size?: 'sm' | 'md' | 'lg' }) {
  const sizes = {
    sm: "w-8 h-8 text-[12px]",
    md: "w-10 h-10 text-[14px]",
    lg: "w-14 h-14 text-[18px]",
  };
  
  return (
    <div className={cn("shrink-0 rounded-full bg-white/10 flex items-center justify-center text-ios-text-primary font-semibold", sizes[size])}>
      {src ? <img src={src} alt={fallback} className="w-full h-full object-cover rounded-full" referrerPolicy="no-referrer" /> : <span>{iniciais(fallback)}</span>}
    </div>
  );
}

export function Button({ children, className, variant = 'primary', loading, disabled, ...props }: { children: React.ReactNode, variant?: 'primary' | 'secondary' | 'ghost', loading?: boolean, className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const variants = {
    primary: "bg-ios-gold text-sobre-destaque font-semibold",
    secondary: "bg-white/8 text-ios-text-primary font-semibold border border-transparent",
    ghost: "text-ios-text-secondary hover:text-white transition-colors",
  };

  return (
    <motion.button
      whileTap={!disabled && !loading ? { scale: 0.96, opacity: 0.9 } : {}}
      disabled={disabled || loading}
      className={cn(
        "px-6 py-1.5 min-h-[52px] rounded-[14px] text-[16px] flex items-center justify-center gap-2 transition-all active:opacity-80 active:translate-y-0.5", 
        variants[variant], 
        (disabled || loading) && "opacity-50 cursor-not-allowed",
        className
      )}
      {...props as any}
    >
      {loading ? (
        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : children}
    </motion.button>
  );
}

export function Toast({ message, type = 'success', isVisible, onClose }: { message: string, type?: 'success' | 'error', isVisible: boolean, onClose: () => void }) {
  // Com o assistente de voz aberto, o aviso sobe para o topo: embaixo ele
  // cobria o cartão de resultado da folha do assistente.
  const vozAberta = useStore(state => state.isVoiceActive);
  React.useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(onClose, 3000);
      return () => clearTimeout(timer);
    }
  }, [isVisible, onClose]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: vozAberta ? -30 : 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: vozAberta ? -20 : 20, scale: 0.9 }}
          className={cn(
            "fixed left-1/2 -translate-x-1/2 z-[300] w-max max-w-[90vw]",
            vozAberta ? "top-[calc(env(safe-area-inset-top)+12px)]" : "bottom-[calc(env(safe-area-inset-bottom)+84px)]"
          )}
        >
          <div role={type === 'error' ? 'alert' : 'status'} className="px-4 py-3 rounded-[14px] bg-ios-surface border border-white/15 shadow-xl flex items-center gap-3">
            <div className={cn("w-2 h-2 shrink-0 rounded-full", type === 'success' ? "bg-entrou" : "bg-perigo")} />
            <span className="text-[15px] font-medium text-ios-text-primary">{message}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PWAInstallPrompt() {
  const [show, setShow] = React.useState(false);
  const [platform, setPlatform] = React.useState<'ios' | 'android' | 'other'>('other');

  React.useEffect(() => {
    // Detect platform
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(userAgent);
    const isAndroid = /android/.test(userAgent);
    
    // Check if standalone
    const isStandalone = (window.navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;

    let fechado = false;
    try { fechado = !!localStorage.getItem('leshanot_instalar_fechado'); } catch { /* navegação privada */ }

    if (!isStandalone && !fechado) {
      if (isIos) setPlatform('ios');
      else if (isAndroid) setPlatform('android');

      const timer = setTimeout(() => setShow(true), 5000);
      return () => clearTimeout(timer);
    }
  }, []);

  if (!show) return null;

  return (
    <div className="bg-ios-surface border-t border-ios-border"><div className="mx-auto max-w-xl pl-5 pr-2 py-2 flex items-center gap-2">
      <p className="flex-1 min-w-0 text-[14px] leading-[1.43] text-ios-text-secondary">
        <span className="font-semibold text-ios-text-primary">Deixe o app na tela inicial.</span>{' '}
        {platform === 'ios' ? 'Toque em Compartilhar e em "Adicionar à Tela de Início".' : 'No menu do navegador, toque em "Adicionar à tela inicial".'}
      </p>
      <BotaoIcone
        rotulo="Fechar aviso"
        className="text-ios-text-secondary"
        onClick={() => {
          setShow(false);
          try { localStorage.setItem('leshanot_instalar_fechado', '1'); } catch { /* navegação privada */ }
        }}
      >
        <X size={20} />
      </BotaoIcone>
    </div></div>
  );
}

// Janelas abertas, a de cima por último: Esc e Tab são só dela.
const janelas: object[] = [];
const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** `alterado`: quando a tela sabe se há algo por salvar (escolha por botão, formulário já gravado), vale no lugar do que foi digitado. */
export function Modal({ isOpen, onClose, title, children, footer, alterado }: { isOpen: boolean, onClose: () => void, title: string, children: React.ReactNode, footer?: React.ReactNode, alterado?: boolean }) {
  // O hook precisa vir antes do early return, senão a ordem dos hooks muda
  // entre renders e o React quebra.
  const fecharRef = React.useRef(onClose);
  fecharRef.current = onClose;
  // Depois de digitar algo, tocar fora ou Esc não fecha: perdia o formulário
  // inteiro num toque errado. O X e o Cancelar continuam fechando.
  const mexeu = React.useRef(false);
  const alteradoRef = React.useRef(alterado);
  alteradoRef.current = alterado;
  const protegido = () => alteradoRef.current ?? mexeu.current;
  const caixa = React.useRef<HTMLDivElement>(null);
  // Lido no render: depois dele, um campo com autoFocus já tomou o foco.
  const origem = React.useRef<Element | null>(null);
  if (!isOpen) origem.current = null;
  else origem.current ??= document.activeElement;
  React.useEffect(() => {
    mexeu.current = false;
    if (!isOpen) return;
    const eu = {};
    const voltarPara = origem.current;
    janelas.push(eu);
    if (!caixa.current?.contains(document.activeElement)) caixa.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (janelas[janelas.length - 1] !== eu) return;
      if (e.key === 'Escape' && !protegido()) fecharRef.current();
      if (e.key !== 'Tab' || !caixa.current) return;
      const itens = [...caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(i => i.offsetParent);
      const aqui = document.activeElement;
      const [primeiro] = itens;
      const ultimo = itens[itens.length - 1];
      const fora = !caixa.current.contains(aqui);
      if (e.shiftKey ? fora || aqui === primeiro || aqui === caixa.current : fora || aqui === ultimo) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primeiro)?.focus();
      }
    };
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('keydown', tecla);
      janelas.splice(janelas.indexOf(eu), 1);
      // Só devolve o foco se ninguém o pegou (outra janela pode ter aberto no lugar).
      const aqui = document.activeElement;
      if ((aqui === document.body || caixa.current?.contains(aqui)) && voltarPara instanceof HTMLElement) voltarPara.focus({ preventScroll: true });
    };
  }, [isOpen]);
  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={() => { if (!protegido()) onClose(); }}
    >
      <motion.div
        ref={caixa}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 48 }}
        animate={{ y: 0 }}
        exit={{ y: 48 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="outline-none bg-ios-surface w-full max-w-[460px] rounded-t-[24px] sm:rounded-[24px] overflow-hidden flex flex-col max-h-[95dvh] relative"
        onClick={e => e.stopPropagation()}
        onChangeCapture={() => { mexeu.current = true; }}
      >
        <div className="pl-5 pr-2 py-2 min-h-16 flex items-center justify-between gap-3 z-10 shrink-0">
          <h2 className="text-[20px] font-bold text-ios-text-primary leading-[1.20] min-w-0">{title}</h2>
          <BotaoIcone rotulo="Fechar" onClick={onClose} className="text-ios-text-secondary">
            <X size={22} />
          </BotaoIcone>
        </div>

        <div className={cn("px-5 pt-1 pb-6 overflow-y-auto hide-scrollbar flex-1 min-h-0", !footer && "pb-[calc(env(safe-area-inset-bottom)+32px)]")}>
          {children}
        </div>

        {footer && (
          // No fluxo, não flutuando: o rodapé com duas linhas de botões cobria o fim do conteúdo.
          <div className="px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] border-t border-white/8 z-20 shrink-0 max-h-[45vh] overflow-y-auto hide-scrollbar">
            <div className="max-w-[400px] mx-auto">
              {footer}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

// O microfone dentro de cada campo saiu: quem preenche um formulário digita.
// Para falar, o assistente de voz da barra inferior entende o comando inteiro
// e decide sozinho se é agendamento, receita ou despesa.
export function Input({ className, ...props }: { className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full bg-white/6 border border-white/10 rounded-xl px-4 py-3 text-[16px] text-ios-text-primary focus:outline-none focus:border-ios-gold/50 transition-colors",
        className
      )}
      {...props}
    />
  );
}

const escreverValor = (v: number) => (v ? (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',')) : '');

/**
 * Campo de dinheiro. Texto, e não type="number": o navegador lia "1.500,00"
 * como 1,5 e a receita entrava errada com aviso de sucesso. Devolve o número,
 * 0 com o campo vazio e NaN enquanto o que foi digitado não é um valor.
 */
export function CampoValor({ valor, aoMudar, className, ...props }: {
  valor: number;
  aoMudar: (valor: number) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const [texto, setTexto] = React.useState(() => escreverValor(valor));
  const ultimo = React.useRef(valor);
  // O valor também muda por fora (voz, edição, formulário limpo).
  React.useEffect(() => {
    if (Object.is(valor, ultimo.current)) return;
    ultimo.current = valor;
    setTexto(escreverValor(valor));
  }, [valor]);
  const invalido = Number.isNaN(valor);
  return (
    <>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        placeholder="0,00"
        aria-invalid={invalido}
        className={className}
        value={texto}
        onChange={e => {
          const t = e.target.value;
          ultimo.current = t.trim() ? lerPreco(t) ?? NaN : 0;
          setTexto(t);
          aoMudar(ultimo.current);
        }}
      />
      {invalido && <p role="alert" className="text-[13px] text-perigo px-1">Escreva como 80,50 ou 1.500,00.</p>}
    </>
  );
}

export function Textarea({ className, ...props }: { className?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full bg-white/6 border border-white/10 rounded-xl px-4 py-3 text-[16px] text-ios-text-primary focus:outline-none focus:border-ios-gold/50 transition-colors min-h-[100px]",
        className
      )}
      {...props}
    />
  );
}
