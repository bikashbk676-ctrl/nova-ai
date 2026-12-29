import { useState } from 'react';
import { api } from '../lib.js';
import { Form, Orb } from '../components/ui.jsx';

export default function Auth({ onSignIn }) {
  const [register, setRegister] = useState(false);
  return (
    <div className="auth">
      <div className="card auth-card">
        <Orb size={110} />
        <h1 className="brand">NOVA AI</h1>
        <p className="muted">Your Personal AI. Your Smarter Future.</p>
        <Form reset={false} onSubmit={async (body) => onSignIn(await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body }))}>
          {register && <label>Name<input name="name" required maxLength={60} autoComplete="name" /></label>}
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password<input name="password" type="password" required minLength={8} autoComplete={register ? 'new-password' : 'current-password'} /></label>
          <button className="btn primary wide">{register ? 'Create account' : 'Sign in'}</button>
        </Form>
        <button className="link" onClick={() => setRegister(!register)}>{register ? 'I already have an account' : 'Create a new account'}</button>
        <a className="link" href="/companion">Connect this phone as a companion</a>
      </div>
    </div>
  );
}
