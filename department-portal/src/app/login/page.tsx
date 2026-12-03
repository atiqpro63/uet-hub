import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SignInForm } from "./sign-in-form";
import { RegistrationForm } from "./registration-form";

export const instant = false;

export default async function LoginPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (typeof auth?.claims?.sub === "string") redirect("/dashboard");

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="UET Hub home">
          <span className="brand-mark">U</span>
          <span className="brand-name">UET<span>HUB</span></span>
        </Link>
        <Link className="button button-quiet topbar-login" href="/">Back to home <span aria-hidden="true">↗</span></Link>
      </header>
      <section className="auth-page">
        <div className="auth-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> DEPARTMENT ACCESS</span>
          <h1>Welcome back<br />to your <em>department.</em></h1>
          <p>Sign in with your verified UET email. Students request access with their registration number; an administrator approves students, CR/GRs, and faculty before protected information is available.</p>
        </div>
        <div className="auth-stack">
          <div className="auth-card">
            <h2>Sign in to UET Hub</h2>
            <p>We’ll send a one-time secure link to your university email. No password to remember.</p>
            <SignInForm />
          </div>
          <div className="auth-card registration-card">
            <h2>First time here?</h2>
            <p>Request a student account with your UET email and registration number. Department staff verify your roster before approving access.</p>
            <RegistrationForm />
          </div>
        </div>
      </section>
    </main>
  );
}
