const channel = new BroadcastChannel('computation_channel');
// console.log('[' + new Date().toLocaleTimeString() + '] Воркер инициализирован и подключён к каналу');
channel.onmessage = (event) => {
  // console.log('[' + new Date().toLocaleTimeString() + '] Воркер получил команду:', event.data);
  if (event.data.cmd === 'start') {
    // console.log('[' + new Date().toLocaleTimeString() + '] Начинаем вычисления...');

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

    const result = slowFunction(3000);
    // console.log('[' + new Date().toLocaleTimeString() + '] Вычисления завершены, отправляем результат:', result);

    channel.postMessage({
      type: 'computation_result',
      data: result
    });
  }
};
