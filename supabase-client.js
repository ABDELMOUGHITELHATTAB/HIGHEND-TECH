// HIGHEND TECH — public browser client. Never place a service_role/secret key here.
(() => {
  const SUPABASE_URL = "https://iwfrefxefnrirgfwdief.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_w_9OOnUiqt3_09kumf0fNw_VnWPACLm";

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    console.error("[HIGHEND TECH] Supabase SDK could not be loaded.");
    window.HT_SUPABASE_READY = Promise.resolve({ ok: false, reason: "sdk_unavailable" });
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  window.HT_SUPABASE = client;
  window.HT_SUPABASE_READY = client
    .from("store_settings")
    .select("store_name,currency,default_shipping_fee,free_shipping_threshold,whatsapp_phone")
    .eq("id", 1)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error) {
        console.error("[HIGHEND TECH] Supabase connection check failed:", error.message);
        return { ok: false, reason: error.message };
      }
      window.HT_STORE_SETTINGS = data || null;
      return { ok: true, settings: data || null };
    })
    .catch(error => {
      console.error("[HIGHEND TECH] Supabase connection check failed:", error);
      return { ok: false, reason: "network_error" };
    });
})();