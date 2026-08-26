export type ExportFormat = "json" | "csv";

export interface ExtensionSettings {
  enabled: boolean;
  exportFormat: ExportFormat;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  exportFormat: "json",
};

export async function getSettings(): Promise<ExtensionSettings> {
  const stored = await chrome.storage.sync.get(["enabled", "exportFormat"]);

  return {
    enabled:
      typeof stored.enabled === "boolean"
        ? stored.enabled
        : DEFAULT_SETTINGS.enabled,
    exportFormat:
      stored.exportFormat === "csv" ? "csv" : DEFAULT_SETTINGS.exportFormat,
  };
}

export async function saveSettings(
  updates: Partial<ExtensionSettings>,
): Promise<void> {
  await chrome.storage.sync.set(updates);
}
