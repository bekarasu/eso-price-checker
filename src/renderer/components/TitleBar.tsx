import { Server } from '../../shared/types';
import { SERVER_LABELS } from '../labels';

interface Props {
  server: Server;
  onServerChange: (server: Server) => void;
  onHome: () => void;
}

export default function TitleBar({ server, onServerChange, onHome }: Props) {
  return (
    <header className="title-bar">
      <button type="button" className="title-bar-name" onClick={onHome}>
        ESO Price Checker
      </button>
      <div className="server-switch" role="group" aria-label="Server">
        {(Object.keys(SERVER_LABELS) as Server[]).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === server}
            onClick={() => onServerChange(option)}
          >
            {SERVER_LABELS[option]}
          </button>
        ))}
      </div>
    </header>
  );
}
