import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Cable,
  ClipboardList,
  FileBarChart2,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Scale,
  Settings,
  Stethoscope,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/serial-manager', label: 'Serial Device Manager', icon: Cable },
  { to: '/live-monitor', label: 'Live Weight Monitor', icon: Activity },
  { to: '/tickets', label: 'Ticket Management', icon: ClipboardList },
  { to: '/history', label: 'Weight History', icon: History },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/diagnostics', label: 'Device Diagnostics', icon: Stethoscope },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, localModeOnly, logout, exitLocalHardwareMode } = useAuth();
  const {
    activeConnection,
    isSimulationMode,
    toggleSimulationMode,
    displayUnit,
    changeDisplayUnit,
  } = useSerial();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname) || NAV_ITEMS[0];

  useEffect(() => {
    document.title = `${currentNav.label} | WEIGHGO – Smart Weighbridge System`;
    setMobileMenuOpen(false);
  }, [currentNav.label, location.pathname]);

  const handleAuthAction = async () => {
    if (user) {
      await logout();
      navigate('/login');
    } else {
      exitLocalHardwareMode();
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F4] text-[#111827] flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded bg-[#0F3D2E] px-3 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      {/* Mobile Header Bar */}
      <header className="no-print flex items-center justify-between border-b border-[#D7DEDA] bg-[#0F3D2E] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <Scale className="h-6 w-6 text-emerald-200" aria-hidden="true" />
          <div>
            <span className="block text-base font-bold tracking-wide leading-none">WEIGHGO</span>
            <span className="block text-[11px] text-emerald-100">Smart Weighbridge System</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-navigation"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded border border-emerald-700 bg-[#14532D] px-2.5 text-sm font-medium text-white hover:bg-[#166534]"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </header>

      {/* Sidebar Navigation */}
      <aside
        id="primary-navigation"
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden'
        } no-print w-full flex-col border-b border-[#D7DEDA] bg-[#0F3D2E] text-white lg:flex lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:border-[#09261D]`}
      >
        <div className="hidden items-center gap-3 border-b border-emerald-900/80 px-5 py-5 lg:flex">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10 border border-white/15">
            <Scale className="h-6 w-6 text-emerald-200" aria-hidden="true" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-wider leading-tight">WEIGHGO</div>
            <div className="text-xs text-emerald-100/90">Smart Weighbridge System</div>
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-white text-[#0F3D2E] font-semibold shadow-xs border-l-4 border-emerald-500'
                        : 'text-emerald-50 hover:bg-[#14532D] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0F3D2E]' : 'text-emerald-200'}`}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-emerald-900/80 p-4 text-xs">
          <div className="mb-3 rounded bg-[#09261D] px-3 py-2.5 text-emerald-100">
            <div className="font-semibold text-white">
              {user ? user.displayName || user.email : 'Local Hardware Mode'}
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-200/80">
              {user
                ? 'Firebase Cloud Sync Active'
                : localModeOnly
                ? 'Cloud sync disabled (not signed in)'
                : 'Operator not authenticated'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleAuthAction}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded border border-emerald-700 bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            {user ? (
              <>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Operator Sign In
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Industrial Status Topbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#D7DEDA] bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              WEIGHGO
            </span>
            <span className="text-[#D7DEDA]" aria-hidden="true">/</span>
            <span className="text-sm font-semibold text-[#111827]">{currentNav.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Global Display Unit Switch */}
            <div
              role="group"
              aria-label="Weight Display Unit"
              className="inline-flex rounded border border-[#D7DEDA] bg-[#F3F5F4] p-0.5 text-xs font-semibold"
            >
              {['KG', 'TON'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => changeDisplayUnit(u)}
                  aria-pressed={displayUnit === u}
                  className={`rounded px-2.5 py-1 ${
                    displayUnit === u
                      ? 'bg-[#0F3D2E] text-white'
                      : 'text-[#374151] hover:bg-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            {/* Active Hardware / Simulation Status Pill */}
            {isSimulationMode ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                SIMULATION MODE
              </span>
            ) : activeConnection ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#0F3D2E]">
                <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                CONNECTED: {activeConnection.portName}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded border border-[#D7DEDA] bg-[#F3F5F4] px-2.5 py-1 text-xs font-semibold text-[#4B5563]">
                <span className="h-2 w-2 rounded-full bg-gray-400" aria-hidden="true" />
                DISCONNECTED
              </span>
            )}
          </div>
        </div>

        {/* Strict Simulation Mode Warning Banner */}
        {isSimulationMode && (
          <div
            role="status"
            className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-amber-400 bg-amber-100 px-4 py-2.5 text-amber-950 sm:px-6"
          >
            <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
              <span>
                SIMULATION MODE ACTIVE — Displaying sample test weights only. Never treated or saved as actual hardware weighbridge measurements.
              </span>
            </div>
            <button
              type="button"
              onClick={() => toggleSimulationMode(false)}
              className="rounded border border-amber-800 bg-white px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-50"
            >
              Exit Simulation Mode
            </button>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
