/**
 * Тест-кейсы для логики thread.js (SW).
 * Запуск: node thread.test.js
 *
 * Мокируем окружение сервис-воркера (self, importScripts, performance),
 * затем загружаем contract.js и переиспользуем логику thread.js
 * через отдельную функцию-фабрику, вынесенную из thread.js для тестируемости.
 */

// ─── Mock SW environment ──────────────────────────────────────────────────────

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const contractAbsPath = path.join(__dirname, 'contract.js');
const threadAbsPath   = path.join(__dirname, 'thread.js');

let _messageHandler  = null;
let _activateHandler = null;
const _clients = [];

/** Создаёт чистый sandbox с замоканным окружением SW и загружает оба файла. */
function makeSandbox() {
  const sbx = vm.createContext({
    console,
    Date,
    Math,
    Promise,
    performance: { now: () => Date.now() },
    self: {
      addEventListener(event, handler) {
        if (event === 'message')  _messageHandler  = handler;
        if (event === 'activate') _activateHandler = handler;
      },
      clients: {
        async matchAll() { return [..._clients]; }
      }
    },
  });

  sbx.importScripts = (...scripts) => {
    for (const script of scripts) {
      const abs = path.join(__dirname, script.replace('./', ''));
      vm.runInContext(fs.readFileSync(abs, 'utf8'), sbx);
    }
  };

  return sbx;
}

// Загружаем contract один раз чтобы получить MSG и DEFAULT_TIMEOUT
const _initSbx = makeSandbox();
vm.runInContext(fs.readFileSync(contractAbsPath, 'utf8'), _initSbx);
let MSG = _initSbx.MSG;
let DEFAULT_TIMEOUT = _initSbx.DEFAULT_TIMEOUT;

// ─── Helpers ──────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✓ ${description}`);
    passed++;
  } else {
    console.error(`  ✗ ${description}`);
    failed++;
  }
}

function makeClient(id) {
  const received = [];
  return {
    id,
    received,
    postMessage(msg) { received.push(msg); }
  };
}

/** Создаёт чистый SW: новый sandbox + свежие cache и computing.
 *  thread.js сам вызовет importScripts('./contract.js') — он загрузится первым. */
function loadFreshSW() {
  _clients.length = 0;
  _messageHandler  = null;
  _activateHandler = null;
  const sbx = makeSandbox();
  // Запускаем только thread.js — он через importScripts подтянет contract.js
  vm.runInContext(fs.readFileSync(threadAbsPath, 'utf8'), sbx);
}

async function sendMessage(data, sourceClient) {
  const evt = {
    data,
    source: sourceClient ?? makeClient('anon')
  };
  await _messageHandler(evt);
}

// ─── Test suites ──────────────────────────────────────────────────────────────

async function testGetCacheEmpty() {
  console.log('\n[TC-1] GET_CACHE — кеш пуст: SW вычисляет и рассылает всем');
  loadFreshSW();

  const clientA = makeClient('A');
  const clientB = makeClient('B');
  _clients.push(clientA, clientB);

  await sendMessage({ type: MSG.GET_CACHE });

  assert(clientA.received.some(m => m.type === MSG.COMPUTING), 'клиент A получил COMPUTING');
  assert(clientB.received.some(m => m.type === MSG.COMPUTING), 'клиент B получил COMPUTING');

  const resultA = clientA.received.find(m => m.type === MSG.RESULT);
  const resultB = clientB.received.find(m => m.type === MSG.RESULT);
  assert(!!resultA, 'клиент A получил RESULT');
  assert(!!resultB, 'клиент B получил RESULT');
  assert(resultA && resultB && resultA.result === resultB.result, 'результат одинаков у обоих клиентов');
  assert(resultA && resultA.fromCache === false, 'fromCache === false (свежее вычисление)');
  assert(resultA && typeof resultA.timestamp === 'number', 'timestamp — число');
}

async function testGetCacheHit() {
  console.log('\n[TC-2] GET_CACHE — кеш есть: только запросившая вкладка получает RESULT');
  loadFreshSW();

  const clientA = makeClient('A');
  const clientB = makeClient('B');
  _clients.push(clientA, clientB);

  // Сначала наполняем кеш
  await sendMessage({ type: MSG.GET_CACHE }, clientA);
  clientA.received.length = 0;
  clientB.received.length = 0;

  // Теперь запрашиваем кеш от B
  await sendMessage({ type: MSG.GET_CACHE }, clientB);

  const resultB = clientB.received.find(m => m.type === MSG.RESULT);
  assert(!!resultB, 'клиент B получил RESULT');
  assert(resultB && resultB.fromCache === true, 'fromCache === true (из кеша)');
  assert(
    !clientA.received.some(m => m.type === MSG.RESULT),
    'клиент A НЕ получил RESULT (только запросившая вкладка)'
  );
  assert(
    !clientB.received.some(m => m.type === MSG.COMPUTING),
    'COMPUTING не отправлялся (кеш есть)'
  );
}

