export const supabaseConfig = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") || "",
  key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
};

export const isLiveConfigured = Boolean(supabaseConfig.url && supabaseConfig.key);
