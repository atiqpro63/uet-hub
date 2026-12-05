"use client";

import { useActionState } from "react";
import { requestStudentAccess, type AuthFormState } from "./actions";

const initialState: AuthFormState = { message: "", sent: false };

export function RegistrationForm() {
  const [state, formAction, isPending] = useActionState(requestStudentAccess, initialState);
  return (
    <form action={formAction}>
      <label htmlFor="full_name">Full name as shown on your university record</label>
      <input id="full_name" name="full_name" autoComplete="name" minLength={3} maxLength={120} required />

      <label htmlFor="registration_no">Registration number</label>
      <input id="registration_no" name="registration_no" placeholder="2026-XX-XXX" autoCapitalize="characters" pattern="20[0-9]{2}-[A-Za-z]{2,3}-[0-9]{3}" title="Enter your actual university registration number, e.g. 2026-XX-123" required />

      <label htmlFor="registration_email">Student UET email</label>
      <input id="registration_email" name="email" type="email" placeholder="2026xxxxx@student.uet.edu.pk" autoComplete="email" maxLength={254} required />

      <p className="auth-help">Use your own university email address in the format generated from your registration number. We’ll send a one-time link to your inbox. An administrator must verify your class roster before you can see portal information. Do not enter your LMS password.</p>
      <button className="button button-primary" type="submit" disabled={isPending}>
        {isPending ? "Sending request…" : "Request student access"}
        <span aria-hidden="true">→</span>
      </button>
      {state.message && <p className={`auth-message${state.sent ? "" : " auth-error"}`} role={state.sent ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
