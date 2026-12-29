import type { Appointment } from '../../lib/store';
import { cn } from '../../lib/utils';
import { diaPorExtenso } from '../../lib/dia';

const LETRAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** Horas marcadas que enchem o traço embaixo do dia. */
const DIA_CHEIO = 8 * 60;

/**
 * Dias em sete colunas: a semana aberta, ou o mês inteiro. O traço embaixo do
 * número cresce com as horas marcadas, e não só avisa que existe alguma coisa.
 */
export function Dias({ dias, horarios, escolhido, hoje, aoEscolher }: {
  /** Datas AAAA-MM-DD; `null` é a casa vazia antes do dia 1. */
  dias: (string | null)[];
  horarios: Appointment[];
  escolhido: string;
  hoje: string;
  aoEscolher: (dia: string) => void;
}) {
  const minutos = new Map<string, number>();
  const quantos = new Map<string, number>();
  for (const h of horarios) {
    if (h.status === 'Cancelado') continue;
    minutos.set(h.date, (minutos.get(h.date) ?? 0) + (h.duration || 60));
    quantos.set(h.date, (quantos.get(h.date) ?? 0) + 1);
  }

  return (
    <div className="grid grid-cols-7 gap-x-1 gap-y-0.5">
      {LETRAS.map(l => (
        <span key={l} className="text-center text-[12px] text-ios-text-secondary pb-1" aria-hidden="true">{l}</span>
      ))}
      {dias.map((dia, i) => {
        if (!dia) return <span key={`v${i}`} />;
        const sel = dia === escolhido;
        const carga = Math.min(1, (minutos.get(dia) ?? 0) / DIA_CHEIO);
        const n = quantos.get(dia) ?? 0;
        return (
          <button
            key={dia}
            type="button"
            onClick={() => aoEscolher(dia)}
            aria-pressed={sel}
            aria-current={dia === hoje ? 'date' : undefined}
            aria-label={`${diaPorExtenso(dia)}, ${n === 0 ? 'livre' : n === 1 ? '1 horário' : `${n} horários`}`}
            className={cn(
              'min-h-11 min-w-0 rounded-xl flex flex-col items-center justify-center gap-1 text-[17px] font-semibold tabular-nums',
              sel ? 'bg-ios-gold text-sobre-destaque' : dia === hoje ? 'text-ios-gold' : 'text-ios-text-primary active:bg-white/8'
            )}
          >
            <span className="leading-[1.25]">{Number(dia.slice(8))}</span>
            <span className={cn('h-[3px] w-5 rounded-full overflow-hidden', carga > 0 && (sel ? 'bg-[#0B0B0D]/25' : 'bg-white/12'))}>
              {carga > 0 && <span className={cn('block h-full rounded-full', sel ? 'bg-[#0B0B0D]' : 'bg-white/70')} style={{ width: `${Math.max(20, carga * 100)}%` }} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
