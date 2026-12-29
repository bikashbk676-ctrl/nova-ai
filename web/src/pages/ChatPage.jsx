import { useState } from 'react';
import { api, useData, useApp } from '../lib.js';
import Chat from '../components/Chat.jsx';
import { Card, Page } from '../components/ui.jsx';

export default function ChatPage() {
  const { toast, user } = useApp();
  const list = useData('/conversations');
  const [view, setView] = useState({ key: 0, id: null });
  const open = (id) => setView((v) => ({ key: v.key + 1, id }));
  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.title}"?`)) return;
    try {
      await api(`/conversations/${c.id}`, { method: 'DELETE' });
      if (view.id === c.id) open(null);
      list.reload();
    } catch (e) { toast(e.message); }
  };
  return (
    <Page title="AI Chat" subtitle={user.settings.saveHistory ? 'Your conversations are saved to your account.' : 'History saving is off. This chat disappears when you leave.'}>
      <div className="chat-layout">
        <Card title="History" action={<button className="btn" onClick={() => open(null)}>+ New</button>} className="history">
          {list.error && <p className="muted">{list.error}</p>}
          {!list.data?.length && !list.error && <p className="muted">No saved chats.</p>}
          <ul className="list">{list.data?.map((c) => (
            <li key={c.id} className={c.id === view.id ? 'active' : ''}>
              <button className="plain" onClick={() => open(c.id)}>{c.title}</button>
              <button className="plain muted" onClick={() => remove(c)} aria-label={`Delete ${c.title}`}>×</button>
            </li>
          ))}</ul>
        </Card>
        <Card className="chat-card">
          <Chat key={view.key} conversationId={view.id} onConversation={(id) => { setView((v) => ({ ...v, id })); list.reload(); }} />
        </Card>
      </div>
    </Page>
  );
}
