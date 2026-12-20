const SUPABASE_URL = "https://ojrwbtojqnjgzayonrzh.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_mDXMOmU637XnoU3Um2-TgA_ILeZQc9-";

window.wyomingSupabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);