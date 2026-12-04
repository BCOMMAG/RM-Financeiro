import React, { useState } from 'react';
import { Plus, Power } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';

export const ConfiguracoesView: React.FC = () => {
  const {
    categorias,
    formasPagamento,
    centrosCusto,
    participantes,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const canEdit = hasPerm('configuracoes_editar');

  const [novaCategoria, setNovaCategoria] = useState('');
  const [novaCatCor, setNovaCatCor] = useState('#D94E34');
  const [novaForma, setNovaForma] = useState('');
  const [novoCentro, setNovoCentro] = useState('');
  const [novoPartNome, setNovoPartNome] = useState('');
  const [novoPartCargo, setNovoPartCargo] = useState('');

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
          Parâmetros globais compartilhados em todos os lançamentos e relatórios
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Categorias */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#1E1E1E]">Categorias de Despesa</h3>
          {canEdit && (
            <form onSubmit={addCategoria} className="flex gap-2">
              <input
                type="color"
                value={novaCatCor}
                onChange={(e) => setNovaCatCor(e.target.value)}
                className="w-9 h-9 p-0.5 border border-[#E2E8F0] rounded-md cursor-pointer"
              />
              <input
                type="text"
                value={novaCategoria}
                onChange={(e) => setNovaCategoria(e.target.value)}
                placeholder="Nova categoria..."
                className="flex-1 px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {categorias.map((c) => (
              <li key={c.id} className="py-2 flex items-center justify-between text-xs">
                <span className={`flex items-center gap-2 ${c.ativo ? 'text-[#1E1E1E]' : 'text-[#94A3B8] line-through'}`}>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.cor }} />
                  {c.nome}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => toggleItem('categorias', c.id, c.ativo)}
                    className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                    title={c.ativo ? 'Inativar' : 'Reativar'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                )}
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
                placeholder="Ex.: PIX, Boleto, Cartão Corporativo..."
                className="flex-1 px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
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

        {/* Centros de Custo / Setores */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#1E1E1E]">Centros de Custo / Setores</h3>
          {canEdit && (
            <form onSubmit={addCentro} className="flex gap-2">
              <input
                type="text"
                value={novoCentro}
                onChange={(e) => setNovoCentro(e.target.value)}
                placeholder="Novo setor ou área..."
                className="flex-1 px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {centrosCusto.map((c) => (
              <li key={c.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className={c.ativo ? 'text-[#1E1E1E] font-medium' : 'text-[#94A3B8] line-through'}>
                    {c.nome}
                  </span>
                  {c.is_geral_rateio && (
                    <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#F8F9FA] border border-[#E2E8F0] text-[#5A5E66]">
                      Base Rateio Padrão
                    </span>
                  )}
                </div>
                {canEdit && !c.is_geral_rateio && (
                  <button
                    type="button"
                    onClick={() => toggleItem('centros_custo', c.id, c.ativo)}
                    className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Participantes / Pessoas */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#1E1E1E]">
            Participantes / Sócios (para Rateio e Reembolsos)
          </h3>
          {canEdit && (
            <form onSubmit={addParticipante} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={novoPartNome}
                onChange={(e) => setNovoPartNome(e.target.value)}
                placeholder="Nome da pessoa..."
                className="flex-1 min-w-[140px] px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
              <input
                type="text"
                value={novoPartCargo}
                onChange={(e) => setNovoPartCargo(e.target.value)}
                placeholder="Cargo/Setor (opcional)"
                className="flex-1 min-w-[120px] px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </form>
          )}
          <ul className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
            {participantes.map((p) => (
              <li key={p.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className={p.ativo ? 'text-[#1E1E1E] font-medium' : 'text-[#94A3B8] line-through'}>
                    {p.nome}
                  </span>
                  {p.cargo_setor && (
                    <span className="ml-2 text-[11px] text-[#5A5E66]">({p.cargo_setor})</span>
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
