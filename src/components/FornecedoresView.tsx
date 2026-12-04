import React, { useMemo, useState } from 'react';
import { Plus, Search, Edit2, Trash2, Power, X, Building2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Fornecedor } from '../types/financeiro';

export const FornecedoresView: React.FC = () => {
  const {
    fornecedores,
    categorias,
    despesas,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const [busca, setBusca] = useState('');
  const [filtroCat, setFiltroCat] = useState('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Fornecedor | null>(null);

  const [nome, setNome] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [contato, setContato] = useState('');
  const [email, setEmail] = useState('');
  const [documento, setDocumento] = useState('');
  const [dadosPagamento, setDadosPagamento] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);

  const canManage = hasPerm('fornecedores_gerenciar');
  const catMap = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return fornecedores
      .filter((f) => (filtroCat === 'todos' ? true : f.categoria_id === filtroCat))
      .filter((f) => {
        if (!q) return true;
        return (
          f.nome.toLowerCase().includes(q) ||
          (f.email ?? '').toLowerCase().includes(q) ||
          (f.contato ?? '').toLowerCase().includes(q) ||
          (f.documento ?? '').toLowerCase().includes(q)
        );
      });
  }, [fornecedores, filtroCat, busca]);

  const openModal = (forn?: Fornecedor) => {
    if (forn) {
      setEditing(forn);
      setNome(forn.nome);
      setCategoriaId(forn.categoria_id ?? '');
      setContato(forn.contato ?? '');
      setEmail(forn.email ?? '');
      setDocumento(forn.documento ?? '');
      setDadosPagamento(forn.dados_pagamento ?? '');
      setObservacoes(forn.observacoes ?? '');
    } else {
      setEditing(null);
      setNome('');
      setCategoriaId(categorias[0]?.id ?? '');
      setContato('');
      setEmail('');
      setDocumento('');
      setDadosPagamento('');
      setObservacoes('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    setSaving(true);
    try {
      const payload = {
        nome: nome.trim(),
        categoria_id: categoriaId || null,
        contato: contato.trim() || null,
        email: email.trim() || null,
        documento: documento.trim() || null,
        dados_pagamento: dadosPagamento.trim() || null,
        observacoes: observacoes.trim() || null,
      };

      if (editing) {
        const { error } = await supabase
          .from('fornecedores')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw error;
        await registrarAuditoria('fornecedores', 'editar', editing.id, { nome: payload.nome });
      } else {
        const { data, error } = await supabase
          .from('fornecedores')
          .insert({ ...payload, ativo: true })
          .select('id')
          .single();
        if (error) throw error;
        await registrarAuditoria('fornecedores', 'criar', data.id, { nome: payload.nome });
      }
      await refreshAll();
      setModalOpen(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao salvar fornecedor.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (forn: Fornecedor) => {
    const { error } = await supabase
      .from('fornecedores')
      .update({ ativo: !forn.ativo })
      .eq('id', forn.id);
    if (error) {
      alert(error.message);
      return;
    }
    await registrarAuditoria('fornecedores', forn.ativo ? 'inativar' : 'ativar', forn.id, {
      nome: forn.nome,
    });
    await refreshAll();
  };

  const handleDelete = async (forn: Fornecedor) => {
    const vinculados = despesas.filter((d) => d.fornecedor_id === forn.id).length;
    if (vinculados > 0) {
      alert(
        `O fornecedor "${forn.nome}" possui ${vinculados} despesa(s) vinculada(s). Use a opção de Inativar para preservar o histórico.`
      );
      return;
    }
    if (!window.confirm(`Excluir definitivamente o fornecedor "${forn.nome}"?`)) return;
    const { error } = await supabase.from('fornecedores').delete().eq('id', forn.id);
    if (error) {
      alert(error.message);
      return;
    }
    await registrarAuditoria('fornecedores', 'excluir', forn.id, { nome: forn.nome });
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E1E1E]">Fornecedores</h2>
          <p className="text-xs text-[#5A5E66]">
            Cadastro integrado diretamente aos lançamentos de despesas ({fornecedores.length} cadastrado(s))
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md transition-colors"
          >
            <Plus className="w-4 h-4" />
            Novo Fornecedor
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#5A5E66] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar fornecedor, e-mail, contato, CNPJ/CPF..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F9FA] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34] focus:bg-white"
          />
        </div>
        <select
          value={filtroCat}
          onChange={(e) => setFiltroCat(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
        >
          <option value="todos">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Fornecedor</th>
                <th className="py-3 px-4 text-left font-semibold">Categoria Padrão</th>
                <th className="py-3 px-4 text-left font-semibold">Contato / E-mail</th>
                <th className="py-3 px-4 text-left font-semibold">Dados Pagamento / PIX</th>
                <th className="py-3 px-4 text-left font-semibold">Status</th>
                {canManage && <th className="py-3 px-4 text-right font-semibold">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {lista.map((f) => {
                const cat = catMap.get(f.categoria_id ?? '');
                return (
                  <tr key={f.id} className="hover:bg-[#F8F9FA]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#5A5E66] shrink-0" />
                        <div>
                          <div className="font-semibold text-[#1E1E1E]">{f.nome}</div>
                          {f.documento && (
                            <div className="text-[11px] text-[#5A5E66]">{f.documento}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {cat ? (
                        <span className="inline-flex items-center gap-1.5 text-[#1E1E1E]">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: cat.cor }}
                          />
                          {cat.nome}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#1E1E1E]">{f.contato || '—'}</div>
                      <div className="text-[11px] text-[#5A5E66]">{f.email || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-[#5A5E66]">{f.dados_pagamento || '—'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${
                          f.ativo
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-[#5A5E66] border border-[#E2E8F0]'
                        }`}
                      >
                        {f.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openModal(f)}
                            title="Editar"
                            className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#1E1E1E]"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleAtivo(f)}
                            title={f.ativo ? 'Inativar' : 'Reativar'}
                            className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#1E1E1E]"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(f)}
                            title="Excluir"
                            className="p-1.5 rounded hover:bg-red-50 text-[#5A5E66] hover:text-[#D94E34]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Fornecedor */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-lg shadow-xl overflow-hidden">
            <div className="bg-[#1E1E1E] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#D94E34]">
              <h3 className="text-sm font-semibold text-white">
                {editing ? 'Editar Fornecedor' : 'Novo Fornecedor'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Nome / Razão Social *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Categoria Padrão
                  </label>
                  <select
                    value={categoriaId}
                    onChange={(e) => setCategoriaId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
                  >
                    <option value="">Sem categoria</option>
                    {categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    CNPJ / CPF
                  </label>
                  <input
                    type="text"
                    value={documento}
                    onChange={(e) => setDocumento(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={contato}
                    onChange={(e) => setContato(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">E-mail</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Chave PIX / Dados Bancários
                  </label>
                  <input
                    type="text"
                    value={dadosPagamento}
                    onChange={(e) => setDadosPagamento(e.target.value)}
                    placeholder="Ex.: PIX CNPJ 00.000.000/0001-00"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Observações
                  </label>
                  <textarea
                    rows={2}
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#5A5E66] border border-[#E2E8F0] rounded-md"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md"
                >
                  {saving ? 'Salvando...' : 'Salvar Fornecedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
