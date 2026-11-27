import { useEffect, useMemo } from 'react';
import flagsmith from '@flagsmith/flagsmith';
import { FlagsmithProvider } from '@flagsmith/flagsmith/react';
import { getVisitorId } from './lib/visitorId';
import { SupportPage } from './pages/SupportPage';

const FLAGSMITH_ENV_KEY = import.meta.env.VITE_FLAGSMITH_ENV_KEY?.trim() ?? '';

export function App() {
  const visitorId = useMemo(() => getVisitorId(), []);
  const hasEnvKey = Boolean(FLAGSMITH_ENV_KEY);

  useEffect(() => {
    if (!hasEnvKey) {
      console.error(
        '[HelpFirst] Missing VITE_FLAGSMITH_ENV_KEY environment variable. Falling back to form_first layout.',
      );
    }
  }, [hasEnvKey]);

  const options = useMemo(
    () => ({
      environmentID: FLAGSMITH_ENV_KEY,
      identity: visitorId,
      enableEvents: hasEnvKey,
      preventFetch: !hasEnvKey,
      ...(hasEnvKey
        ? {
            onError: (err: Error) => {
              console.warn(
                '[HelpFirst] Flagsmith failed to load flags, falling back to form_first:',
                err,
              );
            },
          }
        : {
            defaultFlags: {
              helpfirst_layout: {
                enabled: false,
                value: 'form_first',
              },
            },
          }),
    }),
    [visitorId, hasEnvKey],
  );

  return (
    <FlagsmithProvider flagsmith={flagsmith} options={options}>
      <SupportPage visitorId={visitorId} />
    </FlagsmithProvider>
  );
}

export default App;
