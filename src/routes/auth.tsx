import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { BUTTON_CLASS, INPUT_CLASS } from "@/components/kit";
import { MIN_PASSWORD_LENGTH, parseOrThrow, signupSchema } from "@/lib/validation";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion" },
      {
        name: "description",
        content: "Gérez vos biens, vos locataires et vos loyers depuis un espace privé.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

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
      return;
    }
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
      <div className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="font-serif text-[22px]">Gestion locative</div>
        <div className="max-w-md">
          <div className="h-1 w-14 bg-brand-red" />
          <h1 className="mt-5 font-serif text-[38px] leading-[1.08] tracking-tight">
            Vos biens, vos locataires,
            <br />
            vos loyers.
          </h1>
          <p className="mt-4 text-[14px] leading-relaxed text-primary-foreground/80">
            Un espace privé pour chaque propriétaire : baux, quittances, impayés et entretien au
            même endroit.
          </p>
        </div>
        <p className="font-serif text-[15px] italic text-primary-foreground/80">
          Vos données ne sont visibles que par vous.
        </p>
      </div>

      <div className="flex items-center justify-center bg-card px-5 py-12">
        <div className="w-full max-w-sm">
          <h2 className="font-serif text-[26px] tracking-tight text-brand-blue">{title}</h2>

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
        </div>
      </div>
    </div>
  );
}
