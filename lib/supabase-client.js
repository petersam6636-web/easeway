import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const NOT_CONFIGURED_ERROR = {
  message:
    "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).",
};

function createFallbackQueryBuilder() {
  const result = { data: [], error: NOT_CONFIGURED_ERROR, count: 0 };
  const singleResult = { data: null, error: NOT_CONFIGURED_ERROR };

  const builder = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve, reject) => Promise.resolve(result).then(resolve, reject);
        }
        if (prop === "catch") {
          return (reject) => Promise.resolve(result).catch(reject);
        }
        if (prop === "finally") {
          return (onFinally) => Promise.resolve(result).finally(onFinally);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => Promise.resolve(singleResult);
        }
        return () => builder;
      },
    }
  );

  return builder;
}

function createFallbackChannel() {
  const channel = {
    on() {
      return channel;
    },
    subscribe() {
      return channel;
    },
    unsubscribe() {
      return Promise.resolve("ok");
    },
  };
  return channel;
}

/** @returns {import("@supabase/supabase-js").SupabaseClient} */
function createFallbackClient() {
  if (typeof window !== "undefined") {
    console.warn(NOT_CONFIGURED_ERROR.message);
  }

  return /** @type {import("@supabase/supabase-js").SupabaseClient} */ ({
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: NOT_CONFIGURED_ERROR,
      }),
      signInWithOAuth: async () => ({
        data: { provider: null, url: null },
        error: NOT_CONFIGURED_ERROR,
      }),
      signUp: async () => ({
        data: { user: null, session: null },
        error: NOT_CONFIGURED_ERROR,
      }),
      signOut: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({
        data: null,
        error: NOT_CONFIGURED_ERROR,
      }),
      updateUser: async () => ({
        data: { user: null },
        error: NOT_CONFIGURED_ERROR,
      }),
      exchangeCodeForSession: async () => ({
        data: { session: null, user: null },
        error: NOT_CONFIGURED_ERROR,
      }),
      verifyOtp: async () => ({
        data: { session: null, user: null },
        error: NOT_CONFIGURED_ERROR,
      }),
    },
    from: () => createFallbackQueryBuilder(),
    rpc: async () => ({ data: null, error: NOT_CONFIGURED_ERROR }),
    channel: () => createFallbackChannel(),
    removeChannel: async () => "ok",
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: NOT_CONFIGURED_ERROR }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
        remove: async () => ({ data: null, error: NOT_CONFIGURED_ERROR }),
      }),
    },
  });
}

/** @type {import("@supabase/supabase-js").SupabaseClient} */
export const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey)
    : createFallbackClient();