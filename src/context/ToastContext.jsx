import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext();

// Returns showToast(message, type) — type 'error' for failures.
// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const showToast = useCallback((msg, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ msg, type });
    // Errors carry instructions, so they stay longer.
    timer.current = setTimeout(() => setToast(null), type === 'error' ? 8000 : 4000);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] px-4 py-3 rounded-lg border bg-surface text-[15px] shadow-[0_8px_24px_rgb(0_0_0/0.12)] ${toast.type === 'error' ? 'border-danger text-danger' : 'border-line-strong text-ink'}`}
        >
          {toast.msg}
        </div>
      )}
    </ToastContext.Provider>
  );
}
