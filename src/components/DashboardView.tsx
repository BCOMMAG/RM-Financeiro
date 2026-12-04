import React, { useMemo } from 'react';
import {
  Download,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  Repeat,
  Zap,
} from 'lucide-react';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Despesa } from '../types/financeiro';
import { calcularResumoFinanceiro, exportarRelatorioXLSX } from '../utils/rateio';
import { formatCurrency, formatDateBR } from '../utils/formatters';

interface DashboardViewProps {
  despesasFiltradas: Despesa[];
  tituloPeriodo: string;
  onNovaDespesa: (tipo: 'fixa' | 'variavel') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  despesasFiltradas,
  tituloPeriodo,
  onNovaDespesa,
}) => {
  const {
    despesaRateios,
    centrosCusto,
    categorias,
    fornecedores,
    formasPagamento,
    hasPerm,
  } = useFinanceiro();

  const resumo = useMemo(
    () => calcularResumoFinanceiro(despesasFiltradas, despesaRateios, centrosCusto, categorias),
    [despesasFiltradas, despesaRateios, centrosCusto, categorias]
  );

  // Alertas de vencimentos proximos (proximos 7 dias ou vencidas e nao pagas)
  const alertasVencimento = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const em7Dias = new Date(hoje);
    em7Dias.setDate(em7Dias.getDate() + 7);

    return despesasFiltradas
      .filter((d) => d.status !== 'Pago' && d.status !== 'Cancelado' && d.data_vencimento)
      .filter((d) => {
        const dt = new Date(`${d.data_vencimento}T00:00:00`);
        return dt <= em7Dias;
      })
      .sort((a, b) => (a.data_vencimento ?? '').localeCompare(b.data_vencimento ?? ''));
  }, [despesasFiltradas]);

  const maxCat = Math.max(...resumo.porCategoria.map((c) => c.total), 1);
  const maxCentro = Math.max(...resumo.porCentro.map((c) => c.totalAtribuido), 1);

  const handleExport = () => {
    exportarRelatorioXLSX({
      despesas: despesasFiltradas,
      resumo,
      categorias,
      fornecedores,
      formasPagamento,
      centrosCusto,
      tituloPeriodo,
    });
  };

  return (
    <div className="space-y-6">
      {/* Barra de acoes do dashboard */}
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
            {formatCurrency(resumo.totalLancado)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            {despesasFiltradas.filter((d) => d.status !== 'Cancelado').length} lançamento(s) ativo(s)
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
            {formatCurrency(resumo.totalPago)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            {resumo.totalLancado > 0
              ? `${((resumo.totalPago / resumo.totalLancado) * 100).toFixed(0)}% liquidado`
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
            {formatCurrency(resumo.totalPendente)}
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
            {formatCurrency(resumo.totalGeralRateio)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5E66]">
            Distribuído automaticamente entre os setores
          </p>
        </div>
      </div>

      {/* Comparativo Fixas x Variaveis + Alertas de Vencimento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-5">
          <h3 className="text-sm font-bold text-[#1E1E1E] mb-4">
            Resumo por Natureza da Despesa
          </h3>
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
                  <td className="py-3 font-medium text-[#1E1E1E]">Despesas Recorrentes (Fixas)</td>
                  <td className="py-3 text-right font-semibold">{formatCurrency(resumo.fixasLancado)}</td>
                  <td className="py-3 text-right text-emerald-700">{formatCurrency(resumo.fixasPago)}</td>
                  <td className="py-3 text-right text-[#D94E34]">{formatCurrency(resumo.fixasPendente)}</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium text-[#1E1E1E]">Despesas Variáveis</td>
                  <td className="py-3 text-right font-semibold">{formatCurrency(resumo.variaveisLancado)}</td>
                  <td className="py-3 text-right text-emerald-700">{formatCurrency(resumo.variaveisPago)}</td>
                  <td className="py-3 text-right text-[#D94E34]">{formatCurrency(resumo.variaveisPendente)}</td>
                </tr>
                <tr className="bg-[#F8F9FA] font-bold">
                  <td className="py-3 px-2 rounded-l-md text-[#1E1E1E]">Total Geral</td>
                  <td className="py-3 text-right text-[#1E1E1E]">{formatCurrency(resumo.totalLancado)}</td>
                  <td className="py-3 text-right text-emerald-700">{formatCurrency(resumo.totalPago)}</td>
                  <td className="py-3 px-2 rounded-r-md text-right text-[#D94E34]">
                    {formatCurrency(resumo.totalPendente)}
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
            <div className="py-6 text-center text-xs text-[#5A5E66]">
              Nenhum vencimento pendente para os próximos 7 dias.
            </div>
          ) : (
            <ul className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              {alertasVencimento.map((d) => (
                <li
                  key={d.id}
                  className="p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0] flex items-center justify-between gap-2"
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

      {/* Distribuicao por Centro de Custo e por Categoria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <h3 className="text-sm font-bold text-[#1E1E1E] mb-4">
            Gastos por Setor / Centro de Custo (com Rateio)
          </h3>
          <div className="space-y-3.5">
            {resumo.porCentro.map((c) => {
              const orcamento = Number(c.centro.orcamento_mensal || 0);
              const refMax = orcamento > 0 ? Math.max(orcamento, c.totalAtribuido) : maxCentro;
              const widthPct = Math.max(
                (c.totalAtribuido / refMax) * 100,
                c.totalAtribuido > 0 ? 4 : 0
              );
              const overBudget = orcamento > 0 && c.totalAtribuido > orcamento;
              const nearBudget =
                orcamento > 0 && !overBudget && c.totalAtribuido >= orcamento * 0.8;

              return (
                <div key={c.centro.id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#1E1E1E]">
                      {c.centro.nome}{' '}
                      <span className="font-normal text-[#5A5E66]">
                        ({c.percentualPadrao}% padrão)
                      </span>
                    </span>
                    <span className="font-bold text-[#1E1E1E]">
                      {formatCurrency(c.totalAtribuido)}
                      {orcamento > 0 && (
                        <span
                          className={`ml-1.5 text-[11px] font-medium ${
                            overBudget
                              ? 'text-[#D94E34]'
                              : nearBudget
                                ? 'text-amber-600'
                                : 'text-[#5A5E66]'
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
                        overBudget
                          ? 'bg-[#D94E34]'
                          : nearBudget
                            ? 'bg-amber-500'
                            : 'bg-[#1E1E1E]'
                      }`}
                      style={{ width: `${Math.min(widthPct, 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <h3 className="text-sm font-bold text-[#1E1E1E] mb-4">Gastos por Categoria</h3>
          <div className="space-y-3">
            {resumo.porCategoria.filter((c) => c.total > 0).length === 0 ? (
              <p className="text-xs text-[#5A5E66] py-6 text-center">
                Nenhuma despesa com valor lançada neste período.
              </p>
            ) : (
              resumo.porCategoria
                .filter((c) => c.total > 0)
                .map((cat) => {
                  const widthPct = Math.max((cat.total / maxCat) * 100, 4);
                  return (
                    <div key={cat.categoriaId}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[#1E1E1E] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block"
                            style={{ backgroundColor: cat.cor }}
                          />
                          {cat.nome}
                        </span>
                        <span className="font-bold text-[#1E1E1E]">{formatCurrency(cat.total)}</span>
                      </div>
                      <div className="h-2 w-full bg-[#F8F9FA] border border-[#E2E8F0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#D94E34] rounded-full transition-all duration-300"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
