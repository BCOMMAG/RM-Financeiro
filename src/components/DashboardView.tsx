import React, { useMemo, useState } from 'react';
import {
  Download,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  Repeat,
  Zap,
  Filter,
  RotateCcw,
  X,
  Building2,
} from 'lucide-react';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Despesa } from '../types/financeiro';
import { calcularResumoFinanceiro, exportarRelatorioXLSX } from '../utils/rateio';
import { formatCurrency, formatDateBR } from '../utils/formatters';
import { StatusStepper } from './StatusStepper';

interface DashboardViewProps {
  despesasFiltradas: Despesa[];
  tituloPeriodo: string;
  onNovaDespesa: (tipo: 'fixa' | 'variavel') => void;
  onEditarDespesa: (d: Despesa) => void;
}

interface DrilldownState {
  titulo: string;
  subtitulo: string;
  itens: Despesa[];
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  despesasFiltradas,
  tituloPeriodo,
  onNovaDespesa,
  onEditarDespesa,
}) => {
  const {
    despesaRateios,
    centrosCusto,
    categorias,
    fornecedores,
    formasPagamento,
    hasPerm,
  } = useFinanceiro();

  // 1. Filtros Globais do Painel
  const [gSetor, setGSetor] = useState<string>('todos');
  const [gCategoria, setGCategoria] = useState<string>('todos');
  const [gTipo, setGTipo] = useState<string>('todos');
  const [gStatus, setGStatus] = useState<string>('todos');
  const [gFornecedor, setGFornecedor] = useState<string>('todos');

  // 2. Filtros Locais por Card (independentes do painel geral)
  const [setorCardTipo, setSetorCardTipo] = useState<string>('todos');
  const [setorCardCat, setSetorCardCat] = useState<string>('todos');
  const [setorCardStatus, setSetorCardStatus] = useState<string>('todos');

  const [catCardSetor, setCatCardSetor] = useState<string>('todos');
  const [catCardTipo, setCatCardTipo] = useState<string>('todos');
  const [catCardStatus, setCatCardStatus] = useState<string>('todos');

  const [rateioModoVisao, setRateioModoVisao] = useState<'padrao' | 'consolidado' | 'lista'>(
    'padrao'
  );

  // Drill-down modal
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);

  const hasGlobalFilter =
    gSetor !== 'todos' ||
    gCategoria !== 'todos' ||
    gTipo !== 'todos' ||
    gStatus !== 'todos' ||
    gFornecedor !== 'todos';

  const resetGlobalFilters = () => {
    setGSetor('todos');
    setGCategoria('todos');
    setGTipo('todos');
    setGStatus('todos');
    setGFornecedor('todos');
  };

  const applyFilterSetor = (d: Despesa, setorFilter: string): boolean => {
    if (setorFilter === 'todos') return true;
    if (setorFilter === 'padrao') return d.modo_rateio === 'padrao';
    if (setorFilter === 'personalizado') return d.modo_rateio === 'personalizado';
    return d.modo_rateio === 'unico' && d.centro_custo_id === setorFilter;
  };

  // Despesas apos filtros globais do Dashboard
  const despesasGlobais = useMemo(() => {
    return despesasFiltradas
      .filter((d) => applyFilterSetor(d, gSetor))
      .filter((d) => (gCategoria === 'todos' ? true : d.categoria_id === gCategoria))
      .filter((d) => (gTipo === 'todos' ? true : d.tipo === gTipo))
      .filter((d) => (gStatus === 'todos' ? true : d.status === gStatus))
      .filter((d) => (gFornecedor === 'todos' ? true : d.fornecedor_id === gFornecedor));
  }, [despesasFiltradas, gSetor, gCategoria, gTipo, gStatus, gFornecedor]);

  const resumoGlobal = useMemo(
    () => calcularResumoFinanceiro(despesasGlobais, despesaRateios, centrosCusto, categorias),
    [despesasGlobais, despesaRateios, centrosCusto, categorias]
  );

  // Calculo especifico do Card: Gastos Diretos por Setor / Advogado (com seus filtros locais)
  const dadosCardSetoresDiretos = useMemo(() => {
    const base = despesasGlobais
      .filter((d) => d.status !== 'Cancelado' && d.modo_rateio === 'unico')
      .filter((d) => (setorCardTipo === 'todos' ? true : d.tipo === setorCardTipo))
      .filter((d) => (setorCardCat === 'todos' ? true : d.categoria_id === setorCardCat))
      .filter((d) => (setorCardStatus === 'todos' ? true : d.status === setorCardStatus));

    const centrosAtivos = centrosCusto.filter((c) => !c.is_geral_rateio && c.ativo);
    return centrosAtivos
      .map((c) => {
        const itens = base.filter((d) => d.centro_custo_id === c.id);
        const total = itens.reduce((acc, d) => acc + Number(d.valor_liquido || 0), 0);
        return { centro: c, total, itens };
      })
      .sort((a, b) => b.total - a.total);
  }, [despesasGlobais, centrosCusto, setorCardTipo, setorCardCat, setorCardStatus]);

  // Calculo especifico do Card: Gastos por Categoria (com seus filtros locais)
  const dadosCardCategorias = useMemo(() => {
    const base = despesasGlobais
      .filter((d) => d.status !== 'Cancelado')
      .filter((d) => applyFilterSetor(d, catCardSetor))
      .filter((d) => (catCardTipo === 'todos' ? true : d.tipo === catCardTipo))
      .filter((d) => (catCardStatus === 'todos' ? true : d.status === catCardStatus));

    return categorias
      .filter((c) => c.ativo)
      .map((cat) => {
        const itens = base.filter((d) => d.categoria_id === cat.id);
        const total = itens.reduce((acc, d) => acc + Number(d.valor_liquido || 0), 0);
        return { categoria: cat, total, itens };
      })
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [despesasGlobais, categorias, catCardSetor, catCardTipo, catCardStatus]);

  // Despesas que compoem o Rateio Geral / Diferenciado
  const despesasDoRateio = useMemo(
    () =>
      despesasGlobais.filter(
        (d) =>
          d.status !== 'Cancelado' &&
          (d.modo_rateio === 'padrao' || d.modo_rateio === 'personalizado')
      ),
    [despesasGlobais]
  );

  // Top Fornecedores + Termometro de Liquidacao
  const topFornecedores = useMemo(() => {
    const map = new Map<string, { nome: string; total: number; itens: Despesa[] }>();
    for (const d of despesasGlobais) {
      if (d.status === 'Cancelado') continue;
      const f = fornecedores.find((x) => x.id === d.fornecedor_id);
      const nome = f?.nome ?? 'Sem fornecedor';
      const cur = map.get(nome) ?? { nome, total: 0, itens: [] };
      cur.total += Number(d.valor_liquido || 0);
      cur.itens.push(d);
      map.set(nome, cur);
    }
    return Array.from(map.values())
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [despesasGlobais, fornecedores]);

  const termometro = useMemo(() => {
    const ativas = despesasGlobais.filter((d) => d.status !== 'Cancelado');
    const sum = (list: Despesa[]) => list.reduce((a, d) => a + Number(d.valor_liquido || 0), 0);
    const total = sum(ativas);
    const pago = sum(ativas.filter((d) => d.status === 'Pago'));
    const aprovado = sum(ativas.filter((d) => d.status === 'Aprovado'));
    const pendente = sum(
      ativas.filter((d) => d.status === 'Solicitado' || d.status === 'Devolvido')
    );
    return { total, pago, aprovado, pendente };
  }, [despesasGlobais]);

  // Alertas de vencimentos proximos
  const alertasVencimento = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const em7Dias = new Date(hoje);
    em7Dias.setDate(em7Dias.getDate() + 7);

    return despesasGlobais
      .filter((d) => d.status !== 'Pago' && d.status !== 'Cancelado' && d.data_vencimento)
      .filter((d) => {
        const dt = new Date(`${d.data_vencimento}T00:00:00`);
        return dt <= em7Dias;
      })
      .sort((a, b) => (a.data_vencimento ?? '').localeCompare(b.data_vencimento ?? ''));
  }, [despesasGlobais]);

  const maxSetorDireto = Math.max(...dadosCardSetoresDiretos.map((c) => c.total), 1);
  const maxCat = Math.max(...dadosCardCategorias.map((c) => c.total), 1);

  const handleExport = () => {
    exportarRelatorioXLSX({
      despesas: despesasGlobais,
      resumo: resumoGlobal,
      categorias,
      fornecedores,
      formasPagamento,
      centrosCusto,
      tituloPeriodo,
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabecalho e Acoes */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E1E1E]">Painel Financeiro</h2>
          <p className="text-xs text-[#5A5E66]">
            Visão consolidada do período: <strong className="text-[#1E1E1E]">{tituloPeriodo}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E1E1E] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F8F9FA] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel (.xlsx)
          </button>
          {hasPerm('despesas_criar') && (
            <>
              <button
                type="button"
                onClick={() => onNovaDespesa('fixa')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E1E1E] bg-white border border-[#E2E8F0] rounded-md hover:border-[#1E1E1E] transition-colors"
              >
                <Repeat className="w-3.5 h-3.5 text-[#5A5E66]" />
                + Despesa Fixa
              </button>
              <button
                type="button"
                onClick={() => onNovaDespesa('variavel')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                + Despesa Variável
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filtros Globais do Painel */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E1E1E] mr-1">
          <Filter className="w-3.5 h-3.5 text-[#D94E34]" />
          Filtros do Painel:
        </span>

        <select
          value={gSetor}
          onChange={(e) => setGSetor(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-[#F8F9FA] focus:bg-white"
        >
          <option value="todos">Todos os Setores / Rateios</option>
          <option value="padrao">Somente Rateio Geral (Padrão)</option>
          <option value="personalizado">Somente Rateio Diferenciado</option>
          {centrosCusto
            .filter((c) => !c.is_geral_rateio && c.ativo)
            .map((c) => (
              <option key={c.id} value={c.id}>
                Setor: {c.nome}
              </option>
            ))}
        </select>

        <select
          value={gCategoria}
          onChange={(e) => setGCategoria(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-[#F8F9FA] focus:bg-white"
        >
          <option value="todos">Todas as Categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>

        <select
          value={gTipo}
          onChange={(e) => setGTipo(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-[#F8F9FA] focus:bg-white"
        >
          <option value="todos">Fixas e Variáveis</option>
          <option value="fixa">Apenas Fixas</option>
          <option value="variavel">Apenas Variáveis</option>
        </select>

        <select
          value={gStatus}
          onChange={(e) => setGStatus(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-[#F8F9FA] focus:bg-white"
        >
          <option value="todos">Todos os Status</option>
          <option value="Solicitado">Solicitado</option>
          <option value="Devolvido">Devolvido</option>
          <option value="Aprovado">Aprovado</option>
          <option value="Pago">Pago</option>
        </select>

        <select
          value={gFornecedor}
          onChange={(e) => setGFornecedor(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-[#F8F9FA] focus:bg-white"
        >
          <option value="todos">Todos Fornecedores</option>
          {fornecedores.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>

        {hasGlobalFilter && (
          <button
            type="button"
            onClick={resetGlobalFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#D94E34] hover:bg-red-50 rounded-md"
          >
            <RotateCcw className="w-3 h-3" /> Limpar
          </button>
        )}
      </div>

      {/* KPIs principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A5E66]">
              Total Lançado
            </span>
            <TrendingUp className="w-4 h-4 text-[#1E1E1E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1E1E1E]">
            {formatCurrency(resumoGlobal.totalLancado)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            {despesasGlobais.filter((d) => d.status !== 'Cancelado').length} lançamento(s) ativo(s)
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A5E66]">
              Total Pago
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {formatCurrency(resumoGlobal.totalPago)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            {resumoGlobal.totalLancado > 0
              ? `${((resumoGlobal.totalPago / resumoGlobal.totalLancado) * 100).toFixed(0)}% liquidado`
              : 'Sem lançamentos pagos'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A5E66]">
              Pendente / Em Aberto
            </span>
            <Clock className="w-4 h-4 text-[#D94E34]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#D94E34]">
            {formatCurrency(resumoGlobal.totalPendente)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            Solicitado ou aprovado aguardando pagamento
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A5E66]">
              Base Rateio Geral
            </span>
            <Layers className="w-4 h-4 text-[#1E1E1E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1E1E1E]">
            {formatCurrency(resumoGlobal.totalGeralRateio)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            Custos compartilhados do escritório
          </p>
        </div>
      </div>

      {/* Resumo por Natureza + Vencimentos Proximos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-[#1E1E1E]">
              Resumo por Natureza da Despesa
            </h3>
            {termometro.total > 0 && (
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1 text-emerald-700 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" /> Pago (
                  {((termometro.pago / termometro.total) * 100).toFixed(0)}%)
                </span>
                <span className="flex items-center gap-1 text-amber-700 font-medium">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Aprovado (
                  {((termometro.aprovado / termometro.total) * 100).toFixed(0)}%)
                </span>
                <span className="flex items-center gap-1 text-[#D94E34] font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#D94E34]" /> Solicitado (
                  {((termometro.pendente / termometro.total) * 100).toFixed(0)}%)
                </span>
              </div>
            )}
          </div>

          {termometro.total > 0 && (
            <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#F8F9FA] mb-4">
              <div
                className="bg-emerald-600 h-full"
                style={{ width: `${(termometro.pago / termometro.total) * 100}%` }}
              />
              <div
                className="bg-amber-500 h-full"
                style={{ width: `${(termometro.aprovado / termometro.total) * 100}%` }}
              />
              <div
                className="bg-[#D94E34] h-full"
                style={{ width: `${(termometro.pendente / termometro.total) * 100}%` }}
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#5A5E66]">
                  <th className="pb-2.5 font-semibold">Tipo</th>
                  <th className="pb-2.5 font-semibold text-right">Total Lançado</th>
                  <th className="pb-2.5 font-semibold text-right">Pago</th>
                  <th className="pb-2.5 font-semibold text-right">Pendente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                <tr>
                  <td className="py-2.5 font-medium text-[#1E1E1E]">Despesas Recorrentes (Fixas)</td>
                  <td className="py-2.5 text-right font-semibold">
                    {formatCurrency(resumoGlobal.fixasLancado)}
                  </td>
                  <td className="py-2.5 text-right text-emerald-700">
                    {formatCurrency(resumoGlobal.fixasPago)}
                  </td>
                  <td className="py-2.5 text-right text-[#D94E34]">
                    {formatCurrency(resumoGlobal.fixasPendente)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-medium text-[#1E1E1E]">Despesas Variáveis</td>
                  <td className="py-2.5 text-right font-semibold">
                    {formatCurrency(resumoGlobal.variaveisLancado)}
                  </td>
                  <td className="py-2.5 text-right text-emerald-700">
                    {formatCurrency(resumoGlobal.variaveisPago)}
                  </td>
                  <td className="py-2.5 text-right text-[#D94E34]">
                    {formatCurrency(resumoGlobal.variaveisPendente)}
                  </td>
                </tr>
                <tr className="bg-[#F8F9FA] font-bold">
                  <td className="py-2.5 px-2 rounded-l-md text-[#1E1E1E]">Total Geral</td>
                  <td className="py-2.5 text-right text-[#1E1E1E]">
                    {formatCurrency(resumoGlobal.totalLancado)}
                  </td>
                  <td className="py-2.5 text-right text-emerald-700">
                    {formatCurrency(resumoGlobal.totalPago)}
                  </td>
                  <td className="py-2.5 px-2 rounded-r-md text-right text-[#D94E34]">
                    {formatCurrency(resumoGlobal.totalPendente)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#1E1E1E]">Vencimentos Próximos</h3>
            <AlertTriangle className="w-4 h-4 text-[#D94E34]" />
          </div>
          {alertasVencimento.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5A5E66]">
              Nenhum vencimento pendente para os próximos 7 dias.
            </div>
          ) : (
            <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {alertasVencimento.map((d) => (
                <li
                  key={d.id}
                  onClick={() => onEditarDespesa(d)}
                  className="p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] hover:border-[#D94E34] cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1E1E1E] truncate">{d.descricao}</p>
                    <p className="text-[11px] text-[#D94E34] font-medium">
                      Vence em {formatDateBR(d.data_vencimento)}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#1E1E1E] shrink-0">
                    {formatCurrency(d.valor_liquido)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* LINHA 1 DE CARDS: Gastos Diretos por Setor/Pessoa + Rateio Geral Separado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card A: Gastos Diretos por Setor / Advogado */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">
                Gastos Diretos por Setor / Advogado
              </h3>
              <p className="text-[11px] text-[#5A5E66]">
                Somente despesas atribuídas diretamente (sem misturar com o rateio geral)
              </p>
            </div>
          </div>

          {/* Filtros locais independentes */}
          <div className="flex flex-wrap gap-2 pb-2 border-b border-[#E2E8F0]">
            <select
              value={setorCardTipo}
              onChange={(e) => setSetorCardTipo(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Tipo: Todos</option>
              <option value="fixa">Fixas</option>
              <option value="variavel">Variáveis</option>
            </select>
            <select
              value={setorCardCat}
              onChange={(e) => setSetorCardCat(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Categoria: Todas</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            <select
              value={setorCardStatus}
              onChange={(e) => setSetorCardStatus(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Status: Todos</option>
              <option value="Pago">Pago</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Solicitado">Solicitado</option>
            </select>
          </div>

          <div className="space-y-3">
            {dadosCardSetoresDiretos.map(({ centro, total, itens }) => {
              const orcamento = Number(centro.orcamento_mensal || 0);
              const refMax = orcamento > 0 ? Math.max(orcamento, total) : maxSetorDireto;
              const widthPct = Math.max((total / refMax) * 100, total > 0 ? 4 : 0);
              const overBudget = orcamento > 0 && total > orcamento;

              return (
                <button
                  key={centro.id}
                  type="button"
                  onClick={() =>
                    setDrilldown({
                      titulo: `Gastos Diretos — ${centro.nome}`,
                      subtitulo: `${itens.length} lançamento(s) no período ${tituloPeriodo}`,
                      itens,
                    })
                  }
                  className="w-full text-left group"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#1E1E1E] group-hover:text-[#D94E34] transition-colors">
                      {centro.nome}{' '}
                      <span className="font-normal text-[#5A5E66]">({itens.length})</span>
                    </span>
                    <span className="font-bold text-[#1E1E1E]">
                      {formatCurrency(total)}
                      {orcamento > 0 && (
                        <span
                          className={`ml-1.5 text-[11px] font-medium ${
                            overBudget ? 'text-[#D94E34]' : 'text-[#5A5E66]'
                          }`}
                        >
                          / {formatCurrency(orcamento)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F8F9FA] border border-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        overBudget ? 'bg-[#D94E34]' : 'bg-[#1E1E1E]'
                      }`}
                      style={{ width: `${Math.min(widthPct, 100)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card B: Rateio Geral do Escritorio (Separado para todo o escritorio analisar) */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">
                Rateio Geral do Escritório
              </h3>
              <p className="text-[11px] text-[#5A5E66]">
                Custos compartilhados ({formatCurrency(resumoGlobal.totalGeralRateio)})
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#F8F9FA] border border-[#E2E8F0] p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => setRateioModoVisao('padrao')}
                className={`px-2 py-1 text-[11px] font-semibold rounded ${
                  rateioModoVisao === 'padrao'
                    ? 'bg-[#1E1E1E] text-white'
                    : 'text-[#5A5E66] hover:text-[#1E1E1E]'
                }`}
              >
                Por Setor (%)
              </button>
              <button
                type="button"
                onClick={() => setRateioModoVisao('consolidado')}
                className={`px-2 py-1 text-[11px] font-semibold rounded ${
                  rateioModoVisao === 'consolidado'
                    ? 'bg-[#1E1E1E] text-white'
                    : 'text-[#5A5E66] hover:text-[#1E1E1E]'
                }`}
              >
                Consolidado
              </button>
              <button
                type="button"
                onClick={() => setRateioModoVisao('lista')}
                className={`px-2 py-1 text-[11px] font-semibold rounded ${
                  rateioModoVisao === 'lista'
                    ? 'bg-[#D94E34] text-white'
                    : 'text-[#5A5E66] hover:text-[#1E1E1E]'
                }`}
              >
                Despesas ({despesasDoRateio.length})
              </button>
            </div>
          </div>

          {rateioModoVisao === 'padrao' && (
            <div className="space-y-2.5">
              {resumoGlobal.porCentro
                .filter((c) => c.percentualPadrao > 0 || c.parcelaPersonalizada > 0)
                .map((c) => (
                  <div
                    key={c.centro.id}
                    className="flex items-center justify-between p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#1E1E1E]">{c.centro.nome}</span>
                      <span className="ml-2 text-[11px] text-[#5A5E66]">
                        ({c.percentualPadrao}% padrão)
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-[#1E1E1E]">
                        {formatCurrency(c.parcelaPadrao + c.parcelaPersonalizada)}
                      </span>
                      {c.parcelaPersonalizada > 0 && (
                        <div className="text-[10px] text-[#D94E34]">
                          +{formatCurrency(c.parcelaPersonalizada)} diferenciado
                        </div>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {rateioModoVisao === 'consolidado' && (
            <div className="space-y-2">
              {resumoGlobal.porCentro.map((c) => (
                <div
                  key={c.centro.id}
                  className="flex items-center justify-between p-2 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#1E1E1E]">{c.centro.nome}</span>
                    <div className="text-[10px] text-[#5A5E66]">
                      Direto: {formatCurrency(c.diretas)} + Rateio:{' '}
                      {formatCurrency(c.parcelaPadrao + c.parcelaPersonalizada)}
                    </div>
                  </div>
                  <span className="font-bold text-[#1E1E1E]">
                    {formatCurrency(c.totalAtribuido)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {rateioModoVisao === 'lista' && (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {despesasDoRateio.length === 0 ? (
                <p className="text-xs text-[#5A5E66] py-6 text-center">
                  Nenhuma despesa compartilhada neste filtro.
                </p>
              ) : (
                despesasDoRateio.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onEditarDespesa(d)}
                    className="w-full text-left p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] hover:border-[#D94E34] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1E1E1E] truncate">{d.descricao}</p>
                      <p className="text-[10px] text-[#5A5E66]">
                        {d.tipo === 'fixa' ? 'Fixa' : 'Variável'} &bull; {d.status}
                      </p>
                    </div>
                    <span className="font-bold text-[#1E1E1E] shrink-0">
                      {formatCurrency(d.valor_liquido)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* LINHA 2 DE CARDS: Gastos por Categoria (com filtros locais) + Top Fornecedores */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card C: Gastos por Categoria */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#1E1E1E]">Gastos por Categoria</h3>
            <p className="text-[11px] text-[#5A5E66]">
              Clique em uma categoria para ver os lançamentos
            </p>
          </div>

          {/* Filtros locais independentes */}
          <div className="flex flex-wrap gap-2 pb-2 border-b border-[#E2E8F0]">
            <select
              value={catCardSetor}
              onChange={(e) => setCatCardSetor(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Setor: Todos</option>
              <option value="padrao">Rateio Geral</option>
              {centrosCusto
                .filter((c) => !c.is_geral_rateio && c.ativo)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </select>
            <select
              value={catCardTipo}
              onChange={(e) => setCatCardTipo(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Tipo: Todos</option>
              <option value="fixa">Fixas</option>
              <option value="variavel">Variáveis</option>
            </select>
            <select
              value={catCardStatus}
              onChange={(e) => setCatCardStatus(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8F9FA]"
            >
              <option value="todos">Status: Todos</option>
              <option value="Pago">Pago</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Solicitado">Solicitado</option>
            </select>
          </div>

          <div className="space-y-3">
            {dadosCardCategorias.length === 0 ? (
              <p className="text-xs text-[#5A5E66] py-6 text-center">
                Nenhuma despesa com valor encontrada neste filtro.
              </p>
            ) : (
              dadosCardCategorias.map(({ categoria, total, itens }) => {
                const orc = Number(categoria.orcamento_mensal || 0);
                const refMax = orc > 0 ? Math.max(orc, total) : maxCat;
                const widthPct = Math.max((total / refMax) * 100, 4);
                const over = orc > 0 && total > orc;

                return (
                  <button
                    key={categoria.id}
                    type="button"
                    onClick={() =>
                      setDrilldown({
                        titulo: `Categoria — ${categoria.nome}`,
                        subtitulo: `${itens.length} lançamento(s) no período ${tituloPeriodo}`,
                        itens,
                      })
                    }
                    className="w-full text-left group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#1E1E1E] group-hover:text-[#D94E34] flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: categoria.cor }}
                        />
                        {categoria.nome}
                        <span className="font-normal text-[#5A5E66]">({itens.length})</span>
                      </span>
                      <span className="font-bold text-[#1E1E1E]">
                        {formatCurrency(total)}
                        {orc > 0 && (
                          <span
                            className={`ml-1.5 text-[11px] font-medium ${
                              over ? 'text-[#D94E34]' : 'text-[#5A5E66]'
                            }`}
                          >
                            / {formatCurrency(orc)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#F8F9FA] border border-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D94E34] rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(widthPct, 100)}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Card D: Maiores Fornecedores do Periodo */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">
                Maiores Fornecedores do Período
              </h3>
              <p className="text-[11px] text-[#5A5E66]">
                Ranking por volume financeiro no filtro atual
              </p>
            </div>
            <Building2 className="w-4 h-4 text-[#5A5E66]" />
          </div>

          {topFornecedores.length === 0 ? (
            <p className="text-xs text-[#5A5E66] py-8 text-center">
              Nenhum fornecedor com despesas neste filtro.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topFornecedores.map((f, idx) => (
                <button
                  key={f.nome}
                  type="button"
                  onClick={() =>
                    setDrilldown({
                      titulo: `Fornecedor — ${f.nome}`,
                      subtitulo: `${f.itens.length} lançamento(s) no período ${tituloPeriodo}`,
                      itens: f.itens,
                    })
                  }
                  className="w-full text-left p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] hover:border-[#D94E34] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-[#1E1E1E] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <p className="font-semibold text-[#1E1E1E] truncate">{f.nome}</p>
                      <p className="text-[10px] text-[#5A5E66]">{f.itens.length} lançamento(s)</p>
                    </div>
                  </div>
                  <span className="font-bold text-[#1E1E1E] shrink-0">
                    {formatCurrency(f.total)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Drill-down */}
      {drilldown && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-2xl shadow-xl overflow-hidden">
            <div className="bg-[#1E1E1E] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#D94E34]">
              <div>
                <h3 className="text-sm font-semibold text-white">{drilldown.titulo}</h3>
                <p className="text-[11px] text-slate-300">{drilldown.subtitulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 max-h-[65vh] overflow-y-auto space-y-2">
              {drilldown.itens.length === 0 ? (
                <p className="text-xs text-[#5A5E66] py-6 text-center">
                  Nenhum lançamento encontrado.
                </p>
              ) : (
                drilldown.itens.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => {
                      setDrilldown(null);
                      onEditarDespesa(d);
                    }}
                    className="p-3 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] hover:border-[#D94E34] cursor-pointer flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1E1E1E]">{d.descricao}</p>
                      <p className="text-[11px] text-[#5A5E66]">
                        {formatDateBR(d.data_lancamento)} &bull; Solicitante: {d.solicitante}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusStepper compact status={d.status} />
                      <span className="text-xs font-bold text-[#1E1E1E]">
                        {formatCurrency(d.valor_liquido)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
