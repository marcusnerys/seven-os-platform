import { motion } from 'motion/react';
import { Home, Calendar, CircleDollarSign, Users, Menu, Mic } from 'lucide-react';
import { cn } from '../lib/utils';
import { useStore } from '../lib/store';
import { getVertical } from '../lib/vertical';
import { podeAbrirAba } from '../lib/permissoes';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export default function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  const setIsVoiceActive = useStore(state => state.setIsVoiceActive);
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);
  const papel = useStore(state => state.papel);
  const areas = useStore(state => state.areas);
  const tabs = [
    { id: 'dashboard', label: 'Início', icon: Home },
    ...(vertical.hasScheduling
      ? [
          { id: 'agenda', label: 'Agenda', icon: Calendar },
          // A tela de clientes existia mas não tinha aba: só dava para chegar
          // nela pelo card do Dashboard, e de qualquer outra aba não havia
          // caminho de volta. Numa vertical sem agendamento (finanças
          // pessoais) ela continua escondida, porque lá não há clientes.
          { id: 'clients', label: vertical.clientNounPlural, icon: Users },
        ]
      : []),
    { id: 'voice', label: 'Voz', icon: Mic, isAction: true },
    { id: 'financial', label: 'Financeiro', icon: CircleDollarSign },
    { id: 'more', label: 'Mais', icon: Menu },
  ].filter(tab => podeAbrirAba({ papel, areas }, tab.id));

  return (
    <nav aria-label="Principal" className="w-full @container bg-ios-surface border-t border-ios-border pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-xl min-h-16 px-1 flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          if (tab.isAction) {
            return (
              // Com poucas abas, colunas iguais: senão o microfone fica solto entre dois rótulos.
              <div key={tab.id} className={cn('flex justify-center', tabs.length < 6 && 'flex-1')}>
              <button
                type="button"
                onClick={() => setIsVoiceActive(true)}
                aria-label="Falar com o assistente"
                className="w-12 h-12 shrink-0 mx-0.5 rounded-full flex items-center justify-center bg-ios-gold text-sobre-destaque active:scale-95 transition-transform"
              >
                <Icon size={24} />
              </button>
              </div>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 min-h-14 grow min-w-[min(44px,13%)] transition-colors",
                tabs.length < 6 ? "basis-0" : "basis-auto",
                isActive ? "text-ios-text-primary" : "text-ios-text-secondary"
              )}
            >
              <Icon size={23} strokeWidth={isActive ? 2.4 : 1.8} />
              <span className={cn("text-[12px] leading-[1.33] tracking-[-0.01em] max-w-full truncate @max-[250px]:sr-only", isActive ? "font-semibold" : "font-medium")}>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
