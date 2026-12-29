import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BotaoIcone } from '../UI';
import { dataLocal } from '../../lib/utils';
import { moverPeriodo, periodo, type TipoPeriodo } from '../../lib/financeiro';

const TIPOS: { id: TipoPeriodo; rotulo: string }[] = [
  { id: 'dia', rotulo: 'Dia' },
  { id: 'semana', rotulo: 'Semana' },
  { id: 'mes', rotulo: 'Mês' },
  { id: 'ano', rotulo: 'Ano' },
];

/**
 * Dia, semana, mês ou ano, com setas para andar entre eles. Antes o
 * Financeiro somava tudo desde o primeiro lançamento num "Total Acumulado":
 * com um extrato importado, receitas de meses diferentes viravam um número
 * só e não dava para saber como foi o mês.
 */
export function SeletorPeriodo({ tipo, referencia, aoMudar }: {
  tipo: TipoPeriodo;
  referencia: string;
  aoMudar: (tipo: TipoPeriodo, referencia: string) => void;
}) {
  const atual = periodo(tipo, referencia);
  const hoje = dataLocal();
  const ehAtual = hoje >= atual.inicio && hoje <= atual.fim;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <div className="flex items-center -ml-3">
        <BotaoIcone rotulo="Período anterior" onClick={() => aoMudar(tipo, moverPeriodo(tipo, referencia, -1))} className="text-ios-text-secondary">
          <ChevronLeft size={22} />
        </BotaoIcone>
        <span className="text-[17px] font-semibold text-ios-text-primary first-letter:uppercase">{atual.rotulo}</span>
        <BotaoIcone rotulo="Próximo período" onClick={() => aoMudar(tipo, moverPeriodo(tipo, referencia, 1))} className="text-ios-text-secondary">
          <ChevronRight size={22} />
        </BotaoIcone>
      </div>
      <div className="flex items-center">
        {!ehAtual && (
          <button type="button" onClick={() => aoMudar(tipo, hoje)} className="min-h-11 px-2 text-[15px] font-semibold text-ios-gold">Atual</button>
        )}
        <label className="relative flex items-center">
          <span className="sr-only">Ver por</span>
          <select
            value={tipo}
            onChange={e => aoMudar(e.target.value as TipoPeriodo, referencia)}
            className="appearance-none min-h-11 pl-3 pr-8 rounded-xl bg-white/8 text-[15px] font-medium text-ios-text-primary"
          >
            {TIPOS.map(t => <option key={t.id} value={t.id} className="bg-ios-surface text-ios-text-primary">{t.rotulo}</option>)}
          </select>
          <ChevronDown size={16} className="absolute right-2.5 pointer-events-none text-ios-text-secondary" />
        </label>
      </div>
    </div>
  );
}
