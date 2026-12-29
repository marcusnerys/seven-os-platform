import { useState, type PointerEvent } from 'react';
import { cn, reais } from '../../lib/utils';
import type { Periodo } from '../../lib/financeiro';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dito = (ponto: string) => ponto.length === 7
  ? MESES[Number(ponto.slice(5)) - 1]
  : `${ponto.slice(8)}/${ponto.slice(5, 7)}`;

/**
 * Uma coluna por dia (por mês, no ano). A linha curva de antes ligava um dia
 * de R$ 300 a um dia fechado e desenhava valores que nunca existiram.
 */
export function EntradasPorDia({ periodo, valores }: { periodo: Periodo; valores: number[] }) {
  const maior = Math.max(...valores);
  const [tocado, setTocado] = useState<number | null>(null);
  if (maior <= 0) return null;

  const noAno = periodo.tipo === 'ano';
  const melhor = valores.indexOf(maior);
  const i = tocado !== null && tocado < valores.length ? tocado : melhor;
  const apontar = (e: PointerEvent<HTMLDivElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    setTocado(Math.min(valores.length - 1, Math.max(0, Math.floor(((e.clientX - left) / width) * valores.length))));
  };

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px] text-ios-text-secondary">
        <span>Entradas por {noAno ? 'mês' : 'dia'}</span>
        <span className="tabular-nums">
          {tocado === null && (noAno ? 'melhor mês, ' : 'melhor dia, ')}{dito(periodo.pontos[i])}{' '}
          <span className="font-semibold text-ios-text-primary">{reais(valores[i])}</span>
        </span>
      </figcaption>
      <div
        className="mt-3 h-24 flex items-end gap-[2px] touch-pan-y border-b border-white/12"
        role="img"
        aria-label={`Entradas por ${noAno ? 'mês' : 'dia'}. Maior valor: ${dito(periodo.pontos[melhor])}, ${reais(maior)}.`}
        onPointerDown={apontar}
        onPointerMove={apontar}
        onPointerLeave={() => setTocado(null)}
      >
        {valores.map((v, n) => (
          <span key={periodo.pontos[n]} className="flex-1 h-full flex items-end">
            <span
              className={cn('w-full max-w-6 mx-auto rounded-t-[3px]', n === i ? 'bg-ios-gold' : 'bg-white/30')}
              style={{ height: v > 0 ? `max(3px, ${(v / maior) * 100}%)` : 0 }}
            />
          </span>
        ))}
      </div>
      <div className="flex justify-between mt-1 text-[12px] text-ios-text-secondary tabular-nums" aria-hidden="true">
        <span>{dito(periodo.pontos[0])}</span>
        <span>{dito(periodo.pontos[periodo.pontos.length - 1])}</span>
      </div>
    </figure>
  );
}
