// The one way to save a file (public/engine/save-file.js), for the React apps of the office: the website admin, quotes and budget.
// They call this once, and every link with "download" then works on a phone too. A function and not a side effect of the import:
// this file lands in a chunk that the public pages also load, and visitors must not get the script.
export function loadSaveFile() {
  if (window.kcSave || document.querySelector('script[src="/engine/save-file.js"]')) return
  const s = document.createElement('script'); s.src = '/engine/save-file.js'; document.head.append(s)
}
