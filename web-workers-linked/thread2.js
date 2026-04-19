self.addEventListener('message', (evt) => {
  // console.log('[' + new Date().toLocaleTimeString() + '] thread2.js получил команду:', evt.data);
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

  const result = slowFunction(evt.data.timeout || 3000);
  // console.log('[' + new Date().toLocaleTimeString() + '] thread2.js: вычисления завершены, отправляем результат:', result);

  self.postMessage(result);
});
