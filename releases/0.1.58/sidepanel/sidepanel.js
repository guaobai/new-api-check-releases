const STATUS_LABELS = {
  pending: '待处理',
  ready: '待批量',
  batch_running: '批量中',
  batch_done: '批量完成',
  running: '签到中',
  page_pending: '待页面',
  success: '成功',
  already: '今日已签',
  disabled: '未开启',
  unauthenticated: '未登录',
  manual_required: '待处理',
  skipped: '跳过',
  stopped: '已停止',
  done: '完成',
  failed: '失败',
};

const $ = (selector) => document.querySelector(selector);

const manifestVersion =
  typeof chrome?.runtime?.getManifest === 'function'
    ? chrome.runtime.getManifest().version || '-'
    : '-';
const extensionUpdater = globalThis.NewApiExtensionUpdater;
const extensionUpdaterReady = extensionUpdater?.initialize?.() || Promise.resolve();

let latestState = { job: null, results: [] };
const pendingCheckinStateActions = new Map();
const pendingRetryActions = new Set();
let loginCredentials = [];
let editingCredentialOrigin = '';
const MANUAL_ACTION_RESPONSE_TIMEOUT_MS = 8000;

const withTimeout = (promise, timeoutMs, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);

const isTaskStoppable = (job = {}) =>
  ['ready', 'batch_running', 'batch_done', 'running', 'manual_required'].includes(
    job.status,
  );

const renderExtensionUpdate = (state = null) => {
  const container = $('#extension-update');
  const title = $('#extension-update-title');
  const message = $('#extension-update-message');
  container.hidden = !state;
  container.classList.toggle('error', state?.success === false);
  container.classList.toggle('success', state?.success === true);
  if (!state) {
    return;
  }

  if (state.checking) {
    title.textContent = state.title || '正在检测并拉取更新';
    message.textContent =
      state.message || `当前版本为 ${manifestVersion}，请稍候。`;
    return;
  }

  if (state.success === false) {
    title.textContent = '检测或拉取更新失败';
    message.textContent = state.message || '插件更新失败。';
    return;
  }

  const currentVersion = state.currentVersion || manifestVersion;
  const latestVersion = state.latestVersion || currentVersion;
  if (state.applied) {
    const installedVersion = state.installedVersion || latestVersion;
    title.textContent = `版本 ${installedVersion} 已拉取至本地`;
    message.textContent =
      `当前版本为 ${currentVersion}，${installedVersion} 版本已经拉取至本地，请自行重新加载。`;
    return;
  }

  title.textContent = '当前已是最新版本';
  message.textContent =
    `当前版本为 ${currentVersion}，仓库最新版本为 ${latestVersion}。`;
};

const checkAndApplyExtensionUpdate = async () => {
  const button = $('#btn-check-update');
  button.disabled = true;
  button.textContent = '检测中...';
  try {
    if (!extensionUpdater?.updateFromBrowserDirectory) {
      throw new Error('插件更新模块未加载');
    }
    const response = await extensionUpdater.updateFromBrowserDirectory({
      onProgress: (progress = {}) => {
        const current = Number(progress.current || 0);
        const total = Number(progress.total || 0);
        if (progress.stage === 'selecting_directory') {
          renderExtensionUpdate({
            checking: true,
            title: '请选择当前插件目录',
            message:
              '首次使用只需选择一次包含 manifest.json 的插件目录，Chrome 会记住该目录。',
          });
          return;
        }
        if (progress.stage === 'checking') {
          renderExtensionUpdate({
            checking: true,
            title: '正在检测更新',
            message: `当前版本为 ${manifestVersion}，正在读取服务器版本。`,
          });
          return;
        }
        if (progress.stage === 'downloading') {
          renderExtensionUpdate({
            checking: true,
            title: '正在下载更新',
            message: `正在校验文件 ${current}/${total}：${progress.path || ''}`,
          });
          return;
        }
        if (
          ['writing', 'cleaning', 'writing_manifest'].includes(
            progress.stage,
          )
        ) {
          renderExtensionUpdate({
            checking: true,
            title: '正在写入插件目录',
            message: `正在更新文件 ${current}/${total}：${progress.path || ''}`,
          });
        }
      },
    });
    renderExtensionUpdate(response || {
      success: false,
      message: '插件更新模块未返回结果。',
    });
    return response;
  } finally {
    button.disabled = false;
    button.textContent = '检测更新';
  }
};

