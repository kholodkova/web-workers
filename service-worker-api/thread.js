importScripts('./contract.js');

const slowFunction = (timeout = DEFAULT_TIMEOUT) => {
  let start = performance.now();
  let x = 0;
  let i = 0;

  do {
    i += 1;
    x += (Math.random() - 0.5) * i;
  } while (performance.now() - start < timeout);

  return x;
};

const cache = {
  result: null,
  timestamp: null
};

let computing = false;

const broadcast = async (msg) => {
  const clients = await self.clients.matchAll();
  for (const client of clients) {
    client.postMessage(msg);
  }
};

const runAndBroadcast = async (timeout = DEFAULT_TIMEOUT) => {
  if (computing) return;
  computing = true;
  await broadcast({ type: MSG.COMPUTING });

  cache.result = slowFunction(timeout);
  cache.timestamp = Date.now();

  computing = false;
  await broadcast({
    type: MSG.RESULT,
    result: cache.result,
    timestamp: cache.timestamp,
    fromCache: false
  });
};

self.addEventListener('activate', (evt) => {
  evt.waitUntil(self.clients.claim());
});

self.addEventListener('message', async (evt) => {
  const { type, params = {} } = evt.data;

  switch (type) {
    case MSG.GET_CACHE:
      if (cache.result !== null) {
        evt.source.postMessage({
          type: MSG.RESULT,
          result: cache.result,
          timestamp: cache.timestamp,
          fromCache: true
        });
      } else {
        await runAndBroadcast(params.timeout ?? DEFAULT_TIMEOUT);
      }
      break;

    case MSG.RECALCULATE:
      computing = false;
      await runAndBroadcast(params.timeout ?? DEFAULT_TIMEOUT);
      break;

    case MSG.UNREGISTER:
      await broadcast({ type: MSG.UNREGISTER });
      break;

    default:
      console.warn('Неизвестный тип сообщения:', type);
  }
});
