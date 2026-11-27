import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import { Building2, Users, ArrowRight, ShieldCheck, Coins, CheckCircle2, Lock } from 'lucide-react';

export const RoleSelection = () => {
  const { role, switchRole } = usePlatform();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const handleSelect = (selectedRole) => {
    switchRole(selectedRole);
    if (selectedRole === 'employer') {
      navigate('/employer');
    } else if (selectedRole === 'admin') {
      navigate('/admin');
    } else {
      navigate('/worker');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-16 px-4 sm:px-6 lg:px-8 flex flex-col justify-center items-center">
      <div className="max-w-4xl w-full text-center space-y-4 mb-12">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
          <Coins className="w-3.5 h-3.5" />
          <span>Select Your WorkBridge Experience</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">
          How will you use WorkBridge today?
        </h1>
        <p className="text-sm sm:text-base text-slate-500 max-w-xl mx-auto">
          Choose your perspective to experience the hyperlocal workforce platform, single-token escrow, and automated AI verification.
        </p>
      </div>

      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Worker Card */}
        <div
          onClick={() => handleSelect('worker')}
          className={`cursor-pointer bg-white rounded-3xl p-6 border-2 transition-all duration-300 transform hover:-translate-y-1 shadow-sm hover:shadow-xl flex flex-col justify-between ${
            role === 'worker' ? 'border-emerald-600 ring-4 ring-emerald-600/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md font-bold text-lg">
              <Users className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-xl font-black text-slate-900">Worker Portal</h3>
              <p className="text-xs text-slate-500 mt-1">
                For hourly informal and semi-skilled gig partners within 5 km.
              </p>
            </div>

            <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>25 curated job roles sorted by walking distance</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Mock OCR & 30-sec video pitch NLP card</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Instant UPI release upon shift punch-out</span>
              </li>
            </ul>
          </div>

          <button className="mt-6 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition">
            <span>Enter as Worker</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Employer Card */}
        <div
          onClick={() => handleSelect('employer')}
          className={`cursor-pointer bg-white rounded-3xl p-6 border-2 transition-all duration-300 transform hover:-translate-y-1 shadow-sm hover:shadow-xl flex flex-col justify-between ${
            role === 'employer' ? 'border-blue-700 ring-4 ring-blue-700/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#1E3A8A] text-white flex items-center justify-center shadow-md font-bold text-lg">
              <Building2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-xl font-black text-slate-900">Employer Portal</h3>
              <p className="text-xs text-slate-500 mt-1">
                For local businesses, warehouses, cafes, retailers, and housing societies.
              </p>
            </div>

            <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Post on-demand shifts with +₹10 to +₹200 tip tiers</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Dynamic QR strictly locked until escrow funded</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Review AI skill badges and 30s video pitches</span>
              </li>
            </ul>
          </div>

          <button className="mt-6 w-full py-2.5 px-4 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-bold text-xs flex items-center justify-center gap-2 transition">
            <span>Enter as Employer</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Admin Card */}
        <div
          onClick={() => handleSelect('admin')}
          className={`cursor-pointer bg-white rounded-3xl p-6 border-2 transition-all duration-300 transform hover:-translate-y-1 shadow-sm hover:shadow-xl flex flex-col justify-between ${
            role === 'admin' ? 'border-amber-500 ring-4 ring-amber-500/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md font-bold text-lg">
              <Lock className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-xl font-black text-slate-900">Operations Admin</h3>
              <p className="text-xs text-slate-500 mt-1">
                For WorkBridge Founder (CEO) and 5 specialized staff members.
              </p>
            </div>

            <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Live platform telemetry & revenue tracking</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>KYC queue: Approve/Reject with audit notes</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>5 km demand heatmap & dispute mediation</span>
              </li>
            </ul>
          </div>

          <button className="mt-6 w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition">
            <span>Enter as Operations Admin</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default RoleSelection;
