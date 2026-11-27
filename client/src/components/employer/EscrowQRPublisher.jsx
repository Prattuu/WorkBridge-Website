import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  QrCode,
  Lock,
  Unlock,
  Coins,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Send
} from 'lucide-react';

export const EscrowQRPublisher = () => {
  const {
    activeEscrowToken,
    activeShift,
    timerSeconds,
    formatTimer,
    accruedPayout,
    fundAndUnlockEscrowQR,
    punchOutShift,
    resetDemoShift
  } = usePlatform();
  const { t } = useLanguage();

  const [isFunding, setIsFunding] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);

  // Check state:
  // Is dynamic QR unlocked? Only when status is 'Held' or 'Released'
  const isLocked = activeEscrowToken?.status === 'Created';
  const isHeld = activeEscrowToken?.status === 'Held';
  const isReleased = activeEscrowToken?.status === 'Released';

  const handleFundEscrow = () => {
    setIsFunding(true);
    setTimeout(() => {
      fundAndUnlockEscrowQR(activeEscrowToken?.id);
      setIsFunding(false);
    }, 1000);
  };

  const handleReleasePayment = () => {
    setIsReleasing(true);
    setTimeout(() => {
      punchOutShift(activeShift?.id);
      setIsReleasing(false);
    }, 1000);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">Dynamic Escrow Lock & QR Publisher</h3>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
              isLocked
                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                : isHeld
                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            }`}>
              {isLocked ? 'STRICTLY LOCKED' : isHeld ? 'HELD (QR UNLOCKED)' : 'RELEASED & SETTLED'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic QR code generation is strictly secured. It only activates after employer confirms escrow deposit into the Razorpay Virtual Vault.
          </p>
        </div>

        <button
          onClick={resetDemoShift}
          className="text-xs font-bold text-slate-500 hover:text-slate-800 transition"
        >
          Reset Demo State
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        
        {/* Left: Dynamic QR Code Box (Locked vs Active) */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="relative rounded-3xl bg-slate-950 p-6 text-white overflow-hidden shadow-2xl border-4 border-slate-800 max-w-xs w-full aspect-square flex flex-col items-center justify-center">
            
            {isLocked ? (
              // LOCKED STATE (Strict Policy)
              <div className="space-y-3 p-4 flex flex-col items-center animate-fadeIn">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border-2 border-rose-500 flex items-center justify-center text-rose-400">
                  <Lock className="w-8 h-8" />
                </div>
                <h4 className="font-black text-white text-sm">Dynamic QR Strictly Locked</h4>
                <p className="text-[11px] text-slate-400 max-w-[200px]">
                  Deposit escrow funds into vault to unlock punch-in token QR code.
                </p>
                <div className="px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-950/80 text-rose-300 border border-rose-800">
                  ESCROW REQUIRED: ₹{activeEscrowToken?.amount || 960}
                </div>
              </div>
            ) : (
              // UNLOCKED STATE (Held or Released)
              <div className="space-y-2 p-2 flex flex-col items-center animate-fadeIn">
                <div className="p-3 bg-white rounded-2xl shadow-xl">
                  <QrCode className="w-36 h-36 text-slate-900" />
                </div>
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[11px] mt-2">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Dynamic Token Valid (5km Geo-Fence)</span>
                </div>
                <span className="font-mono text-[9px] text-slate-400 truncate max-w-[220px]">
                  {activeEscrowToken?.token_hash}
                </span>
              </div>
            )}

          </div>

          {/* Action to Fund or Release */}
          {isLocked && (
            <button
              id="fund-escrow-deposit-btn"
              onClick={handleFundEscrow}
              disabled={isFunding}
              className="w-full max-w-xs py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg transition transform active:scale-95"
            >
              {isFunding ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4 text-emerald-200" />}
              <span>Deposit ₹{activeEscrowToken?.amount || 960} & Unlock QR</span>
            </button>
          )}

          {isHeld && (
            <div className="w-full max-w-xs text-center">
              <span className="text-[11px] text-emerald-700 font-bold flex items-center justify-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Escrow Held in Vault. Worker can punch in/out.</span>
              </span>
            </div>
          )}
        </div>

        {/* Right: Live Shift Monitoring Clock & Release Button */}
        <div className="space-y-5">
          
          <div className="bg-gradient-to-br from-slate-900 to-[#14255C] text-white p-6 rounded-3xl shadow-xl border border-blue-900 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-300 block">Active Shift Monitor</span>
                <h4 className="font-black text-white text-base">
                  {activeShift?.gig_title || 'Express Warehouse Pallet Sorter'}
                </h4>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                isHeld ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30' : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
              }`}>
                {activeShift?.status === 'active' ? 'Shift In Progress' : 'Shift Settled'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-300 block">Elapsed Timer</span>
                <div className="text-3xl font-mono font-black text-amber-400 mt-0.5">
                  {formatTimer(timerSeconds)}
                </div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-300 block">Accrued Wage</span>
                <div className="text-3xl font-mono font-black text-emerald-400 mt-0.5">
                  ₹{accruedPayout > 0 ? accruedPayout : 152.00}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-blue-200">
              <span>Assigned Partner: <strong>{activeShift?.worker_name || 'Ramesh Patil'}</strong></span>
              <span>Rate: ₹{activeShift?.hourly_rate || 240}/hr</span>
            </div>
          </div>

          {/* Escrow Release Button */}
          {isHeld && (
            <button
              id="employer-release-payment-btn"
              onClick={handleReleasePayment}
              disabled={isReleasing}
              className="w-full py-4 px-6 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl transition transform active:scale-98"
            >
              {isReleasing ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-200" />
                  <span>Settling Instant UPI Transfer...</span>
                </>
              ) : (
                <>
                  <Send className="w-5 h-5 text-emerald-400" />
                  <span>Release Final Payment (₹{activeEscrowToken?.amount || 960})</span>
                </>
              )}
            </button>
          )}

          {isReleased && (
            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-300 text-xs space-y-1.5 animate-fadeIn">
              <div className="flex items-center gap-2 font-black text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Shift Escrow Successfully Released!</span>
              </div>
              <p className="text-emerald-800 text-[11px]">
                Payment of ₹{activeEscrowToken?.amount || 960} instantly disbursed to worker UPI account. Audit signature verified.
              </p>
              <div className="text-[10px] font-mono text-emerald-700 truncate">
                TX: {activeEscrowToken?.tx_hash || '0x4f128ab67cde8910fedcba98'}
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};

export default EscrowQRPublisher;

