"use server";

import { createClient } from "@/lib/supabase/server";
import { cleanRegistration, isAllowedSignInEmail, isValidRegistrationRequest, shouldCreateUserForRegistration } from "@/lib/auth-validation";

export type SignInState = { message: string; sent: boolean };
export type RegistrationState = { message: string; sent: boolean };

function authRedirectUrl() {
  const configuredSite = process.env.NEXT_PUBLIC_SITE_URL;
  const vercelHost = process.env.VERCEL_URL;
  const siteUrl = process.env.VERCEL_ENV === "production" && configuredSite
    ? configuredSite
    : vercelHost
      ? `https://${vercelHost}`
      : configuredSite || "http://localhost:3000";
  return new URL("/auth/callback?next=/dashboard", siteUrl).toString();
}

export async function sendSignInLink(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!isAllowedSignInEmail(email)) {
    return { message: "Enter a valid university email address.", sent: false };
  }

  try {
    const supabase = await createClient();
    await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: authRedirectUrl(),
      },
    });
  } catch {
    // Keep the response generic so the page does not disclose whether an account exists.
  }

  return {
    message: "If your department account is approved, a secure sign-in link will arrive shortly.",
    sent: true,
  };
}

export async function requestStudentAccess(_previous: RegistrationState, formData: FormData): Promise<RegistrationState> {
  const fullName = String(formData.get("full_name") ?? "").trim().replace(/\s+/g, " ");
  const registrationNo = cleanRegistration(String(formData.get("registration_no") ?? ""));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (fullName.length < 3 || fullName.length > 120 || !isValidRegistrationRequest(registrationNo, email)) {
    return {
      message: "Student accounts need a roster-format registration number and its matching UET student email. The Owner sign-in uses the existing Owner account email.",
      sent: false,
    };
  }

  try {
    const shouldCreateUser = shouldCreateUserForRegistration(registrationNo);
    const supabase = await createClient();
    await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser,
        emailRedirectTo: authRedirectUrl(),
        ...(shouldCreateUser ? { data: { full_name: fullName, registration_no: registrationNo } } : {}),
      },
    });
  } catch {
    // Keep this generic: don't disclose whether an email already has an account.
  }

  return {
    message: !shouldCreateUserForRegistration(registrationNo)
      ? "If this is the existing Owner account email, a secure sign-in link is on its way."
      : "If this student account can be registered, a secure link will arrive by email. Class roster approval is still required before portal access.",
    sent: true,
  };
}
