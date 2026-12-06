import React, { useState } from 'react';
import { Plus, Power, Users, Wallet, Edit2, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { CentroCusto } from '../types/financeiro';
import { formatCurrency } from '../utils/formatters';

export const ConfiguracoesView: React.FC = () => {
  const {
    categorias,
    formasPagamento,
    centrosCusto,
    participantes,
    usuarios,
    despesas,
    despesaRateios,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const canEdit = hasPerm('configuracoes_editar');
  const canConfigFluxo = hasPerm('fluxo_setor_configurar') || canEdit;

  const [novaCategoria, setNovaCategoria] = useState('');
  const [novaCatCor, setNovaCatCor] = useState('#D94E34');
  const [novaForma, setNovaForma] = useState('');
  const [novoCentro, setNovoCentro] = useState('');
  const [novoPartNome, setNovoPartNome] = useState('');
  const [novoPartCargo, setNovoPartCargo] = useState('');

  const usuariosAtivos = usuarios.filter((u) => u.ativo && !u.oculto);

  const addCategoria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaCategoria.trim()) return;
    const { data, error } = await supabase
      .from('categorias')
      .insert({
        nome: novaCategoria.trim(),
        cor: novaCatCor,
        ordem: categorias.length + 1,
      })
      .select('id')
      .single();
    if (error) return alert(error.message);
    await registrarAuditoria('categorias', 'criar', data.id, { nome: novaCategoria.trim() });
    setNovaCategoria('');
    await refreshAll();
  };

  const updateCategoriaOrcamento = async (id: string, val: string) => {
    const num = Number(val.replace(',', '.')) || 0;
    const { error } = await supabase
      .from('categorias')
      .update({ orcamento_mensal: num })
      .eq('id', id);
    if (error) return alert(error.message);
    await refreshAll();
  };

  const addForma = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaForma.trim()) return;
    const { data, error } = await supabase
      .from('formas_pagamento')
      .insert({ nome: novaForma.trim(), ordem: formasPagamento.length + 1 })
      .select('id')
      .single();
    if (error) return alert(error.message);
    await registrarAuditoria('formas_pagamento', 'criar', data.id, { nome: novaForma.trim() });
    setNovaForma('');
    await refreshAll();
  };

  const addCentro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoCentro.trim()) return;
    const { data, error } = await supabase
      .from('centros_custo')
      .insert({
        nome: novoCentro.trim(),
        is_geral_rateio: false,
        percentual_rateio_padrao: 0,
        ordem: centrosCusto.length + 1,
      })
      .select('id')
      .single();
    if (error) return alert(error.message);
    await registrarAuditoria('centros_custo', 'criar', data.id, { nome: novoCentro.trim() });
    setNovoCentro('');
    await refreshAll();
  };

  const updateCentroFluxo = async (
    centro: CentroCusto,
    patch: Partial<
      Pick<
        CentroCusto,
        'nome' | 'triagem_usuario_id' | 'aprovador_padrao_id' | 'pagador_padrao_id' | 'orcamento_mensal'
      >
    >
  ) => {
    const { error } = await supabase.from('centros_custo').update(patch).eq('id', centro.id);
    if (error) return alert(error.message);
    await registrarAuditoria('centros_custo', 'config_fluxo', centro.id, {
      setor: centro.nome,
      ...patch,
    });
    await refreshAll();
  };

  const handleRenameCentro = async (centro: CentroCusto) => {
    const novoNome = window.prompt(`Novo nome para o setor "${centro.nome}":`, centro.nome);
    if (!novoNome || !novoNome.trim() || novoNome.trim() === centro.nome) return;
    await updateCentroFluxo(centro, { nome: novoNome.trim() });
  };

  const handleDeleteCentro = async (centro: CentroCusto) => {
    const despVinculadas = despesas.filter((d) => d.centro_custo_id === centro.id);
    const rateiosVinculados = despesaRateios.filter((r) => r.centro_custo_id === centro.id);
    const totalVinculos = despVinculadas.length + rateiosVinculados.length;
    const valorImpactado = despVinculadas.reduce(
      (acc, d) => acc + Number(d.valor_liquido || 0),
      0
    );

    if (totalVinculos > 0) {
      const confirmar = window.confirm(
        `ATENÇÃO: O setor "${centro.nome}" possui ${despVinculadas.length} despesa(s) direta(s) (${formatCurrency(valorImpactado)}) e ${rateiosVinculados.length} linha(s) de rateio vinculada(s).\n\n` +
          `Recomenda-se apenas INATIVAR o setor para preservar o histórico financeiro.\n\n` +
          `Se continuar com a exclusão, esses lançamentos ficarão sem setor definido. Deseja excluir mesmo assim?`
      );
      if (!confirmar) return;
    } else {
      if (!window.confirm(`Deseja excluir definitivamente o setor "${centro.nome}"?`)) return;
    }

    const { error } = await supabase.from('centros_custo').delete().eq('id', centro.id);
    if (error) return alert(`Erro ao excluir setor: ${error.message}`);
    await registrarAuditoria('centros_custo', 'excluir', centro.id, {
      nome: centro.nome,
      despesas_vinculadas: despVinculadas.length,
    });
    await refreshAll();
  };

  const addParticipante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoPartNome.trim()) return;
    const { data, error } = await supabase
      .from('participantes')
      .insert({
        nome: novoPartNome.trim(),
        cargo_setor: novoPartCargo.trim() || null,
      })
      .select('id')
      .single();
    if (error) return alert(error.message);
    await registrarAuditoria('participantes', 'criar', data.id, { nome: novoPartNome.trim() });
    setNovoPartNome('');
    setNovoPartCargo('');
    await refreshAll();
  };

  const toggleItem = async (
    table: 'categorias' | 'formas_pagamento' | 'centros_custo' | 'participantes',
    id: string,
    ativoAtual: boolean
  ) => {
    const { error } = await supabase.from(table).update({ ativo: !ativoAtual }).eq('id', id);
    if (error) return alert(error.message);
    await refreshAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#1E1E1E]">Configurações do Sistema</h2>
        <p className="text-xs text-[#5A5E66]">
          Parâmetros globais, orçamento mensal e regras padrão de fluxo por setor
        </p>
      </div>

      {/* Regras de Fluxo e Orcamento por Setor */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D94E34]" />
            <div>
              <h3 className="text-sm font-bold text-[#1E1E1E]">
                Fluxo Padrão &amp; Orçamento por Setor
              </h3>
              <p className="text-xs text-[#5A5E66]">
                Defina para quem caem automaticamente as solicitações, aprovações e pagamentos de cada setor
              </p>
            </div>
          </div>

          {canEdit && (
            <form onSubmit={addCentro} className="flex gap-2">
              <input
                type="text"
                value={novoCentro}
                onChange={(e) => setNovoCentro(e.target.value)}
                placeholder="Novo setor / centro de custo..."
                className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Criar Setor
              </button>
            </form>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold">Setor</th>
                <th className="py-2.5 px-3 text-left font-semibold">Triagem Padrão (Entrada)</th>
                <th className="py-2.5 px-3 text-left font-semibold">Aprovador Padrão</th>
                <th className="py-2.5 px-3 text-left font-semibold">Pagador Padrão</th>
                <th className="py-2.5 px-3 text-right font-semibold">Orçamento Mensal (R$)</th>
                <th className="py-2.5 px-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {centrosCusto.map((c) => (
                <tr key={c.id} className="hover:bg-[#F8F9FA]/70">
                  <td className="py-2.5 px-3 font-semibold text-[#1E1E1E]">
                    <span className={!c.ativo ? 'line-through text-[#94A3B8]' : ''}>{c.nome}</span>
                    {c.is_geral_rateio && (
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#F8F9FA] border border-[#E2E8F0] text-[#5A5E66]">
                        Rateio Geral
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      disabled={!canConfigFluxo}
                      value={c.triagem_usuario_id ?? ''}
                      onChange={(e) =>
                        updateCentroFluxo(c, { triagem_usuario_id: e.target.value || null })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded bg-white disabled:bg-slate-100"
                    >
                      <option value="">Gerência Geral (Padrão)</option>
                      {usuariosAtivos.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      disabled={!canConfigFluxo}
                      value={c.aprovador_padrao_id ?? ''}
                      onChange={(e) =>
                        updateCentroFluxo(c, { aprovador_padrao_id: e.target.value || null })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded bg-white disabled:bg-slate-100"
                    >
                      <option value="">Igual à Triagem / Gerência</option>
                      {usuariosAtivos.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      disabled={!canConfigFluxo}
                      value={c.pagador_padrao_id ?? ''}
                      onChange={(e) =>
                        updateCentroFluxo(c, { pagador_padrao_id: e.target.value || null })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded bg-white disabled:bg-slate-100"
                    >
                      <option value="">Gerência / Financeiro</option>
                      {usuariosAtivos.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      key={`cc-orc-${c.id}-${c.orcamento_mensal}`}
                      type="number"
                      min="0"
                      step="50"
                      disabled={!canEdit || c.is_geral_rateio}
                      defaultValue={c.orcamento_mensal || 0}
                      onBlur={(e) => {
                        const val = Number(e.target.value) || 0;
                        if (val !== Number(c.orcamento_mensal || 0)) {
                          updateCentroFluxo(c, { orcamento_mensal: val });
                        }
                      }}
                      className="w-28 px-2 py-1 text-xs text-right border border-[#E2E8F0] rounded bg-white disabled:bg-slate-100"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {canEdit && !c.is_geral_rateio && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRenameCentro(c)}
                          className="p-1 text-[#5A5E66] hover:text-[#1E1E1E]"
                          title="Renomear setor"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItem('centros_custo', c.id, c.ativo)}
                          className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                          title={c.ativo ? 'Inativar' : 'Reativar'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCentro(c)}
                          className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                          title="Excluir setor"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Categorias + Orcamento */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#D94E34]" />
            <h3 className="text-sm font-bold text-[#1E1E1E]">Categorias &amp; Teto Mensal</h3>
          </div>
          {canEdit && (
            <form onSubmit={addCategoria} className="flex gap-2">
              <input
                type="color"
                value={novaCatCor}
                onChange={(e) => setNovaCatCor(e.target.value)}
                className="w-8 h-8 p-0.5 border border-[#E2E8F0] rounded-md cursor-pointer"
              />
              <input
                type="text"
                value={novaCategoria}
                onChange={(e) => setNovaCategoria(e.target.value)}
                placeholder="Nova categoria..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {categorias.map((c) => (
              <li key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <span
                  className={`flex items-center gap-2 truncate ${
                    c.ativo ? 'text-[#1E1E1E]' : 'text-[#94A3B8] line-through'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.cor }} />
                  <span className="truncate">{c.nome}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    key={`cat-orc-${c.id}-${c.orcamento_mensal}`}
                    type="number"
                    min="0"
                    step="50"
                    disabled={!canEdit}
                    defaultValue={c.orcamento_mensal || 0}
                    title="Orçamento mensal (R$)"
                    onBlur={(e) => {
                      const val = Number(e.target.value) || 0;
                      if (val !== Number(c.orcamento_mensal || 0)) {
                        updateCategoriaOrcamento(c.id, e.target.value);
                      }
                    }}
                    className="w-20 px-1.5 py-1 text-[11px] text-right border border-[#E2E8F0] rounded"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => toggleItem('categorias', c.id, c.ativo)}
                      className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Formas de Pagamento */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#1E1E1E]">Formas de Pagamento</h3>
          {canEdit && (
            <form onSubmit={addForma} className="flex gap-2">
              <input
                type="text"
                value={novaForma}
                onChange={(e) => setNovaForma(e.target.value)}
                placeholder="Ex.: PIX, Boleto..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {formasPagamento.map((f) => (
              <li key={f.id} className="py-2 flex items-center justify-between text-xs">
                <span className={f.ativo ? 'text-[#1E1E1E]' : 'text-[#94A3B8] line-through'}>
                  {f.nome}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => toggleItem('formas_pagamento', f.id, f.ativo)}
                    className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Solicitantes & Participantes */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#1E1E1E]">
            Solicitantes &amp; Participantes
          </h3>
          {canEdit && (
            <form onSubmit={addParticipante} className="flex gap-1.5">
              <input
                type="text"
                value={novoPartNome}
                onChange={(e) => setNovoPartNome(e.target.value)}
                placeholder="Nome..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
              />
              <input
                type="text"
                value={novoPartCargo}
                onChange={(e) => setNovoPartCargo(e.target.value)}
                placeholder="Setor"
                className="w-24 px-2 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {participantes.map((p) => (
              <li key={p.id} className="py-2 flex items-center justify-between text-xs">
                <div className="truncate">
                  <span className={p.ativo ? 'text-[#1E1E1E] font-medium' : 'text-[#94A3B8] line-through'}>
                    {p.nome}
                  </span>
                  {p.cargo_setor && (
                    <span className="ml-1.5 text-[11px] text-[#5A5E66]">({p.cargo_setor})</span>
                  )}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => toggleItem('participantes', p.id, p.ativo)}
                    className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
