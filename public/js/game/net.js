/** Client WebSocket : connexion, reconnexion, répartition des messages. */
export function createNet(handlers) {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  let socket = null;
  let closed = false;
  let retry = 0;
  const queue = [];

  function connect() {
    socket = new WebSocket(url);
    socket.addEventListener('open', () => {
      retry = 0;
      while (queue.length) socket.send(queue.shift());
      handlers.onStatus?.('online');
    });
    socket.addEventListener('message', (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      handlers[msg.t]?.(msg);
      handlers.onAny?.(msg);
    });
    socket.addEventListener('close', () => {
      handlers.onStatus?.('offline');
      if (closed) return;
      retry = Math.min(retry + 1, 6);
      setTimeout(connect, 400 * retry);
    });
    socket.addEventListener('error', () => socket.close());
  }

  function send(msg) {
    const raw = JSON.stringify(msg);
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(raw);
    else if (queue.length < 20) queue.push(raw);
  }

  connect();
  return { send, close() { closed = true; socket?.close(); }, get ready() { return socket?.readyState === WebSocket.OPEN; } };
}
