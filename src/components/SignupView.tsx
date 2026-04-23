import React, { useState } from 'react';
import { motion } from 'motion/react';

interface SignupViewProps {
  onSignup: (data: { name: string, username: string, email: string, password?: string, role: 'admin' | 'user' }) => void;
  isProcessing: boolean;
  isFirstRun?: boolean;
}

export default function SignupView({ onSignup, isProcessing, isFirstRun }: SignupViewProps) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'user'>(isFirstRun ? 'admin' : 'user');

  const handleSubmit = () => {
    if (!name || !username || !email || !password) {
      alert('Please fill in ALL fields.');
      return;
    }

    if (!email.includes('@')) {
      alert('Please enter a valid email address.');
      return;
    }

    const finalRole = isFirstRun ? 'admin' : role;
    onSignup({ name, username, email, password, role: finalRole });
  };

  return (
    <motion.div
      key="signup"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="h-full flex flex-col justify-center"
    >
      <div className="mb-8">
        <h2 className="text-5xl font-black tracking-[-2px] uppercase mb-2">
          {isFirstRun ? 'Initial Setup' : 'Create Profile'}
        </h2>
        <p className="text-[10px] uppercase font-bold text-accent tracking-widest">
          {isFirstRun ? 'Registering System Administrator' : 'Administrator Portal'}
        </p>
      </div>

      <div className="space-y-4">
        {isFirstRun && (
          <div className="p-4 border border-accent/30 bg-accent/5 mb-4">
            <p className="text-[10px] text-accent font-black leading-tight">
              Notice: The first user registered will be the system administrator.
            </p>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase font-bold tracking-[2px] text-text-secondary">Full Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-surface border-2 border-neutral-800 px-6 py-3 text-lg font-black focus:border-accent outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase font-bold tracking-[2px] text-text-secondary">Username / ID</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full bg-surface border-2 border-neutral-800 px-6 py-3 text-lg font-black focus:border-accent outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase font-bold tracking-[2px] text-text-secondary">Email Address</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-surface border-2 border-neutral-800 px-6 py-3 text-lg font-black focus:border-accent outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] uppercase font-bold tracking-[2px] text-text-secondary">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-surface border-2 border-neutral-800 px-6 py-3 text-lg font-black focus:border-accent outline-none"
          />
        </div>
        {!isFirstRun && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold tracking-[2px] text-text-secondary">Role Selection</label>
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setRole('user')}
                className={`flex-1 py-3 font-black text-xs uppercase tracking-widest border-2 transition-all ${role === 'user' ? 'bg-accent border-accent text-black' : 'border-neutral-800 text-text-secondary'}`}
              >
                Employee
              </button>
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`flex-1 py-3 font-black text-xs uppercase tracking-widest border-2 transition-all ${role === 'admin' ? 'bg-accent border-accent text-black' : 'border-neutral-800 text-text-secondary'}`}
              >
                Admin
              </button>
            </div>
          </div>
        )}
        <div className="pt-4">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isProcessing}
            className="w-full bg-white text-black py-5 text-xl font-black uppercase hover:bg-accent disabled:opacity-50 transition-all"
          >
            Create Account
          </button>
        </div>

        {!isFirstRun && (
          <div className="pt-4 border-t border-neutral-800 mt-4">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="text-[10px] uppercase font-bold tracking-widest text-text-secondary hover:text-white"
            >
              Back to Login Selection
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
