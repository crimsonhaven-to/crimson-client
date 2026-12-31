const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 5199}`;

export async function resetStub() {
  await fetch(`${STUB}/__stub/reset`, { method: 'POST' });
}

export async function delayStub(delays) {
  await fetch(`${STUB}/__stub/delay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ delays }),
  });
}

export async function setContinueWatching(items, token) {
  await fetch(`${STUB}/__stub/continue-watching`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(token ? { items, token } : { items }),
  });
}

export async function setChat(token, { available = true, greetings = [] } = {}) {
  await fetch(`${STUB}/__stub/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, available, greetings }),
  });
}

export async function setE2ee(token, enabled = true) {
  await fetch(`${STUB}/__stub/e2ee`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, enabled }),
  });
}

