import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, Settings } from 'lucide-react';

const SUB_TABS = [
  { to: '/settings', label: 'Settings & Simulation', icon: Settings },
  { to: '/hardware-guide', label: 'Hardware & Cable Guide', icon: BookOpen },
];

export default function SettingsWorkspacePage() {
  const location = useLocation();

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-[#D7DEDA] pb-3" role="navigation" aria-label="Settings and Guide Views">
        {SUB_TABS.map(({ to, label, icon: Icon }) => {
          const active = location.pathname === to;
          return (
            <NavLink
              key={to}
              to={to}
              className={`inline-flex min-h-10 items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                  : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </NavLink>
          );
        })}
      </div>

      <Outlet />
    </div>
  );
}
