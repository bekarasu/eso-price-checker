import { useEffect, useState } from 'react';
import { CheckStatus } from '../../shared/types';
import { RefreshIcon } from './icons';

interface Props {
  status: CheckStatus;
  hasItems: boolean;
}

const formatCountdown = (ms: number): string => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const useNow = (isTicking: boolean): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!isTicking) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isTicking]);
  return now;
};

const PROBLEMS = {
  captcha:
    'TTC wants to know that you are human. Confirm it on their site, then start the check again.',
  failed: 'TTC could not be read.',
  browser: 'The browser that reads TTC did not start.',
} as const;

export default function CheckLine({ status, hasItems }: Props) {
  const { isRunning, checking, nextCheckAt, problem } = status;
  const now = useNow(nextCheckAt !== null);

  let text = 'Price check is stopped';
  if (isRunning && !hasItems) text = 'Nothing to check yet';
  else if (checking !== null) text = `Checking ${checking}`;
  else if (nextCheckAt !== null) {
    text = `Next check in ${formatCountdown(nextCheckAt - now)}`;
  } else if (isRunning) text = 'Starting the price check';

  return (
    <footer className="check-line">
      {problem && <p className="check-problem">{PROBLEMS[problem]}</p>}
      <div className="check-controls">
        <p>{text}</p>
        {isRunning && hasItems && (
          <button
            type="button"
            className={
              checking === null ? 'icon-button' : 'icon-button spinning'
            }
            aria-label="Check now"
            title="Check now"
            disabled={checking !== null}
            onClick={() => window.prices.checkNow()}
          >
            <RefreshIcon />
          </button>
        )}
        {problem === 'captcha' && (
          <button
            type="button"
            className="button button-small"
            onClick={() => window.prices.openBlockedSearch()}
          >
            Open TTC
          </button>
        )}
        <button
          type="button"
          className={
            isRunning
              ? 'button button-small'
              : 'button button-small button-primary'
          }
          onClick={() =>
            isRunning
              ? window.prices.stopChecking()
              : window.prices.startChecking()
          }
        >
          {isRunning ? 'Stop' : 'Start'}
        </button>
      </div>
    </footer>
  );
}
