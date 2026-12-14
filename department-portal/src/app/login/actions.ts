"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { cleanEmail, cleanRegistration, isAllowedSignInEmail, isValidRegistrationRequest, shouldCreateUserForRegistration } from "@/lib/auth-validation";

export type AuthFormState = { message: string; sent: boolean };

async function emailRedirect() {
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}/auth/callback?next=/dashboard`;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) return `${siteUrl.replace(/\/$/, "")}/auth/callback?next=/dashboard`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}/auth/callback?next=/dashboard`;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host ?? "localhost:3000"}/auth/callback?next=/dashboard`;
}

export async function sendSignInLink(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = cleanEmail(String(formData.get("email") ?? ""));
  if (!isAllowedSignInEmail(email)) return { message: "Enter a valid university email address.", sent: false };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: await emailRedirect() },
    });
    if (error) {
      // Keep account existence private; an unknown account gets the same guidance.
      return { message: "We could not send a sign-in link. Check that you have requested portal access, then try again.", sent: false };
    }
  } catch {
    return { message: "Sign-in is unavailable right now. Please try again later.", sent: false };
  }
  return { message: "If this address has portal access, a one-time sign-in link is on its way. Check your inbox and spam folder.", sent: true };
}

export async function requestStudentAccess(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const fullName = String(formData.get("full_name") ?? "").trim().replace(/\s+/g, " ");
  const registrationNo = cleanRegistration(String(formData.get("registration_no") ?? ""));
  const classSection = String(formData.get("class_section") ?? "").trim();
  const email = cleanEmail(String(formData.get("email") ?? ""));
  if (fullName.length < 3 || fullName.length > 120) {
    return { message: "Enter your full name and actual registration number in the format 2026-XX-XXX.", sent: false };
  }
  if (classSection !== "DS-26 (Fall)") {
    return { message: "Choose the DS-26 (Fall) class section.", sent: false };
  }
  if (!isValidRegistrationRequest(registrationNo, email)) {
    return { message: "Student accounts need a matching DS registration number and UET student email. The Owner sign-in uses the existing Owner account email.", sent: false };
  }

  try {
    const shouldCreateUser = shouldCreateUserForRegistration(registrationNo);
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser,
        emailRedirectTo: await emailRedirect(),
        ...(shouldCreateUser ? { data: { full_name: fullName, registration_no: registrationNo, class_section: classSection } } : {}),
      },
    });
    if (error) return { message: "We could not send the access link. Check the email and registration number, then try again.", sent: false };
  } catch {
    return { message: "Access requests are unavailable right now. Please try again later.", sent: false };
  }
  return {
    message: !shouldCreateUserForRegistration(registrationNo)
      ? "If this is the existing Owner account email, a secure sign-in link is on its way."
      : "Check your university inbox for a one-time link. Your account stays pending until an administrator verifies your roster details.",
    sent: true,
  };
}
