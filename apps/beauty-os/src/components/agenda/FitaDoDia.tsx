import type { Appointment } from '../../lib/store';
import { cn, emMinutos } from '../../lib/utils';
import { emHora, janelaDoDia } from '../../lib/dia';

/**
 * O dia inteiro numa fita, da abertura ao fechamento: o que está preenchido
 * tem gente marcada, o vazio é hora livre para vender. Só o próximo
 * atendimento leva a cor do negócio.
 */
export function FitaDoDia({ horarios, agora, proximoId, aoTocar }: {
  horarios: Appointment[];
  agora: number;
  proximoId?: string;
  aoTocar: () => void;
}) {
  const { inicio, fim } = janelaDoDia(horarios);
  const total = fim - inicio;
  const pos = (min: number) => `${(Math.min(Math.max(min - inicio, 0), total) / total) * 100}%`;
  const marcas = [];
  for (let m = inicio; m < fim; m += 180) marcas.push(m);

  return (
    <button
      type="button"
      onClick={aoTocar}
      aria-label={`Abrir a agenda de hoje, das ${emHora(inicio)} às ${emHora(fim)}`}
      className="w-full text-left"
    >
      <div className="relative h-12 rounded-xl bg-white/6 overflow-hidden">
        {marcas.slice(1).map(m => (
          <span key={m} className="absolute inset-y-0 w-px bg-white/8" style={{ left: pos(m) }} />
        ))}
        {horarios.map(h => {
          const ini = emMinutos(h.time);
          const fimH = ini + (h.duration || 60);
          const passou = h.status === 'Concluído' || fimH <= agora;
          return (
            <span
              key={h.id}
              className={cn(
                'absolute inset-y-1.5 rounded-[5px] min-w-1',
                h.id === proximoId ? 'bg-ios-gold'
                  : passou ? 'bg-white/18'
                  : h.status === 'Pendente' ? 'border-[1.5px] border-dashed border-white/50'
                  : 'bg-white/70'
              )}
              style={{ left: pos(ini), width: `calc(${((Math.min(fimH, fim) - ini) / total) * 100}% - 2px)` }}
            />
          );
        })}
        {agora > inicio && agora < fim && (
          <span className="absolute inset-y-0 w-0.5 -ml-px bg-ios-gold" style={{ left: pos(agora) }} />
        )}
      </div>
      <div className="relative h-5 mt-1.5" aria-hidden="true">
        {marcas.map(m => (
          <span
            key={m}
            className={cn('absolute text-[12px] tabular-nums text-ios-text-secondary', m > inicio && '-translate-x-1/2')}
            style={{ left: pos(m) }}
          >
            {m / 60}h
          </span>
        ))}
      </div>
    </button>
  );
}
