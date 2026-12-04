import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Shield,
  Edit2,
  Power,
  X,
  AlertCircle,
  CheckCircle2,
  EyeOff,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import {
  NIVEL_LABELS,
  PERMISSION_PRESETS,
  type NivelAcesso,
  type Permissoes,
  type UsuarioSistema,
} from '../types/financeiro';

const PERM_LABELS: { key: keyof Permissoes; label: string; group: string }[] = [
  { key: 'dashboard', label: 'Visualizar Dashboard', group: 'Geral' },
  { key: 'despesas_ver', label: 'Visualizar Despesas', group: 'Despesas' },
  { key: 'despesas_criar', label: 'Incluir Novas Despesas', group: 'Despesas' },
  { key: 'despesas_editar', label: 'Editar Despesas', group: 'Despesas' },
  { key: 'despesas_excluir', label: 'Excluir Despesas', group: 'Despesas' },
  { key: 'despesas_aprovar', label: 'Aprovar / Devolver Despesas', group: 'Fluxo' },
  { key: 'despesas_pagar', label: 'Marcar como Pago', group: 'Fluxo' },
  { key: 'despesas_redirecionar', label: 'Redirecionar Aprovador / Pagador', group: 'Fluxo' },
  { key: 'rateio_personalizado', label: 'Usar Rateio Diferenciado', group: 'Rateio' },
  { key: 'rateio_padrao_editar', label: 'Alterar Rateio Padrão', group: 'Rateio' },
  { key: 'fornecedores_ver', label: 'Visualizar Fornecedores', group: 'Cadastros' },
  { key: 'fornecedores_gerenciar', label: 'Adicionar/Editar/Excluir Fornecedores', group: 'Cadastros' },
  { key: 'categorias_criar', label: 'Criar Categorias no Lançamento', group: 'Cadastros' },
  { key: 'solicitantes_criar', label: 'Criar Solicitantes no Lançamento', group: 'Cadastros' },
  { key: 'fluxo_setor_configurar', label: 'Configurar Fluxo Padrão dos Setores', group: 'Sistema' },
  { key: 'notificacoes_gerir_todas', label: 'Monitorar Gargalos e Cobrar Pendências', group: 'Sistema' },
  { key: 'configuracoes_editar', label: 'Alterar Categorias, Formas e Setores', group: 'Sistema' },
  { key: 'usuarios_gerenciar', label: 'Gerenciar Usuários e Permissões', group: 'Sistema' },
  { key: 'auditoria_ver', label: 'Visualizar Logs de Auditoria', group: 'Sistema' },
];

