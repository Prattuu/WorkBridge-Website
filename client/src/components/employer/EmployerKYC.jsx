import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Building2,
  Home,
  MapPin,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Save,
  Compass
} from 'lucide-react';

export const EmployerKYC = () => {
  const { activeEmployerProfile, updateEmployerPremise } = usePlatform();
  const { t } = useLanguage();

  const [companyName, setCompanyName] = useState(activeEmployerProfile?.company_name || 'Metro Logistics Distribution Center');
  const [premiseType, setPremiseType] = useState(activeEmployerProfile?.premise_tag || 'Commercial Storefront');
  const [address, setAddress] = useState(activeEmployerProfile?.address || 'Plot 42, Kurla West Commercial Estate, Mumbai 400070');
  const [gstin, setGstin] = useState(activeEmployerProfile?.gstin || '27AABCU9603R1ZM');
  const [selectedCoords, setSelectedCoords] = useState({
    lat: activeEmployerProfile?.geo_lat || 19.0728,
    lng: activeEmployerProfile?.geo_lng || 72.8795
  });
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Simulated preset coordinates in Mumbai 5km radius
  const PRESET_HUBS = [
    { label: 'Kurla West Hub', lat: 19.0728, lng: 72.8795, address: 'Plot 42, Kurla West Commercial Estate, Mumbai 400070' },
    { label: 'BKC Godrej Plaza', lat: 19.0657, lng: 72.8686, address: 'Unit 3, Ground Floor, Godrej BKC, Bandra Kurla Complex 400051' },
    { label: 'Chunabhatti Residential', lat: 19.0526, lng: 72.8718, address: 'Near Chunabhatti Railway Crossing, Mumbai 400022' },
    { label: 'Santacruz East Station Rd', lat: 19.0833, lng: 72.8538, address: 'Station Road Commercial Zone, Santacruz East 400055' }
  ];

  const handleSelectPreset = (hub) => {
    setSelectedCoords({ lat: hub.lat, lng: hub.lng });
    setAddress(hub.address);
  };

  const handleSave = (e) => {
    e.preventDefault();
    updateEmployerPremise(premiseType, address, selectedCoords.lat, selectedCoords.lng);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">Employer Onboarding & Premise Verification</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
              GST / ID Verified
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Specify enterprise premise type and geofenced anchor location (5 km radius) for automated worker matching.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* Premise Tagging: Commercial Storefront vs Private Residence */}
        <div>
          <label className="text-xs font-black uppercase text-slate-700 block mb-2">
            Premise Classification:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            <div
              onClick={() => setPremiseType('Commercial Storefront')}
              className={`cursor-pointer p-4 rounded-2xl border-2 transition flex items-start gap-3 ${
                premiseType === 'Commercial Storefront'
                  ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                  : 'border-slate-200 bg-slate-50 hover:bg-white'
              }`}
            >
              <div className={`p-2.5 rounded-xl ${
                premiseType === 'Commercial Storefront' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-slate-900 text-sm">Commercial Storefront / Hub</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Retail shop, cafe, distribution warehouse, event hall, or commercial office.
                </p>
              </div>
            </div>

            <div
              onClick={() => setPremiseType('Private Residence/Society')}
              className={`cursor-pointer p-4 rounded-2xl border-2 transition flex items-start gap-3 ${
                premiseType === 'Private Residence/Society'
                  ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                  : 'border-slate-200 bg-slate-50 hover:bg-white'
              }`}
            >
              <div className={`p-2.5 rounded-xl ${
                premiseType === 'Private Residence/Society' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                <Home className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-slate-900 text-sm">Private Residence / Society</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Housing society, bungalow, residential flat, or domestic care compound.
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* Legal Identity Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Company / Organization Legal Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Business PAN / GSTIN Certificate</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono font-bold"
            />
          </div>
        </div>

        {/* Premise Address & Simulated Map Location Picker */}
        <div className="space-y-3">
          <label className="text-xs font-black uppercase text-slate-700 block">
            Hyperlocal Geofence Anchor (Map Location):
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600 font-medium"
            placeholder="Enter physical address for 5km geo-fence"
          />

          {/* Quick Preset Hub Picker */}
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 block mb-1.5">
              Select 5 km Geo-Anchor Location:
            </span>
            <div className="flex flex-wrap gap-2">
              {PRESET_HUBS.map((hub, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectPreset(hub)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    selectedCoords.lat === hub.lat
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{hub.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Simulated Map Widget */}
          <div className="relative rounded-2xl bg-gradient-to-tr from-slate-800 to-blue-950 p-6 text-white overflow-hidden shadow-inner flex flex-col justify-between h-44">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 font-bold text-emerald-400">
                <Compass className="w-4 h-4 animate-spin" />
                <span>5 km Geofence Anchor Verified</span>
              </span>
              <span className="font-mono text-[10px] text-blue-200">
                LAT: {selectedCoords.lat.toFixed(4)} • LNG: {selectedCoords.lng.toFixed(4)}
              </span>
            </div>

            <div className="text-center my-auto">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center animate-ping-slow">
                <MapPin className="w-6 h-6 text-emerald-400" />
              </div>
              <span className="text-xs font-black mt-2 block">{address}</span>
            </div>

            <div className="text-[10px] text-blue-300 text-right">
              Radius: <strong>5.0 km</strong> • Instant Worker Notification Active
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          {savedSuccess ? (
            <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4" />
              <span>Premise verification and 5 km anchor saved successfully!</span>
            </span>
          ) : <span></span>}

          <button
            type="submit"
            className="px-6 py-3 rounded-2xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-black text-xs flex items-center gap-2 shadow-md transition transform active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>Save Premise Settings</span>
          </button>
        </div>

      </form>

    </div>
  );
};

export default EmployerKYC;