const isSameChannelId = (left, right) => {
  if (
    left === undefined ||
    left === null ||
    right === undefined ||
    right === null
  ) {
    return false;
  }
  return String(left) === String(right);
};

const isCurrentResult = (result = {}, job = {}) => {
  if (!isTaskStoppable(job)) {
    return false;
  }
  if (job.stage && !['page', 'manual'].includes(job.stage)) {
    return false;
  }
  if (result.checkinMethod === 'direct_api' && job.waitingForManual !== true) {
    return false;
  }
  if (
    Number.isInteger(result.queueIndex) &&
    Number.isInteger(job.currentIndex) &&
    result.queueIndex === job.currentIndex
  ) {
    return true;
  }
  if (
    Number.isInteger(result.queueIndex) &&
    Number.isInteger(job.waitingChannelIndex) &&
    result.queueIndex === job.waitingChannelIndex
  ) {
    return true;
  }
  return isSameChannelId(result.channelId, job.waitingChannelId);
};

const sendManualAction = async (type, channelId) => {
  const response = await withTimeout(
    chrome.runtime.sendMessage({
      type,
      source: 'sidepanel',
      payload: {
        ...(latestState.job?.id ? { jobId: latestState.job.id } : {}),
        channelId,
      },
    }),
    MANUAL_ACTION_RESPONSE_TIMEOUT_MS,
    '插件后台响应超时，请重试当前操作',
  );
  if (response?.success === false) {
    $('#job-subtitle').textContent = response.message || '当前操作未执行';
  }
  if (response?.job) {
    latestState = {
      ...latestState,
      job: response.job,
    };
    renderState(latestState);
  }
  [250, 1500, 4000].forEach((delay) => {
    setTimeout(() => refresh().catch(() => {}), delay);
  });
  return response;
};

const getResultMetaText = (result = {}) => {
  const parts = [];
  if (result.baseUrl) {
    parts.push(result.baseUrl);
  }
  if (result.checkinMethod) {
    parts.push(`method: ${result.checkinMethod}`);
  }
  if (result.checkinAdapter) {
    parts.push(`adapter: ${result.checkinAdapter}`);
  }
  if (result.rewardText) {
    parts.push(`\u5956\u52b1: ${result.rewardText}`);
  }
  return parts.join(' | ');
};

const sendStopAction = async () => {
  const response = await chrome.runtime.sendMessage({
    type: 'STOP_CHECKIN_TASK',
    source: 'sidepanel',
    payload: latestState.job?.id ? { jobId: latestState.job.id } : {},
  });
  if (response?.success === false) {
    $('#job-subtitle').textContent = response.message || '停止当前任务失败';
  }
  await refresh();
};

const sendBatchAction = async () => {
  const button = $('#btn-batch');
  button.disabled = true;
  const response = await chrome.runtime.sendMessage({
    type: 'START_DIRECT_BATCH_CHECKIN',
    source: 'sidepanel',
    payload: latestState.job?.id ? { jobId: latestState.job.id } : {},
  });
  if (response?.success === false) {
    $('#job-subtitle').textContent = response.message || '批量签到启动失败';
  }
  await refresh();
};

const sendContinuePageAction = async () => {
  const button = $('#btn-continue-page');
  button.disabled = true;
  const response = await chrome.runtime.sendMessage({
    type: 'CONTINUE_PAGE_CHECKIN_TASK',
    source: 'sidepanel',
    payload: latestState.job?.id ? { jobId: latestState.job.id } : {},
  });
  if (response?.success === false) {
    $('#job-subtitle').textContent =
      response.message || '继续打开网页签到失败';
  }
  await refresh();
};

