import React from 'react';
import { motion } from 'motion/react';
import { AttendanceRecord } from '../types';

interface LogsViewProps {
  records: AttendanceRecord[];
  onPurge: () => void;
}

export default function LogsView({ records, onPurge }: LogsViewProps) {
  return (
    <motion.div 
      key="logs"
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -20 }}
      className="h-full flex flex-col pt-6 lg:pt-0"
    >
      <div className="flex justify-between items-baseline mb-8 lg:mb-12">
        <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-[-2px] lg:tracking-[-4px] uppercase">System<br/>Logs</h2>
        <button 
          onClick={onPurge}
          className="text-[10px] font-black text-red-500 hover:text-white transition-colors tracking-widest uppercase underline underline-offset-8"
        >
          Purge
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto pr-4 space-y-4 font-mono scrollbar-hide">
        {records.length === 0 ? (
          <div className="text-[10px] text-text-secondary uppercase tracking-[4px] mt-20 text-center italic">Empty Registry</div>
        ) : (
          records.map(r => (
            <div key={r.id} className="border border-[#222] p-4 lg:p-6 flex flex-col gap-2 hover:border-accent/40 transition-colors">
              <div className="flex justify-between items-center text-[10px] font-bold text-text-secondary tracking-widest">
                <span>{new Date(r.timestamp).toLocaleDateString()}</span>
                <span className={r.type === 'check-in' ? 'text-accent' : 'text-orange-500'}>
                   [{r.type.toUpperCase()}]
                </span>
              </div>
              <div className="flex justify-between items-end">
                <div className="flex flex-col">
                  <span className="text-lg lg:text-xl font-black">{r.userName}</span>
                  <span className="text-[10px] text-text-secondary mt-1">{r.location.latitude.toFixed(4)}, {r.location.longitude.toFixed(4)}</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-bold text-white">{new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                  <a 
                    href={`https://maps.google.com?q=${r.location.latitude},${r.location.longitude}`}
                    target="_blank" rel="noreferrer"
                    className="text-[10px] font-black text-white underline underline-offset-4 hover:text-accent transition-colors"
                  >
                    MAP
                  </a>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </motion.div>
  );
}
