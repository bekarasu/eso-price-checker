import { DependencyList, useEffect, useState } from 'react';

/**
 * Loads a value, and loads it again when `deps` change. Answers that arrive
 * after a newer request was made are dropped. Undefined until the first answer.
 */
export default function useLoaded<T>(
  load: () => Promise<T>,
  deps: DependencyList,
): T | undefined {
  const [value, setValue] = useState<T>();

  useEffect(() => {
    let isCurrent = true;
    const run = async () => {
      const loaded = await load();
      if (isCurrent) setValue(loaded);
    };
    run();
    return () => {
      isCurrent = false;
    };
    // The caller lists what `load` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
