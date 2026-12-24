// The one way to save a file (public/engine/save-file.js), for the React apps of the office: the website admin, quotes and budget.
// Importing this file is enough: every link with "download" then works on a phone too.
if (typeof document !== 'undefined' && !window.kcSave && !document.querySelector('script[src="/engine/save-file.js"]')) {
  const s = document.createElement('script'); s.src = '/engine/save-file.js'; document.head.append(s)
}
