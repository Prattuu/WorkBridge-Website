import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  QrCode,
  Scan,
  Clock,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Coins,
  ArrowRight,
  AlertCircle,
  Play,
  Square,
  Sparkles
} from 'lucide-react';

export const QRShiftScanner = ({ gigId, onShiftDone }) => {
  const {
    activeShift,
    activeEscrowToken,
    timerSeconds,
    formatTimer,
    accruedPayout,
    punchInShift,
    punchOutShift,
    resetDemoShift
  } = usePlatform();
  const { t, speakText } = useLanguage();

  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [settlementSuccess, setSettlementSuccess] = useState(null);

  // Play audio tone on punch in / punch out
  const playAudioTone = (frequency = 520, type = 'sine', duration = 0.25) => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      console.warn('Audio tone not supported', e);
    }
  };

  // Perform Scan 1: Punch In
  const handleScanPunchIn = () => {
    setIsScanning(true);
    setScanMessage('Scanning employer dynamic QR code & validating 5 km geofence...');

    setTimeout(() => {
      const res = punchInShift(gigId || activeEscrowToken?.gig_id || 'gig_semi_02');
      setIsScanning(false);
      playAudioTone(640, 'triangle', 0.3); // High affirmative chime
      speakText('Punch In Successful! Metro Escrow funds locked. Shift timer started.');
      setScanMessage('Scan Verified: Escrow locked to HELD. Shift timer is running.');
    }, 1200);
  };

  // Perform Scan 2: Punch Out
  const handleScanPunchOut = () => {
    setIsScanning(true);
    setScanMessage('Scanning punch-out QR token & verifying GPS coordinates...');

    setTimeout(() => {
      const res = punchOutShift(activeShift?.id);
      setIsScanning(false);
      playAudioTone(880, 'sine', 0.4); // Completion chime
      speakText(`Punch Out Verified! INR ${res.payoutAmount || 960} released instantly via UPI.`);
      setSettlementSuccess(res);
      setScanMessage('Shift Completed! Escrow token RELEASED. Instant UPI settlement executed.');
      if (onShiftDone) onShiftDone();
    }, 1200);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="w-6 h-6 text-emerald-600" />
            <h3 className="text-xl font-black text-slate-900">Dynamic QR Shift Scanner</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
              Single-Token Escrow
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Scan 1 locks employer escrow funds into <strong>Held</strong>. Scan 2 verifies shift closure and executes instant UPI transfer to <strong>Released</strong>.
          </p>
        </div>

        {/* Escrow State Pill */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-bold">Escrow State:</span>
          <span className={`px-3 py-1 rounded-xl text-xs font-black uppercase ${
            activeEscrowToken?.status === 'Held'
              ? 'bg-amber-100 text-amber-900 border border-amber-300'
              : activeEscrowToken?.status === 'Released'
              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
              : 'bg-blue-100 text-blue-900 border border-blue-300'
          }`}>
            {activeEscrowToken?.status || 'Held'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        
        {/* Left: Dynamic Scanner Viewport */}
        <div className="space-y-4">
          <div className="relative rounded-3xl bg-slate-950 aspect-square max-w-sm mx-auto flex flex-col items-center justify-center p-6 text-white overflow-hidden shadow-2xl border-4 border-slate-800">
            
            {/* Viewfinder Reticle */}
            <div className="relative w-56 h-56 border-2 border-emerald-400/80 rounded-2xl flex items-center justify-center">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 -mt-1 -ml-1 rounded-tl-lg"></div>
              <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 -mt-1 -mr-1 rounded-tr-lg"></div>
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 -mb-1 -ml-1 rounded-bl-lg"></div>
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 -mb-1 -mr-1 rounded-br-lg"></div>

              {/* Animated Laser Scanning Line */}
              {isScanning && (
                <div className="absolute left-2 right-2 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_15px_#10B981] animate-bounce"></div>
              )}

              {/* QR Mock Center */}
              <div className="p-3 bg-white rounded-xl shadow-lg">
                <QrCode className="w-24 h-24 text-slate-900" />
              </div>
            </div>

            <span className="text-[11px] font-bold text-slate-400 mt-4 text-center">
              Point camera at Employer tablet or terminal
            </span>
            <span className="text-[9px] font-mono text-emerald-400 mt-0.5">
              TOKEN: {activeEscrowToken?.token_hash?.slice(0, 18)}...
            </span>
          </div>

          {scanMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center text-xs font-bold text-emerald-800 animate-fadeIn">
              {scanMessage}
            </div>
          )}
        </div>

        {/* Right: Live Shift Clock & Dual-Scan Action Buttons */}
        <div className="space-y-6">
          
          {/* Shift Details & Accrued Wage Clock */}
          <div className="bg-gradient-to-br from-slate-900 to-blue-950 text-white rounded-3xl p-6 shadow-xl border border-blue-900/60 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-300 block">Shift in Progress</span>
                <h4 className="font-black text-white text-base">
                  {activeShift?.gig_title || 'Express Warehouse Pallet Sorter'}
                </h4>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                14.2m Geo-Verified
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-300 block">Worked Time</span>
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
              <span>Rate: ₹{activeShift?.hourly_rate || 240}/hr</span>
              <span>Target Max: ₹{activeShift?.max_escrow_wage || 960}</span>
            </div>
          </div>

          {/* Dual Action Controls */}
          <div className="space-y-3">
            {!activeShift || activeShift.status !== 'active' ? (
              <button
                id="punch-in-qr-scan-btn"
                onClick={handleScanPunchIn}
                disabled={isScanning}
                className="w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition transform active:scale-98"
              >
                {isScanning ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Scan className="w-5 h-5 text-emerald-200" />}
                <span>Scan 1: Punch-In (Lock Escrow to Held)</span>
              </button>
            ) : (
              <button
                id="punch-out-qr-scan-btn"
                onClick={handleScanPunchOut}
                disabled={isScanning}
                className="w-full py-4 px-6 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition transform active:scale-98"
              >
                {isScanning ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Scan className="w-5 h-5 text-rose-200" />}
                <span>Scan 2: Punch-Out (Release Instant Payout)</span>
              </button>
            )}

            <button
              onClick={resetDemoShift}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 text-xs font-bold transition"
            >
              Reset Demo Shift & Escrow State
            </button>
          </div>

          {/* Instant UPI Settlement Receipt Card */}
          {settlementSuccess && (
            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-300 text-xs space-y-2 animate-fadeIn">
              <div className="flex items-center justify-between font-black text-emerald-900">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Instant UPI Settlement Executed</span>
                </span>
                <span className="text-sm font-mono">+₹{settlementSuccess.payoutAmount}</span>
              </div>
              <p className="text-emerald-800 text-[11px]">
                Disbursed to VPA: <strong>ramesh.patil@okaxis</strong> • Duration: {settlementSuccess.durationMinutes} mins
              </p>
              <div className="text-[10px] font-mono text-emerald-600 truncate">
                TX: {settlementSuccess.txHash}
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};

export default QRShiftScanner;

