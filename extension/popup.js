const enabled = document.getElementById("enabled");
const hidden = document.getElementById("hidden");

function render(settings) {
  enabled.checked = settings.enabled;
  const sites = settings.hiddenSites || [];
  hidden.textContent = "";
  if (sites.length === 0) return;
  hidden.append(`Hidden on ${sites.join(", ")}. `);
  const reset = document.createElement("button");
  reset.textContent = "Show everywhere";
  reset.addEventListener("click", () => chrome.storage.local.set({ hiddenSites: [] }, load));
  hidden.append(reset);
}
function load() { chrome.storage.local.get({ enabled: true, hiddenSites: [] }, render); }

enabled.addEventListener("change", () => chrome.storage.local.set({ enabled: enabled.checked }));
load();
