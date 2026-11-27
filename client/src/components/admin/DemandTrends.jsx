import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  TrendingUp,
  MapPin,
  Sparkles,
  BarChart,
  Compass,
  ArrowUpRight,
  Filter,
  Layers
} from 'lucide-react';

export const DemandTrends = () => {
  const { db } = usePlatform();
  const telemetry = db.platform_telemetry || {};
  const [selectedHub, setSelectedHub] = useState('ALL');

  const DEMAND_DATA = telemetry.demand_trends || [
    { role: 'Warehouse Pallet Sorters', demand_index: 94, hourly_avg: 240, active_openings: 18, color: 'bg-blue-600' },
    { role: 'Cafe Baristas & Brewers', demand_index: 88, hourly_avg: 260, active_openings: 14, color: 'bg-indigo-600' },
    { role: 'Banquet & Event Helpers', demand_index: 82, hourly_avg: 190, active_openings: 12, color: 'bg-emerald-600' },
    { role: 'Industrial Electricians', demand_index: 79, hourly_avg: 340, active_openings: 9, color: 'bg-amber-500' },
    { role: 'Supermarket Shelf Restockers', demand_index: 76, hourly_avg: 210, active_openings: 11, color: 'bg-teal-600' },
    { role: 'Store Cashiers & POS', demand_index: 71, hourly_avg: 280, active_openings: 8, color: 'bg-purple-600' }
  ];

  const NEIGHBORHOOD_HEATMAP = [
    { zone: 'Kurla West Industrial Corridor', open_shifts: 24, avg_payout: 235, surge_multiplier: '1.2x', demand_level: 'VERY HIGH' },
    { zone: 'Bandra Kurla Complex (BKC Financial)', open_shifts: 19, avg_payout: 275, surge_multiplier: '1.35x', demand_level: 'HIGH SURGE' },
    { zone: 'Santacruz East Station Fringe', open_shifts: 14, avg_payout: 215, surge_multiplier: '1.1x', demand_level: 'MODERATE' },
    { zone: 'Kalina Campus & Eatery Cluster', open_shifts: 11, avg_payout: 250, surge_multiplier: '1.15x', demand_level: 'RISING' }
  ];

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">Hyperlocal Market Intelligence & Demand Trends</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
              5 km Radius Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Analyze which gig roles and micro-zones command highest demand to steer targeted worker acquisition and marketing campaigns.
          </p>
        </div>
      </div>

      {/* Main Bar Chart Visualization */}
      <div className="p-6 rounded-3xl border border-slate-200 bg-slate-50/50 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-black text-slate-900 text-sm">Gig Role Demand Index (0–100 Scale)</h4>
            <span className="text-[11px] text-slate-500">Indexed against live employer search volume and shift postings</span>
          </div>
          <span className="text-xs font-mono font-bold text-slate-400">Sample: 30-Day Moving Window</span>
        </div>

        <div className="space-y-4">
          {DEMAND_DATA.map((item, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-800">{item.role}</span>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500 font-mono text-[11px]">Avg: ₹{item.hourly_avg}/hr</span>
                  <span className="text-blue-800 font-black font-mono">{item.demand_index}/100</span>
                </div>
              </div>

              <div className="w-full bg-slate-200/80 h-3.5 rounded-full overflow-hidden p-0.5">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${item.color || 'bg-blue-600'}`}
                  style={{ width: `${item.demand_index}%` }}
                ></div>
              </div>

              <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                <span>{item.active_openings} open shifts currently active within 5km</span>
                <span className="text-emerald-700 font-bold">+18% growth vs last month</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Micro-Neighborhood 5km Radius Heatmap */}
      <div className="space-y-4">
        <h4 className="font-black text-slate-900 text-sm uppercase tracking-wide">
          Hyperlocal Hiring Heatmap (5 km Radius)
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {NEIGHBORHOOD_HEATMAP.map((zone, idx) => (
            <div
              key={idx}
              className="p-5 bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                  zone.demand_level.includes('SURGE')
                    ? 'bg-rose-100 text-rose-800'
                    : zone.demand_level.includes('VERY')
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-blue-100 text-blue-800'
                }`}>
                  {zone.demand_level}
                </span>
                <span className="font-mono text-xs font-black text-emerald-700">
                  {zone.surge_multiplier}
                </span>
              </div>

              <div>
                <h5 className="font-black text-slate-900 text-xs leading-snug">{zone.zone}</h5>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  {zone.open_shifts} active gigs • ₹{zone.avg_payout}/hr
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                Recommended Action: <strong className="text-slate-700">Deploy worker referral incentives</strong>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default DemandTrends;

