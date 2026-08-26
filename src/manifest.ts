const manifest = {
  manifest_version: 3,
  name: "ProjectPort",
  version: "0.1.0",
  description: "Export Base44 and web projects into clean, portable ZIP archives.",
  action: {
    default_popup: "src/popup/index.html",
    default_title: "ProjectPort",
  },
  background: {
    service_worker: "src/background.ts",
    type: "module",
  },
  options_page: "src/options/index.html",
  permissions: ["activeTab", "scripting", "downloads"],
  content_scripts: [
    {
      matches: ["*://app.base44.com/*"],
      js: ["src/content/index.ts"],
    },
  ],
};

export default manifest;
