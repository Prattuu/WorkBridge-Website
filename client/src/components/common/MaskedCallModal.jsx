import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ShieldCheck,
  PhoneCall,
  PhoneOff,
  MessageSquare,
  Lock,
  X,
  AlertTriangle,
  Send,
  Clock,
  Radio,
  FileText
} from 'lucide-react';

export const MaskedCallModal = ({ isOpen, onClose, employerName, workerName, gigId }) => {
  const { db, sendMaskedMessage, flagDisputeSession, activeWorkerProfile, activeEmployerProfile } = usePlatform();
  const { t } = useLanguage();

  const [callStatus, setCallStatus] = useState('idle'); // 'idle' | 'calling' | 'connected'
  const [callTimer, setCallTimer] = useState(0);
  const [inputText, setInputText] = useState('');
  const [flagReason, setFlagReason] = useState('');
  const [showFlagModal, setShowFlagModal] = useState(false);

  // Active proxy session
  const session = db.contact_mask_sessions[0] || {
    id: 'cms_default',
    virtual_proxy_number: '+91 22 6900 4589',
    worker_masked_phone: '+91 98XXX-WB101',
    employer_masked_phone: '+91 98XXX-WB201',
    messages: []
  };

  if (!isOpen) return null;

  const handleStartCall = () => {
    setCallStatus('calling');
    setTimeout(() => {
      setCallStatus('connected');
    }, 1800);
  };

  const handleEndCall = () => {
    setCallStatus('idle');
    setCallTimer(0);
  };

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    sendMaskedMessage(session.id, 'worker', inputText);
    setInputText('');
  };

  const handleFlagDispute = () => {
    if (!flagReason.trim()) return;
    flagDisputeSession(session.id, flagReason);
    setShowFlagModal(false);
    setFlagReason('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-[#1E3A8A] text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 rounded-2xl border border-emerald-400/30">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-tight">{t('privacy_shield')}</h3>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-400 text-slate-950">
                  Active
                </span>
              </div>
              <p className="text-xs text-blue-200">
                Direct phone numbers are strictly concealed. Communications logged for compliance.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          
          {/* Virtual Proxy Banner */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-700" />
                <span>Dedicated Proxy Line</span>
              </div>
              <div className="text-xl font-mono font-black text-[#1E3A8A] mt-1">
                {session.virtual_proxy_number}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-500" />
                <span>Masking expires automatically upon shift settlement</span>
              </div>
            </div>

            {/* Virtual Call Buttons */}
            <div>
              {callStatus === 'idle' && (
                <button
                  id="start-masked-call-btn"
                  onClick={handleStartCall}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-md transition transform active:scale-95"
                >
                  <PhoneCall className="w-4 h-4 text-emerald-200" />
                  <span>Call via Proxy</span>
                </button>
              )}

              {callStatus === 'calling' && (
                <button
                  disabled
                  className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center gap-2 animate-pulse"
                >
                  <Radio className="w-4 h-4 animate-spin" />
                  <span>Connecting Bridge...</span>
                </button>
              )}

              {callStatus === 'connected' && (
                <button
                  onClick={handleEndCall}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center gap-2 shadow-md transition"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End Call (00:42)</span>
                </button>
              )}
            </div>
          </div>

          {/* Caller Details Card */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-blue-50/70 rounded-2xl border border-blue-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Employer</span>
              <div className="font-bold text-slate-900 mt-0.5 truncate">{employerName || session.employer_name}</div>
              <span className="text-blue-800 font-mono font-bold text-[11px] block mt-0.5">{session.employer_masked_phone}</span>
            </div>
            <div className="p-3 bg-emerald-50/70 rounded-2xl border border-emerald-200">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Worker</span>
              <div className="font-bold text-slate-900 mt-0.5 truncate">{workerName || session.worker_name}</div>
              <span className="text-emerald-800 font-mono font-bold text-[11px] block mt-0.5">{session.worker_masked_phone}</span>
            </div>
          </div>

          {/* Encrypted Relay Messaging Stream */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5 text-[10px]">
                <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
                <span>Masked In-App Messages</span>
              </span>
              <button
                onClick={() => setShowFlagModal(true)}
                className="text-[10px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 hover:underline"
              >
                <AlertTriangle className="w-3 h-3 text-amber-500" />
                <span>Flag Dispute to Admin</span>
              </button>
            </div>

            <div className="h-44 overflow-y-auto bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 text-xs">
              {session.messages?.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.sender === 'worker' ? 'items-end' : msg.sender === 'system' ? 'items-center' : 'items-start'
                  }`}
                >
                  {msg.sender === 'system' ? (
                    <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      {msg.text}
                    </span>
                  ) : (
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                        msg.sender === 'worker'
                          ? 'bg-[#1E3A8A] text-white rounded-br-none shadow-sm'
                          : 'bg-white border border-slate-200 text-slate-900 rounded-bl-none shadow-sm'
                      }`}
                    >
                      <div className="text-[10px] opacity-75 font-bold mb-0.5">
                        {msg.sender === 'worker' ? 'You (Worker)' : 'Employer'}
                      </div>
                      <p>{msg.text}</p>
                      <span className="text-[9px] opacity-60 block text-right mt-0.5">{msg.time}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Input */}
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                type="text"
                placeholder="Type message via proxy (no personal contact sharing)..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-bold text-xs flex items-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>

          {/* Dispute Flag Modal */}
          {showFlagModal && (
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-300 space-y-3 animate-fadeIn text-xs">
              <div className="flex items-center gap-2 font-black text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Flag Conversation to Internal Operations Admin</span>
              </div>
              <p className="text-amber-800 text-[11px]">
                Describe the reason (e.g., wage dispute, unexpected scope expansion, harassment). Staff will inspect audit logs immediately.
              </p>
              <textarea
                rows={2}
                placeholder="Enter details of the issue..."
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-amber-300 text-xs focus:outline-none bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFlagModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleFlagDispute}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white font-black shadow-sm"
                >
                  Submit Flag to Admin
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-1 font-semibold text-emerald-700">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>End-to-End Privacy Shield Enabled</span>
          </span>
          <button
            onClick={onClose}
            className="font-bold text-slate-700 hover:text-slate-900"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

export default MaskedCallModal;

