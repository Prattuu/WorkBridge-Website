import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Video,
  Play,
  Square,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Tag,
  Plus,
  Trash2,
  Edit3,
  Award,
  Volume2
} from 'lucide-react';

export const VideoPitchRecorder = () => {
  const { activeWorkerProfile, performPitchAnalysis, updateWorkerCard } = usePlatform();
  const { t, speakText } = useLanguage();

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(34);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [newSkillInput, setNewSkillInput] = useState('');

  const [transcript, setTranscript] = useState(
    activeWorkerProfile?.video_pitch?.audio_transcript ||
    "Namaste! I am Ramesh Patil. I have 4 years experience in pallet warehouse loading, heavy carton dispatch, and barcode inventory scanning. I am always punctual, reliable, and live within 2 km of the logistics hub. Ready for immediate shifts."
  );

  const [pitchData, setPitchData] = useState(activeWorkerProfile?.video_pitch || null);
  const [skillsList, setSkillsList] = useState(activeWorkerProfile?.skills || ['Warehouse Loading', 'Pallet Stacking', 'Inventory Audit', 'Heavy Lifting']);

  // Run speech-to-text NLP analysis
  const handleAnalyzePitch = async () => {
    setIsAnalyzing(true);
    try {
      const result = await performPitchAnalysis(transcript, recordSeconds);
      setPitchData(result.nlp_metrics);
      setSkillsList(result.nlp_metrics.extracted_skills);
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddSkill = (e) => {
    e.preventDefault();
    if (!newSkillInput.trim()) return;
    const updated = Array.from(new Set([...skillsList, newSkillInput.trim()]));
    setSkillsList(updated);
    updateWorkerCard(updated, activeWorkerProfile?.bio);
    setNewSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove) => {
    const updated = skillsList.filter((s) => s !== skillToRemove);
    setSkillsList(updated);
    updateWorkerCard(updated, activeWorkerProfile?.bio);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Video className="w-6 h-6 text-purple-600" />
            <h3 className="text-xl font-black text-slate-900">{t('kyc_pitch')}</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800">
              Whisper STT + RoBERTa NLP
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Simulated 30–60 second candidate spoken introduction transcribed into an AI-verified Digital Skill Summary Card.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-purple-50 text-purple-800 text-xs font-bold rounded-xl border border-purple-200">
            Duration: <strong>{recordSeconds}s</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left: Video Recorder / Audio Input */}
        <div className="space-y-4">
          <div className="relative rounded-2xl bg-slate-900 aspect-video flex flex-col items-center justify-center p-6 text-white overflow-hidden shadow-inner border border-slate-800">
            <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-purple-400 mb-2">
              <Video className="w-8 h-8" />
            </div>
            <span className="text-xs font-bold text-slate-300">In-Browser Video Camera Simulator</span>
            <span className="text-[10px] text-slate-400 mt-0.5">30–60s Candidate Intro Stream</span>

            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
                <span className="font-mono font-bold text-[11px]">REC: 00:{recordSeconds}</span>
              </div>
              <button
                type="button"
                onClick={() => speakText(transcript)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[10px] font-bold transition"
              >
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                <span>Hear Pitch</span>
              </button>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase text-slate-700 block mb-1">
              Spoken Pitch Audio Transcript (Editable Input):
            </label>
            <textarea
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-600 bg-slate-50"
            />
          </div>

          <button
            id="analyze-pitch-btn"
            onClick={handleAnalyzePitch}
            disabled={isAnalyzing}
            className="w-full py-3 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition transform active:scale-95"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-purple-200" />
                <span>Extracting Skills & Sentiment NLP...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Analyze Pitch & Generate Skill Badges</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Worker Digital Card (Auto-Generated from NLP) */}
        <div className="p-6 rounded-2xl border border-slate-200 bg-gradient-to-b from-purple-50/50 to-white flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-purple-200">
              <span className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                <span>Worker Digital Skill Card</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                RELIABILITY: {pitchData?.reliability_score || 96}/100
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-black text-slate-900 text-sm">{activeWorkerProfile?.full_name}</h4>
                  <span className="text-[11px] text-slate-500">Hyperlocal Gig Partner (5 km Hub)</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Punctuality</span>
                  <span className="text-xs font-black text-emerald-700">
                    {pitchData?.punctuality_intent || 'HIGH COMMITMENT'}
                  </span>
                </div>
              </div>

              {/* Extracted Skill Badges */}
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1.5">
                  AI-Extracted Skill Badges (Click to Remove):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {skillsList.map((skill, idx) => (
                    <span
                      key={idx}
                      onClick={() => handleRemoveSkill(skill)}
                      title="Click to remove"
                      className="cursor-pointer group flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-purple-100 hover:bg-red-100 text-purple-900 hover:text-red-900 transition"
                    >
                      <Tag className="w-3 h-3 text-purple-600 group-hover:text-red-600" />
                      <span>{skill}</span>
                      <span className="text-[10px] opacity-40 group-hover:opacity-100 font-black">×</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Add Custom Skill Form */}
              <form onSubmit={handleAddSkill} className="flex gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="Add custom skill (e.g. Latte Art, Electrician)..."
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-purple-700 text-white font-bold text-xs flex items-center gap-1 hover:bg-purple-800 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>

            <div className="p-3 bg-purple-100/60 rounded-xl border border-purple-200 text-[11px] text-purple-900">
              <strong>NLP Sentiment Insight:</strong> Candidate displays high commitment and verifiable experience. Badge card is automatically presented to prospective employers within 5 km.
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};

export default VideoPitchRecorder;

