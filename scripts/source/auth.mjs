// Signs a dedicated Data Mage account in to Supabase and gives back an rpc() caller.
// Uses the public anon key plus that account's email and password, never a service-role key.
export async function signIn({ url, anonKey, email, password }) {
  const base = url.replace(/\/$/, '');
  const response = await fetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: anonKey, 'content-type': 'application/json' }, body: JSON.stringify({ email, password })
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.access_token) throw new Error(`Sign-in failed (HTTP ${response.status}). Check the automation account's email and password.`);
  const token = body.access_token;
  const rpc = async function rpc(name, payload) {
    const r = await fetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: anonKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${name}: ${data?.message ?? `HTTP ${r.status}`}`);
    return data;
  };
  rpc.token = token;
  return rpc;
}
