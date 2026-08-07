(() => {
  const PAGE_SOURCE = "new-api-channel-checkin-page";
  const EXTENSION_SOURCE = "new-api-channel-checkin-extension";
  const MANUAL_NETWORK_PAGE_SOURCE = "new-api-checkin-manual-network-hook";
  const MANUAL_NETWORK_BRIDGE_SOURCE = "new-api-checkin-manual-network-bridge";

  const isSupportedNewApiPage = () => {
    return /\/console\/(?:channel|checkin)(?:[/?#]|$)/.test(
      window.location.href,
    );
  };

  if (isSupportedNewApiPage()) {
    window.__NEW_API_CHANNEL_CHECKIN_BRIDGE_READY__ = true;
    window.postMessage(
      {
        source: EXTENSION_SOURCE,
        type: "BRIDGE_READY",
      },
      window.location.origin,
    );
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) {
      return;
    }
    const data = event.data;
    if (!data || data.source !== PAGE_SOURCE || !isSupportedNewApiPage()) {
      if (data?.source === MANUAL_NETWORK_PAGE_SOURCE) {
        chrome.runtime
          .sendMessage({
            type: "MANUAL_NETWORK_EVENT",
            source: MANUAL_NETWORK_BRIDGE_SOURCE,
            payload: data.payload || {},
          })
          .catch(() => {});
      }
      return;
    }
    if (
      ![
        "START_CHECKIN_TASK",
        "STOP_CHECKIN_TASK",
        "CHECKIN_CHANNEL_STATUS_UPDATE_RESULT",
      ].includes(data.type)
    ) {
      return;
    }
    if (data.type === "CHECKIN_CHANNEL_STATUS_UPDATE_RESULT") {
      chrome.runtime
        .sendMessage({
          type: data.type,
          source: "new-api-channel-page-bridge",
          requestId: data.requestId,
          payload: data.payload || {},
        })
        .catch(() => {});
      return;
    }
    const fallbackMessage =
      data.type === "STOP_CHECKIN_TASK"
        ? "自动签到助手无法停止任务"
        : "自动签到助手无法接收任务";
    chrome.runtime
      .sendMessage({
        type: data.type,
        source: "new-api-channel-page-bridge",
        requestId: data.requestId,
        payload: data.payload || {},
      })
      .then((response) => {
        if (!response || response.success !== false) {
          return;
        }
        window.postMessage(
          {
            source: EXTENSION_SOURCE,
            type: "CHECKIN_TASK_ERROR",
            requestId: data.requestId,
            error: response.message || fallbackMessage,
            payload: {
              tag: data.payload?.tag || "",
              message: response.message || fallbackMessage,
            },
          },
          window.location.origin,
        );
      })
      .catch((error) => {
        window.postMessage(
          {
            source: EXTENSION_SOURCE,
            type: "CHECKIN_TASK_ERROR",
            requestId: data.requestId,
            error: error?.message || "自动签到助手扩展通信失败",
            payload: {
              tag: data.payload?.tag || "",
              message: error?.message || "自动签到助手扩展通信失败",
            },
          },
          window.location.origin,
        );
      });
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.source !== EXTENSION_SOURCE) {
      return;
    }
    window.postMessage(message, window.location.origin);
  });
})();
