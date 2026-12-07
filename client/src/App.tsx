import { PlayerProvider } from './player';
import { useAppLayout } from './platform';
import { DesktopShell } from './shell/DesktopShell';
import { LibraryProvider } from './shell/library';
import { MobileShell } from './shell/MobileShell';

function ShellSwitch() {
  const layout = useAppLayout();
  return layout === 'mobile' ? <MobileShell /> : <DesktopShell />;
}

export function App() {
  return (
    <PlayerProvider>
      <LibraryProvider>
        <ShellSwitch />
      </LibraryProvider>
    </PlayerProvider>
  );
}
