// Supabase Edge Function: rm-admin-users
// Permite que Gerentes ou Master Admin criem usuários diretamente com e-mail e senha
// no Supabase Auth sem expor a Service Role Key no frontend.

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

    // Cliente com o JWT do solicitante para validar quem está chamando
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

    // Verifica permissao no schema rm_financeiro usando client admin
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
    const { action, email, password, nome } = body;

    if (action === 'create_user') {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: String(email).trim().toLowerCase(),
        password: String(password),
        email_confirm: true,
        user_metadata: { nome: String(nome || '').trim() },
      });

      if (createErr) {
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
