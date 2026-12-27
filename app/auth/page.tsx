'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ErrorNote, Screen } from '@/components/ui/Screen';
import { safePath } from '@/lib/paths';

function AuthForm() {
  const { signIn, signUp, authed, loading } = useAuth();
  const router = useRouter();
  const next = safePath(useSearchParams().get('redirect'));
  const invited = next.startsWith('/challenge/join/');

  const [mode, setMode] = useState<'in' | 'up'>(invited ? 'up' : 'in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => { if (!loading && authed) router.replace(next); }, [loading, authed, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    if (mode === 'in') {
      const { error } = await signIn(email.trim(), password);
      if (error) setErr(error);
    } else {
      const { error, confirmEmail } = await signUp(email.trim(), password, name.trim(), next);
      if (error) setErr(error);
      else if (confirmEmail) setCheckEmail(true);
    }
    setBusy(false);
  };

  if (checkEmail) return (
    <>
      <h1 className="title">Check your email</h1>
      <p className="text-lg">We sent a link to {email.trim()}. Tap it to finish signing up{invited ? ', and you will come back to your invite' : ''}.</p>
      <button className="btn-plain" onClick={() => { setCheckEmail(false); setMode('in'); }}>I have confirmed it. Log in</button>
    </>
  );

  return (
    <>
      <h1 className="title">{mode === 'in' ? 'Log in' : 'Create your account'}</h1>
      <p className="text-quiet">
        {invited ? 'Then you will go straight back to your invite. ' : ''}
        {mode === 'up' && 'You start with 1,000 free coins.'}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {mode === 'up' && (
          <label className="flex flex-col gap-1 font-bold">Name your friends will see
            <input required maxLength={20} value={name} onChange={e => setName(e.target.value)} autoComplete="nickname" className="field font-normal" />
          </label>
        )}
        <label className="flex flex-col gap-1 font-bold">Email
          <input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="field font-normal" />
        </label>
        <label className="flex flex-col gap-1 font-bold">Password
          <input required type="password" minLength={6} value={password} onChange={e => setPassword(e.target.value)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'} className="field font-normal" />
        </label>
        <button className="btn" disabled={busy}>{busy ? 'One moment…' : mode === 'in' ? 'Log in' : 'Create account'}</button>
      </form>
      <ErrorNote>{err}</ErrorNote>
      <button className="btn-plain" onClick={() => { setErr(''); setMode(mode === 'in' ? 'up' : 'in'); }}>
        {mode === 'in' ? 'New here? Create an account' : 'Have an account? Log in'}
      </button>
    </>
  );
}

export default function AuthPage() {
  return <Screen back="/"><Suspense><AuthForm /></Suspense></Screen>;
}