const getBatchSummary = (job = {}) => {
  const directBatch = job.directBatch || {};
  const total = Number(directBatch.total || 0);
  const success = Number(directBatch.success || 0);
  const already = Number(directBatch.already || 0);
  const completed = Number(directBatch.completed ?? success + already);
  const disabled = Number(directBatch.disabled || 0);
  const unauthenticated = Number(directBatch.unauthenticated || 0);
  const pagePending = Number(
    job.pagePendingCount ?? directBatch.pagePending ?? 0,
  );
  const failed =
    directBatch.failed === undefined
      ? Math.max(
          0,
          total - success - already - disabled - unauthenticated - pagePending,
        )
      : Number(directBatch.failed || 0);
  const silentPageBatch = job.silentPageBatch || {};
  const silentCompleted = Number(silentPageBatch.completed || 0);
  const manualPending = pagePending;
  return {
    total,
    completed,
    success,
    already,
    disabled,
    unauthenticated,
    failed,
    pagePending,
    silentCompleted,
    manualPending,
  };
};

const renderBatchSummary = (job = {}) => {
  const summary = getBatchSummary(job);
  const visible =
    job.status === 'batch_running' ||
    job.status === 'batch_done' ||
    (job.directBatch && summary.total > 0);
  $('#batch-summary').hidden = !visible;
  $('#batch-total').textContent = String(summary.total || 0);
  $('#batch-completed').textContent = String(summary.completed || 0);
  $('#batch-success').textContent = String(summary.success || 0);
  $('#batch-already').textContent = String(summary.already || 0);
  $('#batch-disabled').textContent = String(summary.disabled || 0);
  $('#batch-unauthenticated').textContent = String(
    summary.unauthenticated || 0,
  );
  $('#batch-failed').textContent = String(summary.failed || 0);
  $('#batch-pending').textContent = String(summary.pagePending || 0);
  $('#batch-silent-completed').textContent = String(
    summary.silentCompleted || 0,
  );
  $('#batch-manual-pending').textContent = String(
    summary.manualPending || 0,
  );
};

const renderTaskActions = (job = {}) => {
  const batchButton = $('#btn-batch');
  const continueButton = $('#btn-continue-page');
  const pagePendingCount = Number(job.pagePendingCount || 0);
  batchButton.disabled = job.status !== 'ready';
  batchButton.textContent =
    job.status === 'batch_running' ? '正在批量签到...' : '批量签到';
  continueButton.disabled =
    job.status !== 'batch_done' || pagePendingCount <= 0;
  continueButton.textContent =
    job.stage === 'silent_page'
      ? `正在静默批量处理 ${pagePendingCount}`
      : `继续签到（静默优先）${
          pagePendingCount > 0 ? ` ${pagePendingCount}` : ''
        }`;
};

const sendStopCurrentAction = async (channelId) => {
  const response = await chrome.runtime.sendMessage({
    type: 'STOP_CURRENT_CHECKIN_CHANNEL',
    source: 'sidepanel',
    payload: {
      ...(latestState.job?.id ? { jobId: latestState.job.id } : {}),
      ...(channelId ? { channelId } : {}),
    },
  });
  if (response?.success === false) {
    $('#job-subtitle').textContent =
      response.message || '\u6682\u505c\u5f53\u524d\u7ad9\u70b9\u5931\u8d25';
  }
  await refresh();
};

const patchLatestResult = (channelId, patch = {}, queueIndex = null) => {
  const results = Array.isArray(latestState.results)
    ? latestState.results
    : [];
  latestState = {
    ...latestState,
    results: results.map((item) =>
      Number.isInteger(queueIndex) && Number.isInteger(item?.queueIndex)
        ? item.queueIndex === queueIndex
          ? { ...item, ...patch, updatedAt: Date.now() }
          : item
        : isSameChannelId(item?.channelId, channelId)
        ? { ...item, ...patch, updatedAt: Date.now() }
          : item,
    ),
  };
  renderState(latestState);
};

