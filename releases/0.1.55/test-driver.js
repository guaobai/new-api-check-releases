(() => {
  const EXTENSION_SOURCE = 'new-api-channel-checkin-extension';
  const CHANNEL_PAGE_SOURCE = 'new-api-channel-page-bridge';
  const logNode = document.getElementById('log');

  const appendLog = (entry) => {
    logNode.textContent += `${JSON.stringify(entry, null, 2)}\n`;
  };

  window.__events = [];
  window.__TEST_DRIVER_READY__ = true;
  window.clearEvents = () => {
    window.__events = [];
    logNode.textContent = '';
  };

  const pushEvent = (entry) => {
    window.__events.push(entry);
    appendLog(entry);
  };

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.source !== EXTENSION_SOURCE) {
      return;
    }
    pushEvent(message);
  });

  window.startTask = async (baseUrl, tag) => {
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const response = await chrome.runtime.sendMessage({
      type: 'START_CHECKIN_TASK',
      source: CHANNEL_PAGE_SOURCE,
      requestId,
      payload: {
        tag,
        channels: [
          {
            id: tag,
            name: tag,
            baseUrl,
          },
        ],
      },
    });
    if (response && response.success === false) {
      pushEvent({
        source: EXTENSION_SOURCE,
        type: 'CHECKIN_TASK_ERROR',
        requestId,
        error: response.message || '启动任务失败',
        payload: {
          tag,
          message: response.message || '启动任务失败',
        },
      });
    }
    return requestId;
  };

  window.stopTask = async (jobId = '') => {
    const requestId = `stop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = jobId ? { jobId } : {};
    const response = await chrome.runtime.sendMessage({
      type: 'STOP_CHECKIN_TASK',
      source: CHANNEL_PAGE_SOURCE,
      requestId,
      payload,
    });
    if (response && response.success === false) {
      pushEvent({
        source: EXTENSION_SOURCE,
        type: 'CHECKIN_TASK_ERROR',
        requestId,
        error: response.message || '停止任务失败',
        payload: {
          message: response.message || '停止任务失败',
        },
      });
    }
    return requestId;
  };

  window.getAssistantState = async () => {
    return chrome.runtime.sendMessage({
      type: 'GET_ASSISTANT_STATE',
      source: 'test-driver',
    });
  };

  document.getElementById('btn-stop').addEventListener('click', async () => {
    const lastJobEvent = window.__events
      .slice()
      .reverse()
      .find((item) => item && item.payload && item.payload.job && item.payload.job.id);
    await window.stopTask(lastJobEvent ? lastJobEvent.payload.job.id : '');
  });
})();
