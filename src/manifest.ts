const manifest = {
  manifest_version: 3,
  name: "LoExporter",
  version: "0.1.0",
  description: "Export Base44 and web projects into clean, portable ZIP archives.",
  action: {
    default_popup: "src/popup/index.html",
    default_title: "LoExporter",
  },
  background: {
    service_worker: "src/background.ts",
    type: "module",
  },
  permissions: ["activeTab", "scripting", "downloads"],
};

export default manifest;