const applyProgressMessage = (message = {}) => {
  const payload = message.payload || {};
  const result = payload.result;
  const currentResults = Array.isArray(latestState.results)
    ? latestState.results
    : [];
  let results = Array.isArray(payload.results)
    ? payload.results
    : currentResults;
  if (result?.channelId !== undefined) {
    const existingIndex = results.findIndex((item) =>
      Number.isInteger(result.queueIndex) &&
      Number.isInteger(item?.queueIndex)
        ? result.queueIndex === item.queueIndex
        : isSameChannelId(item?.channelId, result.channelId),
    );
    if (existingIndex >= 0) {
      results = results.slice();
      results[existingIndex] = {
        ...results[existingIndex],
        ...result,
      };
    } else {
      results = [...results, result];
    }
  }
  latestState = {
    ...latestState,
    ...(payload.job ? { job: payload.job } : {}),
    results,
  };
  renderState(latestState);
};

const sendCheckinEnabledAction = async (result, checkinEnabled) => {
  const key = String(result.channelId);
  if (pendingCheckinStateActions.has(key)) {
    return;
  }
  pendingCheckinStateActions.set(key, checkinEnabled);
  patchLatestResult(result.channelId, {
    checkinEnabledSaving: true,
    checkinEnabledRequested: checkinEnabled,
    checkinEnabledMessage: checkinEnabled
      ? '正在改为可签到'
      : '正在改为不可签到',
  });
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SET_CHANNEL_CHECKIN_ENABLED',
      source: 'sidepanel',
      payload: {
        ...(latestState.job?.id ? { jobId: latestState.job.id } : {}),
        channelId: result.channelId,
        checkinEnabled,
      },
    });
    if (response?.result) {
      patchLatestResult(result.channelId, response.result);
    } else if (response?.success === false) {
      patchLatestResult(result.channelId, {
        checkinEnabledSaving: false,
        checkinEnabledMessage:
          response.message || '修改可签到状态失败',
      });
      $('#job-subtitle').textContent =
        response.message || '修改可签到状态失败';
    } else {
      patchLatestResult(result.channelId, {
        checkinEnabledSaving: false,
        checkinEnabledMessage: '未收到可签到状态保存结果',
      });
    }
  } catch (error) {
    patchLatestResult(result.channelId, {
      checkinEnabledSaving: false,
      checkinEnabledMessage:
        error?.message || '修改可签到状态失败',
    });
    throw error;
  } finally {
    pendingCheckinStateActions.delete(key);
  }
};

const sendRetryCheckinAction = async (result) => {
  const key = Number.isInteger(result.queueIndex)
    ? `queue:${result.queueIndex}`
    : `channel:${String(result.channelId)}`;
  if (pendingRetryActions.has(key)) {
    return;
  }
  pendingRetryActions.add(key);
  patchLatestResult(
    result.channelId,
    {
      status: 'running',
      message: '正在重新打开该站点并执行签到',
      retryInProgress: true,
    },
    result.queueIndex,
  );
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'RETRY_CHANNEL_CHECKIN',
      source: 'sidepanel',
      payload: {
        ...(latestState.job?.id ? { jobId: latestState.job.id } : {}),
        channelId: result.channelId,
        queueIndex: result.queueIndex,
      },
    });
    if (response?.success === false) {
      $('#job-subtitle').textContent = response.message || '重新签到失败';
    }
  } finally {
    pendingRetryActions.delete(key);
    await refresh();
  }
};

const normalizeCredentialOrigin = (value) => {
  const raw = String(value || '').trim();
  if (!raw) {
    return '';
  }
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw)
    ? raw
    : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return '';
    }
    return parsed.origin.toLowerCase();
  } catch (error) {
    return '';
  }
};

const setCredentialMessage = (message = '', isError = false) => {
  const node = $('#credential-message');
  node.hidden = !message;
  node.textContent = message;
  node.classList.toggle('error', isError);
};

