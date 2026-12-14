"use client";

import { useRef, useState, type FormEvent } from "react";
import { Printer, Search, TestTube2 } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { t } from "@/i18n";

type Connection = "bluetooth" | "usb" | "wifi";
type PrinterConfig = {
  connection_type: Connection;
  device_name: string | null;
  host: string | null;
  port: number | null;
  paper_width_mm: number;
  copies: number;
  orientation: "portrait" | "landscape";
  print_logo: boolean;
  show_customer: boolean;
  show_barcode: boolean;
  is_default: boolean;
};
type BluetoothDeviceLike = { name?: string | null; gatt?: { connect: () => Promise<{ connected: boolean }>; disconnect: () => void } };
type UsbDeviceLike = { productName?: string; opened: boolean; open: () => Promise<void>; close: () => Promise<void> };
type DeviceNavigator = Navigator & {
  bluetooth?: { requestDevice: (options: { acceptAllDevices: boolean }) => Promise<BluetoothDeviceLike> };
  usb?: { requestDevice: (options: { filters: never[] }) => Promise<UsbDeviceLike> };
};

const defaultConfig: PrinterConfig = {
  connection_type: "wifi", device_name: null, host: null, port: 9100,
  paper_width_mm: 80, copies: 1, orientation: "portrait",
  print_logo: true, show_customer: true, show_barcode: false, is_default: true,
};

