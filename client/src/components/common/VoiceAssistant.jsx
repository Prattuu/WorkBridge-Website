import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Volume2, VolumeX, Play, Square, Headphones, Sparkles } from 'lucide-react';

export const VoiceAssistant = ({ currentStepText }) => {
  const { language, t, speakText, stopSpeaking } = useLanguage();
  const [isPlaying, setIsPlaying] = useState(false);

  const defaultInstructions = {
    en: 'Welcome to WorkBridge. Follow the simple steps on screen: upload your photo ID for automated verification, record a quick 30-second introduction, and select nearby shifts within 5 kilometers.',
    hi: 'वर्कब्रिज में आपका स्वागत है। स्क्रीन पर दिए गए आसान चरणों का पालन करें: पहचान पत्र अपलोड करें, 30 सेकंड का वीडियो परिचय दें और 5 किलोमीटर के अंदर तुरंत काम पाएं।',
    mr: 'वर्कब्रिजवर आपले स्वागत आहे. स्क्रीनवरील सोप्या पायऱ्यांचे पालन करा: आपले ओळखपत्र अपलोड करा, ३० सेकंदांचा व्हिडिओ परिचय द्या आणि ५ किमी परिसरातील कामावर रुजू व्हा.'
  };

  const handlePlayVoice = () => {
    setIsPlaying(true);
    const textToSpeak = currentStepText || defaultInstructions[language] || defaultInstructions.en;
    speakText(textToSpeak);

    // Reset playing animation after calculated duration
    const words = textToSpeak.split(' ').length;
    const durationMs = (words / 2.5) * 1000 + 1000;
    setTimeout(() => {
      setIsPlaying(false);
    }, durationMs);
  };

  const handleStopVoice = () => {
    stopSpeaking();
    setIsPlaying(false);
  };

  return (
    <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-3xl p-4 sm:p-5 shadow-lg border border-blue-700/50 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 w-full sm:w-auto">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg shadow-md transition-all ${
          isPlaying ? 'bg-amber-500 text-slate-900 ring-4 ring-amber-400/40 animate-pulse' : 'bg-white/10 text-white'
        }`}>
          <Headphones className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-black text-sm text-white">{t('voice_assistant')}</h4>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
              Audio Cue
            </span>
          </div>
          <p className="text-xs text-blue-200 mt-0.5">
            {isPlaying ? 'Speaking aloud in ' + language.toUpperCase() + '...' : t('voice_listening')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
        {isPlaying ? (
          <button
            onClick={handleStopVoice}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>{t('voice_stop')}</span>
          </button>
        ) : (
          <button
            onClick={handlePlayVoice}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t('voice_play')}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default VoiceAssistant;