const selectCredential = (credential = null, fallbackOrigin = '') => {
  const origin =
    credential?.origin || normalizeCredentialOrigin(fallbackOrigin) || '';
  editingCredentialOrigin = credential?.origin || '';
  $('#credential-origin').value = origin;
  $('#credential-origin').readOnly = Boolean(credential);
  $('#credential-username').value = credential?.username || '';
  $('#credential-password').value = '';
  $('#btn-delete-credential').hidden = !credential;
  setCredentialMessage('');
};

const renderCredentialList = () => {
  const container = $('#credential-list');
  $('#credential-count').textContent = String(loginCredentials.length);
  if (!loginCredentials.length) {
    container.className = 'credential-list empty';
    container.textContent = '暂无登录账号';
    return;
  }
  container.className = 'credential-list';
  container.replaceChildren(
    ...loginCredentials.map((credential) => {
      const row = document.createElement('div');
      row.className = 'credential-row';
      row.innerHTML = `
        <div class="credential-row-main">
          <span class="credential-origin"></span>
          <span class="credential-username"></span>
        </div>
        <button class="btn-edit-credential" type="button">编辑</button>
      `;
      row.querySelector('.credential-origin').textContent = credential.origin;
      row.querySelector('.credential-username').textContent =
        credential.username;
      row
        .querySelector('.btn-edit-credential')
        .addEventListener('click', () => {
          selectCredential(credential);
          $('#credential-username').focus();
        });
      return row;
    }),
  );
};

const loadLoginCredentials = async () => {
  const response = await chrome.runtime.sendMessage({
    type: 'GET_LOGIN_CREDENTIALS',
    source: 'sidepanel',
  });
  if (response?.success === false) {
    throw new Error(response.message || '读取登录账号失败');
  }
  loginCredentials = Array.isArray(response?.credentials)
    ? response.credentials
    : [];
  renderCredentialList();
  return loginCredentials;
};

const openCredentialDialog = async (siteUrl = '') => {
  const dialog = $('#credential-dialog');
  if (!dialog.open) {
    dialog.showModal();
  }
  try {
    await loadLoginCredentials();
    const origin = normalizeCredentialOrigin(siteUrl);
    const credential =
      loginCredentials.find((item) => item.origin === origin) || null;
    selectCredential(credential, origin);
    if (credential) {
      $('#credential-username').focus();
    } else {
      $('#credential-origin').focus();
    }
  } catch (error) {
    setCredentialMessage(error?.message || '读取登录账号失败', true);
  }
};

const saveCredentialFromForm = async () => {
  const origin = normalizeCredentialOrigin($('#credential-origin').value);
  const username = $('#credential-username').value.trim();
  const password = $('#credential-password').value;
  const saveButton = $('#btn-save-credential');
  saveButton.disabled = true;
  setCredentialMessage('正在保存...');
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SAVE_LOGIN_CREDENTIAL',
      source: 'sidepanel',
      payload: { origin, username, password },
    });
    if (response?.success === false) {
      throw new Error(response.message || '保存登录账号失败');
    }
    await loadLoginCredentials();
    const saved =
      loginCredentials.find(
        (item) => item.origin === response?.credential?.origin,
      ) || response?.credential;
    selectCredential(saved);
    setCredentialMessage('已保存到当前浏览器插件');
  } catch (error) {
    setCredentialMessage(error?.message || '保存登录账号失败', true);
  } finally {
    saveButton.disabled = false;
  }
};

const deleteSelectedCredential = async () => {
  if (!editingCredentialOrigin) {
    return;
  }
  const deleteButton = $('#btn-delete-credential');
  deleteButton.disabled = true;
  setCredentialMessage('正在删除...');
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'DELETE_LOGIN_CREDENTIAL',
      source: 'sidepanel',
      payload: { origin: editingCredentialOrigin },
    });
    if (response?.success === false) {
      throw new Error(response.message || '删除登录账号失败');
    }
    await loadLoginCredentials();
    selectCredential();
    setCredentialMessage('已删除本机登录账号');
  } catch (error) {
    setCredentialMessage(error?.message || '删除登录账号失败', true);
  } finally {
    deleteButton.disabled = false;
  }
};

