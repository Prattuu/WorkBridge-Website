import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ShieldCheck,
  MapPin,
  Volume2,
  VolumeX,
  Users,
  Briefcase,
  PhoneCall,
  Globe,
  Check,
  X
} from 'lucide-react';

export const Header = ({ onOpenMaskedCall }) => {
  const { role, switchRole } = usePlatform();
  const { language, setLanguage, supportedLanguages, t, speakText, stopSpeaking } = useLanguage();
  const [isAudioSpeaking, setIsAudioSpeaking] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const handleToggleAudio = () => {
    if (isAudioSpeaking) {
      stopSpeaking();
      setIsAudioSpeaking(false);
    } else {
      setIsAudioSpeaking(true);
      const text = `${t('brand_name')}. ${t('tagline')}. ${t('subtagline')}`;
      speakText(text);
      setTimeout(() => setIsAudioSpeaking(false), 5000);
    }
  };

  const currentLangObj = supportedLanguages.find((l) => l.code === language) || supportedLanguages[0];

  return (
    <header className="sticky top-0 z-40 bg-[#1E3A8A] text-white shadow-lg border-b border-blue-900/40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">

          {/* Logo & 10-15 km Hyperlocal Scope */}
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-3 group">
              <div className="w-11 h-11 rounded-2xl bg-white text-[#1E3A8A] flex items-center justify-center font-black text-xl shadow-md ring-2 ring-blue-300/30 group-hover:scale-105 transition">
                WB
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-black tracking-tight">{t('brand_name')}</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    10–15 km Radius
                  </span>
                </div>
                <p className="text-[11px] text-blue-200 font-medium hidden md:block">
                  Single-Token Dynamic Escrow Platform
                </p>
              </div>
            </a>
          </div>

          {/* Central Role Selector: Strictly Worker & Employer (Admin Decoupled) */}
          <div className="flex items-center bg-[#14255C] p-1.5 rounded-2xl border border-blue-700/50 shadow-inner">
            <button
              id="role-btn-worker"
              onClick={() => {
                switchRole('worker');
                if (window.location.pathname !== '/worker') {
                  window.location.href = '/worker';
                }
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${role === 'worker'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/30 ring-2 ring-emerald-400/40'
                : 'text-blue-200 hover:text-white hover:bg-blue-800/40'
                }`}
            >
              <Users className="w-4 h-4" />
              <span>Worker <span className="hidden sm:inline text-[10px] font-normal opacity-90">(कामगार)</span></span>
            </button>

            <button
              id="role-btn-employer"
              onClick={() => {
                switchRole('employer');
                if (window.location.pathname !== '/employer') {
                  window.location.href = '/employer';
                }
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${role === 'employer'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-900/30 ring-2 ring-blue-400/40'
                : 'text-blue-200 hover:text-white hover:bg-blue-800/40'
                }`}
            >
              <Briefcase className="w-4 h-4" />
              <span>Employer <span className="hidden sm:inline text-[10px] font-normal opacity-90">(नियोक्ता)</span></span>
            </button>
          </div>

          {/* Right Action Bar: Globe Language Selector, Voice Guide, Privacy Shield */}
          <div className="flex items-center gap-2 sm:gap-3">

            {/* Audio Voice Readout Button */}
            <button
              onClick={handleToggleAudio}
              title="Voice Audio Guidance"
              className={`p-2.5 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold ${isAudioSpeaking
                ? 'bg-amber-500 text-slate-900 border-amber-300 animate-pulse'
                : 'bg-blue-800/60 hover:bg-blue-800 text-blue-100 border-blue-700'
                }`}
            >
              {isAudioSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              <span className="hidden xl:inline">{isAudioSpeaking ? 'Mute' : 'Voice Guide'}</span>
            </button>

            {/* Privacy Shield Virtual Call Quick Access */}
            <button
              onClick={onOpenMaskedCall}
              title="Privacy Shield Proxy Line"
              className="p-2.5 rounded-xl bg-blue-800/60 hover:bg-blue-800 text-blue-100 border border-blue-700 flex items-center gap-1.5 text-xs font-bold transition"
            >
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <span className="hidden lg:inline">Privacy Shield</span>
            </button>

            {/* Global Language Selector (Globe Icon + Modal Trigger) */}
            <button
              id="lang-modal-trigger-btn"
              onClick={() => setShowLanguageModal(true)}
              className="flex items-center gap-2 px-3 py-2 bg-[#14255C] hover:bg-blue-950 text-white rounded-xl border border-blue-600/70 text-xs font-bold transition shadow-sm"
              title="Change Regional Language"
            >
              <Globe className="w-4 h-4 text-blue-300 animate-spin-slow" />
              <span className="font-semibold">{currentLangObj.label}</span>
            </button>

          </div>

        </div>
      </div>

      {/* Global Regional Language Modal */}
      {showLanguageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-50 text-[#1E3A8A] rounded-xl">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Select Language (भाषा चुनें)</h3>
                  <p className="text-xs text-slate-500">Supported across 7 Indian regional languages with speech</p>
                </div>
              </div>
              <button
                onClick={() => setShowLanguageModal(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language Options Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {supportedLanguages.map((lang) => {
                const isSelected = language === lang.code;
                return (
                  <button
                    key={lang.code}
                    onClick={() => {
                      setLanguage(lang.code);
                      setShowLanguageModal(false);
                    }}
                    className={`flex items-center justify-between p-3 rounded-2xl border-2 text-left transition ${isSelected
                      ? 'border-blue-700 bg-blue-50/70 text-[#1E3A8A] font-black shadow-xs'
                      : 'border-slate-200 bg-white hover:border-blue-300 text-slate-700 font-bold'
                      }`}
                  >
                    <div>
                      <div className="text-sm">{lang.label}</div>
                      <div className="text-[10px] text-slate-400 uppercase font-medium">{lang.name}</div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-700" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-[11px] text-slate-500">
              <span>Voice assistant automatically speaks selected language</span>
              <button
                onClick={() => setShowLanguageModal(false)}
                className="font-bold text-[#1E3A8A] hover:underline"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
