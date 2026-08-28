const manifest = {
  manifest_version: 3,
  name: "LoExporter",
  version: "0.1.0",
  description: "Export the accessible source of the active Base44 project into a local ZIP archive.",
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