const renderResults = (results = []) => {
  const container = $('#result-list');
  if (!results.length) {
    container.className = 'list empty';
    container.textContent = '暂无结果';
    return;
  }
  container.className = 'list';
  container.replaceChildren(
    ...results
      .slice()
      .reverse()
      .map((result) => {
        const item = document.createElement('div');
        item.className = 'item';
        const status = result.status || 'failed';
        item.innerHTML = `
          <div class="item-header">
            <div class="name"></div>
            <span class="badge ${status}"></span>
          </div>
          <div class="message"></div>
          <div class="meta"></div>
          <div class="item-open-actions">
            <button class="btn-open-checkin-page primary" type="button">打开签到页</button>
            <button class="btn-config-login" type="button">配置登录</button>
          </div>
          <div class="item-actions" hidden>
            <button class="btn-continue primary" type="button">继续</button>
            <button class="btn-skip" type="button">跳过</button>
            <button class="btn-stop-card danger" type="button">停止</button>
          </div>
          <div class="checkin-state-actions" hidden>
            <button class="btn-retry-checkin" type="button">重新签到</button>
            <button class="btn-checkin-enabled primary" type="button">改为可签到</button>
            <button class="btn-checkin-disabled danger" type="button">改为不可签到</button>
          </div>
          <div class="checkin-state-message" hidden></div>
        `;
        item.querySelector('.name').textContent =
          result.channelName || `#${result.channelId || '-'}`;
        item.querySelector('.badge').textContent =
          STATUS_LABELS[status] || status;
        item.querySelector('.message').textContent = result.message || '-';
        item.querySelector('.meta').textContent = getResultMetaText(result);
        const openPageButton = item.querySelector('.btn-open-checkin-page');
        const openPageUrl = result.personalUrl || result.baseUrl || '';
        openPageButton.disabled = !openPageUrl;
        openPageButton.addEventListener('click', async () => {
          if (!openPageUrl) {
            return;
          }
          openPageButton.disabled = true;
          try {
            await chrome.tabs.create({ url: openPageUrl, active: true });
          } catch (error) {
            $('#job-subtitle').textContent =
              error?.message || '打开签到页失败';
          } finally {
            openPageButton.disabled = false;
          }
        });
        const configLoginButton = item.querySelector('.btn-config-login');
        const credentialSiteUrl = result.baseUrl || result.personalUrl || '';
        configLoginButton.disabled = !credentialSiteUrl;
        configLoginButton.addEventListener('click', async () => {
          if (!credentialSiteUrl) {
            return;
          }
          await openCredentialDialog(credentialSiteUrl);
        });
        const actions = item.querySelector('.item-actions');
        const canManualAction =
          status === 'manual_required' &&
          isSameChannelId(latestState.job?.waitingChannelId, result.channelId);
        const canStopCurrent =
          latestState.job?.stage !== 'silent_page' &&
          status !== 'manual_required' &&
          isCurrentResult(result, latestState.job);
        if (canManualAction || canStopCurrent) {
          actions.hidden = false;
          const busy = latestState.job?.manualActionInProgress === true;
          const continueButton = item.querySelector('.btn-continue');
          const skipButton = item.querySelector('.btn-skip');
          const stopButton = item.querySelector('.btn-stop-card');
          continueButton.hidden = !canManualAction;
          skipButton.hidden = !canManualAction;
          stopButton.hidden = !canStopCurrent;
          continueButton.disabled = busy;
          skipButton.disabled = busy;
          stopButton.disabled = false;
          if (busy) {
            const requestedAction =
              latestState.job?.manualRequestedAction || '';
            continueButton.textContent =
              requestedAction === 'continue' ? '继续处理中...' : '处理中...';
            skipButton.textContent =
              requestedAction === 'skip' ? '正在跳过...' : '处理中...';
          }
          if (canManualAction) {
            continueButton.addEventListener('click', async () => {
              continueButton.disabled = true;
              skipButton.disabled = true;
              stopButton.disabled = true;
              continueButton.textContent = '正在继续...';
              try {
                await sendManualAction(
                  'CONTINUE_MANUAL_CHECKIN_TASK',
                  result.channelId,
                );
              } catch (error) {
                $('#job-subtitle').textContent =
                  error?.message || '继续当前网站失败';
              } finally {
                if (
                  item.isConnected &&
                  latestState.job?.manualActionInProgress !== true
                ) {
                  continueButton.disabled = false;
                  skipButton.disabled = false;
                  continueButton.textContent = '继续';
                }
              }
            });
            skipButton.addEventListener('click', async () => {
              continueButton.disabled = true;
              skipButton.disabled = true;
              stopButton.disabled = true;
              skipButton.textContent = '正在跳过...';
              try {
                await sendManualAction(
                  'SKIP_MANUAL_CHECKIN_TASK',
                  result.channelId,
                );
              } catch (error) {
                $('#job-subtitle').textContent =
                  error?.message || '跳过当前网站失败';
              } finally {
                if (
                  item.isConnected &&
                  latestState.job?.manualActionInProgress !== true
                ) {
                  continueButton.disabled = false;
                  skipButton.disabled = false;
                  skipButton.textContent = '跳过';
                }
              }
            });
          }
          if (canStopCurrent) {
            stopButton.addEventListener('click', async () => {
              continueButton.disabled = true;
              skipButton.disabled = true;
              stopButton.disabled = true;
              await sendStopCurrentAction(result.channelId).catch(() => {
                $('#job-subtitle').textContent =
                  '\u6682\u505c\u5f53\u524d\u7ad9\u70b9\u5931\u8d25';
              });
            });
          }
        }
        const canSetCheckinEnabled =
          ['page_fallback', 'manual'].includes(result.checkinPhase) &&
          !['running', 'page_pending', 'manual_required'].includes(status);
        const stateActions = item.querySelector('.checkin-state-actions');
        const stateMessage = item.querySelector('.checkin-state-message');
        if (canSetCheckinEnabled) {
          stateActions.hidden = false;
          const retryButton = item.querySelector('.btn-retry-checkin');
          const enabledButton = item.querySelector('.btn-checkin-enabled');
          const disabledButton = item.querySelector('.btn-checkin-disabled');
          const saving = result.checkinEnabledSaving === true;
          const retryKey = Number.isInteger(result.queueIndex)
            ? `queue:${result.queueIndex}`
            : `channel:${String(result.channelId)}`;
          const retryBlockedByJob =
            ['ready', 'batch_running'].includes(latestState.job?.status) ||
            (latestState.job?.status === 'running' &&
              latestState.job?.waitingForManual !== true);
          const retryInProgressForChannel =
            status === 'running' &&
            result.retryInProgress === true &&
            Number.isInteger(result.queueIndex) &&
            Array.isArray(latestState.job?.retryingQueueIndexes) &&
            latestState.job.retryingQueueIndexes.includes(result.queueIndex);
          retryButton.disabled =
            saving ||
            retryBlockedByJob ||
            retryInProgressForChannel ||
            pendingRetryActions.has(retryKey);
          enabledButton.disabled = saving || result.checkinEnabled === true;
          disabledButton.disabled = saving || result.checkinEnabled === false;
          retryButton.addEventListener('click', async () => {
            retryButton.disabled = true;
            enabledButton.disabled = true;
            disabledButton.disabled = true;
            await sendRetryCheckinAction(result).catch(() => {
              $('#job-subtitle').textContent = '重新签到失败';
            });
          });
          enabledButton.addEventListener('click', async () => {
            retryButton.disabled = true;
            enabledButton.disabled = true;
            disabledButton.disabled = true;
            await sendCheckinEnabledAction(result, true).catch(() => {
              $('#job-subtitle').textContent = '改为可签到失败';
            });
          });
          disabledButton.addEventListener('click', async () => {
            retryButton.disabled = true;
            enabledButton.disabled = true;
            disabledButton.disabled = true;
            await sendCheckinEnabledAction(result, false).catch(() => {
              $('#job-subtitle').textContent = '改为不可签到失败';
            });
          });
        }
        if (result.checkinEnabledMessage) {
          stateMessage.hidden = false;
          stateMessage.textContent = result.checkinEnabledMessage;
        }
        return item;
      }),
  );
};