export function PrinterSettingsForm({ vendorId, initialConfig }: { vendorId: string; initialConfig: Partial<PrinterConfig> | null }) {
  const [config, setConfig] = useState<PrinterConfig>({ ...defaultConfig, ...initialConfig });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [testDate, setTestDate] = useState("");
  const bluetoothDevice = useRef<BluetoothDeviceLike | null>(null);
  const usbDevice = useRef<UsbDeviceLike | null>(null);

  function update<K extends keyof PrinterConfig>(key: K, value: PrinterConfig[K]) {
    setConfig((current) => ({ ...current, [key]: value }));
  }

  async function discoverBluetooth() {
    setMessage("");
    setError("");
    const deviceNavigator = navigator as DeviceNavigator;
    if (!deviceNavigator.bluetooth) {
      setError(t("printer.bluetoothUnsupported"));
      return;
    }
    setBusy(true);
    try {
      const device = await deviceNavigator.bluetooth.requestDevice({ acceptAllDevices: true });
      if (!device.gatt) throw new Error("gatt-unavailable");
      const server = await device.gatt.connect();
      if (!server.connected) throw new Error("connection-failed");
      device.gatt.disconnect();
      bluetoothDevice.current = device;
      usbDevice.current = null;
      setConfig((current) => ({ ...current, connection_type: "bluetooth", device_name: device.name || t("printer.unnamedDevice") }));
      setMessage(t("printer.bluetoothConnected"));
    } catch {
      setError(t("printer.bluetoothFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function discoverUsb() {
    setMessage("");
    setError("");
    const deviceNavigator = navigator as DeviceNavigator;
    if (!deviceNavigator.usb) {
      setError(t("printer.usbUnsupported"));
      return;
    }
    setBusy(true);
    try {
      const device = await deviceNavigator.usb.requestDevice({ filters: [] });
      await device.open();
      if (!device.opened) throw new Error("usb-open-failed");
      await device.close();
      usbDevice.current = device;
      bluetoothDevice.current = null;
      setConfig((current) => ({ ...current, connection_type: "usb", device_name: device.productName || t("printer.unnamedDevice") }));
      setMessage(t("printer.usbConnected"));
    } catch {
      setError(t("printer.usbFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    if (config.connection_type === "wifi" && (!config.host?.trim() || !Number.isInteger(config.port) || Number(config.port) < 1 || Number(config.port) > 65535)) {
      setError(t("printer.invalidNetwork"));
      setBusy(false);
      return;
    }
    try {
      const { error: saveError } = await createClient().from("printer_settings").upsert({
        vendor_id: vendorId,
        connection_type: config.connection_type,
        device_name: config.device_name,
        host: config.connection_type === "wifi" ? config.host?.trim() || null : null,
        port: config.connection_type === "wifi" ? Number(config.port) : null,
        paper_width_mm: config.paper_width_mm,
        copies: config.copies,
        orientation: config.orientation,
        print_logo: config.print_logo,
        show_customer: config.show_customer,
        show_barcode: config.show_barcode,
        is_default: config.is_default,
        footer: { ar: "شكراً لثقتكم بمتجرنا" },
      }, { onConflict: "vendor_id" });
      if (saveError) throw new Error(saveError.message);
      setMessage(t("printer.saved"));
    } catch {
      setError(t("printer.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setMessage("");
    setError("");
    if (config.connection_type === "wifi") {
      setMessage(t("printer.networkBridgeRequired"));
      return;
    }
    if (!config.device_name) {
      setError(t("printer.selectDeviceFirst"));
      return;
    }
    setBusy(true);
    try {
      if (config.connection_type === "bluetooth") {
        const device = bluetoothDevice.current;
        if (!device?.gatt) throw new Error("device-not-authorized");
        const server = await device.gatt.connect();
        if (!server.connected) throw new Error("connection-failed");
        device.gatt.disconnect();
      } else {
        const device = usbDevice.current;
        if (!device) throw new Error("device-not-authorized");
        await device.open();
        if (!device.opened) throw new Error("connection-failed");
        await device.close();
      }
      setMessage(t("printer.deviceConnectionWasTested"));
    } catch {
      setError(t("printer.deviceTestFailed"));
    } finally {
      setBusy(false);
    }
  }

  function printTestPage() {
    setTestDate(new Date().toLocaleString("ar-EG"));
    document.body.classList.add("printing-printer-test");
    const pageStyle = document.createElement("style");
    pageStyle.id = "matjark-printer-page-size";
    const existing = document.getElementById(pageStyle.id);
    existing?.remove();
    const paper = config.paper_width_mm === 210 ? "A4" : String(config.paper_width_mm) + "mm auto";
    pageStyle.textContent = "@page { size: " + paper + "; margin: 8mm; }";
    document.head.append(pageStyle);
    window.addEventListener("afterprint", () => {
      document.body.classList.remove("printing-printer-test");
      pageStyle.remove();
    }, { once: true });
    requestAnimationFrame(() => window.print());
  }

  const networkMode = config.connection_type === "wifi";
  return <>
    <form onSubmit={save} className="grid gap-5">
      <section className="grid gap-3 rounded-2xl border border-[var(--line)] p-4">
        <div><h2 className="font-extrabold">{t("printer.connection")}</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{t("printer.connectionHelp")}</p></div>
        <label className="grid gap-1 text-sm font-bold">{t("printer.connectionType")}<select value={config.connection_type} onChange={(event) => update("connection_type", event.target.value as Connection)} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"><option value="bluetooth">{t("printer.bluetooth")}</option><option value="usb">{t("printer.usb")}</option><option value="wifi">{t("printer.network")}</option></select></label>
        {networkMode ? <div className="grid gap-3 sm:grid-cols-[1fr_9rem]"><label className="grid gap-1 text-sm font-bold">{t("printer.ipAddress")}<input value={config.host ?? ""} onChange={(event) => update("host", event.target.value)} inputMode="url" autoComplete="off" placeholder="192.168.1.100" className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"/></label><label className="grid gap-1 text-sm font-bold">{t("printer.port")}<input type="number" min="1" max="65535" value={config.port ?? 9100} onChange={(event) => update("port", Number(event.target.value))} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"/></label></div> : <div className="rounded-xl bg-[var(--surface)] p-3 text-sm"><span className="font-bold">{t("printer.selectedDevice")}: </span>{config.device_name || t("printer.noDevice")}</div>}
        <div className="flex flex-wrap gap-2">
          {config.connection_type === "bluetooth" ? <button type="button" disabled={busy} onClick={() => void discoverBluetooth()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-sm font-bold disabled:opacity-50"><Search size={16}/>{t("printer.searchBluetooth")}</button> : null}
          {config.connection_type === "usb" ? <button type="button" disabled={busy} onClick={() => void discoverUsb()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-sm font-bold disabled:opacity-50"><Search size={16}/>{t("printer.chooseUsb")}</button> : null}
          <button type="button" disabled={busy} onClick={() => void testConnection()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-sm font-bold disabled:opacity-50"><TestTube2 size={16}/>{t("printer.testConnection")}</button>
        </div>
        {message ? <p role="status" className="rounded-xl bg-[var(--accent-soft)] p-3 text-sm leading-6">{message}</p> : null}
        {error ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm leading-6">{error}</p> : null}
      </section>
      <section className="grid gap-3 rounded-2xl border border-[var(--line)] p-4">
        <h2 className="font-extrabold">{t("printer.printSettings")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">{t("printer.paperSize")}<select value={config.paper_width_mm} onChange={(event) => update("paper_width_mm", Number(event.target.value))} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"><option value={210}>A4 · 210mm</option><option value={80}>80mm</option><option value={58}>58mm</option></select></label>
          <label className="grid gap-1 text-sm font-bold">{t("printer.copies")}<input type="number" min="1" max="10" value={config.copies} onChange={(event) => update("copies", Math.min(10, Math.max(1, Number(event.target.value))))} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">{t("printer.orientation")}<select value={config.orientation} onChange={(event) => update("orientation", event.target.value as PrinterConfig["orientation"])} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"><option value="portrait">{t("printer.portrait")}</option><option value="landscape">{t("printer.landscape")}</option></select></label>
          <label className="grid gap-1 text-sm font-bold">{t("printer.defaultPrinter")}<select value={String(config.is_default)} onChange={(event) => update("is_default", event.target.value === "true")} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-3 font-normal"><option value="true">{t("common.yes")}</option><option value="false">{t("common.no")}</option></select></label>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={config.print_logo} onChange={(event) => update("print_logo", event.target.checked)} />{t("printer.showLogo")}</label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={config.show_customer} onChange={(event) => update("show_customer", event.target.checked)} />{t("printer.showCustomer")}</label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={config.show_barcode} onChange={(event) => update("show_barcode", event.target.checked)} />{t("printer.showBarcode")}</label>
        </div>
      </section>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-5 font-bold text-white disabled:opacity-50">{busy ? t("common.loading") : t("printer.save")}</button><button type="button" onClick={printTestPage} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--line)] px-4 font-bold"><Printer size={17}/>{t("printer.printTestPage")}</button></div>
    </form>
    <article className="printer-test-print hidden" dir="rtl">
      <h1>{t("printer.testPageTitle")}</h1>
      <p>{t("printer.testPageSuccess")}</p>
      {config.print_logo ? <p>{t("printer.brand")}</p> : null}
      <hr/>
      <p>{t("printer.paperSize")}: {config.paper_width_mm}mm</p>
      <p>{t("printer.copies")}: {config.copies}</p>
      <p>{testDate}</p>
    </article>
  </>;
}
