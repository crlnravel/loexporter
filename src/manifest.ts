const manifest = {
  manifest_version: 3,
  name: "Lo Exporter",
  version: "0.1.0",
  description: "A Manifest V3 Chrome extension starter.",
  action: {
    default_popup: "src/popup/index.html",
    default_title: "Lo Exporter",
  },
  background: {
    service_worker: "src/background.ts",
    type: "module",
  },
  options_page: "src/options/index.html",
  permissions: ["storage"],
};

export default manifest;
