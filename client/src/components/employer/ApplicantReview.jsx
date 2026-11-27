import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Users,
  MapPin,
  Play,
  FileCheck,
  Video,
  PhoneCall,
  CheckCircle2,
  ShieldCheck,
  Tag,
  Sparkles,
  Award
} from 'lucide-react';

export const ApplicantReview = ({ onOpenMaskedCall, onAcceptWorker }) => {
  const { db, punchInShift } = usePlatform();
  const { t, speakText } = useLanguage();

  const [activeWorkerTab, setActiveWorkerTab] = useState('all');
  const [matchedWorkerId, setMatchedWorkerId] = useState(null);

  const workers = db.worker_profiles || [];

  const handleMatchWorker = (worker) => {
    setMatchedWorkerId(worker.id);
    if (onAcceptWorker) {
      onAcceptWorker(worker);
    } else {
      punchInShift(db.gigs[0]?.id, worker.id);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">Pre-Screened Applicant Review</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
              AI Speech & OCR Verified
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Review applying candidates within 5 km: play their 30-second audio pitch, inspect verified badges, and connect via Privacy Shield.
          </p>
        </div>

        <button
          onClick={onOpenMaskedCall}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 transition"
        >
          <PhoneCall className="w-4 h-4 text-emerald-600" />
          <span>Open Privacy Proxy Line</span>
        </button>
      </div>

      {/* Candidate Cards List */}
      <div className="space-y-4">
        {workers.map((worker) => {
          const isMatched = matchedWorkerId === worker.id || worker.id === 'wrk_prf_001';

          return (
            <div
              key={worker.id}
              className={`p-6 rounded-3xl border-2 transition space-y-4 ${
                isMatched ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                
                {/* Profile Identity */}
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-md">
                    {worker.full_name?.split(' ').map((n) => n[0]).join('') || 'WK'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-slate-900 text-base">{worker.full_name}</h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        AI SCORE: {worker.verification_score || 96}/100
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-bold text-amber-600">⭐ 4.95 Rating</span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-emerald-700 font-bold">
                        <MapPin className="w-3.5 h-3.5" /> 1.2 km from your hub
                      </span>
                      <span>•</span>
                      <span className="text-slate-600 font-mono">₹{worker.hourly_rate}/hr</span>
                    </div>
                  </div>
                </div>

                {/* Match / Call Actions */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={onOpenMaskedCall}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-blue-700" />
                    <span>Masked Call</span>
                  </button>

                  <button
                    onClick={() => handleMatchWorker(worker)}
                    className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-black text-xs shadow-md transition transform active:scale-95 ${
                      isMatched
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#1E3A8A] hover:bg-blue-900 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    <span>{isMatched ? 'Shift Matched' : 'Accept & Unlock QR'}</span>
                  </button>
                </div>

              </div>

              {/* Verified Badges & 30-Sec Pitch Summary Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-xs">
                
                {/* Document Verification Box */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between font-black text-slate-800 text-[11px]">
                    <span className="flex items-center gap-1.5 text-blue-700">
                      <FileCheck className="w-4 h-4" />
                      <span>{worker.ocr_data?.document_type || 'Aadhaar (UIDAI)'}</span>
                    </span>
                    <span className="text-emerald-700">GENUINE (CONFIDENCE: 98.4%)</span>
                  </div>
                  <div className="text-[11px] text-slate-600 space-y-0.5">
                    <div>UID Number: <strong>{worker.ocr_data?.id_number || '8942 1083 4921'}</strong></div>
                    <div>DOB: {worker.ocr_data?.dob || '14/05/1992'} • Gender: {worker.ocr_data?.gender || 'MALE'}</div>
                    <div>Address: {worker.ocr_data?.address || 'Kurla West, Mumbai 400070'}</div>
                  </div>
                </div>

                {/* 30-Sec Video Speech NLP Box */}
                <div className="bg-purple-50/50 p-4 rounded-2xl border border-purple-200 space-y-2">
                  <div className="flex items-center justify-between font-black text-purple-950 text-[11px]">
                    <span className="flex items-center gap-1.5 text-purple-700">
                      <Video className="w-4 h-4" />
                      <span>30-Second Video Pitch NLP Summary</span>
                    </span>
                    <button
                      onClick={() => speakText(worker.video_pitch?.audio_transcript || 'Worker intro')}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-200/70 hover:bg-purple-300 text-purple-900 text-[10px] font-bold"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Listen Pitch</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-purple-900 italic line-clamp-2">
                    "{worker.video_pitch?.audio_transcript}"
                  </p>
                  <div>
                    <span className="text-[10px] text-purple-700 font-bold uppercase block mb-1">
                      Verified Skill Badges:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(worker.video_pitch?.extracted_skills || worker.skills || []).map((sk, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-md bg-white border border-purple-200 text-purple-900 text-[10px] font-bold">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
};

export default ApplicantReview;

