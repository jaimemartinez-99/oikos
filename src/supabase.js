import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabaseReady = Boolean(url && key)
// Un cliente inerte evita errores durante la demo local sin exponer claves ficticias.
export const supabase = supabaseReady ? createClient(url, key, { db: { schema: 'public' } }) : null
