// Pengganti alert/confirm bawaan browser. Ditampilkan oleh components/UiHost.js
let dialog = null, toasts = [], nextId = 1;
const listeners = new Set();
const emit = () => listeners.forEach(fn => fn({ dialog, toasts }));
export function subscribeUi(fn) { listeners.add(fn); fn({ dialog, toasts }); return () => listeners.delete(fn); }

export function confirmUI(options) {
  dialog?.resolve(false);
  return new Promise(resolve => { dialog = { ...options, id: nextId++, resolve }; emit(); });
}
export function answer(value) {
  const open = dialog;
  if (!open) return;
  dialog = null; emit(); open.resolve(value);
}
export function dismissToast(id) { toasts = toasts.filter(t => t.id !== id); emit(); }
export function toast(text, kind = 'info') {
  const id = nextId++;
  toasts = [...toasts.filter(t => t.text !== text), { id, text, kind }].slice(-2); emit();
  setTimeout(() => dismissToast(id), kind === 'bad' ? 5000 : 3200);
}
