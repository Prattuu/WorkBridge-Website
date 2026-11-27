import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import EscrowStatusBadge from '../components/escrow/EscrowStatusBadge';
import DynamicQRCode from '../components/escrow/DynamicQRCode';
import ShiftTimer from '../components/escrow/ShiftTimer';
import ArchitectureInspector from '../components/debug/ArchitectureInspector';
import MaskedCallModal from '../components/common/MaskedCallModal';
import {
  ShieldCheck,
  Zap,
  MapPin,
  Clock,
  Coins,
  Cpu,
  Lock,
  ArrowRight,
  Sparkles,
  PhoneCall,
  CheckCircle2,
  Users,
  Building2,
  Scan,
  QrCode,
  Award,
  CheckCircle,
  FileCheck2,
  TrendingUp
} from 'lucide-react';

export const LandingPage = () => {
  const { t } = useLanguage();
  const {
    activeEscrowToken,
    activeShift,
    punchInShift,
    punchOutShift,
    resetDemoShift
  } = usePlatform();

  const [showArchInspector, setShowArchInspector] = useState(false);
  const [showMaskModal, setShowMaskModal] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Hero Section with Royal Navy Blue Depth */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0C163B] via-[#14255C] to-[#1E3A8A] text-white pt-16 pb-20 px-4 sm:px-6 lg:px-8">
        {/* Ambient Glows */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/15 rounded-full blur-3xl pointer-events-none animate-pulse-slow" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto relative z-10 text-center max-w-4xl space-y-6">
          {/* Hyperlocal 10-15km Geofence Active Pill */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-blue-200">
            <MapPin className="w-3.5 h-3.5 text-blue-400" />
            <span>10–15 km Hyperlocal Radius Active</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight text-white">
            {t('brand_name')}
            <span className="block text-2xl sm:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-sky-200 to-indigo-200 mt-2">
              Hyperlocal 10–15 km Gig Workforce Platform
            </span>
          </h1>

          {/* Trust Promise Callout */}
          <p className="text-sm sm:text-lg text-slate-300 leading-relaxed font-normal max-w-2xl mx-auto">
            Connecting local business owners, cafes, and event organizers with verified frontline workers and student talents with guaranteed single-token dynamic escrow and instant UPI disbursals.
          </p>

          {/* Trust Pillars Bar */}
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-2 text-xs font-bold text-blue-100">
            <span className="flex items-center gap-1.5 bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> 100% Verified Users (Govt ID OCR)
            </span>
            <span className="flex items-center gap-1.5 bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
              <Lock className="w-4 h-4 text-amber-400" /> Single-Token Escrow Guarantee
            </span>
            <span className="flex items-center gap-1.5 bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
              <Zap className="w-4 h-4 text-sky-400" /> Zero-Dispute Instant Payouts
            </span>
          </div>
        </div>
      </section>

      {/* TWO PRIMARY VISUAL CARDS (Action Gateways) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20 w-full mb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Card 1: Employer Gateway */}
          <div className="bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200/90 flex flex-col justify-between group hover:shadow-3xl transition duration-300 transform hover:-translate-y-1">
            <div className="relative h-56 sm:h-64 overflow-hidden bg-slate-900">
              <img
                src="https://images.unsplash.com/photo-1556742049-0a67c55c8291?auto=format&fit=crop&w=900&q=80"
                alt="Cafe Owner / Store Manager"
                className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent flex flex-col justify-end p-6 text-white">
                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white w-max mb-1.5 shadow-sm">
                  For Business & Store Owners
                </span>
                <h3 className="text-2xl font-black tracking-tight">हायर गिग पार्टनर (Hire Gig Partner)</h3>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3 text-xs text-slate-600">
                <p className="text-sm font-semibold text-slate-800 leading-snug">
                  Post hourly, day, or multi-day shifts for your store, warehouse, cafe, or event within 10–15 km.
                </p>
                <ul className="space-y-2">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Set wages starting from ₹60/hr with instant additive counter-offers (+₹10, +₹20, +₹50, +₹100, +₹200)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Dynamic attendance QR strictly locked until escrow funds are confirmed</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Review pre-screened video pitch cards & AI skill summaries</span>
                  </li>
                </ul>
              </div>

              <Link
                to="/employer"
                className="w-full py-4 px-6 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 transition transform active:scale-98"
              >
                <Building2 className="w-4 h-4 text-blue-300" />
                <span>हायर गिग पार्टनर • Hire Staff Now</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Card 2: Gig Partner / Worker Gateway */}
          <div className="bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200/90 flex flex-col justify-between group hover:shadow-3xl transition duration-300 transform hover:-translate-y-1">
            <div className="relative h-56 sm:h-64 overflow-hidden bg-slate-900">
              <img
                src="https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=900&q=80"
                alt="Frontline Worker / Barista / Student Tutor"
                className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent flex flex-col justify-end p-6 text-white">
                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white w-max mb-1.5 shadow-sm">
                  For Frontline Workers & Students
                </span>
                <h3 className="text-2xl font-black tracking-tight">फाइंड गिग नियर मी (Find Gig Near Me)</h3>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3 text-xs text-slate-600">
                <p className="text-sm font-semibold text-slate-800 leading-snug">
                  Discover curated shifts within 10–15 km with guaranteed dynamic escrow locking and instant UPI release.
                </p>
                <ul className="space-y-2">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Dignified jobs: Cafe Baristas, Tutors, Cashiers, Event Ushers & Warehouse Sorters</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Instant identity onboarding with Govt ID OCR & 30-sec video pitch NLP card</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Direct-to-bank instant UPI payment as soon as shift punches out</span>
                  </li>
                </ul>
              </div>

              <Link
                to="/worker"
                className="w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 transition transform active:scale-98"
              >
                <Users className="w-4 h-4 text-emerald-200" />
                <span>फाइंड गिग नियर मी • Find Work (<span className="font-mono">10–15km</span>)</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* ABOUT & SECURITY EXPLAINER SECTION: "How WorkBridge Works" */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-sm space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-[#1E3A8A]">
              Transparent & Zero-Dispute
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              How WorkBridge Secures Every Shift
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Engineered with 3 unbreakable trust layers: Government ID verification, dynamic QR escrow locking, and full privacy masking.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-[#1E3A8A] flex items-center justify-center font-black text-lg shadow-sm">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900">1. Instant AI Identity Verification</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Govt ID proofs (Aadhaar, Voter ID, PAN) are parsed by simulated neural OCR text detection and computer vision hologram checks with zero manual delay.
              </p>
            </div>

            {/* Step 2 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-black text-lg shadow-sm">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900">2. Dynamic QR Escrow Locking</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Employer funds are locked to <strong>Held</strong> before shift starts. Scan 1 initiates live shift clocking; Scan 2 immediately disburses funds to <strong>Released</strong>.
              </p>
            </div>

            {/* Step 3 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-lg shadow-sm">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900">3. Masked In-App Privacy Shield</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Direct phone numbers are strictly concealed. Voice calls and chat route through a dedicated virtual proxy line (<span className="font-mono">+91 22 6900 XXXX</span>).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Single-Token Escrow Live Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full mb-12">
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200/80 space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-100 text-blue-800 tracking-wider">
                  Live Simulation
                </span>
                <span className="text-xs text-slate-500">• Single-Token Dynamic Escrow</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                Single-Token Dynamic Escrow Lifecycle (Created → Held → Released)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowMaskModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Test Privacy Shield</span>
              </button>
            </div>
          </div>

          {/* Escrow Status Badge */}
          <EscrowStatusBadge
            status={activeEscrowToken?.status}
            amount={activeEscrowToken?.amount || 960}
            tokenHash={activeEscrowToken?.token_hash}
            txHash={activeEscrowToken?.tx_hash}
            onReset={resetDemoShift}
          />

          {/* Interactive Shift Timer & Dynamic QR Code Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
            <div className="lg:col-span-2">
              <ShiftTimer
                onPunchIn={() => punchInShift(activeEscrowToken?.gig_id)}
                onPunchOut={() => punchOutShift(activeShift?.id)}
                gig={{ hourly_rate: 240, total_amount: 960 }}
              />
            </div>
            <div>
              <DynamicQRCode
                gigId={activeEscrowToken?.gig_id}
                isHeld={activeEscrowToken?.status === 'Held'}
                onScanSuccess={() => punchInShift(activeEscrowToken?.gig_id)}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Footer (Decoupled: Strictly public links only) */}
      <footer className="mt-auto bg-[#0C163B] text-slate-400 py-10 px-4 sm:px-6 lg:px-8 border-t border-slate-800 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-bold">
            <Coins className="w-4 h-4 text-blue-400" />
            <span>WorkBridge Hyperlocal 10–15 km Platform</span>
          </div>
          <div>
            100% Verified Users • Single-Token Escrow Guarantee • Zero-Dispute Settlements.
          </div>
          <button
            onClick={() => setShowArchInspector(true)}
            className="text-blue-400 hover:text-white transition font-semibold"
          >
            System Specs & Telemetry
          </button>
        </div>
      </footer>

      {/* Modals */}
      <ArchitectureInspector isOpen={showArchInspector} onClose={() => setShowArchInspector(false)} />
      <MaskedCallModal isOpen={showMaskModal} onClose={() => setShowMaskModal(false)} />
    </div>
  );
};

export default LandingPage;
