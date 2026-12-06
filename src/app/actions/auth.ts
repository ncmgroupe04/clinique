"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { STANDARD_INVOICE_SETTINGS } from "@/lib/invoice-defaults";
import { describeAuthError } from "@/lib/auth-errors";
import {
  signupSchema,
  loginSchema,
  type SignupState,
  type LoginState,
} from "@/lib/validations/auth";

export type { SignupState, LoginState };

export type ResetState =
  | { errors?: Record<string, string[]>; message?: string; success?: boolean }
  | undefined;

export type UnlockState = { message?: string; success?: boolean } | undefined;

export async function requestPasswordReset(
  _prev: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { errors: { email: ["Adresse e-mail invalide."] } };
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ticketordonnance.vercel.app";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/mot-de-passe-modifier`,
  });
  if (error) {
    return { message: "Envoi impossible. Réessayez dans un instant." };
  }
  await logAudit({
    action: "password_reset_requested",
    details: { email },
  });
  // Réponse identique même si l'adresse est inconnue (pas d'énumération de comptes).
  return {
    success: true,
    message: "Si cette adresse est connue, un lien de réinitialisation vient de lui être envoyé.",
  };
}

export async function signup(
  _prev: SignupState,
  formData: FormData,
): Promise<SignupState> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    structureName: formData.get("structureName"),
    fullName: formData.get("fullName"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
    headerText: formData.get("headerText") ?? "",
    confirmPassword: formData.get("confirmPassword") ?? "",
    planId: formData.get("planId") ?? "",
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const { email, password, structureName, fullName, address, phone, headerText, planId } = parsed.data;
  const admin = createServiceClient();

  // Même nom ET même téléphone = même structure : une inscription répétée
  // créerait une fiche en double. On ignore les structures sans profil
  // (brouillons d'inscriptions échouées) pour ne pas bloquer les autres.
  const normalizedPhone = phone.replace(/\D/g, "");
  const { data: homonyms } = await admin
    .from("structures")
    .select("id, phone, profiles(id)")
    .ilike("name", structureName)
    .eq("active", true);
  const duplicate = (homonyms ?? []).find(
    (s) =>
      Array.isArray(s.profiles) &&
      s.profiles.length > 0 &&
      String(s.phone ?? "").replace(/\D/g, "") === normalizedPhone,
  );
  if (duplicate) {
    return {
      message:
        "Une structure avec ce nom et ce téléphone existe déjà. Si c'est la vôtre, connectez-vous ou utilisez « Mot de passe oublié ». Sinon, précisez le nom (quartier, ville…).",
    };
  }

  // Ne pas révéler si une adresse est déjà enregistrée : on laisse Supabase
  // gérer le cas (identités vides) et on renvoie un message générique.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ticketordonnance.vercel.app";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${siteUrl}/connexion` } });
  if (!error && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { message: "Si cette adresse est éligible, un lien de confirmation a été envoyé." };
  }
  if (error || !data.user) {
    return { message: describeAuthError(error) ?? "Inscription impossible. Réessayez dans un instant." };
  }

  const userId = data.user.id;

  // Une inscription répétée avec une adresse déjà utilisée renvoie l'utilisateur
  // existant. Sans ce contrôle, on créait une deuxième structure sans profil :
  // un doublon vide, impossible à utiliser et visible dans l'administration.
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (existingProfile) {
    return {
      message:
        "Si cette adresse est déjà enregistrée, utilisez « Connexion » ou « Mot de passe oublié ».",
    };
  }

  // Create structure + profile using service role (bypasses RLS for bootstrap).
  let partialStructureId: string | null = null;
  try {
    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + 7);
    const { data: structure, error: structError } = await admin
      .from("structures")
      .insert({
        name: structureName,
        address: address || null,
        phone: phone || null,
        header_text: headerText || null,
        active: true,
        registration_fee_paid: false,
        subscription_ends_at: trialEnds.toISOString(),
        // Essai gratuit : toutes les fonctionnalités sont débloquées (pas de plan
        // limitant, pas de quota) pendant les 7 jours d'essai.
        plan_id: null,
      })
      .select("id")
      .single();
    if (structError || !structure) throw structError ?? new Error("structure");
    partialStructureId = structure.id;

    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      structure_id: structure.id,
      role: "structure_admin",
      full_name: fullName,
    });
    if (profileError) throw profileError;

    // Tableau de facture standard pour la nouvelle structure uniquement.
    // Les structures déjà inscrites ne sont jamais réécrites ici.
    const standardSettings = JSON.parse(JSON.stringify(STANDARD_INVOICE_SETTINGS));
    // La colonne `settings` n'existe que depuis la migration 0036 : on ignore
    // l'erreur si elle n'est pas encore appliquée, sans bloquer l'inscription.
    const printTemplate = await admin
      .from("print_templates")
      .upsert(
        {
          structure_id: structure.id,
          kind: "facture",
          header_text: "Facture",
          footer_text: "Merci de votre confiance",
          settings: standardSettings,
        },
        { onConflict: "structure_id,kind" },
      );
    if (printTemplate.error) console.warn("Modèle de facture standard non enregistré", printTemplate.error.message);

    const invoiceTemplate = await admin
      .from("invoice_templates")
      .insert({
        structure_id: structure.id,
        name: "Modèle par défaut",
        settings: standardSettings,
        is_default: true,
      });
    if (invoiceTemplate.error) console.warn("Modèle de facture standard non enregistré", invoiceTemplate.error.message);

    await logAudit({
      structureId: structure.id,
      userId,
      action: "signup",
      details: { email, plan_id: planId || null, structure: structureName },
    });

    // Tout a réussi : la structure ne doit pas être nettoyée.
    partialStructureId = null;
  } catch {
    // Supprime la structure partielle pour ne pas laisser un doublon vide
    // dans l'administration. Les modèles créés sont supprimés en cascade.
    if (partialStructureId) {
      await admin.from("structures").delete().eq("id", partialStructureId);
    }
    return {
      message:
        "Inscription impossible : la structure n'a pas pu être créée. Réessayez ou contactez le support.",
    };
  }

  if (!data.session) {
    return {
      success: true,
      message:
        "Compte créé. Vérifiez votre boîte mail pour confirmer l'adresse, puis connectez-vous.",
    };
  }
  redirect("/tableau");
}

