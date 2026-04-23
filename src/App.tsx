/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { loadModels, getFaceDescriptor, compareFaces } from './services/faceAuth';
import { User, AttendanceRecord, STORAGE_KEYS } from './types';
import CameraView from './components/CameraView';
import AuthView from './components/AuthView';
import SignupView from './components/SignupView';
import LoginView from './components/LoginView';
import RegisterFaceView from './components/RegisterFaceView';
import UserManagerView from './components/UserManagerView';
import LogsView from './components/LogsView';
import { AnimatePresence, motion } from 'motion/react';

export default function App() {
  // Navigation State
  const [view, setView] = useState<'auth' | 'register' | 'dashboard' | 'login' | 'login-admin' | 'setup' | 'registry'>('login');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  
  // Loading & Processing States
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Data State
  const [users, setUsers] = useState<User[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // 1. Core Timers
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 2. Data Initialization
  useEffect(() => {
    async function init() {
      try {
        await loadModels();
        const storedUsers = localStorage.getItem(STORAGE_KEYS.USERS);
        const storedRecords = localStorage.getItem(STORAGE_KEYS.RECORDS);
        const storedSession = localStorage.getItem(STORAGE_KEYS.SESSION);
        
        if (storedUsers) setUsers(JSON.parse(storedUsers));
        if (storedRecords) setRecords(JSON.parse(storedRecords));
        if (storedSession) {
          const session: User = JSON.parse(storedSession);
          setCurrentUser(session);
          // If logged in but no face, go to setup
          if (!session.faceDescriptor || session.faceDescriptor.length === 0) {
            setView('setup');
          } else {
            setView('auth');
          }
        }
      } catch (err) {
        console.error('Core init failure:', err);
      } finally {
        setIsLoading(false);
      }
    }
    init();
  }, []);

  // 3. Persistence Helpers
  const saveUsers = (newUsers: User[]) => {
    setUsers(newUsers);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(newUsers));
  };

  const saveRecords = (newRecords: AttendanceRecord[]) => {
    setRecords(newRecords);
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(newRecords));
  };

  const setSession = (user: User | null) => {
    setCurrentUser(user);
    if (user) {
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      if (!user.faceDescriptor || user.faceDescriptor.length === 0) {
        setView('setup');
      } else {
        setView('auth');
      }
    } else {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      setView('login');
    }
  };

  // 5. Derived State
  const currentUserStatus = currentUser 
    ? records.find(r => r.userId === currentUser.id)?.type 
    : null;

  // 6. Auth & Biometric Handlers
  const handleSignup = async (data: { name: string, username: string, email: string, password?: string, role: 'admin' | 'user' }) => {
    if (!data.name || !data.username || !data.email) {
      setMessage({ type: 'error', text: 'Missing data' });
      return;
    }
    
    // Check if user exists
    if (users.some(u => u.username === data.username)) {
      setMessage({ type: 'error', text: 'USERNAME TAKEN' });
      return;
    }

    if (users.some(u => u.email === data.email)) {
      setMessage({ type: 'error', text: 'EMAIL ALREADY REGISTERED' });
      return;
    }

    const newUser: User = {
      id: crypto.randomUUID(),
      ...data,
      faceDescriptor: [],
    };
    saveUsers([...users, newUser]);
    setMessage({ type: 'success', text: `ACCOUNT CREATED: ${newUser.name}` });
    setSession(newUser);
  };

  const handleUpdateUser = (updatedUser: User) => {
    const updatedUsers = users.map(u => u.id === updatedUser.id ? updatedUser : u);
    saveUsers(updatedUsers);
    // If we updated ourselves, update session too
    if (currentUser && updatedUser.id === currentUser.id) {
       localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(updatedUser));
       setCurrentUser(updatedUser);
    }
    setMessage({ type: 'success', text: `UPDATED: ${updatedUser.name}` });
  };

  const handleDeleteUser = (userId: string) => {
    const updatedUsers = users.filter(u => u.id !== userId);
    saveUsers(updatedUsers);
    setMessage({ type: 'success', text: 'USER DELETED' });
  };

  const handleFaceRegistration = async (video: HTMLVideoElement) => {
    if (!currentUser) return;
    setIsProcessing(true);
    try {
      const descriptor = await getFaceDescriptor(video);
      if (descriptor) {
        const updatedUser = {
          ...currentUser,
          faceDescriptor: Array.from(descriptor),
        };
        const updatedUsers = users.map(u => u.id === updatedUser.id ? updatedUser : u);
        saveUsers(updatedUsers);
        setSession(updatedUser);
        setMessage({ type: 'success', text: 'FACE ID REGISTERED' });
      } else {
        setMessage({ type: 'error', text: 'SCAN FAILED' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'SYSTEM ERROR' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAuth = async (video: HTMLVideoElement, type: 'check-in' | 'check-out') => {
    setIsProcessing(true);
    try {
      const descriptor = await getFaceDescriptor(video);
      if (!descriptor) {
        setMessage({ type: 'error', text: 'SCAN FAILED' });
        return;
      }

      let matchedUser = null;
      for (const u of users) {
        if (await compareFaces(descriptor, new Float32Array(u.faceDescriptor))) {
          matchedUser = u;
          break;
        }
      }

      if (matchedUser) {
        // Ensure biometric matches current session if logged in
        if (currentUser && matchedUser.id !== currentUser.id && currentUser.role !== 'admin') {
           setMessage({ type: 'error', text: 'IDENTITY MISMATCH' });
           return;
        }

        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const now = new Date();
            const timestamp = now.toISOString();
            const timeStr = now.toLocaleTimeString();
            const locationStr = `LAT: ${pos.coords.latitude.toFixed(4)}, LNG: ${pos.coords.longitude.toFixed(4)}`;

            const newRecord: AttendanceRecord = {
              id: crypto.randomUUID(),
              userId: matchedUser!.id,
              userName: matchedUser!.name,
              type,
              timestamp,
              location: {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              },
            };
            
            saveRecords([newRecord, ...records]);
            
            if (type === 'check-in') {
              setMessage({ 
                type: 'success', 
                text: `SUCCESS: YOU HAVE CHECKED IN AT ${timeStr}` 
              });
              alert(`AUTHENTICATION SUCCESSFUL\n\nUser: ${matchedUser!.name}\nAction: CHECK-IN\nTime: ${timeStr}\nLocation: ${locationStr}`);
            } else {
              setMessage({ 
                type: 'success', 
                text: `SUCCESS: YOU HAVE CHECKED OUT AT ${timeStr}` 
              });
              alert(`AUTHENTICATION SUCCESSFUL\n\nUser: ${matchedUser!.name}\nAction: CHECK-OUT\nTime: ${timeStr}\nLocation: ${locationStr}\n\nSession Terminated.`);
            }
          },
          (error) => {
            console.error('Geo error:', error);
            setMessage({ type: 'error', text: 'LOCATION ACCESS REQUIRED' });
            alert('Location access is required for attendance verification. Please enable GPS.');
          },
          { enableHighAccuracy: true, timeout: 5000 }
        );
      } else {
        setMessage({ type: 'error', text: 'IDENTITY UNKNOWN' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'AUTH FAILED' });
    } finally {
      setIsProcessing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-accent font-sans">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-accent/20 border-t-accent rounded-full animate-spin" />
          <p className="tracking-[0.2em] animate-pulse text-[10px] font-bold uppercase text-white">Initializing Engine</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-text-primary font-sans flex flex-col">
      {/* GLOBAL HEADER */}
      <header className="px-6 lg:px-10 py-6 lg:py-10 flex flex-col sm:flex-row justify-between items-center border-b border-[#222] gap-4">
        <div 
          className="text-xl lg:text-2xl font-black tracking-[-1px] uppercase cursor-pointer"
          onClick={() => view !== 'login' && setView('auth')}
        >
          FLIP ATTEND
        </div>
        <div className="flex gap-4 lg:gap-8 text-[10px] lg:text-[12px] uppercase tracking-[2px] text-text-secondary font-bold">
          {!currentUser ? (
            <>
              {users.length === 0 ? (
                <span className="text-accent animate-pulse">SYSTEM INITIALIZATION</span>
              ) : (
                <>
                  <button 
                    onClick={() => setView('login')}
                    className={`transition-colors ${view === 'login' ? 'text-accent' : ''}`}
                  >
                    LOGIN
                  </button>
                  <button 
                    onClick={() => setView('login-admin')}
                    className={`transition-colors ${view === 'login-admin' ? 'text-accent' : ''}`}
                  >
                    ADMIN LOGIN
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button 
                onClick={() => setView('auth')}
                className={`transition-colors ${view === 'auth' ? 'text-accent' : ''}`}
              >
                BIOMETRIC
              </button>
              {currentUser.role === 'admin' && (
                <>
                  <button 
                    onClick={() => setView('register')}
                    className={`transition-colors ${view === 'register' ? 'text-accent' : ''}`}
                  >
                    ENROLL
                  </button>
                  <button 
                    onClick={() => setView('registry')}
                    className={`transition-colors ${view === 'registry' ? 'text-accent' : ''}`}
                  >
                    MEMBERS
                  </button>
                  <button 
                    onClick={() => setView('dashboard')}
                    className={`transition-colors ${view === 'dashboard' ? 'text-accent' : ''}`}
                  >
                    LOGS
                  </button>
                </>
              )}
              <button 
                onClick={() => setSession(null)}
                className="text-red-500 hover:text-white"
              >
                LOGOUT
              </button>
            </>
          )}
        </div>
      </header>

      <main className={`flex-1 grid ${['auth', 'setup'].includes(view) ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        {/* SCANNER PANE - Only visible when needed */}
        {['auth', 'setup'].includes(view) && (
          <section className="border-b lg:border-b-0 lg:border-r border-[#222] p-6 lg:p-20 flex flex-col justify-center relative bg-[#080808]">
            {/* Show camera for biometric actions */}
            <CameraView 
              isLoading={isProcessing}
              onCapture={() => {}} 
            />
            
            <AnimatePresence>
              {message && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`mt-6 px-6 py-4 border text-[11px] font-black uppercase tracking-widest text-center ${
                    message.type === 'success' ? 'bg-accent/10 border-accent/20 text-accent' : 'bg-red-500/10 border-red-500/20 text-red-500'
                  }`}
                >
                  {message.text}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* CONTENT PANE */}
        <section className={`p-6 lg:p-20 flex flex-col justify-between overflow-hidden ${!['auth', 'setup'].includes(view) ? 'max-w-xl mx-auto w-full' : ''}`}>
          <AnimatePresence mode="wait">
            {users.length === 0 ? (
              <SignupView onSignup={handleSignup} isProcessing={isProcessing} isFirstRun={true} />
            ) : (
              <>
                {view === 'login' && (
                  <LoginView users={users} onLogin={setSession} setMessage={setMessage} onUpdateUser={handleUpdateUser} />
                )}

                {view === 'login-admin' && (
                  <LoginView 
                    users={users} 
                    onLogin={setSession} 
                    setMessage={setMessage} 
                    isAdminOnly 
                    onAdminSignup={() => setView('register')}
                    onUpdateUser={handleUpdateUser}
                  />
                )}

                {view === 'register' && (
                  <SignupView onSignup={handleSignup} isProcessing={isProcessing} isFirstRun={false} />
                )}

                {view === 'registry' && currentUser?.role === 'admin' && (
                  <UserManagerView 
                    users={users} 
                    onUpdateUser={handleUpdateUser} 
                    onDeleteUser={handleDeleteUser}
                    currentUser={currentUser}
                  />
                )}

                {view === 'setup' && (
                  <RegisterFaceView onRegister={handleFaceRegistration} isProcessing={isProcessing} />
                )}

                {view === 'auth' && (
                  <AuthView 
                    currentTime={currentTime} 
                    currentStatus={currentUserStatus}
                    onAuth={(type) => {
                       const vid = document.querySelector('video');
                       if (vid) handleAuth(vid, type);
                       else setMessage({ type: 'error', text: 'HW LINK ERROR' });
                    }} 
                  />
                )}

                {view === 'dashboard' && currentUser?.role === 'admin' && (
                  <LogsView 
                    records={records} 
                    onPurge={() => { if (confirm('Purge all data?')) saveRecords([]); }} 
                  />
                )}
              </>
            )}
          </AnimatePresence>

          <footer className="mt-10 pt-10 border-t border-[#222] flex justify-between items-center">
             <span className="text-[9px] font-black uppercase tracking-[2px] text-text-secondary">FaceAuth v2.1</span>
             {currentUser && (
               <div className="flex items-center gap-2">
                 <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                 <span className="text-[9px] font-black text-accent tracking-[1px]">{currentUser.role}: {currentUser.username}</span>
               </div>
             )}
          </footer>
        </section>
      </main>
    </div>
  );
}
