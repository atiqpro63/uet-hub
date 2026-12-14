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
      <input id="registration_no" name="registration_no" placeholder="2026-DS-308" autoCapitalize="characters" pattern="2026-DS-[0-9]{3}" title="Enter your 2026 Data Science registration number, for example 2026-DS-308" required />

      <label htmlFor="class_section">Class / section</label>
      <select id="class_section" name="class_section" defaultValue="DS-26 (Fall)" required>
        <option value="DS-26 (Fall)">DS-26 (Fall)</option>
      </select>

      <label htmlFor="registration_email">Email for your secure link</label>
      <input id="registration_email" name="email" type="email" placeholder="2026xxxxx@student.uet.edu.pk" autoComplete="email" maxLength={254} required />

      <p className="auth-help">Use your own UET student email and DS registration number. Your selected class is saved with your request. An administrator will verify your account before class information is available. Never enter your LMS password.</p>
      <button className="button button-primary" type="submit" disabled={isPending}>
        {isPending ? "Sending request…" : "Request DS class access"}
        <span aria-hidden="true">→</span>
      </button>
      {state.message && <p className={`auth-message${state.sent ? "" : " auth-error"}`} role={state.sent ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
