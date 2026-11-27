const fs = require('fs');
let code = fs.readFileSync('client/src/App.jsx', 'utf8');

// 1. Add admin states
const stateMarker = 'const [reviewSubmitted, setReviewSubmitted] = useState(false);';
const adminStates = `const [reviewSubmitted, setReviewSubmitted] = useState(false);

  // ----------------------------------------------------
  // Admin Operations & Telemetry States
  // ----------------------------------------------------
  const [adminTelemetry, setAdminTelemetry] = useState({
    active_workers_count: 184,
    registered_employers_count: 42,
    active_shifts_count: 8,
    escrow_value_held: 28450.00,
    platform_take_rate: 0.125,
    total_platform_revenue: 62400.00,
    demand_trends: [
      { role: 'Warehouse Pallet Sorters', demand_index: 94, hourly_avg: 240, active_openings: 18 },
      { role: 'Cafe Baristas', demand_index: 88, hourly_avg: 260, active_openings: 14 },
      { role: 'Event Load-In Helpers', demand_index: 82, hourly_avg: 190, active_openings: 12 },
      { role: 'Industrial Electricians', demand_index: 79, hourly_avg: 340, active_openings: 9 },
      { role: 'Retail Shelf Restockers', demand_index: 76, hourly_avg: 210, active_openings: 11 },
      { role: 'Store Cashiers & POS', demand_index: 71, hourly_avg: 280, active_openings: 8 }
    ]
  });
  const [adminStaff, setAdminStaff] = useState([
    { id: 'adm_001', name: 'Arjun Mehta', role: 'Founder & CEO', badge: 'Executive' },
    { id: 'adm_002', name: 'Pooja Varma', role: 'KYC & Compliance Lead', badge: 'KYC Lead' },
    { id: 'adm_003', name: 'Rahul Deshmukh', role: 'Escrow & Disputes Officer', badge: 'Escrow Lead' },
    { id: 'adm_004', name: 'Aakash Singh', role: 'Operations Manager', badge: 'Ops Lead' },
    { id: 'adm_005', name: 'Sneha Patil', role: 'Worker Onboarding Lead', badge: 'Support Lead' },
    { id: 'adm_006', name: 'Kunal Nair', role: 'Security & Anti-Fraud Lead', badge: 'Security Lead' }
  ]);
  const [adminHealth, setAdminHealth] = useState(null);

  async function fetchAdminData() {
    try {
      const [tRes, sRes, hRes] = await Promise.all([
        fetch(\`\${API_BASE}/admin/telemetry\`).then(r => r.json()).catch(() => null),
        fetch(\`\${API_BASE}/admin/staff\`).then(r => r.json()).catch(() => null),
        fetch(\`\${API_BASE}/health\`).then(r => r.json()).catch(() => null)
      ]);
      if (tRes && tRes.telemetry) setAdminTelemetry(tRes.telemetry);
      if (sRes && sRes.staff) setAdminStaff(sRes.staff);
      if (hRes) setAdminHealth(hRes);
    } catch {}
  }

  useEffect(() => {
    if (screen === 'admin-telemetry') {
      fetchAdminData();
    }
  }, [screen]);

  useEffect(() => {
    if (window.location.hash === '#admin' || window.location.search.includes('admin')) {
      setScreen('admin-telemetry');
    }
  }, []);`;

code = code.replace(stateMarker, adminStates);

