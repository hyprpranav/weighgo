import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Cable,
  ClipboardList,
  Cloud,
  FileBarChart2,
  LayoutDashboard,
  Menu,
  Scale,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    matchPaths: ['/'],
  },
  {
    to: '/serial-manager',
    label: 'Serial & Monitor',
    icon: Cable,
    matchPaths: ['/serial-manager', '/live-monitor', '/diagnostics'],
  },
  {
    to: '/tickets',
    label: 'Tickets',
    icon: ClipboardList,
    matchPaths: ['/tickets'],
  },
  {
    to: '/history',
    label: 'History & Export',
    icon: FileBarChart2,
    matchPaths: ['/history', '/reports'],
  },
  {
    to: '/settings',
    label: 'Settings & Guide',
    icon: Settings,
    matchPaths: ['/settings', '/hardware-guide'],
  },
];

const ROUTE_TITLES = {
  '/': 'Dashboard',
  '/serial-manager': 'Serial Device Manager',
  '/live-monitor': 'Live Weight Monitor',
  '/diagnostics': 'COM Diagnostics & Logs',
  '/tickets': 'Ticket Management',
  '/history': 'Weight History',
  '/reports': 'Reports & Export',
  '/settings': 'Settings',
  '/hardware-guide': 'Hardware & Cable Guide',
};

export default function Layout({ children }) {
  const location = useLocation();
  const { user, isFirebaseConfigured, anonBlocked } = useAuth();
  const {
    activeConnection,
    isSimulationMode,
    toggleSimulationMode,
    displayUnit,
    changeDisplayUnit,
  } = useSerial();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Dashboard';

  useEffect(() => {
    document.title = `${pageTitle} | WEIGHGO – Smart Weighbridge System`;
    setMobileMenuOpen(false);
  }, [pageTitle, location.pathname]);

  const cloudSyncLabel = !isFirebaseConfigured
    ? 'Cloud Sync Inactive'
    : user
    ? user.isAnonymous
      ? 'Firebase Cloud Connected'
      : `Synced (${user.email})`
    : anonBlocked
    ? 'Enable Anonymous Auth in Console'
    : 'Connecting Firebase...';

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
            <span className="block text-xs text-emerald-100">Smart Weighbridge System</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-navigation"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded border border-emerald-700 bg-[#14532D] px-2.5 text-sm font-medium text-white hover:bg-[#166534]"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </header>

      {/* Clean 5-Tab Sidebar Navigation */}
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
          <ul className="space-y-1.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon, matchPaths }) => {
              const active = matchPaths.includes(location.pathname);
              return (
                <li key={to}>
                  <NavLink
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-white text-[#0F3D2E] font-semibold shadow-xs border-l-4 border-emerald-500'
                        : 'text-emerald-50 hover:bg-[#14532D] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#0F3D2E]' : 'text-emerald-200'}`}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-emerald-900/80 p-4 text-xs">
          <div className="flex items-start gap-2 rounded bg-[#09261D] px-3 py-2.5 text-emerald-100">
            <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <div>
              <div className="font-semibold text-white">Firebase Cloud</div>
              <div className="mt-0.5 text-xs text-emerald-200/85">{cloudSyncLabel}</div>
            </div>
          </div>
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
            <span className="text-sm font-semibold text-[#111827]">{pageTitle}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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
