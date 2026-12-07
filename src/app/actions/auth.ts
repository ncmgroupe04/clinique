"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { STANDARD_INVOICE_SETTINGS } from "@/lib/invoice-defaults";
import { describeAuthError, isEmailTaken } from "@/lib/auth-errors";
import {
  DUPLICATE_EMAIL_MESSAGE,
  isContactEmailConflict,
  normalizeEmail,
} from "@/lib/signup-identity";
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

/**
 * Compte `auth.users` orphelin d'une inscription en échec (e-mail enregistré
 * mais aucun profil ni structure rattachés) : le supprime pour débloquer une
 * nouvelle tentative. Renvoie `true` si le compte a pu être retiré.
 * Un compte réellement utilisé n'est jamais touché : renvoie `false`.
 */
async function removeOrphanAuthUser(
  admin: ReturnType<typeof createServiceClient>,
  email: string,
): Promise<boolean> {
  let existingUser: { id: string; email?: string | null } | undefined;
  const perPage = 200;
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) return false;
    const users = data?.users ?? [];
    existingUser = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (existingUser) break;
    if (users.length < perPage) return false;
  }
  if (!existingUser) return false;

  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", existingUser.id)
    .maybeSingle();
  if (profile) return false;

  const { data: structure } = await admin
    .from("structures")
    .select("id")
    .eq("contact_email", email)
    .limit(1)
    .maybeSingle();
  if (structure) return false;

  const removed = await admin.auth.admin.deleteUser(existingUser.id);
  if (removed.error) {
    console.error("[signup] suppression du compte orphelin impossible:", removed.error.message);
    return false;
  }
  return true;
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
  const { password, structureName, fullName, address, phone, headerText, planId } = parsed.data;
  const email = normalizeEmail(parsed.data.email);
  const admin = createServiceClient();

  // Formule choisie : la valider AVANT `supabase.auth.signUp`, pour qu'une
  // `planId` syntaxiquement valide mais inexistante ne crée jamais un compte
  // e-mail orphelin. Vide = essai gratuit 7 jours (aucune formule restreignant).
  let chosenPlanId: string | null = null;
  let chosenPlanName: string | null = null;
  let chosenTrialDays = 7;
  if (planId) {
    const { data: chosenPlan } = await admin
      .from("subscription_plans")
      .select("id, name, trial_days")
      .eq("id", planId)
      .eq("active", true)
      .eq("is_public", true)
      .maybeSingle();
    if (!chosenPlan) {
      return { message: "Formule d'abonnement indisponible. Choisissez une autre formule ou l'essai gratuit." };
    }
    chosenPlanId = chosenPlan.id;
    chosenPlanName = chosenPlan.name;
    chosenTrialDays = Number(chosenPlan.trial_days ?? 7);
  }

  // Un e-mail = une structure. On rejette explicitement l'adresse déjà
  // enregistrée : la contrainte d'unicité en base reste la garantie finale
  // (y compris en cas d'inscriptions simultanées).
  const { data: emailOwner } = await admin
    .from("structures")
    .select("id, profiles(id)")
    .eq("contact_email", email)
    .limit(1)
    .maybeSingle();
  if (emailOwner) {
    const hasProfile = Array.isArray(emailOwner.profiles) && emailOwner.profiles.length > 0;
    if (hasProfile) {
      await logAudit({
        action: "signup_blocked",
        details: { email, reason: "email_already_registered" },
      });
      return { message: DUPLICATE_EMAIL_MESSAGE };
    }
    // Structure orpheline d'une inscription en échec (aucun profil rattaché) :
    // retirer son squelette + ses modèles pour débloquer une nouvelle tentative.
    await admin.from("print_templates").delete().eq("structure_id", emailOwner.id);
    await admin.from("invoice_templates").delete().eq("structure_id", emailOwner.id);
    const orphanRemoved = await admin.from("structures").delete().eq("id", emailOwner.id);
    if (orphanRemoved.error) {
      console.error("[signup] structure orpheline non supprimée:", orphanRemoved.error.message);
      return { message: DUPLICATE_EMAIL_MESSAGE };
    }
  }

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

  // Adresse e-mail : une inscription avec la même adresse est rejetée.
  // Contrôle explicite + contrainte d'unicité en base pour empêcher les
  // doublons (même en cas d'inscriptions simultanées).
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ticketordonnance.vercel.app";
  const supabase = await createClient();
  const attempt = () =>
    supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${siteUrl}/connexion` },
    });

  let { data, error } = await attempt();

  const identitiesEmpty = (u: NonNullable<typeof data.user> | null) =>
    !!u && Array.isArray(u.identities) && u.identities.length === 0;

  if ((!error && identitiesEmpty(data.user)) || (error && isEmailTaken(error))) {
    // Compte orphelin d'une inscription échouée (e-mail enregistré mais aucun
    // profil ni structure rattachés) ? On le retire pour permettre de réessayer.
    // Un compte réellement utilisé reste intact : on refuse le doublon.
    if (await removeOrphanAuthUser(admin, email)) {
      ({ data, error } = await attempt());
    } else {
      return { message: DUPLICATE_EMAIL_MESSAGE };
    }
  }
  if (!error && identitiesEmpty(data.user)) {
    return { message: DUPLICATE_EMAIL_MESSAGE };
  }
  if (error || !data.user) {
    return { message: describeAuthError(error) ?? "Inscription impossible. Réessayez dans un instant." };
  }

  const userId = data.user.id;

  // Une inscription répétée avec une adresse déjà utilisée renvoie l'utilisateur
  // existant. Sans ce contrôle, on créerait une deuxième structure sans profil :
  // un doublon vide, impossible à utiliser et visible dans l'administration.
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (existingProfile) {
    return { message: DUPLICATE_EMAIL_MESSAGE };
  }

  // Create structure + profile using service role (bypasses RLS for bootstrap).
  let partialStructureId: string | null = null;
  try {
    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + (Number.isFinite(chosenTrialDays) && chosenTrialDays >= 0 ? chosenTrialDays : 7));
    const { data: structure, error: structError } = await admin
      .from("structures")
      .insert({
        name: structureName,
        address: address || null,
        phone: phone || null,
        contact_email: email,
        header_text: headerText || null,
        active: true,
        registration_fee_paid: false,
        subscription_ends_at: trialEnds.toISOString(),
        trial_ends_at: trialEnds.toISOString(),
        // Essai gratuit 7 jours (aucune formule limitante) si aucune formule
        // n'est choisie ; sinon formule pré-sélectionnée, payable depuis
        // l'espace Abonnement. Les 7 premiers jours sont offerts.
        plan_id: chosenPlanId,
        plan: chosenPlanName ?? "essai",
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
      .update({
        name: "Modèle par défaut",
        settings: standardSettings,
        is_default: true,
      })
      .eq("structure_id", structure.id)
      .eq("is_default", true)
      .select("id")
      .maybeSingle();
    let invoiceTemplateError = invoiceTemplate.error;
    if (!invoiceTemplateError && !invoiceTemplate.data) {
      // Base sans le trigger `init_structure_invoice_table` : créer le modèle.
      const inserted = await admin
        .from("invoice_templates")
        .insert({
          structure_id: structure.id,
          name: "Modèle par défaut",
          settings: standardSettings,
          is_default: true,
        });
      invoiceTemplateError = inserted.error;
    }
    if (invoiceTemplateError) console.warn("Modèle de facture standard non enregistré", invoiceTemplateError.message);

    await logAudit({
      structureId: structure.id,
      userId,
      action: "signup",
      details: { email, plan_id: planId || null, structure: structureName },
    });

    // Tout a réussi : la structure ne doit pas être nettoyée.
    partialStructureId = null;
  } catch (error) {
    // Annule TOUT le bootstrap partiel : profil + structure + modèles, puis le
    // compte e-mail créé par cette tentative, pour ne laisser aucun « compte
    // utilisateur en échec » qui bloquerait une nouvelle inscription. Les
    // modèles créés sont supprimés en cascade ; `print_templates` n'a pas
    // ON DELETE CASCADE et doit être retiré explicitement. Si le compte auth
    // existait déjà, on n'y touche pas (on n'arrive ici qu'après contrôle).
    try {
      const profilesRemoved = await admin.from("profiles").delete().eq("id", userId);
      if (profilesRemoved.error) console.error("[signup] profil partiel non supprimé:", profilesRemoved.error.message);
      if (partialStructureId) {
        const printsRemoved = await admin.from("print_templates").delete().eq("structure_id", partialStructureId);
        if (printsRemoved.error) console.error("[signup] modèle d'impression partiel non supprimé:", printsRemoved.error.message);
        const invoicesRemoved = await admin.from("invoice_templates").delete().eq("structure_id", partialStructureId);
        if (invoicesRemoved.error) console.error("[signup] modèle de facture partiel non supprimé:", invoicesRemoved.error.message);
        const structureRemoved = await admin.from("structures").delete().eq("id", partialStructureId);
        if (structureRemoved.error) console.error("[signup] structure partielle non supprimée:", structureRemoved.error.message);
      }
      const removed = await admin.auth.admin.deleteUser(userId);
      if (removed.error) console.error("[signup] suppression du compte partiel impossible:", removed.error.message);
    } catch (cleanupError) {
      console.error("[signup] nettoyage après inscription en échec impossible:", cleanupError);
    }
    // Deux inscriptions simultanées avec la même adresse : l'index unique
    // `structures_contact_email_unique` rejette la seconde.
    if (isContactEmailConflict(error as { code?: string; message?: string; details?: string })) {
      return { message: DUPLICATE_EMAIL_MESSAGE };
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