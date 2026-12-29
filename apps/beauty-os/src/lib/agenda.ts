import type { Appointment, Transaction } from './store';

/** Minutos desde 1970, no relógio da parede: só serve para comparar horários entre si. */
const instante = (data: string, hora: string) => Date.parse(`${data}T${hora.slice(0, 5)}:00Z`) / 60000;

/** Se o intervalo está livre. Compara data e hora juntas: 23h com duas horas ocupa a madrugada seguinte. */
export function horarioLivre(
  horarios: Pick<Appointment, 'id' | 'date' | 'time' | 'duration' | 'status'>[],
  data: string, hora: string, duracao: number, menos?: string,
): boolean {
  const inicio = instante(data, hora);
  const fim = inicio + duracao;
  return !horarios.some(a => {
    if (a.status === 'Cancelado' || a.id === menos) return false;
    const outro = instante(a.date, a.time);
    return inicio < outro + (a.duration || 60) && fim > outro;
  });
}

/**
 * Se a receita deste atendimento já entrou numa tentativa anterior que falhou
 * no meio. A receita não guarda de qual atendimento veio, então uma igual pode
 * ser de outro: a mãe que traz dois filhos para o mesmo corte tinha só o
 * primeiro lançado. Só conta como "já lançada" a receita que sobra depois de
 * descontar os outros atendimentos iguais já concluídos.
 */
export function receitaJaLancada(
  este: Appointment, descricao: string, lancamentos: Transaction[], horarios: Appointment[], lancadosAgora: ReadonlySet<string>,
): boolean {
  const receitas = lancamentos.filter(t =>
    t.type === 'revenue' && t.date === este.date && t.description === descricao && t.amount === este.price).length;
  const outros = horarios.filter(a =>
    a.id !== este.id && (a.status === 'Concluído' || lancadosAgora.has(a.id)) &&
    a.date === este.date && a.service === este.service && a.price === este.price &&
    (a.clientName || 'Cliente') === (este.clientName || 'Cliente')).length;
  return receitas > outros;
}
