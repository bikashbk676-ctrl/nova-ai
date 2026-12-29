import { useState } from 'react';
import { api } from '../lib.js';
import { ActionButton } from './ui.jsx';

/** The explicit "are you sure?" step for device actions. */
export default function CommandConfirm({ command, onDone }) {
  const [status, setStatus] = useState('');
  const decide = async (decision) => {
    await api(`/commands/${command.id}/${decision}`, { method: 'POST', body: {} });
    setStatus(decision === 'confirm' ? 'Approved and sent to the device.' : 'Cancelled.');
    onDone?.();
  };
  return (
    <div className="confirm" role="group" aria-label="Confirm device action">
      <strong>{command.label}: {command.args.app || command.args.url || command.args.name || command.args.message}</strong>
      {status ? <span>{status}</span> : (
        <div className="row">
          <ActionButton className="btn primary" run={() => decide('confirm')}>Confirm</ActionButton>
          <ActionButton run={() => decide('cancel')}>Cancel</ActionButton>
        </div>
      )}
    </div>
  );
}
