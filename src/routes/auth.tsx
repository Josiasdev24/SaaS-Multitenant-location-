import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { FileSignature, Receipt, ShieldCheck } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { BUTTON_CLASS, INPUT_CLASS } from "@/components/kit";
import { MIN_PASSWORD_LENGTH, parseOrThrow, signupSchema } from "@/lib/validation";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion · Loyera" },
      {
        name: "description",
        content: "Gérez vos biens, vos locataires et vos loyers depuis un espace privé.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

/** Après 5 échecs de suite, on bloque le formulaire 30 s (la limite réelle reste côté Supabase Auth). */
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_MS = 30_000;

type Mode = "login" | "signup" | "forgot" | "reset";

function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="label-caps">
        {label}
      </label>
      <input id={id} className={INPUT_CLASS} {...props} />
    </div>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const failures = useRef(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  // Arrivée par le lien « mot de passe oublié » : on propose de choisir un nouveau mot de passe.
  const fromRecoveryLink =
    typeof window !== "undefined" && window.location.hash.includes("type=recovery");
  const [mode, setMode] = useState<Mode>(fromRecoveryLink ? "reset" : "login");

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("reset");
    });
    if (!fromRecoveryLink) {
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) navigate({ to: "/", replace: true });
      });
    }
    return () => sub.subscription.unsubscribe();
  }, [navigate, fromRecoveryLink]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const waitMs = lockedUntil - Date.now();
    if (waitMs > 0) {
      toast.error("Trop de tentatives", {
        description: `Patientez ${Math.ceil(waitMs / 1000)} secondes avant de réessayer.`,
      });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      const msg = error.message.toLowerCase();
      const description = msg.includes("not confirmed")
        ? "Votre adresse e-mail n'est pas encore confirmée. Ouvrez le lien reçu par e-mail, puis réessayez."
        : msg.includes("invalid login")
          ? "Adresse e-mail ou mot de passe incorrect."
          : error.message;
      toast.error("Connexion impossible", { description, duration: 8000 });
      failures.current += 1;
      if (failures.current >= MAX_LOGIN_FAILURES) {
        failures.current = 0;
        setLockedUntil(Date.now() + LOGIN_LOCK_MS);
      }
      return;
    }
    failures.current = 0;
    navigate({ to: "/", replace: true });
  }

  async function signup(e: React.FormEvent) {
    e.preventDefault();
    let values;
    try {
      values = parseOrThrow(signupSchema, { fullName, email, password });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Données invalides.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: { full_name: values.fullName },
        emailRedirectTo: `${window.location.origin}/auth`,
      },
    });
    setBusy(false);
    if (error) {
      toast.error("Inscription impossible", { description: error.message });
      return;
    }
    if (data.session) {
      navigate({ to: "/", replace: true });
      return;
    }
    // Confirmation par e-mail activée sur le projet Supabase : pas de session tant que le lien n'est pas ouvert.
    toast.success(
      "Compte créé. Ouvrez le lien reçu par e-mail pour confirmer votre adresse, puis connectez-vous.",
      { duration: 12000 },
    );
    setMode("login");
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    setBusy(false);
    if (error) {
      toast.error("Envoi impossible", { description: error.message });
      return;
    }
    toast.success("Si ce compte existe, un e-mail de réinitialisation vient d'être envoyé.");
    setMode("login");
  }

  async function saveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      toast.error(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Changement impossible", { description: error.message });
      return;
    }
    toast.success("Mot de passe enregistré.");
    window.history.replaceState(null, "", "/auth");
    navigate({ to: "/", replace: true });
  }

  const title = {
    login: "Connexion",
    signup: "Créer mon compte",
    forgot: "Mot de passe oublié",
    reset: "Nouveau mot de passe",
  }[mode];

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-2.5 text-[18px] font-bold">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5">
            <img src="/loyera-icon.png" alt="" className="h-full w-full object-contain" />
          </span>
          Loyera
        </div>
        <div className="max-w-md">
          <h1 className="text-[36px] font-extrabold leading-[1.1] tracking-tight">
            Vos biens, vos locataires, vos loyers.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-primary-foreground/80">
            Un espace privé pour chaque propriétaire, pour suivre l'essentiel sans tableur.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              [Receipt, "Loyers et quittances", "Encaissements, retards et reçus au même endroit."],
              [FileSignature, "Baux et échéances", "Vous savez quel bail se termine, et quand."],
              [ShieldCheck, "Données privées", "Vos informations ne sont visibles que par vous."],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof Receipt;
              return (
                <li key={t as string} className="flex gap-3">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/15">
                    <I className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">{t as string}</span>
                    <span className="block text-[13px] text-primary-foreground/75">{d as string}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 400 120"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full text-primary-foreground/10"
          preserveAspectRatio="xMidYMax slice"
        >
          <g fill="currentColor">
            <rect x="20" y="50" width="60" height="70" />
            <rect x="90" y="20" width="70" height="100" />
            <rect x="170" y="60" width="50" height="60" />
            <rect x="230" y="35" width="80" height="85" />
            <rect x="320" y="65" width="60" height="55" />
          </g>
        </svg>
      </div>

      <div className="flex items-center justify-center bg-card px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-7 flex items-center gap-2.5 lg:hidden">
            <img src="/loyera-icon.png" alt="" className="h-10 w-10 object-contain" />
            <span className="text-[20px] font-extrabold tracking-tight text-[#1b3a6b]">Loyera</span>
          </div>
          <h2 className="text-[26px] font-bold tracking-tight">{title}</h2>

          {mode === "login" ? (
            <form onSubmit={login} className="mt-7 space-y-4">
              <Field
                id="email"
                label="Adresse e-mail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Field
                id="password"
                label="Mot de passe"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="submit" disabled={busy} className={`${BUTTON_CLASS} w-full`}>
                {busy ? "Connexion…" : "Se connecter"}
              </button>
              <div className="flex flex-wrap justify-between gap-2 text-[13px] text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setMode("forgot")}
                  className="underline underline-offset-2"
                >
                  Mot de passe oublié ?
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className="underline underline-offset-2"
                >
                  Créer un compte
                </button>
              </div>
            </form>
          ) : null}

          {mode === "signup" ? (
            <form onSubmit={signup} className="mt-7 space-y-4">
              <Field
                id="full-name"
                label="Votre nom complet"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Field
                id="email-signup"
                label="Adresse e-mail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Field
                id="password-signup"
                label={`Mot de passe (${MIN_PASSWORD_LENGTH} caractères minimum)`}
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="submit" disabled={busy} className={`${BUTTON_CLASS} w-full`}>
                {busy ? "Création…" : "Créer mon compte"}
              </button>
              <p className="text-[12px] text-muted-foreground">
                En créant un compte, vous acceptez les{" "}
                <a href="/conditions" className="underline underline-offset-2">
                  conditions d'utilisation
                </a>{" "}
                et la{" "}
                <a href="/confidentialite" className="underline underline-offset-2">
                  politique de confidentialité
                </a>
                .
              </p>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="text-[13px] text-muted-foreground underline underline-offset-2"
              >
                J'ai déjà un compte
              </button>
            </form>
          ) : null}

          {mode === "forgot" ? (
            <form onSubmit={sendReset} className="mt-7 space-y-4">
              <Field
                id="email-forgot"
                label="Adresse e-mail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="submit" disabled={busy} className={`${BUTTON_CLASS} w-full`}>
                {busy ? "Envoi…" : "Recevoir un lien par e-mail"}
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="text-[13px] text-muted-foreground underline underline-offset-2"
              >
                Retour à la connexion
              </button>
            </form>
          ) : null}

          {mode === "reset" ? (
            <form onSubmit={saveNewPassword} className="mt-7 space-y-4">
              <Field
                id="new-password"
                label={`Nouveau mot de passe (${MIN_PASSWORD_LENGTH} caractères minimum)`}
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="submit" disabled={busy} className={`${BUTTON_CLASS} w-full`}>
                {busy ? "Enregistrement…" : "Enregistrer le mot de passe"}
              </button>
            </form>
          ) : null}

          <p className="mt-10 flex gap-4 text-[12px] text-muted-foreground">
            <a href="/conditions" className="underline underline-offset-2">
              Conditions d'utilisation
            </a>
            <a href="/confidentialite" className="underline underline-offset-2">
              Confidentialité
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
