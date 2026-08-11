self.addEventListener('message', (evt) => {
  // console.log('[' + new Date().toLocaleTimeString() + '] thread.js получил команду от основного потока:', evt.data);
  const worker2 = new Worker('./thread2.js');

  worker2.addEventListener('message', (worker2Result) => {
    // console.log('[' + new Date().toLocaleTimeString() + '] thread.js получил результат от thread2.js:', worker2Result.data);
    self.postMessage(worker2Result.data);
    worker2.terminate();
  });

  worker2.addEventListener('error', (error) => {
    console.error('[' + new Date().toLocaleTimeString() + '] Ошибка в thread2.js:', error);
    self.postMessage('Ошибка вычислений в thread2.js');
  });

  worker2.postMessage({ timeout: evt.data.timeout || 3000 });
});
