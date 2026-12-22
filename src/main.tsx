import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import WidgetApp from "./components/WidgetApp";
import CountdownWidgetApp from "./components/CountdownWidgetApp";
import { initStore, startEngine, useAppStore } from "./store/useAppStore";
import { widgetScale } from "./store/defaults";
import { ensureNotificationPermission } from "./lib/notify";
import { watchSystemTheme } from "./lib/theme";
import { applyWidgetWindowSettings, registerCloseBehaviour, setAutoLaunch, setGlobalShortcut } from "./lib/widget";
import { startTraySync } from "./lib/trayTooltip";
import { disposeNoise, syncNoise } from "./lib/noise";
import { countdownWidgetId, isDesktopRuntime, isWidgetWindow } from "./lib/env";
import "@fontsource-variable/dm-sans";
import "./index.css";

const widget = isWidgetWindow();
const countdownId = countdownWidgetId();
const desktop = isDesktopRuntime();

async function bootstrap(): Promise<void> {
  // Quitting the app cancels the timer; hiding to the tray does not. Only the
  // main window resets it, so opening a widget mid-session stays in sync.
  await initStore({ resetTimer: !widget && !countdownId });

  watchSystemTheme(() => useAppStore.getState().settings.theme);

  if (!widget && !countdownId) {
    // Only the main window owns session completion (counters, notifications).
    startEngine();
    void ensureNotificationPermission();

    if (desktop) {
      // Push the persisted window / system preferences down to the OS. Phones
      // and tablets have no tray, autostart or extra windows.
      const { settings } = useAppStore.getState();
      void applyWidgetWindowSettings({
        alwaysOnTop: settings.widgetAlwaysOnTop,
        scale: widgetScale[settings.widgetSize],
      });
      void setAutoLaunch(settings.autoLaunch);
      void registerCloseBehaviour(() => useAppStore.getState().settings.closeToTray);
      void setGlobalShortcut(settings.hotkey);
      startTraySync();
    }

    // Ambient noise follows the timer. Driving it from a store subscription
    // means a start triggered in the widget window also starts the audio here.
    const syncFromStore = () => {
      const { timer: t, settings: s } = useAppStore.getState();
      syncNoise(t.running, s.noise, s.noiseVolume, s.noiseTone, s.noiseBass, s.customNoise);
    };
    syncFromStore();
    useAppStore.subscribe(syncFromStore);

    // Dispose the audio graph cleanly when the window is torn down so the
    // AudioContext (and its underlying hardware) is not leaked.
    const disposeOnUnload = () => {
      void disposeNoise();
    };
    window.addEventListener("beforeunload", disposeOnUnload);
    window.addEventListener("pagehide", disposeOnUnload);
  }

  const container = document.getElementById("root");
  if (!container) return;
  createRoot(container).render(
    <StrictMode>
      {countdownId ? (
        <CountdownWidgetApp id={countdownId} />
      ) : widget ? (
        <WidgetApp />
      ) : (
        <App />
      )}
    </StrictMode>,
  );
}

void bootstrap();

