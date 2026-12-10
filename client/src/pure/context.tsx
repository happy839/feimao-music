import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { PureStage } from './PureStage';

const PureContext = createContext<(() => void) | null>(null);

export function useOpenPure(): () => void {
  const open = useContext(PureContext);
  if (!open) throw new Error('纯享尚未就绪');
  return open;
}

export function PureRoot({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <PureContext.Provider value={() => setOpen(true)}>
      {children}
      <PureStage open={open} onClose={close} />
    </PureContext.Provider>
  );
}
