/**
 * Контракт взаимодействия между веб-страницами и Service Worker.
 *
 * Сообщения от страницы к SW (commands):
 *   { type: MSG.GET_CACHE }
 *     — запросить закешированный результат; если кеша нет — SW вычислит и разошлёт всем.
 *
 *   { type: MSG.RECALCULATE, params: { timeout: Number } }
 *     — принудительно пересчитать slowFunction с перезаписью кеша и разослать результат всем.
 *       params.timeout — время работы slowFunction в мс (по умолчанию DEFAULT_TIMEOUT).
 *
 * Сообщения от SW к страницам (events):
 *   { type: MSG.COMPUTING }
 *     — SW начал вычисление (кеша не было или запрошен пересчёт).
 *
 *   { type: MSG.RESULT, result: Number, timestamp: Number, fromCache: Boolean }
 *     — вычисление завершено; result — значение, timestamp — время завершения (мс),
 *       fromCache — true если взят из кеша без нового вычисления.
 *
 *   { type: MSG.UNREGISTER }
 *     — SW уведомляет все страницы об удалении регистрации (в ответ на команду MSG.UNREGISTER).
 *       Страница-инициатор после получения этого события вызывает registration.unregister().
 */

var MSG = Object.freeze({
  GET_CACHE:   'get_cache',
  RECALCULATE: 'recalculate',
  COMPUTING:   'computing',
  RESULT:      'result',
  UNREGISTER:  'unregister',
});

// Время «тяжёлого» вычисления по умолчанию (мс)
var DEFAULT_TIMEOUT = 3000;
