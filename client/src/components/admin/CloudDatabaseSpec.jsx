import React, { useState } from 'react';
import { usePlatform } from '../../context/PlatformContext';
import {
  Database,
  Cloud,
  Server,
  Zap,
  HardDrive,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  Table
} from 'lucide-react';

export const CloudDatabaseSpec = () => {
  const { db } = usePlatform();
  const [selectedTable, setSelectedTable] = useState('escrow_tokens');

  const TABLES = [
    { key: 'users', label: '1. users', count: db.users?.length || 0 },
    { key: 'worker_profiles', label: '2. worker_profiles', count: db.worker_profiles?.length || 0 },
    { key: 'employer_profiles', label: '3. employer_profiles', count: db.employer_profiles?.length || 0 },
    { key: 'gigs', label: '4. gigs', count: db.gigs?.length || 0 },
    { key: 'escrow_tokens', label: '5. escrow_tokens', count: db.escrow_tokens?.length || 0 },
    { key: 'shifts', label: '6. shifts', count: db.shifts?.length || 0 },
    { key: 'contact_mask_sessions', label: '7. contact_mask_sessions', count: db.contact_mask_sessions?.length || 0 },
    { key: 'audit_ledger', label: '8. audit_ledger', count: db.audit_ledger?.length || 0 }
  ];

  const currentRecords = db[selectedTable] || [];

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <Database className="w-6 h-6 text-blue-700" />
            <h3 className="text-xl font-black text-slate-900">PostgreSQL 3NF Relational Store & Simulated Cloud Primitives</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
              AWS ap-south-1
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Normalized 3NF relational data store with foreign key integrity, ACID state transitions, and simulated AWS S3, Lambda, & Redis telemetry.
          </p>
        </div>
      </div>

      {/* Cloud Primitives Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <div className="flex items-center gap-1.5 text-blue-800 font-bold uppercase text-[10px]">
            <Cloud className="w-4 h-4 text-blue-600" />
            <span>AWS S3 Presigned Vault</span>
          </div>
          <div className="font-bold text-slate-900">workbridge-vault</div>
          <div className="text-[11px] text-slate-500">15-minute expiring PUT tokens for KYC proofs</div>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <div className="flex items-center gap-1.5 text-purple-800 font-bold uppercase text-[10px]">
            <Zap className="w-4 h-4 text-purple-600" />
            <span>AWS Lambda Handlers</span>
          </div>
          <div className="font-bold text-slate-900">single-token-state</div>
          <div className="text-[11px] text-slate-500">Event-driven escrow lock & punch-out release</div>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <div className="flex items-center gap-1.5 text-amber-800 font-bold uppercase text-[10px]">
            <Server className="w-4 h-4 text-amber-600" />
            <span>AWS ElastiCache Redis</span>
          </div>
          <div className="font-bold text-slate-900">redis-shift-clock</div>
          <div className="text-[11px] text-slate-500">Second-by-second in-memory wage accrual</div>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-800 font-bold uppercase text-[10px]">
            <Database className="w-4 h-4 text-emerald-600" />
            <span>Amazon RDS PostgreSQL</span>
          </div>
          <div className="font-bold text-slate-900">3NF Multi-AZ (8 Tables)</div>
          <div className="text-[11px] text-slate-500">ACID compliance, B-tree geospatial indices</div>
        </div>
      </div>

      {/* Table Selector Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold">
          {TABLES.map((tbl) => (
            <button
              key={tbl.key}
              onClick={() => setSelectedTable(tbl.key)}
              className={`px-3 py-1.5 rounded-xl shrink-0 transition flex items-center gap-1.5 ${
                selectedTable === tbl.key
                  ? 'bg-[#1E3A8A] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Table className="w-3.5 h-3.5 opacity-70" />
              <span>{tbl.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                selectedTable === tbl.key ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                {tbl.count}
              </span>
            </button>
          ))}
        </div>

        {/* JSON Records Inspector */}
        <div className="rounded-2xl bg-slate-900 text-slate-100 p-5 font-mono text-xs overflow-x-auto max-h-96 space-y-2 border border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-[11px] pb-2 border-b border-slate-800">
            <span>Schema: public.{selectedTable} ({currentRecords.length} records)</span>
            <span className="text-emerald-400 font-bold">3NF Normalized Persistence: OK</span>
          </div>
          <pre className="text-blue-300 leading-relaxed">
            {JSON.stringify(currentRecords, null, 2)}
          </pre>
        </div>
      </div>

    </div>
  );
};

export default CloudDatabaseSpec;

