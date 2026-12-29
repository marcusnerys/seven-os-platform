import { Check, MessageCircle } from 'lucide-react';
import type { Appointment } from '../../lib/store';
import { cn, emMinutos, reais } from '../../lib/utils';
import { PASSO, emHora, encaixar, janelaDoDia } from '../../lib/dia';

const ALTURA_DA_LINHA = 22;

/**
 * O dia em escala: uma hora vazia tem o mesmo tamanho de uma hora ocupada, e
 * tocar no vazio marca naquele horário. As linhas crescem com o conteúdo, para
 * o texto não ser cortado com a letra do celular aumentada.
 */
export function GradeDoDia({ horarios, ehHoje, passado, agora, nomeDe, aoAbrir, aoMarcar, aoAvisar }: {
  horarios: Appointment[];
  ehHoje: boolean;
  /** Dia que já passou: não dá para marcar nele. */
  passado: boolean;
  agora: number;
  nomeDe: (a: Appointment) => string;
  aoAbrir: (a: Appointment) => void;
  aoMarcar: (hora: string) => void;
  aoAvisar: (a: Appointment) => void;
}) {
  const { inicio, fim } = janelaDoDia(horarios);
  const linhas = (fim - inicio) / PASSO;
  const caixas = encaixar(horarios, inicio);
  const colunas = Math.max(1, ...caixas.map(c => c.colunas));
  const meias = Array.from({ length: linhas / 2 }, (_, i) => inicio + i * 30);

  return (
    <div
      className="relative grid gap-x-1"
      style={{
        gridTemplateColumns: `minmax(44px,auto) repeat(${colunas}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${linhas}, minmax(${ALTURA_DA_LINHA}px, auto))`,
      }}
    >
      {meias.map((min, i) => {
        const cheia = min % 60 === 0;
        const jaFoi = passado || (ehHoje && min <= agora);
        return (
          <div key={min} className="contents">
            {/* A etiqueta da hora atual cobriria o número logo ao lado. */}
            {cheia && !(ehHoje && Math.abs(min - agora) < 12) && (
              <span
                className="text-[12px] tabular-nums text-ios-text-secondary -mt-2 pr-2 text-right"
                style={{ gridRow: `${i * 2 + 1} / span 2`, gridColumn: 1 }}
                aria-hidden="true"
              >
                {emHora(min)}
              </span>
            )}
            {/* Fora do Tab: com teclado, o botão "+" faz o mesmo sem 22 paradas. */}
            <button
              type="button"
              tabIndex={-1}
              disabled={jaFoi}
              onClick={() => aoMarcar(emHora(min))}
              aria-label={`Marcar às ${emHora(min)}`}
              className={cn('border-t text-left', cheia ? 'border-white/10' : 'border-white/4', !jaFoi && 'active:bg-white/8')}
              style={{ gridRow: `${i * 2 + 1} / span 2`, gridColumn: '2 / -1' }}
            />
          </div>
        );
      })}

      {caixas.map(({ item: a, linha, linhas: altura, coluna, colunas: doGrupo }) => {
        const sozinho = doGrupo === 1;
        const curto = altura <= 2;
        const feito = a.status === 'Concluído';
        const pendente = a.status === 'Pendente';
        const ini = emMinutos(a.time);
        return (
          <div
            key={a.id}
            className={cn(
              'relative z-10 m-px flex min-w-0 rounded-[10px] overflow-hidden',
              feito ? 'bg-[color-mix(in_oklab,var(--color-white)_7%,var(--color-ios-bg))]'
                : pendente ? 'bg-ios-bg outline-[1.5px] -outline-offset-[1.5px] outline-dashed outline-ios-gold/70'
                : 'bg-[color-mix(in_oklab,var(--color-ios-gold)_24%,var(--color-ios-bg))]'
            )}
            style={{
              gridRow: `${linha + 1} / span ${altura}`,
              gridColumn: sozinho || coluna === doGrupo - 1 ? `${coluna + 2} / -1` : coluna + 2,
            }}
          >
            <button type="button" onClick={() => aoAbrir(a)} className={cn('flex-1 min-w-0 px-3 text-left active:bg-white/8', curto ? 'py-1 flex items-center gap-2' : 'py-2 flex flex-col')}>
              <span className={cn('min-w-0 truncate text-[15px] font-semibold leading-[1.33]', feito ? 'text-ios-text-secondary' : 'text-ios-text-primary')}>
                {feito && <Check size={14} className="inline -mt-0.5 mr-1" aria-label="Concluído" />}
                {nomeDe(a)}
              </span>
              <span className={cn('min-w-0 truncate text-[13px] leading-[1.38]', feito ? 'text-ios-text-secondary' : 'text-ios-text-primary/75', curto && 'flex-1')}>
                {a.service}
                {!curto && sozinho && a.price > 0 && ` · ${reais(a.price)}`}
              </span>
              {!curto && (
                <span className={cn('min-w-0 truncate text-[13px] leading-[1.38] tabular-nums', feito ? 'text-ios-text-secondary' : 'text-ios-text-primary/75')}>
                  {a.time.slice(0, 5)} às {emHora(ini + (a.duration || 60))}
                  {pendente && <span className="text-ios-gold font-medium"> · a confirmar</span>}
                </span>
              )}
              {curto && pendente && <span className="shrink-0 text-[13px] font-medium text-ios-gold">a confirmar</span>}
            </button>
            {sozinho && !feito && (
              <button
                type="button"
                onClick={() => aoAvisar(a)}
                aria-label={`Mandar mensagem para ${nomeDe(a)}`}
                className="w-11 shrink-0 flex items-center justify-center text-ios-text-primary/70 active:bg-white/8"
              >
                <MessageCircle size={18} />
              </button>
            )}
          </div>
        );
      })}

      {ehHoje && agora >= inicio && agora < fim && (
        <div
          data-agora
          className="relative z-20 h-0 pointer-events-none"
          style={{ gridRow: Math.floor((agora - inicio) / PASSO) + 1, gridColumn: '1 / -1' }}
        >
          <div className="absolute inset-x-0 flex items-center -translate-y-1/2" style={{ top: ((agora - inicio) % PASSO) / PASSO * ALTURA_DA_LINHA }}>
            <span className="text-[12px] font-semibold tabular-nums rounded-md bg-ios-gold text-sobre-destaque px-1 leading-[1.50]">{emHora(agora)}</span>
            <span className="flex-1 h-[1.5px] bg-ios-gold" />
          </div>
        </div>
      )}
    </div>
  );
}
