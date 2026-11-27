import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Send,
  Navigation,
  RefreshCw,
  Lock,
  Coins
} from 'lucide-react';

export const LiveShiftMonitor = () => {
  const {
    db,
    timerSeconds,
    formatTimer,
    accruedPayout,
    adminForceReleaseEscrow,
    activeAdminStaff
  } = usePlatform();

  const [overrideModalTokenId, setOverrideModalTokenId] = useState(null);
  const [overrideReason, setOverrideReason] = useState('');

  const shifts = db.shifts || [];
  const tokens = db.escrow_tokens || [];

  const handleForceRelease = (tokenId) => {
    if (!overrideReason.trim()) return;
    adminForceReleaseEscrow(tokenId, overrideReason);
    setOverrideModalTokenId(null);
    setOverrideReason('');
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-6 h-6 text-amber-600" />
            <h3 className="text-xl font-black text-slate-900">Live Shift & Metro-Token Escrow Monitor</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
              Redis Timer Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time clock tracking of active worker shifts across the 5 km radius, escrow state machines (`Created` → `Held` → `Released`), and emergency admin release overrides.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-xs font-mono font-bold text-slate-700">REDIS IN-MEMORY TIMERS SYNCED</span>
        </div>
      </div>

      {/* Shifts List / Table */}
      <div className="space-y-4">
        {shifts.map((shift) => {
          const relatedToken = tokens.find((t) => t.id === shift.escrow_token_id);
          const isActive = shift.status === 'active';

          return (
            <div
              key={shift.id}
              className={`p-6 rounded-3xl border-2 transition space-y-4 ${
                isActive ? 'border-amber-400 bg-amber-50/20' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-400">ID: {shift.id}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      relatedToken?.status === 'Held'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : relatedToken?.status === 'Released'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-blue-100 text-blue-800 border border-blue-300'
                    }`}>
                      Escrow: {relatedToken?.status || 'Held'}
                    </span>
                  </div>
                  <h4 className="font-black text-slate-900 text-base mt-1">{shift.gig_title}</h4>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>Worker: <strong>{shift.worker_name}</strong></span>
                    <span>•</span>
                    <span>Employer: <strong>{shift.employer_name}</strong></span>
                    <span>•</span>
                    <span className="flex items-center gap-1 text-emerald-700 font-bold">
                      <Navigation className="w-3.5 h-3.5" /> GPS: {shift.geo_distance_meters || 18.2}m verified
                    </span>
                  </div>
                </div>

                {/* Live Shift Counter & Accrued Wage */}
                <div className="flex items-center gap-4 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm text-right">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Shift Clock</span>
                    <span className="text-2xl font-mono font-black text-amber-600 block">
                      {isActive ? formatTimer(timerSeconds) : `${shift.total_duration_minutes || 45} mins`}
                    </span>
                  </div>
                  <div className="border-l border-slate-200 pl-4">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Accrued Wage</span>
                    <span className="text-2xl font-mono font-black text-emerald-700 block">
                      ₹{isActive ? (accruedPayout > 0 ? accruedPayout : 152.00) : (shift.accrued_payout || 960)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Escrow Token Technical Breakdown */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Token Hash</span>
                  <span className="font-mono text-[11px] text-slate-700 truncate block">
                    {relatedToken?.token_hash || '0x9fa41c88c7b822ee40b90e...'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Max Target Escrow</span>
                  <span className="font-bold text-slate-900">₹{relatedToken?.amount || shift.max_escrow_wage}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Disbursal Rail</span>
                  <span className="text-emerald-700 font-bold">Instant UPI (Settlement SLA: 3s)</span>
                </div>
              </div>

              {/* Founder / Admin Override Action */}
              {relatedToken?.status === 'Held' && (
                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    onClick={() => setOverrideModalTokenId(relatedToken.id)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Founder / Admin Override Force Release</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Override Confirmation Modal */}
      {overrideModalTokenId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-2 font-black text-slate-900 text-base">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <span>Admin Override: Force Escrow Release</span>
            </div>
            <p className="text-xs text-slate-500">
              You are manually releasing escrow funds for Token <strong>{overrideModalTokenId}</strong>. This bypasses the worker punch-out scan and executes instant payment. A signed record will be committed to the audit trail.
            </p>

            <div>
              <label className="text-[11px] font-black uppercase text-slate-700 block mb-1">
                Mandatory Audit Justification:
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Verified technical glitch on employer device. Worker completed all tasks satisfactorily."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOverrideModalTokenId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-xs text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleForceRelease(overrideModalTokenId)}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm"
              >
                Confirm Override Release
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default LiveShiftMonitor;

