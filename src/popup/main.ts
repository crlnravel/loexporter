import "../shared/styles.css";
import { getSettings, saveSettings, type ExtensionSettings } from "../shared/settings";

interface SettingsResponse {
  settings: ExtensionSettings;
}

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Popup root element was not found.");
}

app.innerHTML = `
  <main class="popup-shell shell">
    <header class="brand-row">
      <div class="brand"><span class="brand-mark">LO</span><span>Lo Exporter</span></div>
      <div class="status-line"><span class="status-dot"></span><span>Local</span></div>
    </header>
    <section class="hero">
      <p class="eyebrow">Manifest V3 starter</p>
      <h1>Build from here.</h1>
      <p class="hero-copy">A small, typed foundation for turning browser context into useful exported data.</p>
    </section>
    <section class="card">
      <div class="setting-row">
        <div>
          <h2>Extension enabled</h2>
          <p class="setting-copy" id="enabled-copy">Ready to use.</p>
        </div>
        <label class="switch" aria-label="Extension enabled">
          <input id="enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
      </div>
    </section>
    <footer class="footer">
      <p class="footer-copy">Settings sync with your Chrome profile.</p>
      <button class="text-button" id="open-options" type="button">Open settings</button>
    </footer>
  </main>
`;

const enabledInput = document.querySelector<HTMLInputElement>("#enabled");
const enabledCopy = document.querySelector<HTMLParagraphElement>("#enabled-copy");
const optionsButton = document.querySelector<HTMLButtonElement>("#open-options");

if (!enabledInput || !enabledCopy || !optionsButton) {
  throw new Error("Popup controls were not found.");
}

const toggle = enabledInput;
const statusCopy = enabledCopy;
const openOptionsButton = optionsButton;

function render(settings: ExtensionSettings): void {
  toggle.checked = settings.enabled;
  statusCopy.textContent = settings.enabled
    ? "Ready to use."
    : "Paused until you turn it back on.";
}

toggle.addEventListener("change", async () => {
  toggle.disabled = true;

  try {
    await saveSettings({ enabled: toggle.checked });
    render(await getSettings());
  } finally {
    toggle.disabled = false;
  }
});

openOptionsButton.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
});

async function loadSettings(): Promise<void> {
  try {
    const response = (await chrome.runtime.sendMessage({
      type: "get-settings",
    })) as SettingsResponse;

    render(response.settings);
  } catch {
    render(await getSettings());
  }
}

void loadSettings();
