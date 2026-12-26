# WEIGHGO Hardware & Serial Troubleshooting Guide

## 1. Inspecting a "VGA-Looking" Cable on the Weighbridge PC

Many industrial weighing indicators use a **15-pin D-sub (DE-15 / HD-15)** or **9-pin D-sub (DE-9 / DB-9)** connector for serial data output. Visually, a 15-pin DE-15 plug looks identical to a PC monitor VGA connector, but it carries serial communication signals—NOT video.

- **Do NOT assume** a VGA-looking cable is video VGA or standard RS-232 pin-for-pin.
- **Do NOT modify** load cell wires, junction/summing PCB trimpots, or indicator calibration menus.
- Verify where the cable terminates on the Windows PC:
  1. Direct motherboard / PCIe DB-9 COM port (`RS-232`)
  2. External `USB-to-RS232` adapter (`FTDI`, `CH340`, `CP210x`, `PL2303`)
  3. External `RS-485-to-USB` or `RS-485-to-RS232` converter (for differential 2-wire `A+/B-` links)

## 2. Inspecting Windows Device Manager

1. Press `Win + X` and click **Device Manager**.
2. Expand **Ports (COM & LPT)**.
3. Note the exact entry name and port number, e.g.:
   - `USB-SERIAL CH340 (COM3)`
   - `Prolific USB-to-Serial Comm Port (COM5)`
   - `Communications Port (COM1)`
4. Right-click the entry -> **Properties**:
   - **General tab:** Verify *Device status* shows `"This device is working properly."`
   - **Port Settings tab:** Note Windows defaults (these can be overridden by weighbridge software).
   - **Details tab -> Hardware Ids:** Record `VID_xxxx` and `PID_xxxx` to verify adapter chipset.

## 3. Resolving Existing Weighbridge Software Port Conflicts

Windows allows only **one** application to hold an exclusive handle on a serial COM port at a time.

If WEIGHGO reports:
> *"Port is currently in use by another application. Close the existing weighbridge software and retry."*

1. Check the Windows taskbar and system tray for the existing college weighbridge software.
2. Save any open weighment in the legacy program and close it cleanly.
3. Return to WEIGHGO -> **Serial Device Manager** and click **Retry Connection** (or **CONNECT WEIGHBRIDGE**).

## 4. Discovering the Unknown Indicator Serial Protocol

1. Open **Live Weight Monitor** (`/live-monitor`).
2. Switch to **Split View (ASCII + HEX)**.
3. If bytes look completely garbled (`FF`, random high bytes, zero recognizable digits):
   - Test alternate Baud Rates (`9600`, `4800`, `2400`, `19200`, `38400`, `115200`) and Parity/DataBits (`8-N-1` vs `7-E-1`) in **Serial Device Manager**.
4. Once structured frames repeat consistently (either in ASCII or HEX):
   - Observe the frame start/end delimiters (`0D 0A` = CRLF, `0D` = CR, `02 ... 03` = STX/ETX).
   - Click a frame row to view exact 0-based character indices.
   - Configure **Delimiter Tokens**, **Regex Pattern**, or **Fixed-Width Slice** in the **Modular Indicator Protocol Parser** and verify decoded live weights match the physical indicator display before saving.
