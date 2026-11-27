import React, { useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import AdminSidebar from '../components/admin/AdminSidebar';
import AnalyticsOverview from '../components/admin/AnalyticsOverview';
import KYCApprovalQueue from '../components/admin/KYCApprovalQueue';
import LiveShiftMonitor from '../components/admin/LiveShiftMonitor';
import DemandTrends from '../components/admin/DemandTrends';
import DisputeContactAudit from '../components/admin/DisputeContactAudit';
import CloudDatabaseSpec from '../components/admin/CloudDatabaseSpec';
import { ShieldCheck, Activity } from 'lucide-react';

export const AdminPortal = () => {
  const [activeTab, setActiveTab] = useState('telemetry');
  const { activeAdminStaff } = usePlatform();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Executive Banner */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#1E3A8A] text-white flex items-center justify-center font-black text-xl shadow-md">
              WB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-slate-900">WorkBridge Operations Command Center</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Founder & 5 Staff Suite
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Role-based platform operations: Telemetry inspection, KYC approvals, Escrow state monitoring, and 5km demand analytics.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-blue-50 px-4 py-2 rounded-2xl border border-blue-200 text-right">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Logged In As</span>
              <span className="text-xs font-black text-blue-900">{activeAdminStaff.name} ({activeAdminStaff.badge})</span>
            </div>
          </div>
        </div>

        {/* Layout: Sidebar + Active Suite */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <AdminSidebar activeTab={activeTab} onSelectTab={setActiveTab} />

          <main className="flex-1 w-full space-y-6 min-w-0">
            {activeTab === 'telemetry' && <AnalyticsOverview />}
            {activeTab === 'kyc_queue' && <KYCApprovalQueue />}
            {activeTab === 'shift_monitor' && <LiveShiftMonitor />}
            {activeTab === 'demand_trends' && <DemandTrends />}
            {activeTab === 'disputes_audit' && <DisputeContactAudit />}
            {activeTab === 'cloud_spec' && <CloudDatabaseSpec />}
          </main>
        </div>

      </div>
    </div>
  );
};

export default AdminPortal;

