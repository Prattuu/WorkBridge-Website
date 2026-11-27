import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  FileCheck,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Award,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export const WorkerKYC = () => {
  const { activeWorkerProfile, performWorkerOCR } = usePlatform();
  const { t } = useLanguage();

  const [docType, setDocType] = useState('aadhaar');
  const [candidateName, setCandidateName] = useState(activeWorkerProfile?.full_name || 'Ramesh Patil');
  const [isScanning, setIsScanning] = useState(false);
  const [ocrData, setOcrData] = useState(activeWorkerProfile?.ocr_data || null);
  const [showCertifications, setShowCertifications] = useState(true);

  // Run the simulated OCR
  const handleScanDoc = async () => {
    setIsScanning(true);
    try {
      const result = await performWorkerOCR(docType, candidateName);
      setOcrData(result.extracted_fields);
    } catch (e) {
      console.error(e);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-blue-600" />
            <h3 className="text-xl font-black text-slate-900">{t('kyc_ocr')}</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
              AI Vision Pipeline
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Upload Indian Government ID (Aadhaar, Voter ID, or PAN) for instant computer vision text extraction & security checks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">ID Format:</span>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-xl bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="aadhaar">Aadhaar (UIDAI 12-digit)</option>
            <option value="voter_id">Voter ID (Election Commission)</option>
            <option value="pan_card">PAN Card (Income Tax Dept)</option>
          </select>
        </div>
      </div>

      {/* Main Upload & Scan Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left: Document Intake & Scanner Box */}
        <div className="p-6 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-white shadow-sm border border-blue-200 flex items-center justify-center text-blue-700">
            <Upload className="w-8 h-8" />
          </div>
          <div>
            <h4 className="font-black text-slate-900 text-sm">Upload Government Photo ID</h4>
            <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
              Supports JPEG, PNG, or camera snapshot. Simulated AWS S3 presigned vault upload.
            </p>
          </div>

          <div className="w-full max-w-xs space-y-2 text-left">
            <label className="text-[11px] font-bold text-slate-700 block">Candidate Legal Name</label>
            <input
              type="text"
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              placeholder="Full name as per ID proof"
            />
          </div>

          <button
            id="run-ocr-btn"
            onClick={handleScanDoc}
            disabled={isScanning}
            className="w-full max-w-xs py-3 px-4 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition transform active:scale-95"
          >
            {isScanning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-blue-200" />
                <span>Running Neural OCR Detection...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Extract Data via Neural OCR</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Extracted OCR Verification Card */}
        <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="text-xs font-black uppercase text-slate-500">OCR Extracted Data</span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Confidence: 98.4%</span>
              </span>
            </div>

            {ocrData ? (
              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">ID Number</span>
                    <span className="font-mono font-black text-slate-900 text-sm">{ocrData.id_number}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Document</span>
                    <span className="font-bold text-slate-900 text-xs truncate block">{ocrData.document_type}</span>
                  </div>
                </div>

                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Full Legal Name</span>
                  <span className="font-black text-slate-900 text-sm">{ocrData.full_name}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Date of Birth</span>
                    <span className="font-bold text-slate-900">{ocrData.dob || '14/05/1992'}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Gender</span>
                    <span className="font-bold text-slate-900">{ocrData.gender || 'MALE'}</span>
                  </div>
                </div>

                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Verified Address</span>
                  <p className="text-[11px] text-slate-700 font-medium mt-0.5">{ocrData.address}</p>
                </div>

                <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-emerald-800">Security Hologram & QR Hash:</span>
                  <span className="font-black text-emerald-700 uppercase">PASS (Tamper Risk: LOW)</span>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs">
                Click "Extract Data via Neural OCR" to inspect extracted credentials.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Optional Certifications & Trade Experience Toggle */}
      <div className="pt-4 border-t border-slate-100">
        <button
          onClick={() => setShowCertifications(!showCertifications)}
          className="flex items-center justify-between w-full text-left text-xs font-black text-slate-800 hover:text-blue-700 py-1"
        >
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <span>Optional Certifications & Trade Proof (NSDC / ITI / Safety)</span>
            <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md">
              Toggle
            </span>
          </div>
          {showCertifications ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </button>

        {showCertifications && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs animate-fadeIn">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-amber-100 text-amber-800 font-black text-xs">
                NSDC
              </div>
              <div>
                <h5 className="font-black text-slate-900 text-xs">Forklift & Logistics Safety Basics</h5>
                <span className="text-[10px] text-slate-500 block">National Skill Development Corp • 2024</span>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800">
                  VERIFIED CREDENTIAL
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-blue-100 text-blue-800 font-black text-xs">
                PWD
              </div>
              <div>
                <h5 className="font-black text-slate-900 text-xs">Wireman Electrical Safety Class II</h5>
                <span className="text-[10px] text-slate-500 block">Maharashtra Polytechnic Council • 2023</span>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800">
                  VERIFIED CREDENTIAL
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};

export default WorkerKYC;

