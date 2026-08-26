import "../shared/styles.css";
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  type ExportFormat,
} from "../shared/settings";

const form = document.querySelector<HTMLFormElement>("#settings-form");
const enabledInput = document.querySelector<HTMLInputElement>("#enabled");
const formatInput = document.querySelector<HTMLSelectElement>("#export-format");
const resetButton = document.querySelector<HTMLButtonElement>("#reset");
const notice = document.querySelector<HTMLParagraphElement>("#notice");

if (!form || !enabledInput || !formatInput || !resetButton || !notice) {
  throw new Error("Settings controls were not found.");
}

const settingsForm = form;
const toggle = enabledInput;
const exportFormatInput = formatInput;
const resetSettingsButton = resetButton;
const statusNotice = notice;

function showNotice(message: string): void {
  statusNotice.textContent = message;
}

function render(settings: typeof DEFAULT_SETTINGS): void {
  toggle.checked = settings.enabled;
  exportFormatInput.value = settings.exportFormat;
}

async function loadSettings(): Promise<void> {
  render(await getSettings());
}

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const exportFormat = exportFormatInput.value as ExportFormat;
  await saveSettings({
    enabled: toggle.checked,
    exportFormat,
  });
  showNotice("Settings saved.");
});

resetSettingsButton.addEventListener("click", async () => {
  await saveSettings(DEFAULT_SETTINGS);
  render(DEFAULT_SETTINGS);
  showNotice("Settings reset.");
});

void loadSettings();
