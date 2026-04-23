import React from 'react';
import { motion } from 'motion/react';

interface AuthViewProps {
  currentTime: Date;
  onAuth: (type: 'check-in' | 'check-out') => void;
  currentStatus?: 'check-in' | 'check-out' | null;
}

export default function AuthView({ currentTime, onAuth, currentStatus }: AuthViewProps) {
  return (
    <motion.div 
      key="auth"
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -20 }}
      className="h-full flex flex-col justify-center lg:justify-between py-10 lg:py-0"
    >
      <div className="time-display text-center lg:text-left mb-10 lg:mb-0">
        <div className="text-[80px] sm:text-[100px] lg:text-[140px] font-black leading-[0.85] tracking-[-4px] lg:tracking-[-8px] mb-4">
          {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
        </div>
        <div className="text-xl lg:text-2xl text-text-secondary font-light">
          {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:gap-6">
        <button
          onClick={() => onAuth('check-in')}
          disabled={currentStatus === 'check-in'}
          className={`h-24 lg:h-32 border-2 transition-all group relative px-8 lg:px-10 flex items-center ${
            currentStatus === 'check-in' 
              ? 'bg-neutral-800 border-neutral-800 cursor-not-allowed opacity-50' 
              : 'bg-accent border-accent hover:bg-white hover:border-white'
          }`}
        >
          <span className={`text-[32px] sm:text-[44px] lg:text-[54px] font-black tracking-[-1px] lg:tracking-[-2px] uppercase ${currentStatus === 'check-in' ? 'text-neutral-500' : 'text-black'}`}>CHECK IN</span>
          <span className={`absolute right-6 lg:right-10 text-[10px] font-bold uppercase tracking-widest hidden sm:block ${currentStatus === 'check-in' ? 'text-neutral-500' : 'text-black opacity-50'}`}>
            {currentStatus === 'check-in' ? 'ACTIVE_SESSION' : 'SHIFT_START'}
          </span>
        </button>

        <button
          onClick={() => onAuth('check-out')}
          disabled={currentStatus !== 'check-in'}
          className={`h-24 lg:h-32 border-2 transition-all group relative px-8 lg:px-10 flex items-center ${
            currentStatus !== 'check-in'
              ? 'border-neutral-800 cursor-not-allowed opacity-30 text-neutral-600'
              : 'border-white hover:bg-white hover:text-black text-white'
          }`}
        >
          <span className={`text-[32px] sm:text-[44px] lg:text-[54px] font-black tracking-[-1px] lg:tracking-[-2px] uppercase ${currentStatus !== 'check-in' ? '' : 'group-hover:text-black'}`}>CHECK OUT</span>
          <span className="absolute right-6 lg:right-10 text-[10px] font-bold opacity-30 uppercase tracking-widest hidden sm:block">SHIFT_END</span>
        </button>
      </div>
    </motion.div>
  );
}
