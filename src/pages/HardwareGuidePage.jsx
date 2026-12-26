import React from 'react';
import { BookOpen, Cable, MonitorCog, Server, ShieldAlert, Usb } from 'lucide-react';

export default function HardwareGuidePage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="wg-card p-5">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h1 className="text-xl font-bold text-[#0F3D2E]">
            HARDWARE &amp; SERIAL SETUP GUIDE
          </h1>
        </div>
        <p className="mt-1 text-sm text-[#4B5563]">
          Reference guide for connecting WEIGHGO to the existing college weighbridge indicator without modifying hardware or calibration.
        </p>
      </div>

      {/* Hardware Integrity Warning */}
      <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950">
        <div className="flex items-center gap-2 font-bold">
          <ShieldAlert className="h-5 w-5 text-red-700" aria-hidden="true" />
          HARDWARE INTEGRITY RULE
        </div>
        <p className="mt-1 text-xs leading-relaxed">
          Do NOT replace the weighing indicator, change load cell or junction/summing PCB connections, or modify indicator calibration menus. WEIGHGO acts strictly as a read-only software interface reading the existing serial output.
        </p>
      </div>

      {/* Web Serial vs Windows COM Port Behavior */}
      <section className="wg-card p-5" aria-labelledby="guide-browser-heading">
        <div className="flex items-center gap-2">
          <Usb className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h2 id="guide-browser-heading" className="text-base font-bold text-[#111827]">
            Web Serial API vs. Windows COM Port Names
          </h2>
        </div>
        <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#374151]">
          <p>
            <strong>Web Serial Mode (Direct Browser):</strong> Uses <code>navigator.serial.getPorts()</code> and <code>navigator.serial.requestPort()</code> in Google Chrome or Microsoft Edge over HTTPS or localhost. For privacy and security, browsers display connected serial adapters by USB product name or <code>VID/PID</code> and may NOT expose Windows COM port labels such as <code>COM3</code> or <code>COM7</code>. WEIGHGO never attempts silent or unauthorized port access.
          </p>
          <p>
            <strong>Python Local Bridge Mode:</strong> Runs locally on the Windows PC connected to the weighbridge indicator using PySerial (<code>serial.tools.list_ports.comports()</code>). This exposes exact Windows COM port numbers, USB adapter manufacturer info, and occupied-port detection over localhost WebSocket.
          </p>
        </div>
      </section>

      {/* VGA-Looking Connector / RS-232 / RS-485 Identification */}
      <section className="wg-card p-5" aria-labelledby="guide-connector-heading">
        <div className="flex items-center gap-2">
          <Cable className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h2 id="guide-connector-heading" className="text-base font-bold text-[#111827]">
            VGA-Looking Connector, RS-232 &amp; RS-485 Identification
          </h2>
        </div>
        <p className="mt-2 text-xs text-[#4B5563]">
          Many industrial weighing indicators use a 15-pin D-sub connector (DE-15) that looks visually similar to a monitor VGA connector, or a 9-pin DB-9 connector. Never assume a VGA-looking cable is video VGA or standard RS-232 pinout without checking Windows Device Manager and indicator documentation.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 text-xs space-y-2">
            <h3 className="text-sm font-bold text-[#0F3D2E]">Possible Serial Interfaces</h3>
            <ul className="list-disc space-y-1.5 pl-4 text-[#374151]">
              <li><strong>RS-232 DB9 Serial Interface:</strong> Direct 9-pin serial port on motherboard or PCIe COM card.</li>
              <li><strong>RS-485 via Adapter:</strong> Differential 2-wire bus (A+/B-) converted via an RS-485-to-USB or RS-485-to-RS-232 adapter.</li>
              <li><strong>USB-to-Serial Converter:</strong> Adapter chips such as FTDI, WCH CH340, Silicon Labs CP210x, or Prolific PL2303.</li>
              <li><strong>DE-15 (VGA-Style) Serial Port:</strong> Custom 15-pin D-sub cable carrying TX/RX/GND serial pins from the indicator to the PC.</li>
            </ul>
          </div>

          <div className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 text-xs space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0F3D2E]">
              <MonitorCog className="h-4 w-4" aria-hidden="true" />
              Windows Device Manager Inspection
            </h3>
            <ol className="list-decimal space-y-1.5 pl-4 text-[#374151]">
              <li>Press <code>Win + X</code> and open <strong>Device Manager</strong>.</li>
              <li>Expand <strong>Ports (COM &amp; LPT)</strong>.</li>
              <li>Record the <strong>Device Name</strong> and <strong>COM Port Number</strong> (e.g. <code>COM3</code>).</li>
              <li>Open <strong>Properties -&gt; Details -&gt; Hardware Ids</strong> to inspect USB <code>VID_xxxx&amp;PID_xxxx</code>.</li>
              <li>Verify <strong>Driver Status</strong> says <em>"This device is working properly"</em>.</li>
              <li>Close existing desktop weighbridge software before connecting in WEIGHGO so Windows releases the COM port lock.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Python Local Bridge Setup */}
      <section className="wg-card p-5" aria-labelledby="guide-bridge-heading">
        <div className="flex items-center gap-2">
          <Server className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h2 id="guide-bridge-heading" className="text-base font-bold text-[#111827]">
            Running the Optional Windows Local Bridge (.exe or Python)
          </h2>
        </div>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs text-[#374151]">
          <li>In <strong>Serial &amp; Monitor → Port Connect</strong>, switch to <strong>Python Local Bridge</strong> and download either the <strong>Standalone .exe (.zip)</strong> (no Python needed) or the <strong>Python Runner (.zip)</strong>.</li>
          <li>Extract the zip on the college Windows computer connected to the indicator and launch <code>WEIGHGO-Bridge.exe</code> (or double-click <code>start-bridge.bat</code>).</li>
          <li>Click <strong>SCAN AVAILABLE PORTS</strong> in WEIGHGO to enumerate exact <code>COM</code> ports and Windows IP/MAC telemetry.</li>
          <li>Inspect raw frames in <strong>Live ASCII / HEX &amp; Parser</strong> before saving the indicator protocol.</li>
        </ol>
      </section>
    </div>
  );
}
