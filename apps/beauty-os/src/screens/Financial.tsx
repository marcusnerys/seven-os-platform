import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Modal, Button, Toast, Input, Cabecalho } from '../components/UI';
import { EntradasPorDia } from '../components/financeiro/EntradasPorDia';
import { Plus, Trash2, ArrowDownLeft, ArrowUpRight, X, FileUp, CheckSquare, Square } from 'lucide-react';
import { cn, dataLocal, reais } from '../lib/utils';
import { useStore } from '../lib/store';
import { type ParsedTransaction } from '../lib/ocr';
import { useImportacoes } from '../lib/importacoes';
import { getVertical } from '../lib/vertical';
import { periodo as calcularPeriodo, noPeriodo, serie, type TipoPeriodo } from '../lib/financeiro';
import { SeletorPeriodo } from '../components/financeiro/SeletorPeriodo';
import { CartaoDizimo } from '../components/financeiro/CartaoDizimo';
import { FixosParcelados } from '../components/financeiro/FixosParcelados';

export default function Financial() {
  const { transactions, addTransaction, deleteTransaction, modalToOpen, modalData, setModalToOpen } = useStore();
  // Período na tela: começa no mês atual.
  const [tipoPeriodo, setTipoPeriodo] = useState<TipoPeriodo>('mes');
  const [referencia, setReferencia] = useState(dataLocal());
  const [activeSegment, setActiveSegment] = useState<'resumo' | 'receitas' | 'despesas'>('resumo');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isFabOpen, setIsFabOpen] = useState(false);
  // Leituras de extrato cujos lançamentos estão na revisão agora.
  const [idsEmRevisao, setIdsEmRevisao] = useState<string[]>([]);
  const revisarImportacoes = useImportacoes(state => state.revisar);
  const [parsedTxs, setParsedTxs] = useState<Array<{ date: string; description: string; amount: number; type: 'revenue' | 'expense'; category: string; selected: boolean; jaLancada: boolean }>>([]);
  const [showImportPreview, setShowImportPreview] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const settings = useStore(state => state.settings);
  const vertical = getVertical(settings.businessType);

  useEffect(() => {
    if (modalToOpen === 'revenue' || modalToOpen === 'expense') {
      if (modalData) {
        setNewTx(prev => ({ ...prev, ...modalData, type: modalToOpen as any }));
      } else {
        setNewTx(prev => ({ ...prev, type: modalToOpen as any }));
      }
      setIsAddModalOpen(true);
      setModalToOpen(null);
    }
  }, [modalToOpen, modalData, setModalToOpen]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  // New Transaction Form State
  const [newTx, setNewTx] = useState({
    amount: 0,
    type: 'revenue' as 'revenue' | 'expense',
    category: '',
    date: dataLocal(),
    description: ''
  });

  // A leitura roda em segundo plano (src/lib/importacoes.ts). Quando a
  // pessoa toca em "Revisar", os lançamentos de todos os arquivos prontos
  // chegam aqui numa lista só.
  useEffect(() => {
    if (!revisarImportacoes) return;
    const { itens, setRevisar } = useImportacoes.getState();
    setRevisar(false);
    const prontos = itens.filter(i => i.status === 'pronto');
    if (!prontos.length) return;
    const txs: ParsedTransaction[] = prontos.flatMap(i => i.transacoes);

    // Mandar o mesmo extrato duas vezes é o erro mais fácil de cometer, e
    // nada no caminho impedia: o lançamento entrava de novo e o mês fechava
    // com o dobro. Mesma data, mesmo valor e mesma descrição já no
    // Financeiro — ou repetidos entre os arquivos — chegam desmarcados.
    const chave = (t: { date: string; amount: number; description: string }) =>
      `${t.date}|${t.amount.toFixed(2)}|${t.description.trim().toLowerCase()}`;
    const jaExiste = new Set(transactions.map(chave));
    const marcadas = txs.map(t => {
      const jaLancada = jaExiste.has(chave(t));
      jaExiste.add(chave(t));
      return { ...t, jaLancada, selected: !jaLancada };
    });

    const repetidas = marcadas.filter(t => t.jaLancada).length;
    if (repetidas) {
      setToast({
        message: repetidas === 1
          ? '1 lançamento já estava no Financeiro e veio desmarcado.'
          : `${repetidas} lançamentos já estavam no Financeiro e vieram desmarcados.`,
        type: 'success',
      });
    }
    setIdsEmRevisao(prontos.map(i => i.id));
    setParsedTxs(marcadas);
    setShowImportPreview(true);
  }, [revisarImportacoes]);

  /** Fecha a revisão; as leituras revisadas saem do painel. */
  const fecharRevisao = () => {
    setShowImportPreview(false);
    setParsedTxs([]);
    if (idsEmRevisao.length) useImportacoes.getState().descartar(idsEmRevisao);
    setIdsEmRevisao([]);
  };

  const handleConfirmImport = async () => {
    const toImport = parsedTxs.filter(t => t.selected);
    if (!toImport.length) return;
    setIsImporting(true);

    // Falhar no meio do laço deixava os anteriores gravados e dizia só "Erro
    // ao importar". Quem tentasse de novo duplicava o que já tinha entrado.
    // Agora cada lançamento é contado e os que falharam continuam na lista.
    const falharam: typeof toImport = [];
    let gravadas = 0;

    for (const tx of toImport) {
      try {
        await addTransaction({ amount: tx.amount, type: tx.type, category: tx.category, date: tx.date, description: tx.description });
        gravadas++;
      } catch {
        falharam.push(tx);
      }
    }

    setIsImporting(false);

    if (!falharam.length) {
      setToast({ message: `${gravadas} transaç${gravadas > 1 ? 'ões importadas' : 'ão importada'} com sucesso!`, type: 'success' });
      fecharRevisao();
      return;
    }

    setParsedTxs(falharam.map(t => ({ ...t, selected: true })));
    setToast({
      message: gravadas
        ? `${gravadas} importada${gravadas > 1 ? 's' : ''}, ${falharam.length} falhou. As que faltam seguem na lista.`
        : 'Nenhuma transação foi importada. Verifique a conexão e tente de novo.',
      type: 'error',
    });
  };

  const handleAddTransaction = async () => {
    const amount = Number(newTx.amount);
    // Valor negativo invertia o sentido: uma receita de -50 reduzia o
    // faturamento. O tipo já diz se é entrada ou saída.
    if (!Number.isFinite(amount) || amount <= 0) {
      setToast({ message: 'Informe um valor maior que zero.', type: 'error' });
      return;
    }
    if (!newTx.category) {
      setToast({ message: 'Escolha uma categoria.', type: 'error' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addTransaction({ ...newTx, amount });
      setIsAddModalOpen(false);
      setNewTx({
        amount: 0,
        type: activeSegment === 'despesas' ? 'expense' : 'revenue',
        category: '',
        date: dataLocal(),
        description: ''
      });
      setToast({ message: "Transação salva com sucesso", type: 'success' });
    } catch (error) {
      console.error(error);
      setToast({ message: "Erro ao salvar transação", type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const per = calcularPeriodo(tipoPeriodo, referencia);
  const doPeriodo = noPeriodo(transactions, per);
  const totalRevenue = doPeriodo.filter(t => t.type === 'revenue').reduce((acc, curr) => acc + curr.amount, 0);
  const totalExpenses = doPeriodo.filter(t => t.type === 'expense').reduce((acc, curr) => acc + curr.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  // Uma cor só: aqui a cor não separava nada que o nome da categoria e o
  // tamanho da barra já não dissessem.
  const porCategoria = Object.entries(doPeriodo
    .filter(t => t.type === 'expense')
    .reduce<Record<string, number>>((acc, t) => { acc[t.category] = (acc[t.category] || 0) + t.amount; return acc; }, {}))
    .sort((x, y) => y[1] - x[1]);

  // Listas por dia, do mais recente para o mais antigo.
  const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const rotuloDoDia = (iso: string) => {
    const [ano, mes, dia] = iso.split('-').map(Number);
    return `${DIAS_SEMANA[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()]}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
  };
  const listaPorDia = (tipo: 'revenue' | 'expense') => {
    const grupos = new Map<string, typeof doPeriodo>();
    for (const t of [...doPeriodo].filter(x => x.type === tipo).sort((x, y) => y.date.localeCompare(x.date))) {
      grupos.set(t.date, [...(grupos.get(t.date) ?? []), t]);
    }
    return [...grupos.entries()];
  };

  const apagarTransacao = async (tx: { id: string; description: string; amount: number }) => {
    if (!confirm(`Apagar "${tx.description}" de ${reais(tx.amount, true)}?`)) return;
    try {
      await deleteTransaction(tx.id);
      setToast({ message: 'Lançamento apagado', type: 'success' });
    } catch {
      setToast({ message: 'Não foi possível apagar. Tente de novo.', type: 'error' });
    }
  };

  return (
    <div className="relative h-full mx-auto max-w-xl">
    <div className="overflow-y-auto h-full hide-scrollbar">
      <div className="mx-auto max-w-xl px-5 pb-28">
      <Cabecalho titulo="Financeiro" />

      <SeletorPeriodo
        tipo={tipoPeriodo}
        referencia={referencia}
        aoMudar={(tipo, ref) => { setTipoPeriodo(tipo); setReferencia(ref); }}
      />

      <div role="tablist" aria-label="O que mostrar" className="flex gap-6 mt-5 mb-5 border-b border-ios-border overflow-x-auto hide-scrollbar">
        {([['resumo', 'Resumo'], ['receitas', 'Entradas'], ['despesas', 'Saídas']] as const).map(([id, rotulo]) => (
          <button
            key={id}
            role="tab"
            aria-selected={activeSegment === id}
            onClick={() => setActiveSegment(id)}
            className={cn(
              'min-h-11 -mb-px shrink-0 border-b-2 text-[16px] font-semibold transition-colors',
              activeSegment === id ? 'border-ios-gold text-ios-text-primary' : 'border-transparent text-ios-text-secondary'
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-5">
        <AnimatePresence mode="wait">
          {activeSegment === 'resumo' && (
            <motion.div key="resumo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.1 }} className="flex flex-col gap-6">
              <section>
                <p className="text-[15px] text-ios-text-secondary">{netProfit < 0 ? 'Faltou' : 'Sobrou'}</p>
                <p className={cn('text-[36px] leading-[1.17] font-bold tabular-nums tracking-tightest', netProfit < 0 ? 'text-perigo' : 'text-ios-text-primary')}>{reais(Math.abs(netProfit), true).replace(/\s/g, ' ')}</p>
                <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-3">
                  {([['Entrou', totalRevenue, 'text-entrou'], ['Saiu', totalExpenses, 'text-ios-text-primary']] as const).map(([rotulo, valor, cor]) => (
                    <div key={rotulo} className="flex-1 basis-[min-content]">
                      <dt className="text-[14px] text-ios-text-secondary">{rotulo}</dt>
                      <dd className={cn('text-[20px] font-semibold tabular-nums whitespace-nowrap', cor)}>{reais(valor, true)}</dd>
                      {/* Os dois traços na mesma escala: dá para comparar sem ler. */}
                      <div className="h-1 mt-1.5 rounded-full bg-white/8 overflow-hidden" aria-hidden="true">
                        <div className={cn('h-full rounded-full', rotulo === 'Entrou' ? 'bg-entrou' : 'bg-white/60')} style={{ width: `${(valor / Math.max(totalRevenue, totalExpenses, 1)) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </dl>
              </section>

              {tipoPeriodo !== 'dia' && <EntradasPorDia periodo={per} valores={serie(transactions, per, 'revenue')} />}

              {porCategoria.length > 0 && (
                <section>
                  <h2 className="text-[17px] font-semibold text-ios-text-primary mb-3">Para onde foi</h2>
                  <ul className="flex flex-col gap-3">
                    {porCategoria.map(([nome, valor]) => (
                      <li key={nome}>
                        <div className="flex justify-between gap-3 text-[15px]">
                          <span className="min-w-0 truncate text-ios-text-primary">{nome}</span>
                          <span className="shrink-0 tabular-nums text-ios-text-secondary">
                            <span className="font-semibold text-ios-text-primary">{reais(valor)}</span> · {Math.round((valor / totalExpenses) * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 mt-1.5 rounded-full bg-white/8 overflow-hidden" aria-hidden="true">
                          <div className="h-full rounded-full bg-white/60" style={{ width: `${(valor / porCategoria[0][1]) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <CartaoDizimo periodo={per} />
              <FixosParcelados />

            </motion.div>
          )}

          {(activeSegment === 'receitas' || activeSegment === 'despesas') && (
            <motion.div key={activeSegment} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.1 }} className="flex flex-col gap-6">
              {listaPorDia(activeSegment === 'receitas' ? 'revenue' : 'expense').map(([dia, doDia]) => (
                <section key={dia}>
                  <div className="flex items-baseline justify-between gap-3 text-[14px] text-ios-text-secondary pb-1">
                    <h2 className="font-medium tracking-normal">{rotuloDoDia(dia)}</h2>
                    <span className="tabular-nums">{reais(doDia.reduce((n, t) => n + t.amount, 0), true)}</span>
                  </div>
                  <ul className="card-immersive pl-4 divide-y divide-ios-border">
                    {doDia.map(tx => (
                      <li key={tx.id} className="flex items-center gap-2 min-h-14 py-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-[16px] font-medium text-ios-text-primary truncate">{(tx.description || tx.category).replace(/^Conclusão: /, '')}</p>
                          {tx.description && <p className="text-[14px] text-ios-text-secondary truncate">{tx.category}</p>}
                        </div>
                        <span className={cn('shrink-0 text-[16px] font-semibold tabular-nums', tx.type === 'revenue' ? 'text-entrou' : 'text-ios-text-primary')}>
                          {reais(tx.type === 'revenue' ? tx.amount : -tx.amount, true)}
                        </span>
                        {/* Era opacity-0 com hover: invisível no celular, mas
                            clicável. Tocar perto do valor apagava o lançamento
                            na hora, sem confirmação e sem aviso. */}
                        <button type="button" onClick={() => apagarTransacao(tx)} aria-label={`Apagar ${tx.description || tx.category}`} className="w-11 h-11 shrink-0 flex items-center justify-center text-ios-text-secondary active:text-perigo">
                          <Trash2 size={17} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {doPeriodo.every(t => t.type !== (activeSegment === 'receitas' ? 'revenue' : 'expense')) && (
                <p className="py-10 text-[16px] text-ios-text-secondary">Nada lançado neste período. Toque no + para lançar ou importar um extrato.</p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>
      </div>

      {/* FAB overlay */}
      {isFabOpen && (
        <div
          className="absolute inset-0 z-20 bg-ios-bg/80"
          onClick={() => setIsFabOpen(false)}
        />
      )}

      {/* FAB Menu */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2 z-30">
        <AnimatePresence>
          {isFabOpen && (
            <>
              {[
                { label: 'Lançar entrada', icon: ArrowDownLeft, action: () => { setNewTx({ ...newTx, type: 'revenue' }); setIsAddModalOpen(true); setIsFabOpen(false); } },
                { label: 'Lançar saída', icon: ArrowUpRight, action: () => { setNewTx({ ...newTx, type: 'expense' }); setIsAddModalOpen(true); setIsFabOpen(false); } },
                { label: 'Importar extrato', icon: FileUp, action: () => { document.getElementById('statement-file-input')?.click(); } },
              ].map((item, i) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14, delay: i * 0.02 }}
                >
                  <button type="button" onClick={item.action} className="min-h-12 pl-4 pr-5 rounded-[14px] bg-ios-surface border border-white/15 shadow-lg flex items-center gap-3 text-[16px] font-semibold text-ios-text-primary active:bg-white/10">
                    <item.icon size={20} className="text-ios-text-secondary" />
                    {item.label}
                  </button>
                </motion.div>
              ))}
            </>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setIsFabOpen(v => !v)}
          aria-expanded={isFabOpen}
          aria-label={isFabOpen ? 'Fechar' : 'Lançar'}
          className={cn('w-14 h-14 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform', isFabOpen ? 'bg-ios-surface border border-white/15 text-ios-text-primary' : 'bg-ios-gold text-sobre-destaque')}
        >
          {isFabOpen ? <X size={24} /> : <Plus size={26} strokeWidth={2.4} />}
        </button>
      </div>

      {/* Hidden file input for statement */}
      <input
        id="statement-file-input"
        type="file"
        accept="application/pdf,image/*"
        multiple
        className="hidden"
        onChange={e => {
          const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
          setIsFabOpen(false);
          if (files.length) useImportacoes.getState().enviar(files);
          e.target.value = '';
        }}
      />

      {/* Import Preview Modal */}
      <AnimatePresence>
        {showImportPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[115] bg-ios-bg flex flex-col"
          >
            <div className="flex items-center justify-between p-6 pt-10 border-b border-white/8">
              <div>
                <h2 className="text-[18px] font-bold text-white">Extrato lido</h2>
                <p className="text-[12px] text-ios-text-secondary mt-0.5">
                  {parsedTxs.filter(t => t.selected).length} de {parsedTxs.length} selecionadas
                </p>
              </div>
              <button onClick={fecharRevisao} className="p-2 rounded-full bg-white/5 text-white/50">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2">
              {parsedTxs.map((tx, i) => (
                <button
                  key={i}
                  onClick={() => setParsedTxs(prev => prev.map((t, idx) => idx === i ? { ...t, selected: !t.selected } : t))}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-2xl border text-left transition-all active:scale-[0.98]",
                    tx.selected ? "bg-white/5 border-white/10" : "bg-transparent border-white/5 opacity-40"
                  )}
                >
                  <div className="shrink-0 text-ios-text-secondary">
                    {tx.selected ? <CheckSquare size={18} className="text-ios-gold" /> : <Square size={18} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-white truncate">{tx.description}</p>
                    <p className="text-[12px] text-ios-text-secondary mt-0.5">
                      {tx.category} · {tx.date.split('-').reverse().join('/')}
                      {tx.jaLancada && <span className="text-ios-gold"> · já lançada</span>}
                    </p>
                  </div>
                  <span className={cn("text-[14px] font-bold shrink-0", tx.type === 'revenue' ? "text-entrou" : "text-red-400")}>
                    {reais(tx.type === 'revenue' ? tx.amount : -tx.amount, true)}
                  </span>
                </button>
              ))}
            </div>

            <div className="p-5 border-t border-white/8 flex gap-3">
              <Button variant="ghost" className="flex-1 min-h-12 py-1.5" onClick={fecharRevisao}>
                Cancelar
              </Button>
              <Button
                className="flex-1 min-h-12 py-1.5"
                loading={isImporting}
                disabled={!parsedTxs.some(t => t.selected)}
                onClick={handleConfirmImport}
              >
                Importar {parsedTxs.filter(t => t.selected).length} transações
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Transaction Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <Modal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            title={newTx.type === 'revenue' ? 'Lançar entrada' : 'Lançar saída'}
            footer={
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  onClick={handleAddTransaction}
                  loading={isSubmitting}
                  disabled={!newTx.amount || !newTx.category}
                >
                  Salvar
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Valor (R$)</label>
                <input
                  type="number"
                  placeholder="0,00"
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none"
                  value={newTx.amount || ''}
                  onChange={e => setNewTx({ ...newTx, amount: parseFloat(e.target.value) })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Categoria</label>
                <Input
                  list="tx-category-options"
                  placeholder={`Ex: ${(newTx.type === 'revenue' ? vertical.revenueCategories : vertical.expenseCategories).slice(0, 2).join(', ')}...`}
                  value={newTx.category}
                  onChange={e => setNewTx({ ...newTx, category: e.target.value })}
                />
                <datalist id="tx-category-options">
                  {(newTx.type === 'revenue' ? vertical.revenueCategories : vertical.expenseCategories).map(c => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Descrição</label>
                <Input
                  placeholder="Descrição opcional"
                  value={newTx.description}
                  onChange={e => setNewTx({ ...newTx, description: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] font-medium text-ios-text-secondary px-1">Data</label>
                <input
                  type="date"
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-ios-text-primary text-[16px] focus:outline-none"
                  value={newTx.date}
                  onChange={e => setNewTx({ ...newTx, date: e.target.value })}
                />
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      <Toast
        isVisible={!!toast}
        message={toast?.message || ''}
        type={toast?.type}
        onClose={() => setToast(null)}
      />
    </div>
  );
}
