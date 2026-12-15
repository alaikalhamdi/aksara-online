"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentPengurus } from "@/lib/admin-auth";
import { writeAdminLog } from "@/lib/admin-log";

export type AuthFormState =
  | { status: "idle" }
  | { status: "error"; message: string; email?: string }
  | { status: "ok"; message: string; changedAt: number };

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

async function verifyCredentials(
  email: string,
  password: string,
): Promise<boolean> {
  const { supabaseUrl, supabasePublishableKey } = publicEnv();
  const stateless = createSupabaseClient(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await stateless.auth.signInWithPassword({
    email,
    password,
  });
  return Boolean(!error && data.user);
}

export async function signInAdmin(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return {
      status: "error",
      message: "Email dan kata sandi wajib diisi.",
      email,
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return { status: "error", message: "Email atau kata sandi salah.", email };
    }

    const { data: member, error: memberError } = await createAdminClient()
      .from("club_members")
      .select("id")
      .eq("user_id", data.user.id)
      .eq("role", "pengurus")
      .is("ended_on", null)
      .maybeSingle();

    if (memberError) {
      await supabase.auth.signOut();
      return {
        status: "error",
        message: "Gagal memeriksa status pengurus.",
        email,
      };
    }

    if (!member) {
      await supabase.auth.signOut();
      return {
        status: "error",
        message: "Akun ini tidak memiliki akses pengurus aktif.",
        email,
      };
    }
  } catch (err) {
    console.error("signInAdmin failed", err);
    return {
      status: "error",
      message: "Gagal memproses masuk. Coba lagi.",
      email,
    };
  }

  redirect("/admin");
}

export async function signOutAdmin() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (err) {
    console.error("signOutAdmin failed", err);
  }
  redirect("/admin/login");
}

export async function changeOwnPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  let pengurus;
  try {
    pengurus = await getCurrentPengurus();
  } catch (err) {
    console.error("changeOwnPassword session lookup failed", err);
    return {
      status: "error",
      message: "Terjadi kesalahan saat memperbarui kata sandi. Coba lagi.",
    };
  }

  if (!pengurus) {
    return {
      status: "error",
      message: "Sesi berakhir. Silakan masuk lagi.",
    };
  }
  if (!pengurus.email) {
    return {
      status: "error",
      message: "Email akun tidak ditemukan.",
    };
  }

  if (!currentPassword) {
    return { status: "error", message: "Masukkan kata sandi saat ini." };
  }
  if (
    newPassword.length < MIN_PASSWORD_LENGTH ||
    newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return {
      status: "error",
      message: `Kata sandi baru harus ${MIN_PASSWORD_LENGTH} sampai ${MAX_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (newPassword !== confirmPassword) {
    return {
      status: "error",
      message: "Konfirmasi kata sandi baru tidak cocok.",
    };
  }
  if (newPassword === currentPassword) {
    return {
      status: "error",
      message: "Kata sandi baru harus berbeda dari kata sandi saat ini.",
    };
  }

  try {
    const valid = await verifyCredentials(pengurus.email, currentPassword);
    if (!valid) {
      return { status: "error", message: "Kata sandi saat ini salah." };
    }

    const { error: updateError } =
      await createAdminClient().auth.admin.updateUserById(pengurus.userId, {
        password: newPassword,
      });

    if (updateError) {
      return {
        status: "error",
        message: "Gagal memperbarui kata sandi. Coba lagi.",
      };
    }
  } catch (err) {
    console.error("changeOwnPassword failed", err);
    return {
      status: "error",
      message: "Terjadi kesalahan saat memperbarui kata sandi. Coba lagi.",
    };
  }

  let refreshFailed = false;
  try {
    // Refresh the active session cookie with the new password so the user stays signed in.
    const supabase = await createClient();
    const { error: refreshError } = await supabase.auth.signInWithPassword({
      email: pengurus.email,
      password: newPassword,
    });
    if (refreshError) {
      console.error("changeOwnPassword session refresh failed", refreshError);
      refreshFailed = true;
    }
  } catch (refreshErr) {
    console.error("changeOwnPassword session refresh threw", refreshErr);
    refreshFailed = true;
  }

  try {
    await writeAdminLog({
      actorId: pengurus.memberId,
      action: "change_password",
      targetTable: "club_members",
      targetId: pengurus.memberId,
    });
  } catch (logErr) {
    console.error("changeOwnPassword audit log failed", logErr);
  }

  if (refreshFailed) {
    return {
      status: "ok",
      message:
        "Kata sandi berhasil diperbarui. Silakan masuk kembali dengan kata sandi baru.",
      changedAt: Date.now(),
    };
  }

  return {
    status: "ok",
    message: "Kata sandi berhasil diperbarui.",
    changedAt: Date.now(),
  };
}
