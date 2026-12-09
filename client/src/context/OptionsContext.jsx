import { createContext, useContext, useEffect, useState } from 'react';
import api from '../lib/api';

const OptionsContext = createContext(null);

/** Option lists (religions, education levels, ...) served by the API so client and server never drift. */
export function OptionsProvider({ children }) {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = (attempt = 0) =>
      api
        .get('/meta/options')
        .then((r) => alive && setOptions(r.data))
        .catch(() => {
          if (attempt < 3) setTimeout(() => load(attempt + 1), 1000 * (attempt + 1));
          else if (alive) setError(true);
        });
    load();
    return () => {
      alive = false;
    };
  }, []);

  return <OptionsContext.Provider value={{ options, error }}>{children}</OptionsContext.Provider>;
}

export const useOptions = () => useContext(OptionsContext);
