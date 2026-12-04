import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!supabaseUrl || !supabaseKey) {
  console.error('Variáveis VITE_SUPABASE_URL ou VITE_SUPABASE_PUBLISHABLE_KEY não configuradas.');
}

/**
 * Cliente Supabase isolado no schema `rm_financeiro`.
 * Todos os queries e RPCs operam exclusivamente dentro deste schema,
 * sem interferir com outros projetos que compartilhem o mesmo banco.
 */
export const supabase = createClient(supabaseUrl, supabaseKey, {
  db: {
    schema: 'rm_financeiro',
  },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'rm-financeiro-auth-v1',
  },
});

export const STORAGE_BUCKET = 'rm-financeiro-anexos';