export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const supabase = await createClient();
  const email = parsed.data.email.toLowerCase();
  const admin = createServiceClient();

  // Anti force brute : 5 tentatives maximum par minute et par e-mail,
  // et 30 par minute et par adresse IP.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent } = await admin
    .from("login_attempts")
    .select("id")
    .eq("email", email)
    .gte("created_at", since);
  if ((recent?.length ?? 0) >= 5) {
    return { message: "Trop de tentatives de connexion. Réessayez dans une minute." };
  }
  // Vercel écrase `x-vercel-forwarded-for` ; `x-forwarded-for` peut être forgé
  // par le client si un proxy intermédiaire ne le normalise pas.
  const ip =
    (await headers()).get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
    (await headers()).get("x-real-ip") ??
    null;
  if (ip) {
    const { data: recentIp } = await admin
      .from("login_attempts")
      .select("id")
      .eq("ip", ip)
      .gte("created_at", since);
    if ((recentIp?.length ?? 0) >= 30) {
      return { message: "Trop de tentatives de connexion. Réessayez dans une minute." };
    }
  }

  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    await admin.from("login_attempts").insert({ email, ip });
    await logAudit({
      action: "login_failed",
      details: { reason: "invalid_credentials" },
    });
    console.error("[login] Supabase error:", error.message, error.status);
    // On ne révèle pas si c'est l'e-mail ou le mot de passe qui est faux,
    // mais on remonte les autres erreurs (réseau, config, etc.) pour aider au diagnostic.
    const reason = error.message?.toLowerCase() ?? "";
    if (reason.includes("email not confirmed") || reason.includes("email_not_confirmed")) {
      return {
        message:
          "Adresse e-mail non confirmée. Vérifiez votre boîte mail (et les spams), puis réessayez.",
      };
    }
    if (error.status === 429 || reason.includes("rate limit")) {
      return { message: "Trop de tentatives de connexion. Réessayez dans une minute." };
    }
    if (reason.includes("invalid login credentials") || reason.includes("invalid credentials")) {
      return { message: "Identifiants incorrects." };
    }
    return { message: "Connexion impossible. Réessayez dans un instant." };
  }
  await admin.from("login_attempts").delete().eq("email", email);
  const { data: profile } = await admin
    .from("profiles")
    .select("structure_id, role")
    .eq("id", data.user.id)
    .maybeSingle();
  await logAudit({
    structureId: profile?.structure_id ?? null,
    userId: data.user.id,
    action: "login",
    details: { email, role: profile?.role ?? null },
  });
  redirect("/tableau");
}

export async function unlockSession(
  _prev: UnlockState,
  formData: FormData,
): Promise<UnlockState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Session expirée. Reconnectez-vous." };

  const mode = formData.get("mode") === "code" ? "code" : "password";
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("code") ?? "").trim();
  if (mode === "password" && !password) return { message: "Mot de passe requis." };
  if (mode === "code" && !/^\d{6}$/.test(code)) return { message: "Code à 6 chiffres requis." };

  const admin = createServiceClient();
  const email = user.email.toLowerCase();
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent } = await admin
    .from("login_attempts")
    .select("id")
    .eq("email", email)
    .gte("created_at", since);
  if ((recent?.length ?? 0) >= 5) {
    return { message: "Trop de tentatives. Réessayez dans une minute." };
  }

  const supabase = await createClient();
  let ok = false;

  if (mode === "password") {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    ok = !error && data.user?.id === user.id;
    if (!ok) console.error("session_unlock_failed", error?.message ?? "identifiants incorrects");
  } else {
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    const factor = (factors?.totp ?? []).find((f) => f.status === "verified");
    if (factor && !factorsError) {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (!challengeError && challenge) {
        const { error: verifyError } = await supabase.auth.mfa.verify({
          factorId: factor.id,
          challengeId: challenge.id,
          code,
        });
        ok = !verifyError;
        if (verifyError) console.error("session_unlock_code_failed", verifyError.message);
      }
    }
  }

  if (!ok) {
    await admin.from("login_attempts").insert({ email, ip: null });
    return { message: mode === "code" ? "Code incorrect ou expiré." : "Mot de passe incorrect." };
  }
  await admin.from("login_attempts").delete().eq("email", email);
  await logAudit({ userId: user.id, action: "session_unlocked", details: { method: mode } });
  return { success: true };
}

export async function logout() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    const admin = createServiceClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("structure_id")
      .eq("id", data.user.id)
      .maybeSingle();
    await logAudit({
      structureId: profile?.structure_id ?? null,
      userId: data.user.id,
      action: "logout",
      details: { email: data.user.email ?? null },
    });
  }
  await supabase.auth.signOut();
  redirect("/connexion");
}