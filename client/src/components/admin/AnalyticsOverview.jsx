import React from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  Users,
  Building2,
  Clock,
  Coins,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  ArrowUpRight,
  Activity,
  Award
} from 'lucide-react';

export const AnalyticsOverview = () => {
  const { db, activeEscrowToken, activeShift } = usePlatform();
  const telemetry = db.platform_telemetry || {};

  const METRIC_CARDS = [
    {
      label: 'Total Active Workers',
      value: telemetry.active_workers_count || 184,
      sublabel: 'Verified within 5 km Hub',
      change: '+14% this week',
      icon: Users,
      color: 'from-blue-600 to-indigo-600'
    },
    {
      label: 'Registered Employers',
      value: telemetry.registered_employers_count || 42,
      sublabel: 'Commercial & Residential',
      change: '+8 new hubs',
      icon: Building2,
      color: 'from-purple-600 to-indigo-700'
    },
    {
      label: 'Active Live Shifts',
      value: telemetry.active_shifts_count || 8,
      sublabel: 'Shifts currently clocked in',
      change: '100% Geo-fence verified',
      icon: Clock,
      color: 'from-amber-500 to-orange-600'
    },
    {
      label: 'Total Escrow Value Held',
      value: `₹${(telemetry.escrow_value_held || 28450).toLocaleString()}`,
      sublabel: 'Locked in Razorpay Vault',
      change: '0 disputes pending',
      icon: ShieldCheck,
      color: 'from-emerald-600 to-teal-700'
    },
    {
      label: 'Platform Revenue (12.5%)',
      value: `₹${(telemetry.total_platform_revenue || 62400).toLocaleString()}`,
      sublabel: 'Cumulative Commission',
      change: '12.5% fixed take-rate',
      icon: Coins,
      color: 'from-[#1E3A8A] to-blue-900'
    }
  ];

  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#1E3A8A] to-indigo-900 text-white rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h3 className="text-xl font-black">Company Platform Telemetry & Executive Metrics</h3>
          </div>
          <p className="text-xs text-blue-200 mt-1 max-w-xl">
            Live operational dashboard for WorkBridge Founder and Operations staff. Monitoring real-time shift clocking, escrow reserves, and 5 km radius engagement.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white/10 px-4 py-2.5 rounded-2xl border border-white/10 text-xs">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="font-bold">Real-Time Telemetry Stream</span>
        </div>
      </div>

      {/* 5 High-Impact Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {METRIC_CARDS.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  {card.label}
                </span>
                <div className={`p-2 rounded-xl bg-gradient-to-tr ${card.color} text-white shadow-xs`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div>
                <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
                  {card.value}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{card.sublabel}</div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                <ArrowUpRight className="w-3 h-3" />
                <span>{card.change}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Operational Highlights Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Performance Ratios */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h4 className="font-black text-slate-900 text-sm uppercase tracking-wide">
            Platform Quality & Settlement SLAs
          </h4>
          
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Shift Completion Rate</span>
                <span className="text-emerald-700">98.6%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full" style={{ width: '98.6%' }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>Instant UPI Escrow Disbursal SLA (&lt;3 seconds)</span>
                <span className="text-blue-700">99.8%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-blue-600 h-full rounded-full" style={{ width: '99.8%' }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-bold mb-1">
                <span>5 km Geofence Verification Accuracy</span>
                <span className="text-purple-700">99.2%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-purple-600 h-full rounded-full" style={{ width: '99.2%' }}></div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Escrow Audit Stream */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 text-sm uppercase tracking-wide">
              Recent Escrow State Machine Events
            </h4>
            <span className="text-[10px] font-mono text-slate-400">Ed25519 Signed</span>
          </div>

          <div className="space-y-2.5 text-xs">
            {db.audit_ledger?.slice(0, 4).map((entry, idx) => (
              <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <span>{entry.event_type}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{entry.note}</p>
                  <span className="text-[9px] font-mono text-slate-400 block mt-0.5">By: {entry.initiated_by}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-black text-slate-800 font-mono text-xs block">
                    {entry.amount > 0 ? `₹${entry.amount}` : 'AUDIT'}
                  </span>
                  <span className="text-[9px] text-slate-400">Just now</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

    </div>
  );
};

export default AnalyticsOverview;

