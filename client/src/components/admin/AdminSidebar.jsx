import React from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  BarChart3,
  FileCheck2,
  Clock,
  TrendingUp,
  AlertOctagon,
  Database,
  UserCheck,
  ShieldAlert,
  ChevronRight
} from 'lucide-react';

export const AdminSidebar = ({ activeTab, onSelectTab }) => {
  const { adminStaffList, activeAdminStaff, switchStaffAdmin } = usePlatform();

  const NAV_ITEMS = [
    { id: 'telemetry', label: 'Platform Telemetry', icon: BarChart3, badge: 'Live' },
    { id: 'kyc_queue', label: 'KYC Approval Queue', icon: FileCheck2, badge: '3 Pending' },
    { id: 'shift_monitor', label: 'Live Shift & Escrow', icon: Clock, badge: 'Active' },
    { id: 'demand_trends', label: 'Demand & Heatmap', icon: TrendingUp, badge: '5 km' },
    { id: 'disputes_audit', label: 'Dispute & Comms Log', icon: AlertOctagon, badge: '1 Flag' },
    { id: 'cloud_spec', label: '3NF Database & Cloud', icon: Database, badge: 'RDS/S3' }
  ];

  return (
    <aside className="w-full lg:w-72 bg-white rounded-3xl p-5 shadow-sm border border-slate-200 space-y-6">
      
      {/* Staff Member Selector (Founder & 5 Staff) */}
      <div className="space-y-2">
        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
          Current Staff Session (Role-Based Access):
        </label>
        <select
          value={activeAdminStaff?.id}
          onChange={(e) => switchStaffAdmin(e.target.value)}
          className="w-full p-2.5 text-xs font-bold border border-slate-300 rounded-2xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          {adminStaffList.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name} — {member.role_title}
            </option>
          ))}
        </select>

        {/* Selected Staff Badge */}
        <div className="p-3 bg-blue-50/70 rounded-2xl border border-blue-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center font-black text-xs shadow-sm">
            {activeAdminStaff?.avatar || 'AM'}
          </div>
          <div className="truncate">
            <h4 className="font-black text-slate-900 text-xs truncate">{activeAdminStaff?.name}</h4>
            <span className="text-[10px] font-bold text-blue-700 block truncate">{activeAdminStaff?.role_title}</span>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="space-y-1">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 block mb-2">
          Operations Suites:
        </span>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs font-black transition-all ${
                isActive
                  ? 'bg-[#1E3A8A] text-white shadow-md'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${isActive ? 'text-amber-300' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {item.badge}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Cloud Primitive Status Indicator */}
      <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-[11px] space-y-1.5">
        <div className="flex items-center justify-between font-bold text-slate-700 text-[10px] uppercase">
          <span>Cloud Health</span>
          <span className="text-emerald-600 flex items-center gap-1 font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            100% ONLINE
          </span>
        </div>
        <div className="text-[10px] text-slate-500 space-y-0.5 font-mono">
          <div>RDS: PostgreSQL 3NF Multi-AZ</div>
          <div>Redis: Shift Timer Cluster</div>
          <div>S3: Pre-Signed Vault Active</div>
        </div>
      </div>

    </aside>
  );
};

export default AdminSidebar;

