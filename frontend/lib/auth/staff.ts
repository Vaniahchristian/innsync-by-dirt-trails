import { cookies } from "next/headers";
import { supabaseConfig } from "@/lib/config";

export async function staffSession() {
  const token = (await cookies()).get("innsync_staff_access")?.value;
  if (!token || !supabaseConfig.url || !supabaseConfig.key) return null;
  const headers = { apikey: supabaseConfig.key, Authorization: `Bearer ${token}` };
  try {
    const userResponse = await fetch(`${supabaseConfig.url}/auth/v1/user`, { headers, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!userResponse.ok) return null;
    const user = await userResponse.json();
    const membership = await fetch(`${supabaseConfig.url}/rest/v1/staff_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`, {
      headers, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!membership.ok || !(await membership.json()).length) return null;
    return { id: user.id as string, email: user.email as string };
  } catch {
    return null;
  }
}
