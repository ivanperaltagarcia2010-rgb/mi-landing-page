import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/storage/supabase';
import { useAuth } from '../state/auth';
import { Button, Field, Input, Segmented } from '../components/ui';

export default function Login() {
  const auth = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg({ tone: 'err', text: 'Introduce un correo válido.' });
    if (mode !== 'magic' && password.length < 8) return setMsg({ tone: 'err', text: 'La contraseña debe tener al menos 8 caracteres.' });
    setBusy(true);
    try {
      const redirect = window.location.origin + window.location.pathname;
      if (mode === 'signin') {
        const { error } = await supabase!.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase!.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (!data.session) setMsg({ tone: 'ok', text: 'Te hemos enviado un correo para confirmar tu cuenta.' });
      } else {
        const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMsg({ tone: 'ok', text: 'Revisa tu correo: te hemos enviado un enlace de acceso.' });
      }
    } catch (err: any) {
      const t = String(err?.message ?? err);
      setMsg({ tone: 'err', text: /invalid login/i.test(t) ? 'Correo o contraseña incorrectos.' : /network|fetch/i.test(t) ? 'Sin conexión. Inténtalo de nuevo.' : t });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm animate-fade-up">
        <p className="eyebrow text-center">Running Club</p>
        <h1 className="display mt-3 text-center text-5xl">Bienvenido</h1>
        <p className="mt-3 text-center text-sm text-muted">Accede para sincronizar tus entrenamientos entre dispositivos. Tus datos son privados.</p>
        <form onSubmit={submit} className="card mt-8 space-y-4 p-6" noValidate>
          <Segmented value={mode} onChange={setMode} className="w-full" size="sm" options={[{ value: 'signin', label: 'Entrar' }, { value: 'signup', label: 'Crear cuenta' }, { value: 'magic', label: 'Enlace' }]} />
          <Field label="Correo electrónico" htmlFor="l-email">
            <Input id="l-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode !== 'magic' && (
            <Field label="Contraseña" htmlFor="l-pass">
              <Input id="l-pass" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {msg && <p className={msg.tone === 'err' ? 'text-sm text-danger' : 'text-sm text-sage'} role="alert">{msg.text}</p>}
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            {mode === 'signin' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviar enlace'}
          </Button>
        </form>
        <button type="button" onClick={auth.useDeviceMode} className="mx-auto mt-6 block text-sm text-muted hover:text-ink">
          Usar sin cuenta (solo en este dispositivo)
        </button>
      </div>
    </div>
  );
}
