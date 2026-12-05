"use client";

import { useActionState } from "react";
import { sendSignInLink, type AuthFormState } from "./actions";

const initialState: AuthFormState = { message: "", sent: false };

export function SignInForm() {
  const [state, formAction, isPending] = useActionState(sendSignInLink, initialState);
  return (
    <form action={formAction}>
      <label htmlFor="login_email">UET university email</label>
      <input id="login_email" name="email" type="email" placeholder="2026dsxxx@student.uet.edu.pk" autoComplete="email" maxLength={254} required />
      <button className="button button-primary" type="submit" disabled={isPending}>
        {isPending ? "Sending link…" : "Email me a sign-in link"}
        <span aria-hidden="true">→</span>
      </button>
      {state.message && <p className={`auth-message${state.sent ? "" : " auth-error"}`} role={state.sent ? "status" : "alert"}>{state.message}</p>}
      <p className="auth-help">Use the same university email address you registered and were approved with. UET Hub never asks for your LMS password.</p>
    </form>
  );
}
