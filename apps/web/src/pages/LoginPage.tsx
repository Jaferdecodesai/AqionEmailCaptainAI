import { useState } from "react";

export function LoginPage(props: {
  onRegister?: (input: { username: string; accountEmail: string; password: string }) => void;
  onLogin?: (input: { username: string; password: string }) => void;
  onRegisterPasskey?: (username: string) => void;
  onPasskey?: (username: string) => void;
  message?: string | null;
}) {
  const [username, setUsername] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  return (
    <section className="panel">
      <h2>Sign in</h2>
      <p className="muted">Passkeys and passwords stay in your password manager. Mailbox passwords are not saved here.</p>
      {props.message ? <p role="alert">{props.message}</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          props.onRegister?.({ username, accountEmail, password: nextPassword || password });
          setPassword("");
          setNextPassword("");
        }}
      >
        <label>
          Username
          <input name="username" aria-label="Username" autoComplete="username webauthn" value={username} onChange={(event) => setUsername(event.target.value)} />
        </label>
        <label>
          Account email
          <input name="email" aria-label="Account email" autoComplete="email" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} />
        </label>
        <label>
          Current password
          <input name="current-password" aria-label="Current password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label>
          New password
          <input name="new-password" aria-label="New password" type="password" autoComplete="new-password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">Create account</button>
        <button type="button" onClick={() => props.onLogin?.({ username, password })}>Sign in</button>
        <button type="button" onClick={() => props.onRegisterPasskey?.(username)}>Register a passkey</button>
        <button type="button" onClick={() => props.onPasskey?.(username)}>Sign in with a passkey</button>
      </form>
    </section>
  );
}
