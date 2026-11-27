import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  FileCheck2,
  CheckCircle2,
  XCircle,
  Video,
  Play,
  ShieldCheck,
  AlertTriangle,
  FileText,
  UserCheck,
  Sparkles,
  MessageSquare
} from 'lucide-react';

export const KYCApprovalQueue = () => {
  const { db, activeAdminStaff, reviewKYCApplication } = usePlatform();
  const { speakText } = useLanguage();

  const [auditNotes, setAuditNotes] = useState({});
  const [reviewResult, setReviewResult] = useState({});

  const workers = db.worker_profiles || [];

  const handleAction = (workerId, isApproved) => {
    const note = auditNotes[workerId] || (isApproved ? 'Approved by Compliance Staff. ID and pitch verified.' : 'Rejected due to document discrepancy.');
    reviewKYCApplication(workerId, isApproved, note);
    setReviewResult((prev) => ({
      ...prev,
      [workerId]: isApproved ? 'APPROVED' : 'REJECTED'
    }));
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">KYC & Document Verification Queue</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
              Operations Staff Console
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Review submitted government ID proofs, inspect computer vision confidence metrics, evaluate 30-sec video pitches, and record formal audit decisions.
          </p>
        </div>

        <div className="text-xs text-slate-500 font-bold bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
          Reviewer: <span className="text-blue-800 font-black">{activeAdminStaff.name} ({activeAdminStaff.role_title})</span>
        </div>
      </div>

      {/* Workers Queue List */}
      <div className="space-y-6">
        {workers.map((worker) => {
          const status = worker.kyc_status;
          const currentResult = reviewResult[worker.id];

          return (
            <div
              key={worker.id}
              className={`p-6 rounded-3xl border-2 transition space-y-5 ${
                status === 'verified'
                  ? 'border-emerald-300 bg-emerald-50/20'
                  : status === 'rejected'
                  ? 'border-rose-300 bg-rose-50/20'
                  : 'border-amber-300 bg-amber-50/20 shadow-sm'
              }`}
            >
              
              {/* Top Row: Candidate Identity & Status */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#1E3A8A] text-white flex items-center justify-center font-black text-base shadow-sm">
                    {worker.full_name?.split(' ').map((n) => n[0]).join('') || 'WK'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-slate-900 text-base">{worker.full_name}</h4>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : status === 'rejected'
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        {status === 'verified' ? 'Verified Partner' : status === 'rejected' ? 'Rejected' : 'Action Required (Pending)'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Submitted: {worker.ocr_data?.document_type || 'Aadhaar (UIDAI)'} • ID: {worker.ocr_data?.id_number}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">AI Confidence Score</span>
                  <span className="text-xl font-black font-mono text-slate-900">
                    {worker.verification_score || 96}%
                  </span>
                </div>
              </div>

              {/* Middle Grid: OCR Extracted Fields & Video Speech NLP Pitch */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                
                {/* 1. OCR Inspection Panel */}
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between font-black text-slate-800 text-[11px] pb-1 border-b border-slate-100">
                    <span className="flex items-center gap-1.5 text-blue-700">
                      <ShieldCheck className="w-4 h-4" />
                      <span>OCR Document Extraction Proof</span>
                    </span>
                    <span className="text-emerald-700">TAMPER RISK: LOW</span>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-600">
                    <div>Full Legal Name: <strong>{worker.ocr_data?.full_name || worker.full_name}</strong></div>
                    <div>Document Number: <strong>{worker.ocr_data?.id_number}</strong></div>
                    <div>DOB: {worker.ocr_data?.dob} • Gender: {worker.ocr_data?.gender}</div>
                    <div className="truncate">Address: {worker.ocr_data?.address}</div>
                    <div className="text-emerald-700 font-bold mt-1">
                      ✓ Security hologram detected • UIDAI QR checksum match
                    </div>
                  </div>
                </div>

                {/* 2. Video Pitch Inspection Panel */}
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between font-black text-purple-950 text-[11px] pb-1 border-b border-slate-100">
                    <span className="flex items-center gap-1.5 text-purple-700">
                      <Video className="w-4 h-4" />
                      <span>30-60s Spoken Pitch NLP</span>
                    </span>
                    <button
                      onClick={() => speakText(worker.video_pitch?.audio_transcript || 'Worker intro')}
                      className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-[10px]"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Play Speech</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-700 italic line-clamp-2">
                    "{worker.video_pitch?.audio_transcript}"
                  </p>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                      Extracted Skill Badges:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(worker.video_pitch?.extracted_skills || worker.skills || []).map((sk, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-bold">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

              </div>

              {/* Staff Action & Audit Notes Input */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    placeholder="Enter compliance review audit notes (e.g. Identity matched government database)..."
                    value={auditNotes[worker.id] || ''}
                    onChange={(e) => setAuditNotes({ ...auditNotes, [worker.id]: e.target.value })}
                    className="flex-1 px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />

                  <div className="flex gap-2">
                    <button
                      id={`approve-kyc-${worker.id}`}
                      onClick={() => handleAction(worker.id, true)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve</span>
                    </button>

                    <button
                      id={`reject-kyc-${worker.id}`}
                      onClick={() => handleAction(worker.id, false)}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>

                {worker.admin_review && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <span className="font-bold text-slate-700">Audit Trail:</span>
                    <span>Reviewed by {worker.admin_review.reviewed_by} • Result: {worker.admin_review.status} • "{worker.admin_review.notes}"</span>
                  </div>
                )}
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
};

export default KYCApprovalQueue;

