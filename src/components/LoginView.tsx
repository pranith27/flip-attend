import React, { useState } from 'react';
import { motion } from 'motion/react';
import { User } from '../types';

interface LoginViewProps {
  onLogin: (user: User) => void;
  users: User[];
  setMessage: (msg: { type: 'success' | 'error', text: string } | null) => void;
  isAdminOnly?: boolean;
  onAdminSignup?: () => void;
  onUpdateUser?: (user: User) => void;
}

export default function LoginView({ onLogin, users, setMessage, isAdminOnly, onAdminSignup, onUpdateUser }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [view, setView] = useState<'login' | 'forgot' | 'reset-form'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const handleLogin = () => {
    const user = users.find(u => u.username === username && u.password === password);
    if (user) {
      if (isAdminOnly && user.role !== 'admin') {
        setMessage({ type: 'error', text: 'RESTRICTED: ADMINS ONLY' });
        return;
      }
      onLogin(user);
      setMessage({ type: 'success', text: `WELCOME BACK, ${user.name}` });
    } else {
      setMessage({ type: 'error', text: 'INVALID CREDENTIALS' });
    }
  };

  const handleForgotPassword = () => {
    const user = users.find(u => u.email === resetEmail);
    if (user) {
      if (isAdminOnly && user.role !== 'admin') {
        alert('This recovery path is restricted to Administrative accounts.');
        return;
      }
      setResetUser(user);
      setView('reset-form');
    } else {
      alert('Email not found in system.');
    }
  };

  const handleResetSubmit = () => {
    if (resetUser && onUpdateUser && newPassword) {
      onUpdateUser({ ...resetUser, password: newPassword });
      setMessage({ type: 'success', text: 'PASSWORD UPDATED' });
      setView('login');
      setNewPassword('');
      setResetUser(null);
    }
  };

  return (
    <motion.div
      key={view}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="h-full flex flex-col justify-center"
    >
      <h2 className="text-6xl font-black tracking-[-3px] uppercase mb-10">
        {view === 'login' ? (isAdminOnly ? 'Admin' : 'Access') :
          view === 'forgot' ? 'Recall' : 'Update'}<br />Command
      </h2>

      {view === 'login' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold tracking-[3px] text-text-secondary">Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-surface border-2 border-neutral-800 px-6 py-4 text-xl font-black focus:border-accent outline-none transition-all"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold tracking-[3px] text-text-secondary">Credentials</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-surface border-2 border-neutral-800 px-6 py-4 text-xl font-black focus:border-accent outline-none transition-all"
            />
          </div>

          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={handleLogin}
              className="w-full bg-white text-black py-6 text-2xl font-black uppercase hover:bg-accent transition-all"
            >
              Initialize Session
            </button>
            <button
              type="button"
              onClick={() => setView('forgot')}
              className="text-[10px] uppercase font-bold tracking-widest text-text-secondary hover:text-white"
            >
              Forgot Password?
            </button>
            {isAdminOnly && (
              <button
                type="button"
                onClick={onAdminSignup}
                className="w-full border-2 border-neutral-800 py-4 text-[11px] font-black uppercase tracking-widest hover:border-accent transition-all mt-4"
              >
                New Admin Enrollment
              </button>
            )}
          </div>
        </div>
      )}

      {view === 'forgot' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold tracking-[3px] text-text-secondary">Recovery Email</label>
            <input
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              className="w-full bg-surface border-2 border-neutral-800 px-6 py-4 text-xl font-black focus:border-accent outline-none transition-all"
            />
          </div>
          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={handleForgotPassword}
              className="w-full bg-accent text-black py-6 text-2xl font-black uppercase hover:bg-white transition-all"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={() => setView('login')}
              className="text-[10px] uppercase font-bold tracking-widest text-text-secondary hover:text-white"
            >
              Back to Login
            </button>
          </div>
        </div>
      )}

      {view === 'reset-form' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold tracking-[3px] text-text-secondary">New Credentials</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-surface border-2 border-neutral-800 px-6 py-4 text-xl font-black focus:border-accent outline-none transition-all"
            />
          </div>
          <div className="pt-4">
            <button
              type="button"
              onClick={handleResetSubmit}
              className="w-full bg-white text-black py-6 text-2xl font-black uppercase hover:bg-accent transition-all"
            >
              Finish Reset
            </button>
            <button
              type="button"
              onClick={() => { setView('forgot'); setResetUser(null); }}
              className="mt-4 text-[10px] uppercase font-bold tracking-widest text-text-secondary hover:text-white"
            >
              Back
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
