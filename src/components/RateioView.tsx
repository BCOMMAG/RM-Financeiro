import React, { useEffect, useMemo, useState } from 'react';
import { Save, CheckCircle2, AlertCircle, PieChart, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Despesa } from '../types/financeiro';
import { calcularResumoFinanceiro } from '../utils/rateio';
import { formatCurrency } from '../utils/formatters';

interface RateioViewProps {
  despesasFiltradas: Despesa[];
  tituloPeriodo: string;
}

export const RateioView: React.FC<RateioViewProps> = ({
  despesasFiltradas,
  tituloPeriodo,
}) => {
  const {
    centrosCusto,
    categorias,
    despesaRateios,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const resumo = useMemo(
    () => calcularResumoFinanceiro(despesasFiltradas, despesaRateios, centrosCusto, categorias),
    [despesasFiltradas, despesaRateios, centrosCusto, categorias]
  );

  const centrosRateaveis = useMemo(
    () => centrosCusto.filter((c) => !c.is_geral_rateio && c.ativo),
    [centrosCusto]
  );

  const [percentuais, setPercentuais] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  useEffect(() => {
    if (isDirty) return;
    const map: Record<string, string> = {};
    for (const c of centrosRateaveis) {
      map[c.id] = String(c.percentual_rateio_padrao ?? 0);
    }
    setPercentuais(map);
  }, [centrosRateaveis, isDirty]);

  const somaPercentuais = centrosRateaveis.reduce(
    (acc, c) => acc + (Number(String(percentuais[c.id] ?? 0).replace(',', '.')) || 0),
    0
  );

  const canEditPadrao = hasPerm('rateio_padrao_editar');

  const handleSavePadrao = async () => {
    setFeedback(null);
    if (Math.abs(somaPercentuais - 100) > 0.05) {
      setFeedback({
        type: 'err',
        msg: `A soma do Rateio Padrão precisa fechar em 100% (atual: ${somaPercentuais.toFixed(2)}%).`,
      });
      return;
    }

    setSaving(true);
    try {
      for (const c of centrosRateaveis) {
        const val = Number(String(percentuais[c.id] ?? 0).replace(',', '.')) || 0;
        const { error } = await supabase
          .from('centros_custo')
          .update({ percentual_rateio_padrao: val })
          .eq('id', c.id);
        if (error) throw error;
      }

      await registrarAuditoria('centros_custo', 'rateio_padrao', null, {
        percentuais,
      });
      setIsDirty(false);
      await refreshAll();
      setFeedback({ type: 'ok', msg: 'Configuração de Rateio Padrão salva e sincronizada!' });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Erro ao salvar rateio padrão.',
      });
    } finally {
      setSaving(false);
    }
  };

  const despesasDiferenciadas = useMemo(
    () =>
      despesasFiltradas.filter(
        (d) => d.modo_rateio === 'personalizado' && d.status !== 'Cancelado'
      ),
    [despesasFiltradas]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#1E1E1E]">Rateio &amp; Centros de Custo</h2>
        <p className="text-xs text-[#5A5E66]">
          Consolidação de despesas diretas, rateio padrão e rateios diferenciados &bull;{' '}
          <strong className="text-[#1E1E1E]">{tituloPeriodo}</strong>
        </p>
      </div>

      {/* Tabela Consolidada por Centro de Custo */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-[#D94E34]" />
            <h3 className="text-sm font-bold text-[#1E1E1E]">
              Demonstrativo de Rateio por Setor
            </h3>
          </div>
          <span className="text-xs text-[#5A5E66]">
            Base Rateio Geral: <strong className="text-[#1E1E1E]">{formatCurrency(resumo.totalGeralRateio)}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Centro de Custo / Setor</th>
                <th className="py-3 px-4 text-right font-semibold">% Rateio Padrão</th>
                <th className="py-3 px-4 text-right font-semibold">Despesas Diretas</th>
                <th className="py-3 px-4 text-right font-semibold">Parcela Rateio Geral</th>
                <th className="py-3 px-4 text-right font-semibold">Rateio Diferenciado</th>
                <th className="py-3 px-4 text-right font-semibold">Total Atribuído</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {resumo.porCentro.map((row) => (
                <tr key={row.centro.id} className="hover:bg-[#F8F9FA]/70">
                  <td className="py-3 px-4 font-semibold text-[#1E1E1E]">{row.centro.nome}</td>
                  <td className="py-3 px-4 text-right text-[#5A5E66]">{row.percentualPadrao}%</td>
                  <td className="py-3 px-4 text-right">{formatCurrency(row.diretas)}</td>
                  <td className="py-3 px-4 text-right">{formatCurrency(row.parcelaPadrao)}</td>
                  <td className="py-3 px-4 text-right">{formatCurrency(row.parcelaPersonalizada)}</td>
                  <td className="py-3 px-4 text-right font-bold text-[#1E1E1E]">
                    {formatCurrency(row.totalAtribuido)}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#F8F9FA] font-bold">
                <td className="py-3 px-4 text-[#1E1E1E]">Total Consolidado dos Setores</td>
                <td className="py-3 px-4 text-right">
                  {resumo.porCentro.reduce((a, r) => a + r.percentualPadrao, 0).toFixed(0)}%
                </td>
                <td className="py-3 px-4 text-right">
                  {formatCurrency(resumo.porCentro.reduce((a, r) => a + r.diretas, 0))}
                </td>
                <td className="py-3 px-4 text-right">
                  {formatCurrency(resumo.porCentro.reduce((a, r) => a + r.parcelaPadrao, 0))}
                </td>
                <td className="py-3 px-4 text-right">
                  {formatCurrency(
                    resumo.porCentro.reduce((a, r) => a + r.parcelaPersonalizada, 0)
                  )}
                </td>
                <td className="py-3 px-4 text-right text-[#D94E34]">
                  {formatCurrency(resumo.porCentro.reduce((a, r) => a + r.totalAtribuido, 0))}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Configuracao do Rateio Padrao + Participantes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">Configuração do Rateio Padrão</h3>
              <p className="text-xs text-[#5A5E66]">
                Percentual aplicado automaticamente em despesas marcadas como "Rateio Padrão"
              </p>
            </div>
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-md border ${
                Math.abs(somaPercentuais - 100) <= 0.05
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-red-50 text-[#D94E34] border-red-200'
              }`}
            >
              Soma: {somaPercentuais.toFixed(2)}%
            </span>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-md text-xs flex items-center gap-2 border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}

          <div className="space-y-2.5">
            {centrosRateaveis.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-4 p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0]"
              >
                <span className="text-xs font-semibold text-[#1E1E1E]">{c.nome}</span>
                <div className="relative w-28">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    disabled={!canEditPadrao}
                    value={percentuais[c.id] ?? '0'}
                    onChange={(e) => {
                      setIsDirty(true);
                      setPercentuais((prev) => ({ ...prev, [c.id]: e.target.value }));
                    }}
                    className="w-full px-3 py-1.5 pr-7 text-xs font-bold text-right border border-[#E2E8F0] rounded-md bg-white disabled:bg-slate-100 disabled:text-[#5A5E66]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5A5E66]">
                    %
                  </span>
                </div>
              </div>
            ))}
          </div>

          {canEditPadrao ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSavePadrao}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] disabled:opacity-60 rounded-md"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Salvando...' : 'Salvar Rateio Padrão'}
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-[#5A5E66] italic">
              Somente usuários com permissão de "Alterar Rateio Padrão" podem modificar estes percentuais.
            </p>
          )}
        </div>

        {/* Resumo por Pessoa / Participante e Rateios Diferenciados */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D94E34]" />
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">
                Rateio por Participantes / Pessoas
              </h3>
              <p className="text-xs text-[#5A5E66]">
                Despesas com divisão personalizada envolvendo pessoas específicas
              </p>
            </div>
          </div>

          {resumo.porParticipante.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5A5E66] border border-dashed border-[#E2E8F0] rounded-md">
              Nenhuma despesa com rateio por pessoa no período selecionado.
            </div>
          ) : (
            <div className="space-y-2">
              {resumo.porParticipante.map((p) => (
                <div
                  key={p.nome}
                  className="flex items-center justify-between p-2.5 rounded-md bg-[#F8F9FA] border border-[#E2E8F0]"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#1E1E1E]">{p.nome}</p>
                    <p className="text-[11px] text-[#5A5E66]">
                      Participa em {p.quantidade} lançamento(s)
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#1E1E1E]">
                    {formatCurrency(p.total)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {despesasDiferenciadas.length > 0 && (
            <div className="pt-2 border-t border-[#E2E8F0]">
              <p className="text-xs font-bold text-[#1E1E1E] mb-2">
                Lançamentos com Rateio Diferenciado ({despesasDiferenciadas.length})
              </p>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                {despesasDiferenciadas.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between text-xs py-1 px-2 rounded bg-[#F8F9FA]"
                  >
                    <span className="truncate text-[#1E1E1E]">{d.descricao}</span>
                    <span className="font-semibold text-[#D94E34] shrink-0 ml-2">
                      {formatCurrency(d.valor_liquido)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
