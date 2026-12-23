// Écran de connexion : compte GitHub du propriétaire, ou jeton en secours.
import { useState } from 'preact/hooks';
import { verify, tokenStore, TOKEN_URL, OWNER, REPO } from './github';
import { OAUTH_ENABLED, startLogin } from './auth';
import { LOGO_PATH } from '../lib/logo';

export type User = { login: string; avatar: string };
export const Logo = () => <svg class="logo" viewBox="4 4 92 92" aria-hidden="true"><path fill="currentColor" d={LOGO_PATH} /></svg>;

export function Login({ onLogin, initialError = '' }: { onLogin: (token: string, user: User) => void; initialError?: string }) {
  const [token, setToken] = useState('');
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState(initialError);
  const [busy, setBusy] = useState(false);

  const github = async () => {
    setBusy(true); setErr('');
    try { await startLogin(); } catch (e: any) { setErr(e.message); setBusy(false); }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const t = token.trim();
      const user = await verify(t);
      tokenStore.set(t, remember);
      onLogin(t, user);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tokenFields = (
    <>
      <label class="field wide">
        <span class="label">Jeton GitHub</span>
        <input type="password" value={token} onInput={(e) => setToken(e.currentTarget.value)} placeholder="github_pat_…" autoComplete="current-password" required />
      </label>
      <label class="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.currentTarget.checked)} />
        Rester connecté sur cet appareil
      </label>
    </>
  );

  if (OAUTH_ENABLED) {
    return (
      <div class="login">
        <div class="login-box">
          <Logo />
          <div>
            <h1>Back-office</h1>
            <p class="muted">Accès réservé au propriétaire du compte GitHub <b>{OWNER}</b>.</p>
          </div>
          {err && <p class="error">{err}</p>}
          <button type="button" class="btn block" disabled={busy} onClick={github}>
            {busy ? 'Connexion…' : 'Se connecter avec GitHub'}
          </button>
          <details class="help">
            <summary>Secours : se connecter avec un jeton</summary>
            <form onSubmit={submit} style="display:grid;gap:12px;margin-top:12px">
              {tokenFields}
              <button class="btn l block" disabled={busy}>{busy ? 'Vérification…' : 'Se connecter avec le jeton'}</button>
            </form>
          </details>
        </div>
      </div>
    );
  }

  return (
    <div class="login">
      <form class="login-box" onSubmit={submit}>
        <Logo />
        <div>
          <h1>Back-office</h1>
          <p class="muted">Accès réservé au propriétaire du compte GitHub <b>{OWNER}</b>.</p>
        </div>
        {tokenFields}
        {err && <p class="error">{err}</p>}
        <button class="btn block" disabled={busy}>{busy ? 'Vérification…' : 'Se connecter'}</button>

        <details class="help">
          <summary>Première connexion : créer mon jeton</summary>
          <ol>
            <li>Ouvre <a href={TOKEN_URL} target="_blank" rel="noopener">la page de création de jeton GitHub</a> (connecté avec <b>{OWNER}</b>).</li>
            <li><b>Repository access</b> : « Only select repositories » → <b>{REPO}</b>.</li>
            <li><b>Permissions</b> : <i>Contents</i> → Read and write, et <i>Actions</i> → Read-only.</li>
            <li>Clique sur <b>Generate token</b>, copie-le et colle-le ci-dessus.</li>
          </ol>
          <p class="muted">Garde ce jeton pour toi : il fonctionne comme un mot de passe. Tu peux le révoquer à tout moment sur GitHub.</p>
        </details>
      </form>
    </div>
  );
}
