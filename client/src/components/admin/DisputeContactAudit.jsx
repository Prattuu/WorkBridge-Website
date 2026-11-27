import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  AlertOctagon,
  ShieldAlert,
  PhoneCall,
  MessageSquare,
  CheckCircle2,
  Lock,
  User,
  Clock,
  Sparkles
} from 'lucide-react';

export const DisputeContactAudit = () => {
  const { db, activeAdminStaff } = usePlatform();
  const [selectedSessionId, setSelectedSessionId] = useState('cms_003');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolvedStatus, setResolvedStatus] = useState({});

  const sessions = db.contact_mask_sessions || [];
  const activeSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0];

  const handleResolve = (sessionId, actionType) => {
    setResolvedStatus((prev) => ({
      ...prev,
      [sessionId]: `RESOLVED (${actionType}) by ${activeAdminStaff.name}: ${resolutionNote || 'Mediation note logged.'}`
    }));
    setResolutionNote('');
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-6 h-6 text-rose-600" />
            <h3 className="text-xl font-black text-slate-900">Dispute & Privacy Communication Audit Log</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
              Staff Mediation Console
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Inspect masked proxy conversations, call durations, flagged dispute chats, and customer support interventions with full audit logging.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Sessions List */}
        <div className="space-y-3">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Communication Sessions ({sessions.length}):
          </span>

          {sessions.map((sess) => {
            const isSelected = sess.id === activeSession?.id;
            const isFlagged = sess.is_flagged_for_dispute;

            return (
              <div
                key={sess.id}
                onClick={() => setSelectedSessionId(sess.id)}
                className={`cursor-pointer p-4 rounded-2xl border-2 transition space-y-2 ${
                  isSelected
                    ? 'border-blue-700 bg-blue-50/50 shadow-sm'
                    : isFlagged
                    ? 'border-rose-300 bg-rose-50/30'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-slate-400">{sess.id}</span>
                  {isFlagged && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
                      <AlertOctagon className="w-3 h-3 text-rose-600" />
                      <span>FLAGGED</span>
                    </span>
                  )}
                </div>

                <div>
                  <h5 className="font-black text-slate-900 text-xs">{sess.employer_name}</h5>
                  <span className="text-[11px] text-slate-500">Worker: {sess.worker_name}</span>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Proxy: {sess.virtual_proxy_number}</span>
                  <span>{sess.messages?.length || 0} msgs</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Message Stream & Staff Mediation Panel */}
        <div className="lg:col-span-2 space-y-4">
          
          {activeSession ? (
            <div className="p-6 rounded-3xl border border-slate-200 bg-slate-50/50 space-y-4">
              
              {/* Active Session Info */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-700 block">{activeSession.id}</span>
                  <h4 className="font-black text-slate-900 text-base">{activeSession.employer_name} ↔ {activeSession.worker_name}</h4>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Proxy: <strong>{activeSession.virtual_proxy_number}</strong> • Total Calls: {activeSession.total_calls || 1}
                  </div>
                </div>

                {activeSession.is_flagged_for_dispute && (
                  <div className="bg-rose-100 border border-rose-300 px-3 py-1.5 rounded-xl text-rose-900 text-xs font-bold">
                    Reason: {activeSession.dispute_reason || 'Scope dispute'}
                  </div>
                )}
              </div>

              {/* Chat Message Stream */}
              <div className="h-64 overflow-y-auto bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                {activeSession.messages?.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      msg.sender === 'system'
                        ? 'items-center'
                        : msg.sender === 'worker'
                        ? 'items-end'
                        : 'items-start'
                    }`}
                  >
                    {msg.sender === 'system' ? (
                      <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-[10px] font-bold border border-amber-300">
                        {msg.text}
                      </span>
                    ) : (
                      <div
                        className={`max-w-[80%] rounded-2xl p-3.5 ${
                          msg.sender === 'worker'
                            ? 'bg-[#1E3A8A] text-white rounded-br-none'
                            : 'bg-slate-100 text-slate-900 rounded-bl-none'
                        }`}
                      >
                        <div className="font-bold text-[10px] opacity-75 mb-0.5 uppercase">
                          {msg.sender === 'worker' ? activeSession.worker_name : activeSession.employer_name}
                        </div>
                        <p>{msg.text}</p>
                        <span className="text-[9px] opacity-60 block text-right mt-1">{msg.time}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Staff Mediation & Resolution Box */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <span className="text-xs font-black uppercase text-slate-700 block">
                  Staff Dispute Intervention:
                </span>
                <input
                  type="text"
                  placeholder="Enter staff resolution notes or mediation verdict..."
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleResolve(activeSession.id, 'MEDITATION_APPROVED')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition"
                  >
                    Approve Tip / Scope Adjustment (+₹100)
                  </button>
                  <button
                    onClick={() => handleResolve(activeSession.id, 'WARNING_ISSUED')}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition"
                  >
                    Issue Warning for Scope Creep
                  </button>
                  <button
                    onClick={() => handleResolve(activeSession.id, 'DISMISSED')}
                    className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
                  >
                    Dismiss Dispute
                  </button>
                </div>

                {resolvedStatus[activeSession.id] && (
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs font-bold text-emerald-800 animate-fadeIn">
                    ✓ {resolvedStatus[activeSession.id]}
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 text-xs">
              Select a communication session on the left to inspect conversation history.
            </div>
          )}

        </div>

      </div>

    </div>
  );
};

export default DisputeContactAudit;

