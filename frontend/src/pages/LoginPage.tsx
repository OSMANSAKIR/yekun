import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';
import { Button, ErrorAlert, Field, Input } from '../components/ui';

const EYE = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';
const EYE_OFF = 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2';

export function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('demo');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(username, password, remember);
    } catch (loginError) {
      setError(loginError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-flow-dark grid min-h-screen place-items-center bg-brand-800 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo onDark subtitle="Finansal işlem ve para transferi" />
        </div>
        <form onSubmit={submit} className="space-y-5 rounded-2xl bg-white p-8 shadow-2xl ring-1 ring-black/5">
          <div>
            <h1 className="text-lg font-semibold text-brand-900">Operasyon paneline giriş</h1>
            <p className="text-sm text-stone-500">Demo hesabı: demo / Demo123!</p>
          </div>
          <Field label="Kullanıcı adı">
            <Input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </Field>
          <Field label="Şifre">
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-stone-500 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-signal-600"
              >
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={showPassword ? EYE_OFF : EYE} />
                </svg>
              </button>
            </div>
          </Field>
          <label className="flex items-center gap-2 text-sm text-stone-600">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 rounded accent-brand-700" />
            Beni hatırla
            <span className="text-xs text-stone-400">(oturum sekme kapanınca da sürer)</span>
          </label>
          {error !== null && <ErrorAlert error={error} />}
          <Button type="submit" variant="accent" loading={submitting} className="w-full">
            Giriş yap
          </Button>
        </form>
      </div>
    </div>
  );
}
