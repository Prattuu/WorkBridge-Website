import React, { useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import EmployerKYC from '../components/employer/EmployerKYC';
import PostGigWizard from '../components/employer/PostGigWizard';
import ApplicantReview from '../components/employer/ApplicantReview';
import EscrowQRPublisher from '../components/employer/EscrowQRPublisher';
import MaskedCallModal from '../components/common/MaskedCallModal';
import {
  Building2,
  PlusCircle,
  Users,
  QrCode,
  MapPin,
  Clock,
  Coins,
  ShieldCheck,
  PhoneCall,
  CheckCircle2
} from 'lucide-react';

export const EmployerPortal = () => {
  const { activeEmployerProfile, activeEscrowToken, db } = usePlatform();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('escrow_qr'); // 'escrow_qr' | 'post_wizard' | 'applicants' | 'premise_kyc'
  const [showMaskModal, setShowMaskModal] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Employer Enterprise Profile Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#1E3A8A] to-indigo-700 text-white flex items-center justify-center shadow-md ring-4 ring-blue-900/10">
              <Building2 className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-slate-900">
                  {activeEmployerProfile?.company_name || 'Metro Logistics Center'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                  GST Verified
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-blue-700" />
                  <span>{activeEmployerProfile?.address || 'Kurla West Commercial Estate'}</span>
                </span>
                <span>•</span>
                <span className="font-bold text-blue-900">{activeEmployerProfile?.premise_tag || 'Commercial Storefront'}</span>
                <span>•</span>
                <span className="text-emerald-700 font-bold">5 km Anchor Verified</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
            <div className="bg-blue-50 px-4 py-2.5 rounded-2xl border border-blue-200 text-right">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Virtual Escrow Pool</span>
              <span className="text-xl font-black text-blue-900 font-mono">
                ₹{(activeEmployerProfile?.escrow_pool_balance || 24500).toLocaleString()}.00
              </span>
            </div>

            <button
              onClick={() => setActiveTab('post_wizard')}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-xs shadow-md transition transform active:scale-95"
            >
              <PlusCircle className="w-4 h-4 text-blue-300" />
              <span>{t('post_gig_title')}</span>
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-black overflow-x-auto">
          <button
            id="tab-employer-escrow"
            onClick={() => setActiveTab('escrow_qr')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'escrow_qr'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>Escrow & QR Publisher</span>
          </button>

          <button
            id="tab-employer-applicants"
            onClick={() => setActiveTab('applicants')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'applicants'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 text-blue-300" />
            <span>Applicant Review ({db.worker_profiles?.length || 2})</span>
          </button>

          <button
            id="tab-employer-post"
            onClick={() => setActiveTab('post_wizard')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'post_wizard'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PlusCircle className="w-4 h-4 text-amber-300" />
            <span>Post Gig & Negotiation</span>
          </button>

          <button
            id="tab-employer-premise"
            onClick={() => setActiveTab('premise_kyc')}
            className={`px-4 py-2.5 rounded-2xl shrink-0 transition flex items-center gap-2 ${
              activeTab === 'premise_kyc'
                ? 'bg-[#1E3A8A] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 className="w-4 h-4 text-purple-300" />
            <span>Premise & Geofence Anchor</span>
          </button>
        </div>

        {/* Tab Content Display */}
        <main className="space-y-6">
          {activeTab === 'escrow_qr' && (
            <EscrowQRPublisher />
          )}

          {activeTab === 'applicants' && (
            <ApplicantReview
              onOpenMaskedCall={() => setShowMaskModal(true)}
              onAcceptWorker={() => setActiveTab('escrow_qr')}
            />
          )}

          {activeTab === 'post_wizard' && (
            <PostGigWizard onGigCreated={() => setActiveTab('escrow_qr')} />
          )}

          {activeTab === 'premise_kyc' && (
            <EmployerKYC />
          )}
        </main>

        {/* Masked Communication Modal */}
        <MaskedCallModal
          isOpen={showMaskModal}
          onClose={() => setShowMaskModal(false)}
          employerName={activeEmployerProfile?.company_name}
          workerName="Ramesh Patil"
        />

      </div>
    </div>
  );
};

export default EmployerPortal;
