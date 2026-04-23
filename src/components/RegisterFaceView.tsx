import React from 'react';
import { motion } from 'motion/react';

interface RegisterFaceViewProps {
  onRegister: (video: HTMLVideoElement) => void;
  isProcessing: boolean;
}

export default function RegisterFaceView({ onRegister, isProcessing }: RegisterFaceViewProps) {
  const handleRegister = () => {
    const video = document.querySelector('video');
    if (video) {
        onRegister(video);
    }
  };

  return (
    <motion.div 
      key="register-face"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      className="h-full flex flex-col pt-6 lg:pt-10"
    >
      <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-[-2px] lg:tracking-[-4px] uppercase mb-8 lg:mb-12">Security<br/>Setup</h2>
      <div className="space-y-6">
        <p className="text-lg font-bold text-accent uppercase tracking-tighter leading-tight italic">
          Account created. Final security step required:
        </p>
        <div className="p-6 border-2 border-accent/20 bg-accent/5">
          <p className="text-xs text-text-secondary leading-relaxed uppercase tracking-wider">
            Please position your face clearly in the scanner pane on the left. We need to create your unique biometric template for future check-ins.
          </p>
        </div>
        <button
          onClick={handleRegister}
          disabled={isProcessing}
          className="w-full bg-accent text-black py-6 text-xl font-black uppercase hover:bg-white transition-all disabled:opacity-50"
        >
          {isProcessing ? 'SCANNING ENGINE...' : 'SCAN & ACTIVATE FACE ID'}
        </button>
      </div>
    </motion.div>
  );
}