async function testRecalculateBroadcastsAll() {
  console.log('\n[TC-3] RECALCULATE: все вкладки получают COMPUTING и новый RESULT');
  loadFreshSW();

  const clientA = makeClient('A');
  const clientB = makeClient('B');
  const clientC = makeClient('C');
  _clients.push(clientA, clientB, clientC);

  // Наполним кеш
  await sendMessage({ type: MSG.GET_CACHE }, clientA);
  const firstResult = clientA.received.find(m => m.type === MSG.RESULT);
  clientA.received.length = 0;
  clientB.received.length = 0;
  clientC.received.length = 0;

  await sendMessage({ type: MSG.RECALCULATE, params: { timeout: 50 } }, clientA);

  assert(clientA.received.some(m => m.type === MSG.COMPUTING), 'A получил COMPUTING');
  assert(clientB.received.some(m => m.type === MSG.COMPUTING), 'B получил COMPUTING');
  assert(clientC.received.some(m => m.type === MSG.COMPUTING), 'C получил COMPUTING');

  const newResultA = clientA.received.find(m => m.type === MSG.RESULT);
  const newResultB = clientB.received.find(m => m.type === MSG.RESULT);
  const newResultC = clientC.received.find(m => m.type === MSG.RESULT);
  assert(!!newResultA && !!newResultB && !!newResultC, 'все три клиента получили RESULT');
  assert(
    newResultA && newResultB && newResultA.result === newResultB.result && newResultB.result === newResultC.result,
    'результат одинаков во всех вкладках'
  );
  assert(newResultA && newResultA.fromCache === false, 'fromCache === false (пересчёт)');
  assert(
    firstResult && newResultA && newResultA.timestamp >= firstResult.timestamp,
    'новый timestamp >= предыдущего'
  );
}

async function testComputingFlagPreventsDoubleRun() {
  console.log('\n[TC-4] Двойной GET_CACHE без кеша: второй вызов игнорируется (флаг computing)');
  loadFreshSW();

  const clientA = makeClient('A');
  _clients.push(clientA);

  // Имитируем одновременные вызовы (оба до завершения первого)
  // Поскольку slowFunction синхронная — второй вызов придёт уже после первого,
  // но computing флаг снимается ТОЛЬКО после вычисления.
  // Запускаем второй не дожидаясь первого:
  const p1 = sendMessage({ type: MSG.GET_CACHE }, clientA);
  const p2 = sendMessage({ type: MSG.GET_CACHE }, clientA);
  await Promise.all([p1, p2]);

  const computingEvents = clientA.received.filter(m => m.type === MSG.COMPUTING);
  assert(computingEvents.length === 1, 'COMPUTING отправлен ровно 1 раз (не дважды)');

  const resultEvents = clientA.received.filter(m => m.type === MSG.RESULT);
  assert(resultEvents.length === 1, 'RESULT отправлен ровно 1 раз');
}

async function testRecalculateOverridesComputing() {
  console.log('\n[TC-5] RECALCULATE сбрасывает флаг computing и перезапускает вычисление');
  loadFreshSW();

  const clientA = makeClient('A');
  _clients.push(clientA);

  // Запускаем RECALCULATE дважды подряд
  const p1 = sendMessage({ type: MSG.RECALCULATE, params: { timeout: 50 } }, clientA);
  const p2 = sendMessage({ type: MSG.RECALCULATE, params: { timeout: 50 } }, clientA);
  await Promise.all([p1, p2]);

  const resultEvents = clientA.received.filter(m => m.type === MSG.RESULT);
  assert(resultEvents.length >= 1, 'хотя бы один RESULT получен');
  // Второй RECALCULATE сбрасывает флаг → должен выполниться
  assert(resultEvents.length === 2, 'оба RECALCULATE выполнились (флаг сбрасывается)');
}

async function testUnregisterBroadcastsAll() {
  console.log('\n[TC-6] UNREGISTER: все вкладки получают MSG.UNREGISTER');
  loadFreshSW();

  const clientA = makeClient('A');
  const clientB = makeClient('B');
  _clients.push(clientA, clientB);

  await sendMessage({ type: MSG.UNREGISTER }, clientA);

  assert(clientA.received.some(m => m.type === MSG.UNREGISTER), 'A получил UNREGISTER');
  assert(clientB.received.some(m => m.type === MSG.UNREGISTER), 'B получил UNREGISTER');
}

async function testUnknownMessageWarns() {
  console.log('\n[TC-7] Неизвестный тип сообщения: console.warn вызывается, краш не происходит');
  loadFreshSW();

  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  try {
    await sendMessage({ type: 'unknown_command' }, makeClient('A'));
    assert(warnings.some(w => w.includes('unknown_command')), 'console.warn содержит тип сообщения');
    assert(true, 'краш не произошёл');
  } finally {
    console.warn = origWarn;
  }
}

async function testCacheResultPersistsAfterGetCache() {
  console.log('\n[TC-8] После GET_CACHE (кеш пуст) кеш заполняется и повторный запрос отдаёт fromCache=true');
  loadFreshSW();

  const clientA = makeClient('A');
  const clientB = makeClient('B');
  _clients.push(clientA, clientB);

  await sendMessage({ type: MSG.GET_CACHE }, clientA);
  const first = clientA.received.find(m => m.type === MSG.RESULT);

  clientA.received.length = 0;
  clientB.received.length = 0;

  await sendMessage({ type: MSG.GET_CACHE }, clientA);
  const second = clientA.received.find(m => m.type === MSG.RESULT);

  assert(!!second, 'второй запрос вернул RESULT');
  assert(second && second.fromCache === true, 'второй запрос — из кеша');
  assert(first && second && first.result === second.result, 'значение кеша не изменилось');
}

// ─── Run all ──────────────────────────────────────────────────────────────────

(async () => {
  console.log('=== Service Worker Logic Tests ===');
  await testGetCacheEmpty();
  await testGetCacheHit();
  await testRecalculateBroadcastsAll();
  await testComputingFlagPreventsDoubleRun();
  await testRecalculateOverridesComputing();
  await testUnregisterBroadcastsAll();
  await testUnknownMessageWarns();
  await testCacheResultPersistsAfterGetCache();

  console.log(`\n${'─'.repeat(40)}`);
  console.log(`Пройдено: ${passed}  Упало: ${failed}`);
  if (failed > 0) process.exit(1);
})();