const renderState = (state = {}) => {
  latestState = state || {};
  const job = state.job || {};
  $('#metric-tag').textContent = job.tag || '-';
  $('#metric-progress').textContent = `${job.done || 0}/${job.total || 0}`;
  $('#metric-status').textContent =
    STATUS_LABELS[job.status] || job.status || '空闲';
  $('#job-subtitle').textContent = job.message || '等待 NewAPI 渠道表发送任务';
  $('#panel-version').textContent = `版本 ${manifestVersion}`;
  $('#btn-stop').disabled = !isTaskStoppable(job);
  renderTaskActions(job);
  renderBatchSummary(job);
  renderResults(state.results || []);
};

const refresh = async () => {
  const state = await chrome.runtime.sendMessage({
    type: 'GET_ASSISTANT_STATE',
    source: 'sidepanel',
  });
  renderState(state);
};

$('#btn-credentials').addEventListener('click', () => {
  openCredentialDialog().catch((error) => {
    setCredentialMessage(error?.message || '打开登录账号管理失败', true);
  });
});

$('#btn-close-credentials').addEventListener('click', () => {
  $('#credential-dialog').close();
});

$('#btn-new-credential').addEventListener('click', () => {
  selectCredential();
  $('#credential-origin').focus();
});

$('#credential-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  await saveCredentialFromForm();
});