export const AcessosView: React.FC = () => {
  const {
    usuarios,
    centrosCusto,
    currentUser,
    isMaster,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UsuarioSistema | null>(null);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [nivel, setNivel] = useState<Exclude<NivelAcesso, 'master_admin'>>('gestor_setor');
  const [setoresPermitidos, setSetoresPermitidos] = useState<string[]>([]);
  const [permissoes, setPermissoes] = useState<Permissoes>({ ...PERMISSION_PRESETS.gestor_setor });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const centrosReais = useMemo(
    () => centrosCusto.filter((c) => !c.is_geral_rateio && c.ativo),
    [centrosCusto]
  );

  // Nunca mostrar usuarios ocultos para quem nao eh master_admin
  const usuariosVisiveis = useMemo(
    () => usuarios.filter((u) => (isMaster ? true : !u.oculto && u.nivel !== 'master_admin')),
    [usuarios, isMaster]
  );

  const openModal = (u?: UsuarioSistema) => {
    setFeedback(null);
    if (u) {
      setEditing(u);
      setNome(u.nome);
      setEmail(u.email);
      setSenha('');
      setNivel(u.nivel === 'master_admin' ? 'gerente' : u.nivel);
      setSetoresPermitidos(u.setores_permitidos ?? []);
      setPermissoes({ ...PERMISSION_PRESETS.visualizador, ...u.permissoes });
    } else {
      setEditing(null);
      setNome('');
      setEmail('');
      setSenha('');
      setNivel('gestor_setor');
      setSetoresPermitidos([]);
      setPermissoes({ ...PERMISSION_PRESETS.gestor_setor });
    }
    setModalOpen(true);
  };

  const handleNivelChange = (nextNivel: Exclude<NivelAcesso, 'master_admin'>) => {
    setNivel(nextNivel);
    setPermissoes({ ...PERMISSION_PRESETS[nextNivel] });
  };

  const toggleSetor = (id: string) => {
    setSetoresPermitidos((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePerm = (key: keyof Permissoes) => {
    setPermissoes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!nome.trim() || !cleanEmail) return;

    setSaving(true);
    try {
      let authUserId = editing?.auth_user_id ?? null;

      // Se informou senha na criacao/edicao, tenta criar/atualizar usuario no Supabase Auth via Edge Function
      if (!editing && senha.trim().length >= 6) {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('rm-admin-users', {
          body: {
            action: 'create_user',
            email: cleanEmail,
            password: senha.trim(),
            nome: nome.trim(),
          },
        });

        if (fnErr) {
          // Caso a Edge Function ainda nao tenha sido implantada/configurada com Secret Key,
          // cria o pre-cadastro normalmente e avisa o administrador.
          console.warn('Edge Function rm-admin-users indisponível:', fnErr.message);
        } else if (fnData?.user_id) {
          authUserId = fnData.user_id;
        }
      }

      if (editing) {
        const { error } = await supabase
          .from('usuarios')
          .update({
            nome: nome.trim(),
            nivel: editing.nivel === 'master_admin' ? 'master_admin' : nivel,
            setores_permitidos: setoresPermitidos,
            permissoes,
          })
          .eq('id', editing.id);

        if (error) throw error;

        let passwordMsg = '';
        if (senha.trim().length > 0) {
          if (senha.trim().length < 6) {
            throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
          }
          const { data: fnData, error: fnErr } = await supabase.functions.invoke('rm-admin-users', {
            body: {
              action: 'update_password',
              usuario_id: editing.id,
              password: senha.trim(),
            },
          });
          if (fnErr || fnData?.error) {
            throw new Error(fnData?.error || fnErr?.message || 'Falha ao redefinir senha.');
          }
          passwordMsg = ' A senha foi redefinida e a sessão ativa foi encerrada.';
        }

        await registrarAuditoria('usuarios', 'editar_permissoes', editing.id, {
          email: cleanEmail,
          nivel,
          senha_redefinida: senha.trim().length >= 6,
        });
        setFeedback({
          type: 'ok',
          msg: `Permissões atualizadas em tempo real!${passwordMsg}`,
        });
      } else {
        const { data, error } = await supabase
          .from('usuarios')
          .insert({
            auth_user_id: authUserId,
            email: cleanEmail,
            nome: nome.trim(),
            nivel,
            oculto: false,
            ativo: true,
            setores_permitidos: setoresPermitidos,
            permissoes,
          })
          .select('id')
          .single();

        if (error) throw error;
        await registrarAuditoria('usuarios', 'criar', data.id, {
          email: cleanEmail,
          nivel,
        });

        setFeedback({
          type: 'ok',
          msg: authUserId
            ? 'Usuário criado com senha e permissões ativas!'
            : 'Usuário autorizado no sistema! Caso a Edge Function de criação direta não esteja ativa, ele poderá definir a senha na aba "Primeiro Acesso".',
        });
      }

      await refreshAll();
      setModalOpen(false);
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Erro ao salvar usuário.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleForceLogout = async (u: UsuarioSistema) => {
    if (!window.confirm(`Encerrar imediatamente a sessão ativa de "${u.nome}"?`)) return;
    setFeedback(null);
    try {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('rm-admin-users', {
        body: {
          action: 'force_logout',
          usuario_id: u.id,
        },
      });
      if (fnErr || fnData?.error) {
        throw new Error(fnData?.error || fnErr?.message || 'Erro ao encerrar sessão.');
      }
      await registrarAuditoria('usuarios', 'forcar_logout', u.id, { email: u.email });
      await refreshAll();
      setFeedback({
        type: 'ok',
        msg: `Sessão de ${u.nome} encerrada em todos os dispositivos.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Erro ao encerrar sessão.',
      });
    }
  };

  const handleToggleAtivo = async (u: UsuarioSistema) => {
    if (u.id === currentUser?.id) {
      alert('Você não pode desativar o seu próprio acesso.');
      return;
    }
    const { error } = await supabase
      .from('usuarios')
      .update({ ativo: !u.ativo })
      .eq('id', u.id);
    if (error) {
      alert(error.message);
      return;
    }
    await registrarAuditoria('usuarios', u.ativo ? 'bloquear' : 'ativar', u.id, {
      email: u.email,
    });
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E1E1E]">Acessos &amp; Permissões</h2>
          <p className="text-xs text-[#5A5E66]">
            Controle quem pode visualizar, lançar, editar, aprovar ou alterar configurações por área
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          Novo Usuário
        </button>
      </div>

      {feedback && !modalOpen && (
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

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Usuário</th>
                <th className="py-3 px-4 text-left font-semibold">Nível / Perfil</th>
                <th className="py-3 px-4 text-left font-semibold">Setores Permitidos</th>
                <th className="py-3 px-4 text-left font-semibold">Status</th>
                <th className="py-3 px-4 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {usuariosVisiveis.map((u) => {
                const setorNomes =
                  !u.setores_permitidos || u.setores_permitidos.length === 0
                    ? 'Todos os setores'
                    : u.setores_permitidos
                        .map((id) => centrosCusto.find((c) => c.id === id)?.nome)
                        .filter(Boolean)
                        .join(', ');

                return (
                  <tr key={u.id} className="hover:bg-[#F8F9FA]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-[#D94E34] shrink-0" />
                        <div>
                          <div className="font-semibold text-[#1E1E1E] flex items-center gap-1.5">
                            {u.nome}
                            {u.oculto && isMaster && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1E1E1E] text-white text-[10px]">
                                <EyeOff className="w-2.5 h-2.5" /> Invisível
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#5A5E66]">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex px-2.5 py-1 rounded bg-[#F8F9FA] border border-[#E2E8F0] font-semibold text-[#1E1E1E]">
                        {NIVEL_LABELS[u.nivel]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#5A5E66]">{setorNomes}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${
                          u.ativo
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-[#D94E34] border border-red-200'
                        }`}
                      >
                        {u.ativo ? 'Ativo' : 'Bloqueado'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal(u)}
                          title="Editar permissões"
                          className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#1E1E1E]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== currentUser?.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleForceLogout(u)}
                              title="Derrubar sessão ativa (Forçar Logout)"
                              className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#D94E34]"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleAtivo(u)}
                              title={u.ativo ? 'Bloquear acesso' : 'Reativar acesso'}
                              className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#D94E34]"
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Usuario & Permissoes */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-2xl shadow-xl my-8 overflow-hidden">
            <div className="bg-[#1E1E1E] text-white px-6 py-4 flex items-center justify-between border-b-2 border-[#D94E34]">
              <h3 className="text-sm font-semibold text-white">
                {editing ? `Editar Acesso — ${editing.nome}` : 'Cadastrar Novo Usuário'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {feedback && (
                <div
                  className={`p-3 rounded-md text-xs flex items-center gap-2 border ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{feedback.msg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    E-mail de acesso *
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editing)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1E1E1E] mb-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#D94E34]" />
                    {editing
                      ? 'Definir Nova Senha (opcional, mín. 6 caracteres)'
                      : 'Senha inicial (opcional, mín. 6 caracteres)'}
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder={
                      editing
                        ? 'Deixe em branco para manter a senha atual'
                        : 'Deixe vazio para o usuário criar'
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                  {editing && (
                    <p className="mt-1 text-[10px] text-[#5A5E66]">
                      Por segurança, a senha atual é criptografada e não pode ser exibida. Ao definir uma nova senha, qualquer sessão aberta deste usuário será encerrada na hora.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                    Nível Base (Preenche Permissões)
                  </label>
                  <select
                    value={nivel}
                    disabled={editing?.nivel === 'master_admin'}
                    onChange={(e) =>
                      handleNivelChange(e.target.value as Exclude<NivelAcesso, 'master_admin'>)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    <option value="gerente">Gerente Geral</option>
                    <option value="gestor_setor">Gestor de Setor</option>
                    <option value="operador">Operador Financeiro</option>
                    <option value="visualizador">Visualizador (Somente Leitura)</option>
                  </select>
                </div>
              </div>

              {/* Setores permitidos */}
              <div className="p-4 rounded-lg bg-[#F8F9FA] border border-[#E2E8F0]">
                <p className="text-xs font-bold text-[#1E1E1E] mb-1">
                  Restrição por Setor / Área
                </p>
                <p className="text-[11px] text-[#5A5E66] mb-3">
                  Se nenhum setor for marcado, o usuário terá acesso a todos os setores (padrão para Gerente). Marque setores específicos para restringir lançamentos e edições apenas àquela área.
                </p>
                <div className="flex flex-wrap gap-2">
                  {centrosReais.map((c) => {
                    const checked = setoresPermitidos.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleSetor(c.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                          checked
                            ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]'
                            : 'bg-white text-[#5A5E66] border-[#E2E8F0] hover:border-[#1E1E1E]'
                        }`}
                      >
                        {c.nome}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Matriz granular de permissoes */}
              <div>
                <p className="text-xs font-bold text-[#1E1E1E] mb-2">
                  Permissões Granulares
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {PERM_LABELS.map((p) => (
                    <label
                      key={p.key}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      <div>
                        <span className="text-xs font-medium text-[#1E1E1E] block">
                          {p.label}
                        </span>
                        <span className="text-[10px] text-[#5A5E66]">{p.group}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(permissoes[p.key])}
                        onChange={() => togglePerm(p.key)}
                        className="w-4 h-4 accent-[#D94E34]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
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
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md"
                >
                  {saving ? 'Salvando...' : 'Salvar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
