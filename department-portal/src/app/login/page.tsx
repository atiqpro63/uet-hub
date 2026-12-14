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
          <span className="brand-mark uet-logo-mark"><img src="https://newcampus.uet.edu.pk/wp-content/uploads/2020/01/cropped-uet-log.png" alt="" /></span>
          <span className="brand-name">UET<span>HUB</span></span>
        </Link>
        <Link className="button button-quiet topbar-login" href="/">Back to home <span aria-hidden="true">↗</span></Link>
      </header>
      <section className="auth-page">
        <div className="auth-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> DS CLASS ACCESS</span>
          <h1>Welcome back<br />to your <em>DS class.</em></h1>
          <p>Sign in with your verified UET email. The first-semester portal is reserved for the DS-26 (Fall) class and its approved teaching team.</p>
        </div>
        <div className="auth-stack">
          <div className="auth-card">
            <h2>Sign in to UET Hub</h2>
            <p>We’ll send a one-time secure link to your university email. No password to remember.</p>
            <SignInForm />
          </div>
          <div className="auth-card registration-card">
            <h2>First time here?</h2>
            <p>Request access for the DS-26 (Fall) Data Science class. Your registration number and UET student email will be checked before approval.</p>
            <RegistrationForm />
          </div>
        </div>
      </section>
    </main>
  );
}