// 2. Add screen === 'admin-telemetry' view before </main>
const adminScreenView = `
        {/* ==================================================== */}
        {/* SCREEN: INTERNAL ADMIN & OPERATIONS TELEMETRY DASHBOARD */}
        {/* ==================================================== */}
        {screen === "admin-telemetry" && (
          <div className="flex flex-col gap-6 animate-fadeIn">
            {/* Top Stats Banner */}
            <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Operations Telemetry Live
                  </span>
                  <span className="text-xs text-slate-500">•</span>
                  <span className="text-xs text-slate-400">Founder & Staff Master Console</span>
                </div>
                <h2 className="text-2xl font-black tracking-tight">WorkBridge Platform Telemetry</h2>
                <p className="text-xs text-slate-400 mt-1">
                  10–15 km Hyperlocal workforce monitoring, single-token escrow ledger & KYC compliance.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchAdminData}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-700 transition"
                >
                  🔄 Refresh Data
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo("employer-hire")}
                  className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                >
                  Employer View &rarr;
                </button>
              </div>
            </div>

            {/* KPI Metric Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Active Gig Workers</span>
                <span className="text-2xl font-black text-slate-900">{adminTelemetry.active_workers_count}</span>
                <span className="text-[11px] text-emerald-600 font-bold">↑ 100% ID Verified</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Registered Employers</span>
                <span className="text-2xl font-black text-slate-900">{adminTelemetry.registered_employers_count}</span>
                <span className="text-[11px] text-blue-600 font-bold">10–15 km Hyperlocal</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Escrow Funds Held</span>
                <span className="text-2xl font-black text-emerald-700">₹{adminTelemetry.escrow_value_held?.toLocaleString()}</span>
                <span className="text-[11px] text-slate-400 font-medium">{adminTelemetry.active_shifts_count} Shifts In Progress</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Platform Revenue</span>
                <span className="text-2xl font-black text-blue-900">₹{adminTelemetry.total_platform_revenue?.toLocaleString()}</span>
                <span className="text-[11px] text-slate-500 font-medium">Take Rate: {(adminTelemetry.platform_take_rate * 100).toFixed(1)}%</span>
              </div>
            </div>

            {/* 2-Column Section: Hiring Demand Trends & Staff Operations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Demand Heatmap (7 Cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Hyperlocal Shift Demand Index</h3>
                    <p className="text-[11px] text-slate-500">Real-time demand ratio across 10–15 km sectors</p>
                  </div>
                  <span className="bg-blue-100 text-blue-900 text-xs font-bold px-2 py-0.5 rounded-full">
                    Live Telemetry
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {adminTelemetry.demand_trends?.map((item, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{item.role}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-500">Avg ₹{item.hourly_avg}/hr</span>
                          <span className="font-extrabold text-blue-900">{item.demand_index}% Demand</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-900 h-full rounded-full transition-all duration-500"
                          style={{ width: \`\${item.demand_index}%\` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Internal Staff Team (5 Cols) */}
              <div className="lg:col-span-5 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Operations Staff (Founder + 5)</h3>
                    <p className="text-[11px] text-slate-500">Master role-based access controllers</p>
                  </div>
                  <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full">
                    6 Online
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {adminStaff.map((staff) => (
                    <div key={staff.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-[11px]">
                          {staff.name.charAt(0)}
                        </span>
                        <div>
                          <h4 className="font-bold text-slate-900">{staff.name}</h4>
                          <p className="text-[10px] text-slate-500">{staff.role}</p>
                        </div>
                      </div>
                      <span className="bg-white border border-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-md text-[10px]">
                        {staff.badge}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Simulated Cloud Primitives Architecture */}
            <div className="bg-slate-900 text-slate-300 rounded-2xl p-6 border border-slate-800 flex flex-col gap-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                ☁️ Simulated AWS Cloud Primitives & ACID Architecture
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Compute</span>
                  <span className="font-mono text-emerald-400 font-bold">AWS EC2 / Auto-Scale</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Escrow State Machine</span>
                  <span className="font-mono text-emerald-400 font-bold">AWS Lambda / S3 Vault</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Dynamic Shift Timers</span>
                  <span className="font-mono text-emerald-400 font-bold">ElastiCache Redis</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Persistence</span>
                  <span className="font-mono text-emerald-400 font-bold">RDS PostgreSQL (3NF)</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>`;

code = code.replace('</main>', adminScreenView);

// 3. Make footer button click navigate to 'admin-telemetry'
const oldFooterPill = '<span className="text-emerald-400 font-semibold">● System Healthy</span>';
const newFooterPill = `<button
              type="button"
              onClick={() => navigateTo("admin-telemetry")}
              className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Click to open Admin Telemetry Dashboard"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>● System Healthy (Admin Telemetry)</span>
            </button>`;

code = code.replace(oldFooterPill, newFooterPill);

fs.writeFileSync('client/src/App.jsx', code, 'utf8');
console.log('App.jsx successfully updated with Admin Telemetry screen!');
