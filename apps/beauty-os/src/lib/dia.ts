/**
 * Contas do dia de trabalho, sem tela e sem banco: janela de horas, posição
 * dos atendimentos na régua do dia e datas ditas do jeito que se fala.
 */
import { emMinutos } from './utils';

/** Expediente mostrado quando não há nada fora dele. Igual à página de reserva. */
const ABRE = 8 * 60;
const FECHA = 19 * 60;
/** Cada linha da grade vale 15 minutos. */
export const PASSO = 15;

export interface Horario { time: string; duration: number }

/** Início e fim do dia em minutos, em horas cheias, esticado se algo cair fora. */
export function janelaDoDia(horarios: Horario[]): { inicio: number; fim: number } {
  let inicio = ABRE;
  let fim = FECHA;
  for (const h of horarios) {
    const i = emMinutos(h.time);
    inicio = Math.min(inicio, Math.floor(i / 60) * 60);
    fim = Math.max(fim, Math.min(24 * 60, Math.ceil((i + (h.duration || 60)) / 60) * 60));
  }
  return { inicio, fim };
}

export interface Encaixe<T> {
  item: T;
  /** Linha inicial e quantas linhas ocupa, a partir de zero. */
  linha: number;
  linhas: number;
  /** Coluna dentro do grupo que se sobrepõe, e quantas o grupo tem. */
  coluna: number;
  colunas: number;
}

/**
 * Coloca cada atendimento na grade. Dois no mesmo horário ficam lado a lado.
 * Atendimento curto ocupa pelo menos duas linhas, para caber o dedo — e é por
 * essa altura desenhada, não pela duração, que se decide se dois se tocam.
 */
export function encaixar<T extends Horario>(itens: T[], inicio: number): Encaixe<T>[] {
  const caixas = itens
    .map(item => {
      const ini = emMinutos(item.time) - inicio;
      const linha = Math.max(0, Math.floor(ini / PASSO));
      return { item, linha, linhas: Math.max(2, Math.ceil((ini + (item.duration || 60)) / PASSO) - linha), coluna: 0, colunas: 1 };
    })
    .sort((a, b) => a.linha - b.linha || b.linhas - a.linhas);

  let grupo: typeof caixas = [];
  let fimDoGrupo = -1;
  let ocupadas: number[] = [];
  const fechar = () => { for (const c of grupo) c.colunas = ocupadas.length; };

  for (const c of caixas) {
    if (c.linha >= fimDoGrupo) {
      fechar();
      grupo = [];
      ocupadas = [];
    }
    const livre = ocupadas.findIndex(fim => fim <= c.linha);
    c.coluna = livre === -1 ? ocupadas.length : livre;
    ocupadas[c.coluna] = c.linha + c.linhas;
    fimDoGrupo = Math.max(...ocupadas);
    grupo.push(c);
  }
  fechar();
  return caixas;
}

/** 870 vira "14:30". */
export const emHora = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

/** "hoje", "ontem", "há 12 dias" ou, passados dois meses, "14/03/2026". */
export function haQuantoTempo(iso: string | undefined, hoje: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const dia = iso.slice(0, 10);
  const n = diasEntre(dia, hoje);
  if (n === 0) return 'hoje';
  if (n === 1) return 'ontem';
  if (n > 1 && n <= 60) return `há ${n} dias`;
  return dia.split('-').reverse().join('/');
}

const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "Terça, 29 de dezembro". */
export function diaPorExtenso(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  return `${SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${d} de ${MESES[m - 1]}`;
}
