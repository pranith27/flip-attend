import React, { useRef, useEffect, useState } from 'react';
import { Camera, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';

interface CameraViewProps {
  onCapture: (video: HTMLVideoElement) => void;
  isLoading?: boolean;
}

export default function CameraView({ onCapture, isLoading }: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function setupCamera() {
      try {
        const userStream = await navigator.mediaDevices.getUserMedia({ 
          video: { 
            width: { ideal: 1280 }, 
            height: { ideal: 720 },
            facingMode: 'user'
          } 
        });
        setStream(userStream);
        if (videoRef.current) {
          videoRef.current.srcObject = userStream;
        }
      } catch (err) {
        setError('Camera access denied. Please enable camera permissions.');
        console.error(err);
      }
    }
    setupCamera();

    return () => {
      stream?.getTracks().forEach(track => track.stop());
    };
  }, []);

  const handleCapture = () => {
    if (videoRef.current) {
      onCapture(videoRef.current);
    }
  };

  return (
    <div className="relative w-full aspect-square bg-[#111] border-2 border-[#333] overflow-hidden flex items-center justify-center">
      {error ? (
        <div className="flex flex-col items-center justify-center h-full p-6 text-center">
          <Camera className="w-12 h-12 text-red-500 mb-4" />
          <p className="text-text-secondary italic">{error}</p>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            autoPlay
            muted
            className="w-full h-full object-cover"
          />
          
          {/* Scan Line */}
          <div className="absolute left-0 w-full h-[2px] bg-accent shadow-[0_0_15px_#00FF7F] animate-scan z-10" />
          
          {/* Face Placeholder */}
          <div className="absolute w-[240px] h-[320px] border-2 border-dashed border-white/20 rounded-[120px_120px_80px_80px] z-10" />

          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-accent text-black px-6 py-2 font-bold rounded-full text-xs uppercase tracking-wider flex items-center gap-2 z-20 whitespace-nowrap">
            <div className="w-2 h-2 rounded-full bg-black animate-pulse" />
            Live Detection Active
          </div>
          
          <div className="absolute inset-0 flex items-center justify-center">
            <button
              onClick={handleCapture}
              disabled={isLoading}
              className="group relative z-30"
            >
              <div className={`
                p-6 rounded-full border-4 border-white/10 hover:border-accent/30 transition-all transform active:scale-95
                ${isLoading ? 'animate-pulse' : ''}
              `}>
                {isLoading ? (
                  <RefreshCw className="w-10 h-10 text-accent animate-spin" />
                ) : (
                  <Camera className="w-10 h-10 text-white/50 group-hover:text-accent" />
                )}
              </div>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
