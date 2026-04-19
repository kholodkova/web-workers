const slowFunction = (timeout = 3000) => {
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

const recalculate = (timeout) => {
  cache.result = slowFunction(timeout);
  cache.timestamp = Date.now();
  return {
    result: cache.result,
    timestamp: cache.timestamp
  };
};

const getCachedResult = () => {
  if (cache.result !== null) {
    return {
      hasCache: true,
      result: cache.result,
      timestamp: cache.timestamp,
      type: 'cache_status'
    };
  } else {
    const result = recalculate(3000);
    return {
      hasCache: false,
      ...result,
      type: 'cache_status'
    };
  }
};

const broadcast = async (msg) => {
  const clients = await self.clients.matchAll();
  for (const client of clients) {
    client.postMessage(msg);
  }
};

self.addEventListener('activate', async (evt) => {
  // console.log('Service Worker активирован');
  evt.waitUntil(self.clients.claim());
});

// Обработка входящих сообщений
self.addEventListener('message', async (evt) => {
  // console.log('Service Worker получил сообщение:', evt.data);

  switch (evt.data.type) {
    case 'recalculate':
      const recalcResult = recalculate(evt.data.timeout || 3000);
      await broadcast({
        type: 'computation_result',
        result: recalcResult.result,
        timestamp: recalcResult.timestamp
      });
      break;

    case 'get_cache':
      const cacheStatus = getCachedResult();
      await broadcast(cacheStatus);
      break;

    case 'unregister':
      // Уведомляем все вкладки о предстоящем удалении
      await broadcast({ type: 'sw_unregistered' });
      break;

    default:
      console.warn('Неизвестный тип сообщения:', evt.data.type);
  }
});
