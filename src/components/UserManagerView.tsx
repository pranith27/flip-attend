import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from '../types';
import { Edit2, Trash2, Shield, User as UserIcon, X, Check } from 'lucide-react';

interface UserManagerViewProps {
  users: User[];
  onUpdateUser: (user: User) => void;
  onDeleteUser: (userId: string) => void;
  currentUser: User;
}

export default function UserManagerView({ users, onUpdateUser, onDeleteUser, currentUser }: UserManagerViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<User>>({});

  const startEdit = (user: User) => {
    setEditingId(user.id);
    setEditForm({ ...user });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  const handleSave = () => {
    if (editingId && editForm.id) {
      onUpdateUser(editForm as User);
      setEditingId(null);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="h-full flex flex-col pt-6 lg:pt-10 space-y-8"
    >
      <div>
        <h2 className="text-5xl font-black tracking-[-2px] uppercase mb-2">Registry</h2>
        <p className="text-[10px] uppercase font-bold text-accent tracking-[2px]">System Identity Management</p>
      </div>

      <div className="flex-1 overflow-y-auto pr-4 scrollbar-hide space-y-4">
        {users.map((user) => (
          <div 
            key={user.id}
            className={`border-2 transition-all p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
              editingId === user.id ? 'border-accent bg-accent/5' : 'border-neutral-900 bg-surface/50'
            }`}
          >
            {editingId === user.id ? (
              // EDIT MODE
              <div className="flex-1 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-text-secondary tracking-widest">Name</label>
                    <input 
                      type="text" 
                      value={editForm.name || ''}
                      onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                      className="bg-black border-b border-neutral-700 p-2 text-sm font-bold focus:border-accent outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-text-secondary tracking-widest">Login ID</label>
                    <input 
                      type="text" 
                      value={editForm.username || ''}
                      onChange={(e) => setEditForm({...editForm, username: e.target.value})}
                      className="bg-black border-b border-neutral-700 p-2 text-sm font-bold focus:border-accent outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-text-secondary tracking-widest">Email</label>
                    <input 
                      type="email" 
                      value={editForm.email || ''}
                      onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                      className="bg-black border-b border-neutral-700 p-2 text-sm font-bold focus:border-accent outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-text-secondary tracking-widest">New Password</label>
                    <input 
                      type="password" 
                      value={editForm.password || ''}
                      onChange={(e) => setEditForm({...editForm, password: e.target.value})}
                      placeholder="Leave blank to keep current"
                      className="bg-black border-b border-neutral-700 p-2 text-sm font-bold focus:border-accent outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-text-secondary tracking-widest">Level</label>
                    <select 
                      value={editForm.role}
                      onChange={(e) => setEditForm({...editForm, role: e.target.value as any})}
                      className="bg-black border-b border-neutral-700 p-2 text-sm font-bold focus:border-accent outline-none"
                    >
                      <option value="user">Employee</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : (
              // VIEW MODE
              <div className="flex items-center gap-6">
                <div className={`p-4 rounded-full ${user.role === 'admin' ? 'bg-accent/20 text-accent' : 'bg-white/10 text-white'}`}>
                  {user.role === 'admin' ? <Shield size={24} /> : <UserIcon size={24} />}
                </div>
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-xl font-black leading-none">{user.name}</h3>
                    <span className={`text-[9px] px-2 py-0.5 font-bold uppercase tracking-widest ${
                      user.role === 'admin' ? 'bg-accent text-black' : 'bg-neutral-800 text-text-secondary'
                    }`}>
                      {user.role}
                    </span>
                  </div>
                  <div className="text-[10px] font-bold text-text-secondary tracking-[2px]">
                    ID: {user.username} • {user.email}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 sm:border-l border-neutral-800 sm:pl-6">
              {editingId === user.id ? (
                <>
                  <button 
                    onClick={handleSave}
                    className="p-3 bg-white text-black hover:bg-accent transition-all"
                    title="Save Changes"
                  >
                    <Check size={20} />
                  </button>
                  <button 
                    onClick={cancelEdit}
                    className="p-3 border export border-neutral-700 text-text-secondary hover:text-white transition-all"
                    title="Cancel"
                  >
                    <X size={20} />
                  </button>
                </>
              ) : (
                <>
                  <button 
                    onClick={() => startEdit(user)}
                    className="p-3 text-text-secondary hover:text-accent transition-all"
                    title="Modify User"
                  >
                    <Edit2 size={20} />
                  </button>
                  {user.id !== currentUser.id && (
                    <button 
                      onClick={() => { if(confirm(`DEACTIVATE ${user.name}?`)) onDeleteUser(user.id); }}
                      className="p-3 text-text-secondary hover:text-red-500 transition-all"
                      title="Terminate Access"
                    >
                      <Trash2 size={20} />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}

        {users.length === 0 && (
          <div className="p-20 text-center border-2 border-dashed border-neutral-800">
            <p className="text-text-secondary text-[10px] uppercase tracking-[3px] font-bold">No registered accounts found</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
