import { supabase } from '../lib/supabase';
import type {
  CentroCusto,
  Despesa,
  TipoNotificacao,
  UsuarioSistema,
} from '../types/financeiro';
import { formatCurrency } from './formatters';

interface SyncParams {
  despesa: Pick<
    Despesa,
    | 'id'
    | 'descricao'
    | 'valor_liquido'
    | 'status'
    | 'centro_custo_id'
    | 'solicitante'
    | 'solicitante_usuario_id'
    | 'aprovador_usuario_id'
    | 'pagador_usuario_id'
    | 'motivo_devolucao'
  >;
  remetenteId: string | null;
  centrosCusto: CentroCusto[];
  usuarios: UsuarioSistema[];
  motivoOverride?: string | null;
  isRedirecionamento?: boolean;
}

/**
 * Resolve todas as notificações abertas da despesa e cria a próxima
 * notificação automática de acordo com o status e regras do setor.
 */
export async function sincronizarNotificacoesDespesa(params: SyncParams): Promise<void> {
  const { despesa, remetenteId, centrosCusto, usuarios, motivoOverride, isRedirecionamento } =
    params;

  // 1. Resolve notificacoes pendentes anteriores desta despesa
  await supabase
    .from('notificacoes')
    .update({
      resolvida: true,
      resolvida_em: new Date().toISOString(),
      lida: true,
    })
    .eq('despesa_id', despesa.id)
    .eq('resolvida', false);

  if (despesa.status === 'Pago' || despesa.status === 'Cancelado') {
    return;
  }

  const centro = centrosCusto.find((c) => c.id === despesa.centro_custo_id);
  const usuariosVisiveisAtivos = usuarios.filter((u) => u.ativo && !u.oculto);
  const gerenteFallback =
    usuariosVisiveisAtivos.find((u) => u.nivel === 'gerente')?.id ??
    usuariosVisiveisAtivos[0]?.id ??
    null;

  let destinatarioId: string | null = null;
  let tipo: TipoNotificacao = 'aguardando_aprovacao';
  let titulo = '';
  let mensagem = '';

  const valorFmt = formatCurrency(despesa.valor_liquido);

  if (despesa.status === 'Solicitado') {
    destinatarioId =
      despesa.aprovador_usuario_id ??
      centro?.aprovador_padrao_id ??
      centro?.triagem_usuario_id ??
      gerenteFallback;
    tipo = isRedirecionamento ? 'redirecionado' : 'aguardando_aprovacao';
    titulo = isRedirecionamento
      ? 'Despesa redirecionada para você'
      : 'Nova solicitação aguardando aprovação';
    mensagem = `${despesa.descricao} (${valorFmt}) — Solicitado por ${despesa.solicitante}.`;
  } else if (despesa.status === 'Aprovado') {
    destinatarioId =
      despesa.pagador_usuario_id ??
      centro?.pagador_padrao_id ??
      centro?.triagem_usuario_id ??
      gerenteFallback;
    tipo = isRedirecionamento ? 'redirecionado' : 'aguardando_pagamento';
    titulo = isRedirecionamento
      ? 'Pagamento redirecionado para você'
      : 'Despesa aprovada aguardando pagamento';
    mensagem = `${despesa.descricao} (${valorFmt}) está aprovada e pronta para pagamento.`;
  } else if (despesa.status === 'Devolvido') {
    destinatarioId =
      despesa.solicitante_usuario_id ??
      usuariosVisiveisAtivos.find(
        (u) => u.nome.toLowerCase() === despesa.solicitante.trim().toLowerCase()
      )?.id ??
      gerenteFallback;
    tipo = 'devolvido_correcao';
    titulo = 'Despesa devolvida para correção';
    const motivo = motivoOverride || despesa.motivo_devolucao || 'Verifique os dados informados.';
    mensagem = `${despesa.descricao} (${valorFmt}) — Motivo: ${motivo}`;
  }

  if (!destinatarioId) return;

  await supabase.from('notificacoes').insert({
    destinatario_usuario_id: destinatarioId,
    remetente_usuario_id: remetenteId,
    despesa_id: despesa.id,
    tipo,
    titulo,
    mensagem,
    urgente: despesa.status === 'Devolvido',
  });
}
