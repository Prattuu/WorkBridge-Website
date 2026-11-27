import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import { SKILL_TIERS } from '../../mockData/curatedJobs';
import {
  MapPin,
  Clock,
  ArrowRight,
  Navigation,
  Volume2,
  Tag,
  Coins,
  Building2,
  Sparkles,
  Filter,
  CheckCircle2
} from 'lucide-react';

export const JobDiscoveryFeed = ({ onSelectGigForPunchIn }) => {
  const { db, punchInShift } = usePlatform();
  const { language, t, speakText } = useLanguage();

  const [selectedTier, setSelectedTier] = useState('ALL');
  const [tipBonuses, setTipBonuses] = useState({}); // gigId -> added tip counter offer
  const [selectedDays, setSelectedDays] = useState({}); // gigId -> days count

  const gigs = db.gigs || [];

  const filteredGigs = selectedTier === 'ALL'
    ? gigs
    : gigs.filter((g) => g.tier === selectedTier);

  const handleSelectTip = (gigId, tipAmount) => {
    setTipBonuses((prev) => ({
      ...prev,
      [gigId]: prev[gigId] === tipAmount ? 0 : tipAmount
    }));
  };

  const handleDaysChange = (gigId, days) => {
    setSelectedDays((prev) => ({
      ...prev,
      [gigId]: days
    }));
  };

  const handleReadAloud = (gig) => {
    const summary = language === 'hi'
      ? `${gig.title_hi || gig.title}। ${gig.description_hi || gig.description}। प्रति घंटा ₹${gig.hourly_rate}। कुल भुगतान ₹${gig.total_amount}।`
      : language === 'mr'
      ? `${gig.title_mr || gig.title}। ${gig.description_mr || gig.description}। ताशी ₹${gig.hourly_rate}। एकूण रक्कम ₹${gig.total_amount}।`
      : gig.audio_summary || `${gig.title}. Rate: ${gig.hourly_rate} rupees per hour. Total escrow: ${gig.total_amount} rupees.`;
    speakText(summary);
  };

  return (
    <div className="space-y-6">
      
      {/* Top Filter Bar with 5 Tiers */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-slate-900">{t('open_gigs_near_you')}</h3>
            <p className="text-xs text-slate-500">
              Sorted by Haversine distance (&lt; 5.0 km). Escrow is locked prior to shift commencement.
            </p>
          </div>
          <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full border border-emerald-300">
            5 km Geo-Fence Active ({filteredGigs.length} Shifts)
          </span>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold">
          <button
            onClick={() => setSelectedTier('ALL')}
            className={`px-3.5 py-2 rounded-xl shrink-0 transition ${
              selectedTier === 'ALL'
                ? 'bg-[#1E3A8A] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All 25 Roles
          </button>
          {Object.values(SKILL_TIERS).map((tierName, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedTier(tierName)}
              className={`px-3.5 py-2 rounded-xl shrink-0 transition ${
                selectedTier === tierName
                  ? 'bg-[#1E3A8A] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tierName}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Curated Job Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredGigs.map((gig) => {
          const addedTip = tipBonuses[gig.id] || 0;
          const daysCount = selectedDays[gig.id] || 1;
          const baseTotal = gig.hourly_rate * gig.estimated_hours * daysCount;
          const calculatedPayout = baseTotal + (addedTip * daysCount);

          return (
            <div
              key={gig.id}
              className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                
                {/* Header Badge & Audio Readout */}
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-800 border border-blue-200">
                    {gig.tier}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleReadAloud(gig)}
                      title="Read gig details aloud"
                      className="p-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 transition"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <span className="flex items-center gap-1 text-emerald-700 font-black text-xs">
                      <Navigation className="w-3 h-3" />
                      <span>{gig.distance_km} km</span>
                    </span>
                  </div>
                </div>

                {/* Title & Description */}
                <div>
                  <h4 className="font-black text-slate-900 text-base leading-snug">
                    {language === 'hi' ? gig.title_hi || gig.title : language === 'mr' ? gig.title_mr || gig.title : gig.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                    {language === 'hi' ? gig.description_hi || gig.description : language === 'mr' ? gig.description_mr || gig.description : gig.description}
                  </p>
                </div>

                {/* Employer & Premise Tag */}
                <div className="text-[11px] text-slate-600 flex items-center gap-1.5 font-medium">
                  <Building2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span className="truncate">{gig.employer_name}</span>
                  <span className="text-[10px] text-slate-400">• {gig.premise_type}</span>
                </div>

                {/* Rates & Multi-day calculation box */}
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Rate</span>
                      <span className="font-mono font-black text-slate-900 text-sm">₹{gig.hourly_rate}/hr</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Shift</span>
                      <span className="font-bold text-slate-900">{gig.estimated_hours} hrs</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Escrow</span>
                      <span className="font-mono font-black text-emerald-700 text-sm">₹{calculatedPayout}</span>
                    </div>
                  </div>

                  {/* Multi-day Selection */}
                  {gig.multi_day_options && gig.multi_day_options.length > 1 && (
                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-bold">Shift Duration:</span>
                      <div className="flex gap-1">
                        {gig.multi_day_options.map((days) => (
                          <button
                            key={days}
                            onClick={() => handleDaysChange(gig.id, days)}
                            className={`px-2 py-0.5 rounded-lg font-bold text-[10px] transition ${
                              daysCount === days
                                ? 'bg-[#1E3A8A] text-white shadow-xs'
                                : 'bg-white border border-slate-200 text-slate-600'
                            }`}
                          >
                            {days} {days === 1 ? 'Day' : 'Days'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Structured Negotiation / Additive Counter-Offer Tags */}
                  <div className="pt-2 border-t border-slate-200/60">
                    <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                      Fast-Closing Negotiable Tip:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {[10, 20, 50, 100, 200].map((tip) => (
                        <button
                          key={tip}
                          onClick={() => handleSelectTip(gig.id, tip)}
                          className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[10px] transition ${
                            addedTip === tip
                              ? 'bg-amber-500 text-slate-950 font-black shadow-xs ring-1 ring-amber-400'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          +₹{tip}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Required Skills Badges */}
                <div className="flex flex-wrap gap-1">
                  {gig.required_skills?.slice(0, 3).map((sk, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                      {sk}
                    </span>
                  ))}
                </div>

              </div>

              {/* Accept & Punch-In Button */}
              <button
                onClick={() => {
                  if (onSelectGigForPunchIn) {
                    onSelectGigForPunchIn(gig.id);
                  } else {
                    punchInShift(gig.id);
                  }
                }}
                className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition transform active:scale-98"
              >
                <span>{t('apply_now')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

    </div>
  );
};

export default JobDiscoveryFeed;

