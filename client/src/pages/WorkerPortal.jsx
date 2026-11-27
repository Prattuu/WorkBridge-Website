import React, { useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import WorkerKYC from '../components/worker/WorkerKYC';
import VideoPitchRecorder from '../components/worker/VideoPitchRecorder';
import JobDiscoveryFeed from '../components/worker/JobDiscoveryFeed';
import QRShiftScanner from '../components/worker/QRShiftScanner';
import VoiceAssistant from '../components/common/VoiceAssistant';
import MaskedCallModal from '../components/common/MaskedCallModal';
import {
  MapPin,
  Clock,
  Sparkles,
  PhoneCall,
  FileCheck,
  Video,
  QrCode,
  Wallet,
  Briefcase,
  CheckCircle2
} from 'lucide-react';

export const WorkerPortal = () => {
  const {
    activeWorkerProfile,
    activeShift,
    activeEscrowToken,
    timerSeconds,
    formatTimer,
    accruedPayout,
    punchInShift
  } = usePlatform();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'shift_qr' | 'kyc_doc' | 'pitch_nlp' | 'wallet'
  const [selectedGigIdForPunchIn, setSelectedGigIdForPunchIn] = useState(null);
  const [showMaskModal, setShowMaskModal] = useState(false);

  const handleSelectGig = (gigId) => {
    setSelectedGigIdForPunchIn(gigId);
    punchInShift(gigId);
    setActiveTab('shift_qr');
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Voice Assistant Floating Header */}
        <VoiceAssistant
          currentStepText={
            activeTab === 'feed'
              ? 'Browse 25 curated job roles within 5 kilometers. Each job has guaranteed escrow. Click apply now to lock escrow and start shift.'
              : activeTab === 'shift_qr'
              ? 'Point your camera at the employer QR code to punch in and start the shift timer. Scan again when finished to receive instant payment.'
              : activeTab === 'kyc_doc'
              ? 'Upload your Government ID proof like Aadhaar or Voter ID for instant computer vision text extraction.'
              : activeTab === 'pitch_nlp'
              ? 'Speak for 30 seconds describing your work experience. Artificial intelligence will automatically generate your verified skills card.'
              : 'View your completed shifts and instant UPI settlement payouts.'
          }
        />

        {/* Worker Hero Profile Header Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-black text-2xl shadow-md ring-4 ring-emerald-600/10">
              {activeWorkerProfile?.full_name?.split(' ').map((n) => n[0]).join('') || 'RP'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-slate-900">{activeWorkerProfile?.full_name}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                  AI VERIFIED ({activeWorkerProfile?.verification_score || 97}/100)
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                <span>⭐ 4.95 Rating (68 Shifts)</span>
                <span>•</span>
                <span className="flex items-center gap-1 text-emerald-700 font-bold">
                  <MapPin className="w-3.5 h-3.5" /> Live in Kurla West (5km Hub)
                </span>
                <span>•</span>
                <span className="text-blue-700 font-mono font-bold">UPI: {activeWorkerProfile?.user_id || 'ramesh.patil@okaxis'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
            <div className="bg-emerald-50 px-4 py-2.5 rounded-2xl border border-emerald-200 text-right">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Disbursed Payouts</span>
              <span className="text-xl font-black text-emerald-800">₹14,880.00</span>
            </div>

            <button
              onClick={() => setShowMaskModal(true)}
              className="flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-xs shadow-md transition"
            >
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <span>Privacy Shield Line</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-black overflow-x-auto">
          <button
            id="tab-worker-feed"
            onClick={() => setActiveTab('feed')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'feed'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Briefcase className="w-4 h-4 text-blue-300" />
            <span>Nearby Shifts (&lt;5km)</span>
          </button>

          <button
            id="tab-worker-shift"
            onClick={() => setActiveTab('shift_qr')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'shift_qr'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>Shift Punch-In & QR</span>
            {activeShift && activeShift.status === 'active' && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            )}
          </button>

          <button
            id="tab-worker-kyc"
            onClick={() => setActiveTab('kyc_doc')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'kyc_doc'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileCheck className="w-4 h-4 text-amber-300" />
            <span>Government ID OCR</span>
          </button>

          <button
            id="tab-worker-pitch"
            onClick={() => setActiveTab('pitch_nlp')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'pitch_nlp'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Video className="w-4 h-4 text-purple-300" />
            <span>30-60s Video Pitch NLP</span>
          </button>

          <button
            id="tab-worker-wallet"
            onClick={() => setActiveTab('wallet')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'wallet'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wallet className="w-4 h-4 text-emerald-300" />
            <span>Instant Escrow Wallet</span>
          </button>
        </div>

        {/* Tab Content Display */}
        <main className="space-y-6">
          {activeTab === 'feed' && (
            <JobDiscoveryFeed onSelectGigForPunchIn={handleSelectGig} />
          )}

          {activeTab === 'shift_qr' && (
            <QRShiftScanner gigId={selectedGigIdForPunchIn} />
          )}

          {activeTab === 'kyc_doc' && (
            <WorkerKYC />
          )}

          {activeTab === 'pitch_nlp' && (
            <VideoPitchRecorder />
          )}

          {activeTab === 'wallet' && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Instant UPI Escrow Wallet</h3>
                  <p className="text-xs text-slate-500">
                    Settlements disburse instantly via UPI rail upon punch-out scan. Zero waiting periods.
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Available Balance</span>
                  <span className="text-2xl font-black text-emerald-700 font-mono">₹14,880.00</span>
                </div>
              </div>

              <div className="space-y-3">
                {[
                  { title: 'Express Warehouse Dispatch', date: 'Today, 2:30 PM', hours: 4, amount: 960, tx: '0x4f128ab67cde8910fedcba98' },
                  { title: 'Supermarket Grocery Stacking', date: 'Yesterday, 8:00 PM', hours: 5, amount: 1000, tx: '0x99a01c8751bf823810ff' },
                  { title: 'Electrical Panel Maintenance', date: '28 Oct 2026', hours: 3, amount: 1050, tx: '0x33b821097fa6154871e2' }
                ].map((item, i) => (
                  <div key={i} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.date} • {item.hours} hrs worked</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">TX: {item.tx}</div>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-emerald-700 text-base font-mono block">+₹{item.amount}</span>
                      <span className="text-[10px] font-black text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                        UPI SETTLED
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* Masked Call Modal */}
        <MaskedCallModal
          isOpen={showMaskModal}
          onClose={() => setShowMaskModal(false)}
          employerName="Metro Logistics Hub"
          workerName={activeWorkerProfile?.full_name}
        />

      </div>
    </div>
  );
};

export default WorkerPortal;
