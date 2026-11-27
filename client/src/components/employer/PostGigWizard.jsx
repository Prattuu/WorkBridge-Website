import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import { SKILL_TIERS, NEGOTIATION_TAGS } from '../../mockData/curatedJobs';
import {
  PlusCircle,
  Coins,
  Clock,
  Building2,
  Tag,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  AlertCircle
} from 'lucide-react';

export const PostGigWizard = ({ onGigCreated }) => {
  const { publishGig, activeEmployerProfile } = usePlatform();
  const { t } = useLanguage();

  const [title, setTitle] = useState('');
  const [tier, setTier] = useState(SKILL_TIERS.SEMI_SKILLED);
  const [description, setDescription] = useState('');
  const [hourlyRate, setHourlyRate] = useState(120); // Default reasonable rate (Floor: ₹60/hr)
  const [estimatedHours, setEstimatedHours] = useState(4);
  const [daysCount, setDaysCount] = useState(1);
  const [selectedTip, setSelectedTip] = useState(0);
  const [requiredSkillInput, setRequiredSkillInput] = useState('');
  const [skillsList, setSkillsList] = useState(['Customer Courtesy', 'Punctual & Reliable', 'Shift Ready']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successGig, setSuccessGig] = useState(null);

  // Business Logic & Tax Calculations (Section 3 of Directive):
  // Minimum wage floor: ₹60/hour
  // Platform Commission: 12%
  // GST on Commission: 18%
  // Formula:
  // job payout = ₹1,000 -> Platform Commission (12%) = ₹120 -> GST on Commission (18%) = ₹21.60 -> Net Company Revenue = ₹98.40
  const effectiveHourlyRate = Math.max(60, Number(hourlyRate));
  const baseWorkerWage = effectiveHourlyRate * Number(estimatedHours) * Number(daysCount);
  const tipBonusTotal = Number(selectedTip) * Number(daysCount);
  const totalWorkerPayout = baseWorkerWage + tipBonusTotal;

  const platformCommission = parseFloat((totalWorkerPayout * 0.12).toFixed(2)); // 12% take-rate
  const gstOnCommission = parseFloat((platformCommission * 0.18).toFixed(2)); // 18% GST on 12% fee
  const netCompanyRevenue = parseFloat((platformCommission - gstOnCommission).toFixed(2));
  const totalEmployerDeposit = parseFloat((totalWorkerPayout + platformCommission + gstOnCommission).toFixed(2));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    setTimeout(() => {
      const res = publishGig({
        title,
        tier,
        description,
        hourly_rate: effectiveHourlyRate,
        estimated_hours: Number(estimatedHours),
        days: Number(daysCount),
        tip: selectedTip,
        skills: skillsList,
        financials: {
          totalWorkerPayout,
          platformCommission,
          gstOnCommission,
          netCompanyRevenue,
          totalEmployerDeposit
        }
      });

      setIsSubmitting(false);
      setSuccessGig(res.newGig);
      if (onGigCreated) onGigCreated(res.newGig);
    }, 800);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <PlusCircle className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">{t('post_gig_title')}</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
              Floor: ₹60/hr • 10–15 km Radius
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Publish shifts for frontline and student talent. Add Rapido-style instant negotiation chips (+₹10 to +₹200) for friction-free matching.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        
        {/* Title & Skill Tier */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-black uppercase text-slate-700 block mb-1">
              Shift Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Academic Math Tutor / Cafe Barista / Store Cashier"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs"
            />
          </div>

          <div>
            <label className="font-black uppercase text-slate-700 block mb-1">
              Skill Classification Tier
            </label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs bg-white"
            >
              {Object.values(SKILL_TIERS).map((tName, i) => (
                <option key={i} value={tName}>{tName}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="text-xs font-black uppercase text-slate-700 block mb-1">
            Shift Scope & Reporting Details
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Specify dress code, key responsibilities, and reporting location within 10–15 km..."
            className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Wage, Hours, Multi-Day duration */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="font-black uppercase text-slate-700 block mb-1">
              Base Hourly Rate (Min ₹60/hr)
            </label>
            <input
              type="number"
              min="60"
              max="2000"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-black focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm"
            />
            {Number(hourlyRate) < 60 && (
              <span className="text-[10px] text-red-500 font-bold mt-1 block">
                Minimum wage floor is ₹60/hour
              </span>
            )}
          </div>

          <div>
            <label className="font-black uppercase text-slate-700 block mb-1">
              Shift Hours (Daily)
            </label>
            <input
              type="number"
              min="1"
              max="12"
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm"
            />
          </div>

          <div>
            <label className="font-black uppercase text-slate-700 block mb-1">
              Multi-Day Multiplier
            </label>
            <select
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm bg-white"
            >
              <option value={1}>1 Day (Single Shift)</option>
              <option value={2}>2 Days Consecutive</option>
              <option value={3}>3 Days Short Term</option>
              <option value={5}>5 Days Full Week</option>
              <option value={7}>7 Days Continuous</option>
            </select>
          </div>
        </div>

        {/* Rapido-Style Negotiation & Tip Counter-Offer Module */}
        <div className="p-4 bg-amber-50/70 rounded-2xl border border-amber-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-amber-950 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-amber-600" />
              <span>Rapido-Style Fast-Closing Negotiation Chips</span>
            </span>
            <span className="text-[11px] text-amber-900 font-bold">
              Bonus Added: <strong>+₹{selectedTip} / day</strong>
            </span>
          </div>
          <p className="text-[11px] text-amber-800">
            One-tap additive counter-offer tags to close shifts fast without unstructured price haggling:
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSelectedTip(0)}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition ${
                selectedTip === 0 ? 'bg-amber-600 text-white shadow-xs' : 'bg-white border border-amber-200 text-amber-900'
              }`}
            >
              Standard (No Tip)
            </button>
            {NEGOTIATION_TAGS.map((tip) => (
              <button
                key={tip}
                type="button"
                onClick={() => setSelectedTip(tip)}
                className={`px-3.5 py-1.5 rounded-xl font-mono font-bold text-xs transition ${
                  selectedTip === tip ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-400' : 'bg-white border border-amber-200 text-amber-900 hover:bg-amber-100'
                }`}
              >
                +₹{tip}
              </button>
            ))}
          </div>
        </div>

        {/* Platform Fee & Tax Calculation Ledger (12% Fee + 18% GST) */}
        <div className="bg-gradient-to-r from-[#0C163B] via-[#14255C] to-[#1E3A8A] text-white p-6 rounded-3xl shadow-lg border border-blue-900 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <span className="text-[10px] uppercase font-bold text-blue-300 block">Transparent Financial Ledger</span>
              <h4 className="font-black text-white text-base">Escrow Deposit & Tax Breakdown</h4>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              12% Commission + 18% GST
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
              <span className="text-[10px] uppercase text-blue-200 block font-bold">Worker Net Wage</span>
              <span className="text-lg font-black font-mono text-emerald-400">₹{totalWorkerPayout.toFixed(2)}</span>
              <span className="text-[9px] text-slate-300 block">₹{effectiveHourlyRate}/hr × {estimatedHours}h × {daysCount}d</span>
            </div>

            <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
              <span className="text-[10px] uppercase text-blue-200 block font-bold">Platform Fee (12%)</span>
              <span className="text-lg font-black font-mono text-blue-300">₹{platformCommission.toFixed(2)}</span>
              <span className="text-[9px] text-slate-300 block">12% on worker payout</span>
            </div>

            <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
              <span className="text-[10px] uppercase text-blue-200 block font-bold">GST on Fee (18%)</span>
              <span className="text-lg font-black font-mono text-amber-300">₹{gstOnCommission.toFixed(2)}</span>
              <span className="text-[9px] text-slate-300 block">Mandatory 18% tax</span>
            </div>

            <div className="bg-white/5 p-3 rounded-2xl border border-white/10">
              <span className="text-[10px] uppercase text-blue-200 block font-bold">Total Escrow Lock</span>
              <span className="text-xl font-black font-mono text-white">₹{totalEmployerDeposit.toFixed(2)}</span>
              <span className="text-[9px] text-emerald-300 font-bold block">100% held in vault</span>
            </div>
          </div>

          <div className="text-[11px] text-slate-300 pt-1 font-mono">
            Settlement Formula: Worker Payout (₹{totalWorkerPayout.toFixed(2)}) + Platform Take-Rate (₹{platformCommission.toFixed(2)}) + GST (₹{gstOnCommission.toFixed(2)}) = Total Vault Lock ₹{totalEmployerDeposit.toFixed(2)}. Net Platform Revenue = ₹{netCompanyRevenue.toFixed(2)}.
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting || Number(hourlyRate) < 60}
          className="w-full py-4 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-sm shadow-xl transition transform active:scale-98 flex items-center justify-center gap-2"
        >
          <Coins className="w-5 h-5 text-amber-300" />
          <span>{isSubmitting ? 'Allocating Escrow Vault...' : `Fund Escrow (₹${totalEmployerDeposit.toFixed(2)}) & Post Gig`}</span>
        </button>

        {successGig && (
          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-300 text-xs font-bold text-emerald-900 flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Shift successfully posted! Single-Token escrow created in vault. Available across 10–15 km radius.</span>
          </div>
        )}

      </form>

    </div>
  );
};

export default PostGigWizard;
