// lib/auth/require-role.ts
// Cek login + role di sisi server untuk route /api (middleware tidak menjaga /api)
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canAccess } from "@/lib/roles";

export type HasilCekRole =
  | { ok: true; role: string }
  | { ok: false; status: number; message: string };

export async function requireRole(allowedRoles: string[]): Promise<HasilCekRole> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, message: "Belum login" };

  const { data: staff } = await supabaseAdmin
    .from("staff")
    .select("role")
    .eq("auth_user_id", user.id)
    .single();

  if (!staff || !canAccess(staff.role, allowedRoles)) {
    return { ok: false, status: 403, message: "Tidak punya akses" };
  }
  return { ok: true, role: staff.role };
}