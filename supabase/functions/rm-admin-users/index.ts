// Supabase Edge Function: rm-admin-users
// Permite que Gerentes ou Master Admin criem usuários, redefinam senhas
// e derrubem sessões ativas sem expor a Service Role Key no frontend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Token ausente.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: 'rm_financeiro' },
    });

    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Usuário não autenticado.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      db: { schema: 'rm_financeiro' },
    });

    const { data: callerProfile } = await adminClient
      .from('usuarios')
      .select('nivel, ativo, permissoes')
      .or(`auth_user_id.eq.${userData.user.id},email.eq.${userData.user.email}`)
      .eq('ativo', true)
      .maybeSingle();

    const canManage =
      callerProfile &&
      (callerProfile.nivel === 'master_admin' ||
        callerProfile.nivel === 'gerente' ||
        callerProfile.permissoes?.usuarios_gerenciar === true);

    if (!canManage) {
      return new Response(JSON.stringify({ error: 'Sem permissão para gerenciar usuários.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action, email, password, nome, usuario_id } = body;

    if (action === 'create_user') {
      const cleanEmail = String(email).trim().toLowerCase();
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password: String(password),
        email_confirm: true,
        user_metadata: { nome: String(nome || '').trim() },
      });

      if (createErr) {
        // Caso o usuario ja exista no Auth (ex.: de outro projeto no mesmo Supabase), vincula-o
        const { data: listData } = await adminClient.auth.admin.listUsers();
        const existing = listData?.users?.find(
          (u) => u.email?.toLowerCase() === cleanEmail
        );
        if (existing) {
          return new Response(JSON.stringify({ user_id: existing.id, already_existed: true }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: createErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ user_id: created.user?.id }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update_password' || action === 'force_logout') {
      const { data: target, error: targetErr } = await adminClient
        .from('usuarios')
        .select('id, email, nome, nivel, auth_user_id, session_version')
        .eq('id', usuario_id)
        .single();

      if (targetErr || !target) {
        return new Response(JSON.stringify({ error: 'Usuário não encontrado.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (target.nivel === 'master_admin' && callerProfile.nivel !== 'master_admin') {
        return new Response(JSON.stringify({ error: 'Operação não permitida.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let authUid = target.auth_user_id as string | null;

      if (action === 'update_password') {
        const cleanPass = String(password || '');
        if (cleanPass.length < 6) {
          return new Response(
            JSON.stringify({ error: 'A nova senha deve ter no mínimo 6 caracteres.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (authUid) {
          const { error: updErr } = await adminClient.auth.admin.updateUserById(authUid, {
            password: cleanPass,
          });
          if (updErr) {
            return new Response(JSON.stringify({ error: updErr.message }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          await adminClient.auth.admin.signOut(authUid, 'global');
        } else {
          // Tenta localizar pelo email ou criar no Auth se ainda nao existir
          const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
            email: String(target.email).trim().toLowerCase(),
            password: cleanPass,
            email_confirm: true,
            user_metadata: { nome: target.nome },
          });

          if (createErr) {
            // Se ja existia no Auth sem vinculo, busca na lista
            const { data: listData } = await adminClient.auth.admin.listUsers();
            const found = listData?.users?.find(
              (u) => u.email?.toLowerCase() === String(target.email).toLowerCase()
            );
            if (!found) {
              return new Response(JSON.stringify({ error: createErr.message }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              });
            }
            authUid = found.id;
            await adminClient.auth.admin.updateUserById(authUid, { password: cleanPass });
            await adminClient.auth.admin.signOut(authUid, 'global');
          } else {
            authUid = created.user?.id ?? null;
          }
        }
      } else if (action === 'force_logout' && authUid) {
        await adminClient.auth.admin.signOut(authUid, 'global');
      }

      const nextVersion = Number(target.session_version ?? 1) + 1;
      await adminClient
        .from('usuarios')
        .update({
          auth_user_id: authUid,
          session_version: nextVersion,
        })
        .eq('id', target.id);

      return new Response(
        JSON.stringify({ ok: true, session_version: nextVersion, auth_user_id: authUid }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Ação inválida.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