$('#btn-delete-credential').addEventListener('click', async () => {
  await deleteSelectedCredential();
});

$('#btn-refresh').addEventListener('click', () => {
  refresh().catch(() => {});
});

$('#btn-clear').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({
    type: 'CLEAR_ASSISTANT_HISTORY',
    source: 'sidepanel',
  });
  await refresh();
});

$('#btn-stop').addEventListener('click', async () => {
  $('#btn-stop').disabled = true;
  await sendStopAction();
});

$('#btn-batch').addEventListener('click', async () => {
  await sendBatchAction().catch(() => {
    $('#job-subtitle').textContent = '批量签到启动失败';
  });
});

$('#btn-continue-page').addEventListener('click', async () => {
  await sendContinuePageAction().catch(() => {
    $('#job-subtitle').textContent = '继续打开网页签到失败';
  });
});

$('#btn-check-update').addEventListener('click', async () => {
  await checkAndApplyExtensionUpdate().catch((error) => {
    renderExtensionUpdate({
      success: false,
      message:
        error?.name === 'AbortError'
          ? '已取消选择插件目录'
          : error?.message || '插件更新失败',
    });
  });
});

extensionUpdaterReady.finally(() => {
  $('#btn-check-update').disabled = false;
});

chrome.runtime.onMessage.addListener((message) => {
  if (!message || message.source !== 'new-api-channel-checkin-extension') {
    return;
  }
  if (message.type === 'ASSISTANT_STATE_UPDATED') {
    renderState(message.payload?.state || {});
    return;
  }
  if (
    [
      'CHECKIN_TASK_ACCEPTED',
      'CHECKIN_TASK_DONE',
      'CHECKIN_TASK_STOPPED',
      'CHECKIN_TASK_ERROR',
    ].includes(message.type)
  ) {
    refresh().catch(() => {});
  }
  if (message.type === 'CHECKIN_TASK_PROGRESS') {
    applyProgressMessage(message);
  }
});

refresh().catch(() => {});
