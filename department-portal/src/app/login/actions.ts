"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = { message: string; sent: boolean };

function cleanEmail(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().toLowerCase();
}

function cleanRegistration(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().toUpperCase();
}

function validEmail(email: string) {
  return /^[^\s@]+@(?:student\.)?uet\.edu\.pk$/.test(email);
}

function expectedStudentEmail(registrationNo: string) {
  return `${registrationNo.replaceAll("-", "").toLowerCase()}@student.uet.edu.pk`;
}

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
  const email = cleanEmail(formData.get("email"));
  if (!validEmail(email)) return { message: "Enter your UET university email address.", sent: false };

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
  const registrationNo = cleanRegistration(formData.get("registration_no"));
  const email = cleanEmail(formData.get("email"));
  if (fullName.length < 3 || fullName.length > 120 || !/^20\d{2}-[A-Z]{2,3}-\d{3}$/.test(registrationNo)) {
    return { message: "Enter your full name and actual registration number in the format 2026-DS-XXX.", sent: false };
  }
  if (!validEmail(email) || email !== expectedStudentEmail(registrationNo)) {
    return { message: "Use your student UET email generated from your registration number (format: 2026dsxxx@student.uet.edu.pk).", sent: false };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: await emailRedirect(),
        data: { full_name: fullName, registration_no: registrationNo },
      },
    });
    if (error) return { message: "We could not send the access link. Check the email and registration number, then try again.", sent: false };
  } catch {
    return { message: "Access requests are unavailable right now. Please try again later.", sent: false };
  }
  return { message: "Check your university inbox for a one-time link. Your account stays pending until an administrator verifies your roster details.", sent: true };
}
