const EXTENSION_SOURCE = 'new-api-channel-checkin-extension';
const STORAGE_KEY = 'newApiChannelCheckinAssistantState';
const LOGIN_CREDENTIALS_STORAGE_KEY =
  'newApiChannelCheckinAssistantLoginCredentialsV1';
const MAX_LOGIN_CREDENTIAL_ENTRIES = 200;
const CHANNEL_PAGE_SOURCE = 'new-api-channel-page-bridge';
const LOGIN_PATH = '/login';
const LOGIN_PATH_CANDIDATES = [
  LOGIN_PATH,
  '/sign-in',
  '/signin',
  '/auth/login',
  '/auth/sign-in',
  '/auth/signin',
];
const PERSONAL_PATH = '/console/personal';
const PERSONAL_PATH_CANDIDATES = ['/profile', PERSONAL_PATH];
const FENGWIND_PRIMARY_HOST = 'api.fengwind.com';
const FENGWIND_WELFARE_HOST = 'api-welfalre.fengwind.com';
const KNOWN_CHECKIN_PATHS = new Map([
  ['sub.vcnovb.cn', '/'],
  ['47.47-gpt.com', '/47/checkin/'],
  [FENGWIND_PRIMARY_HOST, '/'],
  [FENGWIND_WELFARE_HOST, '/'],
  ['freetokenfaucet.com', '/'],
]);
const CHECKIN_NAVIGATION_HOSTS = new Set([
  FENGWIND_PRIMARY_HOST,
  FENGWIND_WELFARE_HOST,
]);
const TOKEN_FAUCET_HOSTS = new Set(['freetokenfaucet.com']);
const JIANZHILE_HOSTS = new Set(['jianzhile.vip', 'www.jianzhile.vip']);
const TOKEN_FAUCET_FLOW_STATE_KEY =
  'newApiCheckinAssistantTokenFaucetFlowState';
const CHECKIN_PATH = '/api/user/checkin';
const STATUS_PATH = '/api/user/checkin';
const USER_SELF_PATH = '/api/user/self';
const USER_LOGOUT_PATH = '/api/user/logout';
const SITE_STATUS_PATH = '/api/status';
const OAUTH_STATE_PATH = '/api/oauth/state';
const OAUTH_LINUXDO_PATH = '/api/oauth/linuxdo';
const LINUXDO_AUTHORIZE_URL = 'https://connect.linux.do/oauth2/authorize';
const LINUXDO_HOST = 'connect.linux.do';
const RANMENG_HOST = 'api.ranmeng.icu';
const DC_MIAUTH_HOST = 'dc.hhhl.cc';
const DC_MIAUTH_PATH_PREFIX = '/miauth/';
const DC_MIAUTH_CALLBACK_PATH = '/api/v1/auth/oauth/dc/callback';
const DC_MIAUTH_TARGET_HOSTS = new Set([RANMENG_HOST]);
const LOAD_TIMEOUT_MS = 25000;
const CHANNEL_TIMEOUT_MS = 45000;
const AUTO_LOGIN_TIMEOUT_MS = 70000;
const FILLED_LOGIN_RETRY_TIMEOUT_MS = 6000;
const FILLED_LOGIN_RETRY_INTERVAL_MS = 400;
const PASSIVE_LOGIN_CHALLENGE_TIMEOUT_MS = 20000;
const TARGET_LOGIN_UI_WAIT_TIMEOUT_MS = 15000;
const MANUAL_INTERVENTION_TIMEOUT_MS = 10 * 60 * 1000;
const BETWEEN_CHANNEL_DELAY_MS = 700;
const DIRECT_BATCH_CONCURRENCY = 6;
const SILENT_PAGE_CONCURRENCY = 2;
const SILENT_PAGE_BUTTON_WAIT_TIMEOUT_MS = 8000;
const SILENT_PAGE_POST_CLICK_TIMEOUT_MS = 18000;
const PAGE_PENDING_STATUS = 'page_pending';
const DIRECT_CHECKIN_TIMEZONE = 'Asia/Shanghai';
const DIRECT_AUTH_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const DIRECT_AUTH_BOOTSTRAP_TIMEOUT_MS = 12000;
const DIRECT_CHECKIN_TIMEOUT_MS = 30000;
const MANUAL_NETWORK_PAGE_SOURCE = 'new-api-checkin-manual-network-hook';
const MANUAL_NETWORK_BRIDGE_SOURCE = 'new-api-checkin-manual-network-bridge';
const MANUAL_NETWORK_EVENT_LIMIT = 24;
const MANUAL_NETWORK_TEXT_LIMIT = 320;
const CHANNEL_STATUS_BRIDGE_TIMEOUT_MS = 2500;
const CHANNEL_STATUS_DIRECT_TIMEOUT_MS = 10000;
const COOKIE_BRIDGE_RULE_ID_MIN = 1900000000;
const COOKIE_BRIDGE_RULE_ID_MAX = 1900000999;
const EXTENSION_VERSION = chrome.runtime?.getManifest?.()?.version || '';
const ACTIVE_JOB_STATUSES = new Set([
  'ready',
  'batch_running',
  'batch_done',
  'running',
  'manual_required',
]);
const STOPPABLE_JOB_STATUSES = new Set([
  'ready',
  'batch_running',
  'batch_done',
  'running',
  'manual_required',
]);
const PAGE_FALLBACK_HOSTS = new Set([
  'checkin.new-api.abrdns.com',
  'token.dialoguedui.com',
]);
const PASSIVE_LOGIN_CHALLENGE_HOSTS = new Set([
  'token.dialoguedui.com',
]);
const MANUAL_PAUSED_MESSAGE =
  '\u5df2\u6682\u505c\u5f53\u524d\u7ad9\u70b9\u7684\u81ea\u52a8\u64cd\u4f5c\uff0c\u8bf7\u624b\u52a8\u5904\u7406\u540e\u70b9\u7ee7\u7eed\u6216\u8df3\u8fc7';
const MANUAL_LOGIN_REQUIRED_MESSAGE =
  '请在当前页面手动完成登录、授权或验证，完成后助手会继续签到';
const MANUAL_TIMEOUT_MESSAGE =
  '等待你手动登录、授权或验证超时，请处理后重新执行该渠道签到';
const CHROME_BLOCKED_PAGE_MESSAGE =
  'Chrome 已拦截或未允许插件访问当前页面。请在页面中手动确认风险；进入目标站点后点“继续”，插件不会自动绕过浏览器安全警告。';

const runtimeState = {
  activeJob: null,
  activeTabId: null,
  activeDirectAbortController: null,
  activeDirectAbortControllers: new Set(),
  sourceTabId: null,
  authUserIds: {},
  results: [],
  logs: [],
};
const activeManualWaiterJobIds = new Set();
const activeManualActionWaiters = new Map();
const activeManualSkipRecoveryJobIds = new Set();
const activeDetachedManualResumeJobIds = new Set();
const activeChannelRunKeys = new Set();
const activePausedChannelRunKeys = new Set();
const activeSilentPageRuns = new Map();
const activeChannelRetryKeys = new Set();
const pendingChannelStatusUpdates = new Map();
const activeChannelStatusOperations = new Map();
let nextCookieBridgeRuleId = COOKIE_BRIDGE_RULE_ID_MIN;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isCurrentActiveJob = (job) => {
  return Boolean(job?.id && runtimeState.activeJob?.id === job.id);
};

const cloneSerializable = (value) => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch (error) {
      // fall through
    }
  }
  return JSON.parse(JSON.stringify(value));
};

const createId = (prefix) => {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const isChromeBlockedPageError = (value) => {
  if (value?.code === 'chrome_blocked_page') {
    return true;
  }
  return /showing error page|chrome-error:\/\/|chromewebdata|Chrome 已拦截或未允许插件访问当前页面/i.test(
    String(value?.message || value || ''),
  );
};

const isChromeBlockedTab = (tab) => {
  const url = String(tab?.url || tab?.pendingUrl || '');
  const title = String(tab?.title || '');
  return (
    /^chrome-error:\/\//i.test(url) ||
    /chromewebdata/i.test(url) ||
    /危险网站|不安全的网站|欺骗性网站|恶意软件|钓鱼网站|deceptive site|dangerous site|malware|phishing/i.test(
      title,
    )
  );
};

const getChromeBlockedPageMessage = (tab = null) => {
  const title = String(tab?.title || '');
  if (
    /危险网站|不安全的网站|欺骗性网站|恶意软件|钓鱼网站|deceptive site|dangerous site|malware|phishing/i.test(
      title,
    )
  ) {
    return 'Chrome 已将此站点标记为危险网站。请自行确认风险并在页面中手动决定是否继续访问；进入站点后点“继续”，插件不会自动绕过该警告。';
  }
  return CHROME_BLOCKED_PAGE_MESSAGE;
};

const toChromeBlockedManualResult = (error) => {
  if (!isChromeBlockedPageError(error)) {
    throw error;
  }
  return {
    status: 'manual_required',
    message: String(error?.message || CHROME_BLOCKED_PAGE_MESSAGE),
    responseSummary: 'page_state=chrome_blocked_page',
  };
};

const toChromeBlockedLoginState = (error) => {
  const manualResult = toChromeBlockedManualResult(error);
  return {
    loggedIn: false,
    loginPerformed: false,
    manualRequired: true,
    message: manualResult.message,
    probeSource: 'chrome_blocked_page',
    probeReason: 'chrome_blocked_page',
    pageAuthSummary: manualResult.responseSummary,
  };
};

const normalizeBaseUrl = (baseUrl) => {
  if (!baseUrl || typeof baseUrl !== 'string') {
    return '';
  }
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    return '';
  }
  try {
    const url = new URL(trimmed);
    url.hash = '';
    url.search = '';
    const path = url.pathname.replace(/\/+$/, '');
    const apiSuffixes = ['/v1', '/v0', '/api', '/api/v1', '/api/v0'];
    const matchedSuffix = apiSuffixes.find(
      (suffix) => path === suffix || path.endsWith(suffix),
    );
    if (matchedSuffix) {
      url.pathname = path.slice(0, -matchedSuffix.length) || '/';
    } else {
      url.pathname = path || '/';
    }
    return url.toString().replace(/\/+$/, '');
  } catch (error) {
    return '';
  }
};

const buildPersonalUrl = (baseUrl) => {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) {
    return '';
  }
  return `${normalized}${PERSONAL_PATH}`;
};

const normalizeCheckinPath = (path) => {
  if (!path || typeof path !== 'string') {
    return PERSONAL_PATH;
  }
  const trimmed = path.trim();
  if (!trimmed) {
    return PERSONAL_PATH;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

const buildCheckinUrl = (baseUrl, checkinUrl, checkinPath) => {
  const normalized = normalizeBaseUrl(baseUrl);
  const explicitUrl = typeof checkinUrl === 'string' ? checkinUrl.trim() : '';
  if (explicitUrl) {
    try {
      const parsed = new URL(explicitUrl);
      parsed.hash = '';
      return parsed.toString();
    } catch (error) {
      if (normalized) {
        try {
          return new URL(
            normalizeCheckinPath(explicitUrl),
            `${normalized}/`,
          ).toString();
        } catch (innerError) {
          return '';
        }
      }
    }
  }
  if (normalized) {
    try {
      const parsedBase = new URL(normalized);
      const knownPath = KNOWN_CHECKIN_PATHS.get(
        parsedBase.hostname.toLowerCase(),
      );
      if (knownPath) {
        parsedBase.pathname = knownPath;
        parsedBase.search = '';
        parsedBase.hash = '';
        return parsedBase.toString();
      }
    } catch (error) {
      // fall through to the configured channel path
    }
  }
  if (!normalized) {
    return '';
  }
  try {
    return new URL(
      normalizeCheckinPath(checkinPath),
      `${normalized}/`,
    ).toString();
  } catch (error) {
    return `${normalized}${normalizeCheckinPath(checkinPath)}`;
  }
};

const getOrigin = (url) => {
  try {
    return new URL(url).origin;
  } catch (error) {
    return '';
  }
};

const parseUrl = (url) => {
  try {
    return url ? new URL(url) : null;
  } catch (error) {
    return null;
  }
};

const isFengwindHost = (host) => {
  const normalized = String(host || '').toLowerCase();
  return (
    normalized === FENGWIND_PRIMARY_HOST ||
    normalized === FENGWIND_WELFARE_HOST
  );
};

const getFengwindRelatedOrigin = (configuredOrigin, currentUrl) => {
  const configuredHost =
    parseUrl(configuredOrigin)?.hostname?.toLowerCase() || '';
  const current = parseUrl(currentUrl);
  const currentHost = current?.hostname?.toLowerCase() || '';
  if (
    current?.origin &&
    current.origin !== configuredOrigin &&
    isFengwindHost(configuredHost) &&
    isFengwindHost(currentHost)
  ) {
    return current.origin;
  }
  return configuredOrigin;
};

const buildKnownCheckinUrlForOrigin = (
  origin,
  fallbackPath = PERSONAL_PATH,
) => {
  const parsed = parseUrl(origin);
  if (!parsed?.origin) {
    return '';
  }
  const knownPath = KNOWN_CHECKIN_PATHS.get(
    parsed.hostname.toLowerCase(),
  );
  return `${parsed.origin}${knownPath || normalizeCheckinPath(fallbackPath)}`;
};

const escapeRegexText = (value) => {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const allocateCookieBridgeRuleId = () => {
  const ruleId = nextCookieBridgeRuleId;
  nextCookieBridgeRuleId =
    ruleId >= COOKIE_BRIDGE_RULE_ID_MAX
      ? COOKIE_BRIDGE_RULE_ID_MIN
      : ruleId + 1;
  return ruleId;
};

const cleanupStaleCookieBridgeRules = async () => {
  if (!chrome.declarativeNetRequest?.getSessionRules) {
    return;
  }
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const removeRuleIds = rules
    .map((rule) => Number(rule?.id || 0))
    .filter(
      (ruleId) =>
        ruleId >= COOKIE_BRIDGE_RULE_ID_MIN &&
        ruleId <= COOKIE_BRIDGE_RULE_ID_MAX,
    );
  if (removeRuleIds.length === 0) {
    return;
  }
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds,
  });
};

const buildCookieBridgeHeader = async (requestUrl) => {
  if (!chrome.cookies?.getAll) {
    return {
      header: '',
      count: 0,
      summary: 'cookie_bridge=unsupported',
    };
  }
  const cookies = await chrome.cookies.getAll({ url: requestUrl });
  const usableCookies = cookies
    .filter((cookie) => cookie?.name)
    .sort(
      (left, right) =>
        String(right.path || '/').length - String(left.path || '/').length,
    );
  if (usableCookies.length === 0) {
    return {
      header: '',
      count: 0,
      summary: 'cookie_bridge=no_cookie',
    };
  }
  return {
    header: usableCookies
      .map((cookie) => `${cookie.name}=${cookie.value || ''}`)
      .join('; '),
    count: usableCookies.length,
    summary: `cookie_bridge=available,count=${usableCookies.length}`,
  };
};

const executeCookieBridgedRequest = async (requestUrl, request) => {
  if (!chrome.declarativeNetRequest?.updateSessionRules) {
    return {
      applied: false,
      response: null,
      summary: 'cookie_bridge=unsupported',
    };
  }
  const parsed = parseUrl(requestUrl);
  if (!parsed?.origin) {
    return {
      applied: false,
      response: null,
      summary: 'cookie_bridge=invalid_url',
    };
  }
  let cookieContext = null;
  try {
    cookieContext = await buildCookieBridgeHeader(requestUrl);
  } catch (error) {
    return {
      applied: false,
      response: null,
      summary: `cookie_bridge=cookie_error:${sanitizeDiagnosticValue(
        error?.message || error,
      )}`,
    };
  }
  if (!cookieContext.header) {
    return {
      applied: false,
      response: null,
      summary: cookieContext.summary,
    };
  }
  const ruleId = allocateCookieBridgeRuleId();
  const rule = {
    id: ruleId,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        {
          header: 'Cookie',
          operation: 'set',
          value: cookieContext.header,
        },
      ],
    },
    condition: {
      regexFilter: `^${escapeRegexText(parsed.origin)}(?:/|$)`,
      resourceTypes: ['xmlhttprequest'],
      tabIds: [chrome.tabs?.TAB_ID_NONE ?? -1],
    },
  };
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [ruleId],
      addRules: [rule],
    });
    return {
      applied: true,
      response: await request(),
      summary: `cookie_bridge=applied,count=${cookieContext.count}`,
    };
  } catch (error) {
    return {
      applied: false,
      response: null,
      summary: `cookie_bridge=rule_error:${sanitizeDiagnosticValue(
        error?.message || error,
      )}`,
    };
  } finally {
    await chrome.declarativeNetRequest
      .updateSessionRules({
        removeRuleIds: [ruleId],
      })
      .catch(() => {});
  }
};

const usesCookieBridgeAuth = (authContext = null) => {
  return /cookie_bridge/i.test(String(authContext?.source || ''));
};

const normalizeOriginKey = (origin) => {
  const parsed = parseUrl(origin);
  return parsed?.origin ? parsed.origin.toLowerCase() : '';
};

const normalizeLoginCredentialOrigin = (value) => {
  const raw = String(value || '').trim();
  if (!raw) {
    return '';
  }
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw)
    ? raw
    : `https://${raw}`;
  const parsed = parseUrl(candidate);
  if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
    return '';
  }
  return parsed.origin.toLowerCase();
};

const buildPublicLoginCredential = (credential = {}) => ({
  origin: normalizeLoginCredentialOrigin(credential.origin),
  username: String(credential.username || ''),
  hasPassword: Boolean(String(credential.password || '')),
  updatedAt: Number(credential.updatedAt || 0),
});

const readLoginCredentialStore = async () => {
  const stored = await chrome.storage.local.get(LOGIN_CREDENTIALS_STORAGE_KEY);
  const snapshot = stored[LOGIN_CREDENTIALS_STORAGE_KEY];
  const entries =
    snapshot?.entries && typeof snapshot.entries === 'object'
      ? snapshot.entries
      : {};
  return Object.fromEntries(
    Object.entries(entries)
      .map(([origin, value]) => {
        const normalizedOrigin = normalizeLoginCredentialOrigin(
          value?.origin || origin,
        );
        const username = String(value?.username || '');
        const password = String(value?.password || '');
        if (!normalizedOrigin || !username || !password) {
          return null;
        }
        return [
          normalizedOrigin,
          {
            origin: normalizedOrigin,
            username,
            password,
            updatedAt: Number(value?.updatedAt || 0),
          },
        ];
      })
      .filter(Boolean),
  );
};

const getLoginCredential = async (origin) => {
  const normalizedOrigin = normalizeLoginCredentialOrigin(origin);
  if (!normalizedOrigin) {
    return null;
  }
  const entries = await readLoginCredentialStore();
  return entries[normalizedOrigin] || null;
};

const listLoginCredentials = async () => {
  const entries = await readLoginCredentialStore();
  return Object.values(entries)
    .map(buildPublicLoginCredential)
    .sort((left, right) => left.origin.localeCompare(right.origin));
};

const saveLoginCredential = async (payload = {}) => {
  const origin = normalizeLoginCredentialOrigin(
    payload.origin || payload.siteUrl || payload.baseUrl,
  );
  const username = String(payload.username || '').trim();
  const suppliedPassword = String(payload.password || '');
  if (!origin) {
    return { success: false, message: '请输入有效的 HTTP 或 HTTPS 站点地址' };
  }
  if (!username) {
    return { success: false, message: '请输入登录账号' };
  }
  const entries = await readLoginCredentialStore();
  const existing = entries[origin] || null;
  const password = suppliedPassword || String(existing?.password || '');
  if (!password) {
    return { success: false, message: '请输入登录密码' };
  }
  if (!existing && Object.keys(entries).length >= MAX_LOGIN_CREDENTIAL_ENTRIES) {
    return {
      success: false,
      message: `最多保存 ${MAX_LOGIN_CREDENTIAL_ENTRIES} 个站点账号`,
    };
  }
  const credential = {
    origin,
    username,
    password,
    updatedAt: Date.now(),
  };
  entries[origin] = credential;
  await chrome.storage.local.set({
    [LOGIN_CREDENTIALS_STORAGE_KEY]: {
      version: 1,
      entries,
      updatedAt: Date.now(),
    },
  });
  return {
    success: true,
    credential: buildPublicLoginCredential(credential),
  };
};

const deleteLoginCredential = async (payload = {}) => {
  const origin = normalizeLoginCredentialOrigin(
    payload.origin || payload.siteUrl || payload.baseUrl,
  );
  if (!origin) {
    return { success: false, message: '请输入有效的站点地址' };
  }
  const entries = await readLoginCredentialStore();
  if (!entries[origin]) {
    return { success: true, deleted: false, origin };
  }
  delete entries[origin];
  await chrome.storage.local.set({
    [LOGIN_CREDENTIALS_STORAGE_KEY]: {
      version: 1,
      entries,
      updatedAt: Date.now(),
    },
  });
  return { success: true, deleted: true, origin };
};

const normalizeUserId = (value) => {
  if (value === undefined || value === null) {
    return '';
  }
  return String(value).trim();
};

const normalizeAuthorization = (value) => {
  if (value === undefined || value === null) {
    return '';
  }
  const raw = String(value).trim();
  if (!raw) {
    return '';
  }
  return /^Bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`;
};

const buildPublicAuthCache = (cache = {}) => {
  if (!cache || typeof cache !== 'object') {
    return {};
  }
  return Object.fromEntries(
    Object.entries(cache).map(([origin, value]) => [
      origin,
      {
        userId: normalizeUserId(value?.userId),
        hasAuthorization: Boolean(normalizeAuthorization(value?.authorization)),
        source: value?.source || '',
        updatedAt: Number(value?.updatedAt || 0),
      },
    ]),
  );
};

const getCachedDirectAuthContext = async (origin) => {
  await hydrateRuntimeState();
  const originKey = normalizeOriginKey(origin);
  if (!originKey) {
    return null;
  }
  const cache =
    runtimeState.authUserIds && typeof runtimeState.authUserIds === 'object'
      ? runtimeState.authUserIds
      : {};
  const cached = cache[originKey];
  const userId = normalizeUserId(cached?.userId);
  const authorization = normalizeAuthorization(cached?.authorization);
  if (!userId && !authorization) {
    return null;
  }
  const updatedAt = Number(cached?.updatedAt || 0);
  if (
    !Number.isFinite(updatedAt) ||
    updatedAt <= 0 ||
    Date.now() - updatedAt > DIRECT_AUTH_CACHE_MAX_AGE_MS
  ) {
    delete cache[originKey];
    runtimeState.authUserIds = cache;
    await persistState();
    return null;
  }
  return {
    userId,
    authorization,
    source:
      cached?.source ||
      (authorization
        ? userId
          ? 'cached_new_api_user_token'
          : 'cached_bearer_token'
        : 'cached_new_api_user'),
    cachedAt: updatedAt,
  };
};

const forgetTargetAuthContext = async (origin) => {
  const originKey = normalizeOriginKey(origin);
  if (!originKey) {
    return;
  }
  const cache =
    runtimeState.authUserIds && typeof runtimeState.authUserIds === 'object'
      ? runtimeState.authUserIds
      : {};
  if (!cache[originKey]) {
    return;
  }
  delete cache[originKey];
  runtimeState.authUserIds = cache;
  await persistState();
};

const rememberTargetAuthContext = async (origin, authContext = {}) => {
  const originKey = normalizeOriginKey(origin);
  const userId = normalizeUserId(authContext?.userId);
  const authorization = normalizeAuthorization(authContext?.authorization);
  if (!originKey || (!userId && !authorization)) {
    return;
  }
  const cache =
    runtimeState.authUserIds && typeof runtimeState.authUserIds === 'object'
      ? runtimeState.authUserIds
      : {};
  const existing = cache[originKey];
  if (
    normalizeUserId(existing?.userId) === userId &&
    normalizeAuthorization(existing?.authorization) === authorization &&
    Date.now() - Number(existing?.updatedAt || 0) < 5 * 60 * 1000
  ) {
    return;
  }
  cache[originKey] = {
    userId,
    authorization,
    source:
      authContext?.source ||
      (authorization ? 'local_storage_user_token' : 'local_storage_user'),
    updatedAt: Date.now(),
  };
  runtimeState.authUserIds = cache;
  await persistState();
};

const getDirectAdapterLabel = (adapter, authContext = null) => {
  if (authContext?.authorization) {
    return `${adapter}+cached-auth`;
  }
  return authContext?.userId ? `${adapter}+cached-user` : adapter;
};

const isPersonalPathname = (pathname) => {
  if (!pathname) {
    return false;
  }
  return PERSONAL_PATH_CANDIDATES.some(
    (candidate) =>
      pathname === candidate || pathname.startsWith(`${candidate}/`),
  );
};

const isLoginPathname = (pathname) => {
  if (!pathname) {
    return false;
  }
  if (
    LOGIN_PATH_CANDIDATES.some(
      (candidate) =>
        pathname === candidate || pathname.startsWith(`${candidate}/`),
    )
  ) {
    return true;
  }
  return /(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(pathname);
};

const isExplicitLoginPageState = (pageState = null) => {
  if (!pageState || pageState.currentOrigin !== pageState.targetOrigin) {
    return false;
  }
  const pathname = pageState.pathname || '';
  const hasOAuthLoginEntry = Boolean(
    pageState.hasTargetContinueButton || pageState.hasDcOAuthButton,
  );
  const isRootOAuthLoginPage =
    (pathname === '/' || pathname === '') && hasOAuthLoginEntry;
  if (!isLoginPathname(pathname) && !isRootOAuthLoginPage) {
    return false;
  }
  return Boolean(
    pageState.hasVisiblePasswordInput ||
      pageState.hasVisibleLoginForm ||
      pageState.hasTargetContinueButton ||
      pageState.hasDcOAuthButton,
  );
};

const isCheckinPathname = (pathname, checkinPath = PERSONAL_PATH) => {
  const normalizedPath = normalizeCheckinPath(checkinPath);
  if (
    pathname === normalizedPath ||
    pathname.startsWith(`${normalizedPath}/`)
  ) {
    return true;
  }
  if (!PERSONAL_PATH_CANDIDATES.includes(normalizedPath)) {
    return false;
  }
  return PERSONAL_PATH_CANDIDATES.some(
    (candidate) =>
      pathname === candidate || pathname.startsWith(`${candidate}/`),
  );
};

const getCurrentMonth = () => {
  const { year, month } = getDatePartsInTimezone();
  return `${year}-${month}`;
};

const getDatePartsInTimezone = (
  date = new Date(),
  timeZone = DIRECT_CHECKIN_TIMEZONE,
) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const getPart = (type) =>
    parts.find((part) => part.type === type)?.value || '';
  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
  };
};

const getTodayInTimezone = () => {
  const { year, month, day } = getDatePartsInTimezone();
  return `${year}-${month}-${day}`;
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

const summarizeResults = (results) => {
  return results.reduce((summary, result) => {
    const key = result.status || 'failed';
    summary[key] = (summary[key] || 0) + 1;
    return summary;
  }, {});
};

const getPagePendingIndexes = (results = runtimeState.results) => {
  return results
    .filter((result) => result?.status === PAGE_PENDING_STATUS)
    .map((result) => result.queueIndex)
    .filter((index) => Number.isInteger(index));
};

const getPagePendingCount = (results = runtimeState.results) => {
  return getPagePendingIndexes(results).length;
};

const buildPublicJob = (job, overrides = {}) => {
  if (!job) {
    return null;
  }
  return {
    id: job.id,
    requestId: job.requestId,
    tag: job.tag,
    total: job.total,
    done: job.done,
    status: job.status,
    stage: job.stage || '',
    message: job.message,
    currentIndex: Number.isInteger(job.currentIndex) ? job.currentIndex : 0,
    pagePendingCount:
      Number.isInteger(job.pagePendingCount) && job.pagePendingCount >= 0
        ? job.pagePendingCount
        : getPagePendingCount(),
    pageFallbackTotal:
      Number.isInteger(job.pageFallbackTotal) && job.pageFallbackTotal >= 0
        ? job.pageFallbackTotal
        : 0,
    waitingChannelId: job.waitingChannelId || null,
    waitingChannelName: job.waitingChannelName || '',
    waitingChannelIndex: Number.isInteger(job.waitingChannelIndex)
      ? job.waitingChannelIndex
      : null,
    waitingBaseUrl: job.waitingBaseUrl || '',
    waitingPersonalUrl: job.waitingPersonalUrl || '',
    waitingTabId: Number.isInteger(job.waitingTabId) ? job.waitingTabId : null,
    waitingForManual: job.waitingForManual === true,
    manualActionInProgress: job.manualActionInProgress === true,
    manualRequestedAction: job.manualRequestedAction || '',
    retryingQueueIndexes: Array.isArray(job.retryingQueueIndexes)
      ? job.retryingQueueIndexes.filter((index) => Number.isInteger(index))
      : [],
    summary: summarizeResults(runtimeState.results),
    directBatch: job.directBatch || null,
    silentPageBatch: job.silentPageBatch || null,
    extensionVersion: EXTENSION_VERSION,
    startedAt: job.startedAt,
    updatedAt: Date.now(),
    ...overrides,
  };
};

const buildChannelResult = (
  channel,
  baseUrl,
  personalUrl,
  status,
  message,
  extras = {},
) => {
  const host =
    parseUrl(baseUrl || personalUrl || '')?.hostname?.toLowerCase() || '';
  const checkinPhase = extras.checkinPhase || extras.phase || '';
  const responseSummary = appendResponseSummaryParts(
    extras.authProbeSummary,
    extras.loginProbeSummary,
    extras.pageAuthSummary,
    extras.responseSummary,
  );
  return {
    queueIndex: Number.isInteger(extras.queueIndex) ? extras.queueIndex : null,
    channelId: channel.id,
    channelName: channel.name || `#${channel.id}`,
    baseUrl,
    personalUrl,
    host,
    checkinPhase,
    checkinEnabled:
      typeof channel.canCheckin === 'boolean' ? channel.canCheckin : null,
    checkinEnabledSaving: false,
    checkinEnabledMessage: '',
    retryInProgress: false,
    extensionVersion: EXTENSION_VERSION,
    status,
    message,
    updatedAt: Date.now(),
    ...extras,
    responseSummary,
  };
};

const normalizeRewardValue = (value) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const normalized = String(value).trim();
  if (!normalized) {
    return null;
  }
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : normalized;
};

const createRewardInfo = ({
  amount,
  unit = '',
  label = '',
  type = '',
  balanceAfter = null,
  source = '',
}) => {
  const normalizedAmount = normalizeRewardValue(amount);
  const normalizedBalance = normalizeRewardValue(balanceAfter);
  const normalizedLabel = typeof label === 'string' ? label.trim() : '';
  if (
    normalizedAmount === null &&
    !normalizedLabel &&
    normalizedBalance === null
  ) {
    return null;
  }
  const display =
    normalizedLabel ||
    [normalizedAmount, unit]
      .filter((item) => item !== undefined && item !== null && item !== '')
      .join(' ');
  return {
    amount: normalizedAmount,
    unit: unit || '',
    label: normalizedLabel,
    display: display || String(normalizedAmount ?? normalizedBalance ?? ''),
    type: type || '',
    balanceAfter: normalizedBalance,
    source: source || '',
  };
};

const extractRewardInfoFromBody = (body) => {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const data =
    body.data && typeof body.data === 'object' ? body.data : body;
  const dailyClaim =
    data.daily_task_claim && typeof data.daily_task_claim === 'object'
      ? data.daily_task_claim
      : null;
  if (dailyClaim) {
    const reward = createRewardInfo({
      amount: dailyClaim.reward_value,
      label: dailyClaim.reward_label,
      unit: 'quota',
      balanceAfter: dailyClaim.user_quota_after,
      source: 'daily_task_claim',
    });
    if (reward) {
      return reward;
    }
  }

  const prize = data.prize && typeof data.prize === 'object' ? data.prize : null;
  if (prize) {
    const reward = createRewardInfo({
      amount: prize.amount,
      label: prize.name,
      unit: prize.unit || 'quota',
      type: prize.name || '',
      balanceAfter: data.walletBalance,
      source: 'prize',
    });
    if (reward) {
      return reward;
    }
  }

  const rewardTemplate =
    data.reward_template && typeof data.reward_template === 'object'
      ? data.reward_template
      : null;
  if (rewardTemplate) {
    const reward = createRewardInfo({
      amount: rewardTemplate.value,
      unit: rewardTemplate.unit || rewardTemplate.type || 'reward',
      type: rewardTemplate.type || '',
      source: 'reward_template',
    });
    if (reward) {
      return reward;
    }
  }

  const directCandidates = [
    { key: 'quota_awarded', unit: 'quota' },
    { key: 'points_awarded', unit: 'points' },
    {
      key: 'reward_value',
      unit: data.reward_unit || data.unit || 'quota',
    },
    { key: 'today_reward', unit: 'balance' },
    { key: 'reward', unit: 'reward' },
  ];
  for (const candidate of directCandidates) {
    const value = data[candidate.key];
    if (value && typeof value === 'object') {
      const reward = createRewardInfo({
        amount:
          value.amount ??
          value.value ??
          value.quota ??
          value.points ??
          value.balance ??
          value.reward,
        label: value.label || value.display || value.text || '',
        unit: value.unit || value.type || candidate.unit,
        type: value.type || '',
        balanceAfter: data.current_balance ?? data.balance,
        source: candidate.key,
      });
      if (reward) {
        return reward;
      }
      continue;
    }
    const normalized = normalizeRewardValue(value);
    if (normalized === null || normalized === 0) {
      continue;
    }
    return createRewardInfo({
      amount: normalized,
      unit: candidate.unit,
      balanceAfter: data.current_balance ?? data.balance,
      source: candidate.key,
    });
  }

  const stats =
    data.stats && typeof data.stats === 'object' ? data.stats : null;
  const records = Array.isArray(stats?.records) ? stats.records : [];
  if (records.length > 0) {
    const today = getTodayInTimezone();
    const record = records.find((item) => item?.checkin_date === today);
    return record ? extractRewardInfoFromBody({ data: record }) : null;
  }

  return null;
};

const extractRewardInfoFromResponses = (...responses) => {
  for (const response of responses) {
    const body = response?.body || response;
    const reward = extractRewardInfoFromBody(body);
    if (reward) {
      return reward;
    }
  }
  return null;
};

const getRewardText = (reward) => {
  if (!reward) {
    return '';
  }
  return (
    reward.display ||
    reward.label ||
    [reward.amount, reward.unit].filter(Boolean).join(' ')
  );
};

const truncateManualNetworkText = (value, limit = MANUAL_NETWORK_TEXT_LIMIT) => {
  if (value === undefined || value === null) {
    return '';
  }
  const text =
    typeof value === 'string' ? value : JSON.stringify(value, null, 0);
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > limit
    ? `${compact.slice(0, limit)}...[truncated ${compact.length - limit}]`
    : compact;
};

const redactManualNetworkText = (value) => {
  if (!value) {
    return '';
  }
  return String(value)
    .replace(
      /(["']?captcha_image["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|data:[^\s}]+|[^,&\s}]+)/gi,
      '$1[redacted image]',
    )
    .replace(
      /data:[^;,\s]+;base64,[a-z0-9+/=_-]+/gi,
      '[redacted data URI]',
    )
    .replace(
      /(["']?(?:authorization|cookie|token|access_token|refresh_token|pow_token|captcha_token|turnstile|state|password|passwd|secret|api[_-]?key|key)["']?\s*[:=]\s*)["']?[^"',&\s}]+["']?/gi,
      '$1[redacted]',
    )
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]')
    .replace(
      /([?&](?:token|access_token|refresh_token|pow_token|captcha_token|turnstile|state|password|key|secret)=)[^&#\s]+/gi,
      '$1[redacted]',
    );
};

const safeManualNetworkUrl = (url) => {
  const parsed = parseUrl(url);
  if (!parsed) {
    return truncateManualNetworkText(redactManualNetworkText(url || ''), 240);
  }
  parsed.search = '';
  parsed.hash = '';
  return truncateManualNetworkText(parsed.toString(), 320);
};

const getManualNetworkKey = (jobId, channelIndex) => {
  return `${jobId || ''}:${Number.isInteger(channelIndex) ? channelIndex : ''}`;
};

const getChannelRunKey = (jobId, channelIndex) => {
  return `${jobId || ''}:${Number.isInteger(channelIndex) ? channelIndex : ''}`;
};

const getManualNetworkBucket = (job, channelIndex) => {
  if (!job) {
    return null;
  }
  if (!job.manualNetworkEvents || typeof job.manualNetworkEvents !== 'object') {
    job.manualNetworkEvents = {};
  }
  const key = getManualNetworkKey(job.id, channelIndex);
  if (!Array.isArray(job.manualNetworkEvents[key])) {
    job.manualNetworkEvents[key] = [];
  }
  return job.manualNetworkEvents[key];
};

const appendManualNetworkEvent = async (event = {}, sender = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job) {
    return;
  }
  const tabId = Number(sender?.tab?.id || event.tabId || 0);
  const silentRun =
    Number.isInteger(tabId) && tabId > 0
      ? activeSilentPageRuns.get(tabId)
      : null;
  const isManualRun =
    job.waitingForManual === true && job.status === 'manual_required';
  if (!isManualRun && silentRun?.jobId !== job.id) {
    return;
  }
  if (
    isManualRun &&
    Number.isInteger(job.waitingTabId) &&
    Number.isInteger(tabId) &&
    tabId > 0 &&
    tabId !== job.waitingTabId
  ) {
    return;
  }
  const channelIndex = isManualRun
    ? job.waitingChannelIndex
    : silentRun?.channelIndex;
  if (!Number.isInteger(channelIndex)) {
    return;
  }
  const waitingOrigin = isManualRun
    ? getOrigin(job.waitingPersonalUrl || job.waitingBaseUrl)
    : silentRun?.origin || '';
  const pageOrigin = getOrigin(event.pageUrl || '');
  if (waitingOrigin && pageOrigin && waitingOrigin !== pageOrigin) {
    return;
  }
  const bucket = getManualNetworkBucket(job, channelIndex);
  if (!bucket) {
    return;
  }
  bucket.push({
    kind: event.kind || 'network',
    method: String(event.method || 'GET').toUpperCase(),
    url: safeManualNetworkUrl(event.url || ''),
    status: Number(event.status || event.responseStatus || 0) || 0,
    ok: event.ok === true,
    durationMs: Number(event.durationMs || 0) || 0,
    requestBody: truncateManualNetworkText(
      redactManualNetworkText(event.requestBody || ''),
      240,
    ),
    responseText: truncateManualNetworkText(
      redactManualNetworkText(event.responseText || ''),
      MANUAL_NETWORK_TEXT_LIMIT,
    ),
    recordedAt: Date.now(),
  });
  if (bucket.length > MANUAL_NETWORK_EVENT_LIMIT) {
    bucket.splice(0, bucket.length - MANUAL_NETWORK_EVENT_LIMIT);
  }
  await persistState();
};

const getManualNetworkEvents = (job, channelIndex) => {
  if (!job?.manualNetworkEvents || typeof job.manualNetworkEvents !== 'object') {
    return [];
  }
  const key = getManualNetworkKey(job.id, channelIndex);
  return Array.isArray(job.manualNetworkEvents[key])
    ? job.manualNetworkEvents[key].slice()
    : [];
};

const clearManualNetworkEvents = (job, channelIndex) => {
  if (!job?.manualNetworkEvents || typeof job.manualNetworkEvents !== 'object') {
    return;
  }
  delete job.manualNetworkEvents[getManualNetworkKey(job.id, channelIndex)];
};

const summarizeManualNetworkEvents = (events = []) => {
  const interesting = events
    .filter((event) => event?.url)
    .filter((event) => {
      const text = `${event.url} ${event.responseText || ''}`.toLowerCase();
      if (/sockjs|socket\.io|favicon|manifest|analytics|logstores|sentry|beacon/.test(text)) {
        return false;
      }
      return (
        event.method !== 'GET' ||
        /check|sign|daily|task|user|quota|claim|attendance|reward|visit|api/i.test(
          text,
        ) ||
        event.status >= 400
      );
    })
    .slice(-8);
  if (interesting.length === 0) {
    return '';
  }
  return interesting
    .map((event) => {
      const status = event.status ? ` -> ${event.status}` : '';
      const body = event.responseText ? ` ${event.responseText}` : '';
      return `[manual-net] ${event.method || 'GET'} ${event.url}${status}${body}`;
    })
    .join(' | ');
};

const appendManualNetworkSummary = (summary, events = []) => {
  const manualSummary = summarizeManualNetworkEvents(events);
  if (!manualSummary) {
    return summary || '';
  }
  return [summary, manualSummary].filter(Boolean).join(' | ').slice(0, 1900);
};

const appendResponseSummaryParts = (...parts) => {
  return redactManualNetworkText(
    parts
    .flat()
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' | ')
    .slice(0, 1600),
  );
};

const sanitizeDiagnosticValue = (value, fallback = '') => {
  const text = String(value || '')
    .replace(/\s+/g, '_')
    .replace(/[|,;]/g, '_')
    .trim();
  return (text || fallback).slice(0, 80);
};

const describeAuthContext = (authContext = null) => {
  if (!authContext) {
    return 'none';
  }
  const source = sanitizeDiagnosticValue(authContext.source, 'unknown');
  const hasUser = normalizeUserId(authContext.userId) ? 1 : 0;
  const hasToken = normalizeAuthorization(authContext.authorization) ? 1 : 0;
  const cachedAt = Number(authContext.cachedAt || authContext.updatedAt || 0);
  const age =
    Number.isFinite(cachedAt) && cachedAt > 0
      ? Math.max(0, Math.round((Date.now() - cachedAt) / 1000))
      : '';
  return [
    source,
    `has_user=${hasUser}`,
    `has_auth=${hasToken}`,
    age !== '' ? `age=${age}s` : '',
  ]
    .filter(Boolean)
    .join(':');
};

const describeProbeBody = (body) => {
  if (!body) {
    return 'empty';
  }
  if (typeof body === 'string') {
    return body.trim() ? 'text' : 'empty_text';
  }
  if (typeof body !== 'object') {
    return typeof body;
  }
  const raw = typeof body.raw === 'string' ? body.raw.trim() : '';
  if (raw) {
    if (/^<!doctype html|^<html|<body[\s>]/i.test(raw)) {
      return 'html';
    }
    if (/404 page not found|not found/i.test(raw)) {
      return 'not_found';
    }
    return 'raw_text';
  }
  if (body.success === false) {
    return 'success_false';
  }
  if (body.success === true) {
    return 'success_true_no_auth';
  }
  return 'json_no_auth';
};

const summarizeAuthProbeResult = (response, recovered, error = null) => {
  if (error) {
    return `self_error=${sanitizeDiagnosticValue(error?.name || error?.message || error, 'error')}`;
  }
  if (!response) {
    return 'self=no_response';
  }
  const httpStatus = Number(response.httpStatus || 0) || 0;
  const bodyState = recovered ? 'has_auth' : describeProbeBody(response.body);
  const message = getResponseMessage(response);
  return [
    response.cookieBridgeSummary || '',
    `self_http=${httpStatus}`,
    `self_body=${sanitizeDiagnosticValue(bodyState, 'unknown')}`,
    message ? `self_msg=${sanitizeDiagnosticValue(message)}` : '',
  ]
    .filter(Boolean)
    .join(',');
};

const summarizePageAuthContext = (authContext = null) => {
  if (!authContext) {
    return 'page_auth=probe_failed';
  }
  return `page_auth=${describeAuthContext(authContext)}`;
};

const summarizeLoginState = (loginState = null) => {
  if (!loginState) {
    return '';
  }
  const source = loginState.probeSource || (loginState.loggedIn ? 'unknown' : '');
  const reason = loginState.probeReason || '';
  return [
    `login_probe=${loginState.loggedIn ? 'ok' : 'manual'}`,
    source ? `source=${sanitizeDiagnosticValue(source)}` : '',
    reason ? `reason=${sanitizeDiagnosticValue(reason)}` : '',
  ]
    .filter(Boolean)
    .join(',');
};

const inferManualCheckinResult = (events = []) => {
  const parseBody = (event = {}) => {
    const text = String(event.responseText || '').trim();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch (error) {
      const withoutTruncation = text
        .replace(/\.\.\.\[truncated\s+\d+\]$/, '')
        .trim();
      if (withoutTruncation && withoutTruncation !== text) {
        try {
          return JSON.parse(withoutTruncation);
        } catch (parseError) {
          return null;
        }
      }
      return null;
    }
  };
  const responseTextOf = (event = {}) =>
    String(event.responseText || '').trim();
  const isFailureText = (text = '') =>
    /(?:\u7b7e\u5230|\u9886\u53d6|\u6253\u5361).*(?:\u5931\u8d25|\u9519\u8bef)|invalid\s+(?:email|password|credentials)|unauthorized|unauthenticated|not\s+logged\s+in|request\s+failed/i.test(
      text,
    );
  const hasCheckedInFlag = (text = '') =>
    /(?:checked_in_today|today_checked_in|is_checked_in|checked_in)\s*["']?\s*:\s*(?:true|1)\b/i.test(
      text,
    );
  const hasAlreadyText = (text = '') =>
    /(?:\u4eca\u65e5\u5df2\u7b7e|\u5df2\u7b7e\u5230|\u5df2\u7ecf\u7b7e\u5230|already\s+(?:checked\s+in|signed\s+in)|already\s+check[\s_-]?in)/i.test(
      text,
    );
  const hasSuccessText = (text = '') =>
    /(?:\u7b7e\u5230\u6210\u529f|\u7b7e\u5230\u5b8c\u6210|\u6253\u5361\u6210\u529f|\u9886\u53d6\u6210\u529f|check[\s_-]?in\s+(?:success|successful|completed)|signed\s+in\s+successfully|claim(?:ed)?\s+successfully)/i.test(
      text,
    );
  const hasClaimedText = (text = '') =>
    /(?:claim_status|checkin_status|attendance_status)\s*["']?\s*:\s*["'](?:claimed|success|successful|completed)["']/i.test(
      text,
    );
  const extractTextReward = (text = '') => {
    const amountMatch = text.match(
      /(?:["']?(?:quota_awarded|reward_value|points_awarded|reward_amount)["']?\s*[:=]\s*)(-?\d+(?:\.\d+)?)/i,
    );
    const labelMatch = text.match(
      /["']?reward_label["']?\s*[:=]\s*["']([^"']{1,80})["']/i,
    );
    const balanceMatch = text.match(
      /["']?(?:user_quota_after|balance_after|current_balance)["']?\s*[:=]\s*(-?\d+(?:\.\d+)?)/i,
    );
    if (!amountMatch && !labelMatch && !balanceMatch) {
      return null;
    }
    return createRewardInfo({
      amount: amountMatch?.[1],
      label: labelMatch?.[1] || '',
      unit: /points_awarded/i.test(text) ? 'points' : 'quota',
      balanceAfter: balanceMatch?.[1],
      source: 'manual_network_text',
    });
  };
  const isLikelyCheckinRequest = (event = {}) => {
    const parsed = parseUrl(event.url || '');
    if (!parsed) {
      return false;
    }
    const method = String(event.method || 'GET').toUpperCase();
    const path = parsed.pathname.toLowerCase();
    if (
      /logout|login|(?:^|\/)sign[-_]?in(?:\/|$)|auth\/(?:login|logout)|captcha|challenge|oauth|rum|favicon|analytics/.test(
        path,
      )
    ) {
      return false;
    }
    if (
      /checkin|check-in|daily[-_]?(?:check[-_]?in|sign[-_]?in)|daily[-_]?visit|attendance|(?:daily|checkin)[-_]?(?:task|reward)|(?:task|reward)[-_]?(?:claim|complete)/.test(
        path,
      )
    ) {
      return method !== 'OPTIONS' && method !== 'HEAD';
    }
    return (
      method !== 'GET' &&
      /(?:daily|attendance|claim|reward|visit)/.test(path)
    );
  };

  for (const event of events.slice().reverse()) {
    const responseText = responseTextOf(event);
    const body = parseBody(event);
    const method = String(event.method || 'GET').toUpperCase();
    const message = body ? getResponseMessage({ body }) : '';
    const combinedText = [responseText, message].filter(Boolean).join(' ');
    const reward =
      (body && extractRewardInfoFromBody(body)) ||
      extractTextReward(responseText);
    const checkedIn =
      (body && isCheckedInToday(body)) || hasCheckedInFlag(responseText);
    const already =
      (body && /already/i.test(message)) || hasAlreadyText(combinedText);
    const explicitBodySuccess =
      body &&
      isExplicitCheckinSuccessBody(body) &&
      !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const explicitSuccess =
      explicitBodySuccess ||
      hasSuccessText(combinedText) ||
      hasClaimedText(responseText) ||
      (reward !== null &&
        /(?:checkin|check-in|sign|attendance|claim|reward|daily)/i.test(
          String(event.url || ''),
        ));
    const requestLooksLikeCheckin =
      isLikelyCheckinRequest(event) ||
      (method !== 'GET' &&
        (hasSuccessText(combinedText) ||
          checkedIn ||
          hasClaimedText(responseText) ||
          reward !== null));
    if (!requestLooksLikeCheckin) {
      continue;
    }
    const httpStatus = Number(event.status || event.responseStatus || 0) || 0;
    const ok =
      event.ok === true || (httpStatus >= 200 && httpStatus < 400);
    if (
      !ok ||
      (isFailureText(combinedText) &&
        !already &&
        !checkedIn &&
        !explicitSuccess)
    ) {
      continue;
    }
    if (already || checkedIn) {
      return {
        status: 'already',
        message:
          message ||
          (hasAlreadyText(combinedText)
            ? '\u4eca\u65e5\u5df2\u7b7e\u5230'
            : '\u68c0\u6d4b\u5230\u4eca\u65e5\u5df2\u7b7e\u5230'),
        reward,
        evidence: checkedIn ? 'checked_in_today' : 'already_text',
      };
    }
    if (explicitSuccess) {
      return {
        status: 'success',
        message:
          message ||
          (reward
            ? `\u7b7e\u5230\u6210\u529f\uff0c\u83b7\u5f97\u5956\u52b1 ${getRewardText(reward)}`
            : '\u5df2\u68c0\u6d4b\u5230\u624b\u52a8\u7b7e\u5230\u6210\u529f'),
        reward,
        evidence: body
          ? 'explicit_success_body'
          : hasSuccessText(combinedText)
            ? 'success_text'
            : hasClaimedText(responseText)
              ? 'claimed_status'
              : 'reward_fields',
      };
    }
  }

  for (const event of events.slice().reverse()) {
    const body = parseBody(event);
    if (body && isCheckedInToday(body)) {
      return {
        status: 'already',
        message: '\u4eca\u65e5\u5df2\u7b7e\u5230',
        reward: extractRewardInfoFromBody(body),
        evidence: 'checked_in_today',
      };
    }
    if (hasCheckedInFlag(responseTextOf(event))) {
      return {
        status: 'already',
        message: '\u4eca\u65e5\u5df2\u7b7e\u5230',
        reward: extractTextReward(responseTextOf(event)),
        evidence: 'checked_in_today',
      };
    }
  }

  return null;
};

const summarizeResponseBody = (body) => {
  if (!body) {
    return '';
  }
  if (typeof body === 'string') {
    return redactManualNetworkText(body.replace(/\s+/g, ' ').slice(0, 160));
  }
  if (typeof body !== 'object') {
    return String(body);
  }
  const parts = [];
  ['success', 'code', 'message', 'msg', 'error'].forEach((key) => {
    if (body[key] !== undefined && body[key] !== null && body[key] !== '') {
      parts.push(`${key}=${JSON.stringify(body[key])}`);
    }
  });
  const reward = extractRewardInfoFromBody(body);
  if (reward) {
    parts.push(`reward=${JSON.stringify(getRewardText(reward))}`);
  }
  return redactManualNetworkText(
    parts.join(', ') || JSON.stringify(body).slice(0, 180),
  );
};

const buildExecutionResultExtras = (executionResult = {}, defaults = {}) => {
  const getHttpStatus = (response) => {
    const status = Number(response?.httpStatus);
    return Number.isFinite(status) ? status : 0;
  };
  const responses = [
    executionResult.postResponse,
    executionResult.postClickStatus,
    executionResult.finalStatus,
    executionResult.adapterResponse,
    executionResult.statusResponse,
    executionResult.challengeResponse,
  ].filter(Boolean);
  const reward =
    executionResult.reward || extractRewardInfoFromResponses(...responses);
  const authSource =
    executionResult.authSource ||
    responses.find((response) => response?.authSource)?.authSource ||
    '';
  const responseSummary =
    executionResult.responseSummary ||
    [
      authSource ? `auth=${authSource}` : '',
      ...responses
        .map((response) => summarizeResponseBody(response?.body || response))
        .filter(Boolean),
    ]
      .filter(Boolean)
      .slice(0, 4)
      .join(' | ');
  return {
    checkinMethod:
      executionResult.checkinMethod ||
      defaults.checkinMethod ||
      defaults.method ||
      '',
    checkinAdapter:
      executionResult.checkinAdapter ||
      defaults.checkinAdapter ||
      defaults.adapter ||
      '',
    reward: reward || null,
    rewardText: getRewardText(reward),
    authProbeSummary: executionResult.authProbeSummary || '',
    loginProbeSummary: executionResult.loginProbeSummary || '',
    pageAuthSummary: executionResult.pageAuthSummary || '',
    responseSummary,
    httpStatus:
      getHttpStatus(executionResult.postResponse) ||
      getHttpStatus(executionResult.finalStatus) ||
      getHttpStatus(executionResult.statusResponse) ||
      getHttpStatus(executionResult.adapterResponse) ||
      getHttpStatus(executionResult.challengeResponse),
    statusHttpStatus: getHttpStatus(executionResult.statusResponse),
    postHttpStatus: getHttpStatus(executionResult.postResponse),
    finalHttpStatus: getHttpStatus(executionResult.finalStatus),
    adapterHttpStatus: getHttpStatus(executionResult.adapterResponse),
    challengeHttpStatus: getHttpStatus(executionResult.challengeResponse),
  };
};

const buildDirectSuccessMessage = (reward) => {
  const rewardText = getRewardText(reward);
  if (!rewardText) {
    return '\u7b7e\u5230\u6210\u529f';
  }
  return `\u7b7e\u5230\u6210\u529f\uff0c\u83b7\u5f97\u5956\u52b1 ${rewardText}`;
};

const isTerminalDirectStatus = (status) => {
  return ['success', 'already', 'disabled', 'stopped'].includes(status);
};

const upsertChannelResult = (result) => {
  const queueIndex = Number.isInteger(result?.queueIndex)
    ? result.queueIndex
    : null;
  const existingIndex =
    queueIndex === null
      ? -1
      : runtimeState.results.findIndex(
          (item) => item?.queueIndex === queueIndex,
        );
  if (existingIndex >= 0) {
    runtimeState.results[existingIndex] = {
      ...runtimeState.results[existingIndex],
      ...result,
      updatedAt: Date.now(),
    };
    return runtimeState.results[existingIndex];
  }
  runtimeState.results.push(result);
  return result;
};

const setManualWaitingState = (
  job,
  channel,
  channelIndex,
  baseUrl,
  personalUrl,
  tabId,
  message,
) => {
  job.status = 'manual_required';
  job.waitingForManual = true;
  job.waitingChannelId = channel.id;
  job.waitingChannelName = channel.name || `#${channel.id}`;
  job.waitingChannelIndex = channelIndex;
  job.waitingBaseUrl = baseUrl;
  job.waitingPersonalUrl = personalUrl;
  job.waitingTabId = Number.isInteger(tabId) ? tabId : null;
  job.manualActionInProgress = false;
  job.message = message || MANUAL_LOGIN_REQUIRED_MESSAGE;
};

const clearManualWaitingState = (job) => {
  job.waitingForManual = false;
  job.waitingChannelId = null;
  job.waitingChannelName = '';
  job.waitingChannelIndex = null;
  job.waitingBaseUrl = '';
  job.waitingPersonalUrl = '';
  job.waitingTabId = null;
  job.manualRequestedAction = '';
  job.manualSkipRequestedAt = 0;
  job.manualActionInProgress = false;
};

const forceCloseManualCheckinTab = async (job) => {
  if (!job) {
    return null;
  }
  const tabId = Number.isInteger(job.waitingTabId)
    ? job.waitingTabId
    : Number.isInteger(runtimeState.activeTabId)
      ? runtimeState.activeTabId
      : null;
  job.waitingTabId = null;
  if (!Number.isInteger(tabId)) {
    return null;
  }
  if (runtimeState.activeTabId === tabId) {
    runtimeState.activeTabId = null;
  }
  activeSilentPageRuns.delete(tabId);
  await chrome.tabs.remove(tabId).catch(() => {});
  return tabId;
};

const isUsableManualResumeTab = async (tabId, personalUrl) => {
  if (!Number.isInteger(tabId)) {
    return null;
  }
  const tab = await getTab(tabId).catch(() => null);
  if (!tab?.id) {
    return null;
  }
  const expectedOrigin = getOrigin(personalUrl);
  const currentOrigin = getOrigin(tab.url || '');
  if (expectedOrigin && currentOrigin === expectedOrigin) {
    return tab;
  }
  return isChromeBlockedTab(tab) ? tab : null;
};

const openManualResumeTab = async (personalUrl, currentTabId = null) => {
  const existingTab = await isUsableManualResumeTab(
    currentTabId,
    personalUrl,
  );
  if (existingTab) {
    return existingTab;
  }
  return openCheckinTab(personalUrl).catch(() => null);
};

const publishManualResumeWaitingState = async (
  job,
  channel,
  channelIndex,
  baseUrl,
  personalUrl,
  message,
) => {
  setManualWaitingState(
    job,
    channel,
    channelIndex,
    baseUrl,
    personalUrl,
    null,
    message,
  );
  job.manualRequestedAction = '';
  const waitingResult = upsertChannelResult(
    buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'manual_required',
      job.message,
      {
        queueIndex: channelIndex,
        manualActionable: true,
        checkinMethod: 'manual_pause',
        checkinPhase: 'manual',
      },
    ),
  );
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result: waitingResult,
  });
  return waitingResult;
};

const countSettledResults = (results = runtimeState.results) => {
  return results.filter(
    (item) =>
      item?.status &&
      !['manual_required', 'running', PAGE_PENDING_STATUS].includes(
        item.status,
      ),
  ).length;
};

const shouldReturnToManualResolution = (result) => {
  if (!result) {
    return false;
  }
  if (result.status === 'manual_required') {
    return true;
  }
  if (result.status === 'skipped' || result.status === 'unauthenticated') {
    return true;
  }
  if (result.status !== 'failed') {
    return false;
  }
  return /未识别到可点击的签到按钮|未确认签到成功/i.test(result.message || '');
};

const getManualResolutionMessage = (result) => {
  if (!result) {
    return MANUAL_LOGIN_REQUIRED_MESSAGE;
  }
  if (result.status === 'manual_required') {
    return result.message || MANUAL_LOGIN_REQUIRED_MESSAGE;
  }
  if (result.status === 'skipped') {
    return (
      result.message ||
      '未发现签到模块，如确认该站无需签到可点跳过；如果你已手动打开签到入口，请点继续'
    );
  }
  if (result.status === 'unauthenticated') {
    return (
      result.message || '当前站点仍未登录，请手动登录后点继续，或直接点跳过'
    );
  }
  if (result.status === 'failed') {
    return (
      result.message ||
      '未识别到可点击的签到按钮或无法确认签到结果，请处理当前页面后点继续，或直接点跳过'
    );
  }
  return MANUAL_LOGIN_REQUIRED_MESSAGE;
};

const getWaitingChannelContext = (job) => {
  const channelIndex = Number.isInteger(job?.waitingChannelIndex)
    ? job.waitingChannelIndex
    : Number.isInteger(job?.currentIndex)
      ? job.currentIndex
      : 0;
  const channel =
    Array.isArray(job?.channels) && channelIndex >= 0
      ? job.channels[channelIndex] || null
      : null;
  const baseUrl =
    job?.waitingBaseUrl ||
    normalizeBaseUrl(channel?.baseUrl || channel?.base_url || '');
  const personalUrl =
    job?.waitingPersonalUrl ||
    buildCheckinUrl(
      baseUrl,
      channel?.checkinUrl || channel?.checkin_url || '',
      channel?.checkinPath || channel?.checkin_path || '',
    );
  return {
    channel,
    channelIndex,
    baseUrl,
    personalUrl,
  };
};

const persistState = async () => {
  const job = buildPublicJob(runtimeState.activeJob);
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      job,
      privateJob: runtimeState.activeJob
        ? cloneSerializable(runtimeState.activeJob)
        : null,
      activeTabId: Number.isInteger(runtimeState.activeTabId)
        ? runtimeState.activeTabId
        : null,
      sourceTabId: Number.isInteger(runtimeState.sourceTabId)
        ? runtimeState.sourceTabId
        : null,
      authUserIds:
        runtimeState.authUserIds && typeof runtimeState.authUserIds === 'object'
          ? runtimeState.authUserIds
          : {},
      results: runtimeState.results.slice(-200),
      logs: runtimeState.logs.slice(-300),
      updatedAt: Date.now(),
    },
  });
};

const hydrateRuntimeState = async (force = false) => {
  if (
    !force &&
    (runtimeState.activeJob ||
      runtimeState.results.length > 0 ||
      runtimeState.logs.length > 0 ||
      runtimeState.activeTabId !== null ||
      runtimeState.sourceTabId !== null)
  ) {
    return runtimeState;
  }
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const snapshot = stored[STORAGE_KEY] || {};
  runtimeState.activeJob = snapshot.privateJob
    ? cloneSerializable(snapshot.privateJob)
    : null;
  runtimeState.activeTabId = Number.isInteger(snapshot.activeTabId)
    ? snapshot.activeTabId
    : null;
  runtimeState.sourceTabId = Number.isInteger(snapshot.sourceTabId)
    ? snapshot.sourceTabId
    : null;
  runtimeState.authUserIds =
    snapshot.authUserIds && typeof snapshot.authUserIds === 'object'
      ? { ...snapshot.authUserIds }
      : {};
  runtimeState.results = Array.isArray(snapshot.results)
    ? snapshot.results.slice()
    : [];
  runtimeState.logs = Array.isArray(snapshot.logs) ? snapshot.logs.slice() : [];
  let retryStateChanged = false;
  if (runtimeState.activeJob) {
    const persistedRetryIndexes = Array.isArray(
      runtimeState.activeJob.retryingQueueIndexes,
    )
      ? runtimeState.activeJob.retryingQueueIndexes
          .filter((index) => Number.isInteger(index))
          .sort((left, right) => left - right)
      : [];
    const activeRetryIndexes = new Set(
      [...activeChannelRetryKeys]
        .filter((key) => key.startsWith(`${runtimeState.activeJob.id}:`))
        .map((key) => Number(key.slice(`${runtimeState.activeJob.id}:`.length)))
        .filter((index) => Number.isInteger(index)),
    );
    const normalizedRetryIndexes = Array.from(activeRetryIndexes).sort(
      (left, right) => left - right,
    );
    retryStateChanged =
      JSON.stringify(persistedRetryIndexes) !==
        JSON.stringify(normalizedRetryIndexes) ||
      runtimeState.results.some(
        (result) =>
          result?.retryInProgress === true &&
          !activeRetryIndexes.has(result.queueIndex),
      );
    runtimeState.activeJob.retryingQueueIndexes = normalizedRetryIndexes;
    runtimeState.results = runtimeState.results.map((result) => ({
      ...result,
      retryInProgress:
        Number.isInteger(result?.queueIndex) &&
        activeRetryIndexes.has(result.queueIndex),
    }));
  }
  if (retryStateChanged) {
    await persistState();
  }
  return runtimeState;
};

const appendLog = async (level, message, details = {}) => {
  const entry = {
    id: createId('log'),
    level,
    message,
    details,
    time: new Date().toISOString(),
  };
  runtimeState.logs.push(entry);
  if (runtimeState.logs.length > 300) {
    runtimeState.logs.splice(0, runtimeState.logs.length - 300);
  }
  await persistState();
  chrome.runtime
    .sendMessage({
      source: EXTENSION_SOURCE,
      type: 'ASSISTANT_STATE_UPDATED',
      payload: {
        log: entry,
        state: await getStateSnapshot(),
      },
    })
    .catch(() => {});
};

const getStateSnapshot = async () => {
  await hydrateRuntimeState();
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const snapshot =
    stored[STORAGE_KEY] || {
      job: buildPublicJob(runtimeState.activeJob),
      authUserIds:
        runtimeState.authUserIds && typeof runtimeState.authUserIds === 'object'
          ? runtimeState.authUserIds
          : {},
      results: runtimeState.results,
      logs: runtimeState.logs,
      updatedAt: Date.now(),
    };
  return {
    ...snapshot,
    authUserIds: buildPublicAuthCache(snapshot.authUserIds),
  };
};

const sendToSourcePage = async (type, requestId, payload = {}, error = '') => {
  const message = {
    source: EXTENSION_SOURCE,
    type,
    requestId,
    payload: {
      requestId,
      ...payload,
    },
  };
  if (error) {
    message.error = error;
  }
  if (runtimeState.sourceTabId !== null) {
    await chrome.tabs
      .sendMessage(runtimeState.sourceTabId, message)
      .catch(() => {});
  }
  chrome.runtime.sendMessage(message).catch(() => {});
};

const saveCheckinEnabledFromSourceTab = async ({
  sourceTabId,
  channelId,
  checkinEnabled,
}) => {
  if (!Number.isInteger(sourceTabId)) {
    return {
      success: false,
      message: 'NewAPI 来源页面已关闭，无法直接保存可签到状态',
    };
  }
  if (!Number.isInteger(Number(channelId)) || Number(channelId) <= 0) {
    return {
      success: false,
      message: '渠道 ID 无效，无法保存可签到状态',
    };
  }

  try {
    const [execution] = await chrome.scripting.executeScript({
      target: { tabId: sourceTabId },
      world: 'MAIN',
      args: [
        {
          channelId: Number(channelId),
          checkinEnabled: checkinEnabled === true,
          timeoutMs: CHANNEL_STATUS_DIRECT_TIMEOUT_MS,
        },
      ],
      func: async ({ channelId: nextChannelId, checkinEnabled: enabled, timeoutMs }) => {
        const parseJson = (value) => {
          try {
            return JSON.parse(value);
          } catch (error) {
            return null;
          }
        };
        const user = parseJson(localStorage.getItem('user') || '');
        const userId = Number(user?.id);
        if (!Number.isInteger(userId) || userId <= 0) {
          return {
            success: false,
            message: 'NewAPI 登录信息无效，请刷新签到管理页面后重试',
          };
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const headers = {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'New-Api-User': String(userId),
          };
          if (typeof user?.token === 'string' && user.token.trim()) {
            headers.Authorization = `Bearer ${user.token.trim()}`;
          }
          const response = await fetch(
            `/api/user/checkin_enabled/${encodeURIComponent(String(nextChannelId))}`,
            {
              method: 'PUT',
              credentials: 'include',
              headers,
              body: JSON.stringify({ checkin_enabled: enabled }),
              signal: controller.signal,
            },
          );
          const payload = await response.json().catch(() => null);
          if (!response.ok || payload?.success !== true) {
            return {
              success: false,
              message:
                payload?.message ||
                `NewAPI 保存可签到状态失败（HTTP ${response.status}）`,
            };
          }
          return {
            success: true,
            message: enabled ? '已改为可签到' : '已改为不可签到',
          };
        } catch (error) {
          return {
            success: false,
            message:
              error?.name === 'AbortError'
                ? '直接保存可签到状态超时'
                : error?.message || '直接保存可签到状态失败',
          };
        } finally {
          clearTimeout(timeoutId);
        }
      },
    });
    return (
      execution?.result || {
        success: false,
        message: 'NewAPI 来源页面未返回保存结果',
      }
    );
  } catch (error) {
    return {
      success: false,
      message: error?.message || '无法在 NewAPI 来源页面保存可签到状态',
    };
  }
};

const requestSourcePageCheckinEnabledUpdate = async ({
  job,
  channel,
  baseUrl,
  checkinEnabled,
  reason,
}) => {
  if (!Number.isInteger(runtimeState.sourceTabId)) {
    return {
      success: false,
      message: 'NewAPI 来源页面已关闭，无法保存可签到状态',
    };
  }
  const sourceTab = await chrome.tabs
    .get(runtimeState.sourceTabId)
    .catch(() => null);
  if (!sourceTab?.id) {
    return {
      success: false,
      message: 'NewAPI 来源页面已关闭，无法保存可签到状态',
    };
  }
  const actionId = createId('checkin-enabled');
  const responsePromise = new Promise((resolve) => {
    const timeoutId = setTimeout(() => {
      pendingChannelStatusUpdates.delete(actionId);
      resolve({
        success: false,
        bridgeTimedOut: true,
        message: 'NewAPI 页面桥接未响应',
      });
    }, CHANNEL_STATUS_BRIDGE_TIMEOUT_MS);
    pendingChannelStatusUpdates.set(actionId, {
      resolve,
      timeoutId,
    });
  });

  await sendToSourcePage(
    'CHECKIN_CHANNEL_STATUS_UPDATE_REQUEST',
    job?.requestId || actionId,
    {
      actionId,
      jobId: job?.id || '',
      channelId: channel.id,
      baseUrl,
      checkinEnabled,
      reason,
    },
  );
  const bridgeResponse = await responsePromise;
  if (bridgeResponse?.success === true) {
    return bridgeResponse;
  }

  const directResponse = await saveCheckinEnabledFromSourceTab({
    sourceTabId: sourceTab.id,
    channelId: channel.id,
    checkinEnabled,
  });
  if (directResponse?.success === true) {
    return directResponse;
  }
  return {
    success: false,
    message:
      directResponse?.message ||
      bridgeResponse?.message ||
      '保存可签到状态失败',
  };
};

const performChannelCheckinEnabledUpdate = async (
  job,
  channelIndex,
  checkinEnabled,
  reason = 'manual',
) => {
  const channel = job?.channels?.[channelIndex];
  if (!channel) {
    return {
      success: false,
      message: '未找到需要修改的渠道',
    };
  }
  const previousCheckinEnabled =
    typeof channel.canCheckin === 'boolean' ? channel.canCheckin : null;
  const statusAuditSummary = [
    'checkin_status_update',
    `previous=${previousCheckinEnabled === null ? 'unknown' : previousCheckinEnabled}`,
    `requested=${checkinEnabled}`,
    `reason=${sanitizeDiagnosticValue(reason, 'unknown')}`,
  ].join(',');
  const context = buildChannelCheckinContext(channel, channelIndex);
  const currentResult =
    getResultByQueueIndex(channelIndex) ||
    buildChannelResult(
      channel,
      context.baseUrl,
      context.personalUrl,
      'failed',
      '未找到当前渠道的签到结果',
      { queueIndex: channelIndex },
    );
  const savingResult = upsertChannelResult({
    ...currentResult,
    checkinEnabledSaving: true,
    checkinEnabledPrevious: previousCheckinEnabled,
    checkinEnabledRequested: checkinEnabled,
    checkinEnabledReason: reason,
    checkinEnabledMessage: checkinEnabled
      ? '正在改为可签到'
      : '正在改为不可签到',
    responseSummary: appendResponseSummaryParts(
      currentResult.responseSummary,
      statusAuditSummary,
    ),
  });
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result: savingResult,
  });

  let response;
  try {
    response = await requestSourcePageCheckinEnabledUpdate({
      job,
      channel,
      baseUrl: context.baseUrl,
      checkinEnabled,
      reason,
    });
  } catch (error) {
    response = {
      success: false,
      message: error?.message || '保存可签到状态失败',
    };
  }
  if (response?.success === true) {
    channel.canCheckin = checkinEnabled;
  }
  const updatedResult = upsertChannelResult({
    ...savingResult,
    checkinEnabledPrevious: previousCheckinEnabled,
    checkinEnabledRequested: checkinEnabled,
    checkinEnabledReason: reason,
    checkinEnabledChanged: response?.success === true,
    checkinEnabled:
      response?.success === true
        ? checkinEnabled
        : savingResult.checkinEnabled,
    checkinEnabledSaving: false,
    checkinEnabledMessage:
      response?.success === true
        ? reason === 'batch_success'
          ? '\u6279\u91cf\u7b7e\u5230\u6210\u529f\uff0c\u5df2\u81ea\u52a8\u6539\u4e3a\u53ef\u7b7e\u5230'
          : response?.message ||
            (checkinEnabled
              ? '\u5df2\u6539\u4e3a\u53ef\u7b7e\u5230'
              : '\u5df2\u6539\u4e3a\u4e0d\u53ef\u7b7e\u5230')
        : response?.message || '\u4fdd\u5b58\u53ef\u7b7e\u5230\u72b6\u6001\u5931\u8d25',
  });
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result: updatedResult,
  });
  await appendLog(
    response?.success === true ? 'info' : 'error',
    updatedResult.checkinEnabledMessage,
    {
      channelId: channel.id,
      baseUrl: context.baseUrl,
      checkinEnabled,
      reason,
    },
  );
  return {
    ...response,
    result: updatedResult,
  };
};

const updateChannelCheckinEnabled = (
  job,
  channelIndex,
  checkinEnabled,
  reason = 'manual',
) => {
  const channel = job?.channels?.[channelIndex];
  const key = `${job?.id || ''}:${channel?.id || channelIndex}`;
  const active = activeChannelStatusOperations.get(key);
  if (active) {
    if (active.checkinEnabled === checkinEnabled) {
      return active.promise;
    }
    const promise = active.promise
      .catch(() => null)
      .then(() =>
        performChannelCheckinEnabledUpdate(
          job,
          channelIndex,
          checkinEnabled,
          reason,
        ),
      )
      .finally(() => {
        const current = activeChannelStatusOperations.get(key);
        if (current?.promise === promise) {
          activeChannelStatusOperations.delete(key);
        }
      });
    activeChannelStatusOperations.set(key, { checkinEnabled, promise });
    return promise;
  }
  const promise = performChannelCheckinEnabledUpdate(
    job,
    channelIndex,
    checkinEnabled,
    reason,
  ).finally(() => {
    const current = activeChannelStatusOperations.get(key);
    if (current?.promise === promise) {
      activeChannelStatusOperations.delete(key);
    }
  });
  activeChannelStatusOperations.set(key, { checkinEnabled, promise });
  return promise;
};

const closeActiveTab = async () => {
  await hydrateRuntimeState();
  const tabId = runtimeState.activeTabId;
  if (tabId === null || tabId === undefined) {
    return;
  }
  runtimeState.activeTabId = null;
  await chrome.tabs.remove(tabId).catch(() => {});
};

const registerDirectAbortController = () => {
  if (typeof AbortController !== 'function') {
    return null;
  }
  if (!(runtimeState.activeDirectAbortControllers instanceof Set)) {
    runtimeState.activeDirectAbortControllers = new Set();
  }
  const controller = new AbortController();
  runtimeState.activeDirectAbortControllers.add(controller);
  runtimeState.activeDirectAbortController = controller;
  return controller;
};

const unregisterDirectAbortController = (controller) => {
  if (!controller) {
    return;
  }
  if (runtimeState.activeDirectAbortControllers instanceof Set) {
    runtimeState.activeDirectAbortControllers.delete(controller);
  }
  if (runtimeState.activeDirectAbortController === controller) {
    runtimeState.activeDirectAbortController =
      runtimeState.activeDirectAbortControllers instanceof Set
        ? [...runtimeState.activeDirectAbortControllers].at(-1) || null
        : null;
  }
};

const abortActiveDirectRequests = () => {
  runtimeState.activeDirectAbortController?.abort();
  if (runtimeState.activeDirectAbortControllers instanceof Set) {
    runtimeState.activeDirectAbortControllers.forEach((controller) => {
      controller?.abort();
    });
    runtimeState.activeDirectAbortControllers.clear();
  }
  runtimeState.activeDirectAbortController = null;
};

const closeActiveSilentTabs = async () => {
  const tabIds = [...activeSilentPageRuns.keys()].filter(Number.isInteger);
  activeSilentPageRuns.clear();
  await Promise.all(
    tabIds.map((tabId) => chrome.tabs.remove(tabId).catch(() => {})),
  );
};

const waitForTabComplete = (tabId, timeoutMs = LOAD_TIMEOUT_MS) => {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.tabs.onRemoved.removeListener(removeListener);
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId !== tabId || changeInfo.status !== 'complete') {
        return;
      }
      finish(true);
    };
    const removeListener = (removedTabId) => {
      if (removedTabId === tabId) {
        finish(false);
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.onRemoved.addListener(removeListener);
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) {
        finish(false);
        return;
      }
      if (tab?.status === 'complete') {
        finish(true);
      }
    });
  });
};

const getTab = (tabId) => {
  return new Promise((resolve) => {
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(tab || null);
    });
  });
};

const waitForTabUrl = (tabId, predicate, timeoutMs = LOAD_TIMEOUT_MS) => {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (tab) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.tabs.onRemoved.removeListener(removeListener);
      resolve(tab || null);
    };
    const inspect = (tab) => {
      if (tab?.url && predicate(tab.url, tab)) {
        finish(tab);
      }
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const listener = (updatedTabId, changeInfo, tab) => {
      if (updatedTabId !== tabId) {
        return;
      }
      inspect({ ...tab, url: changeInfo.url || tab?.url });
    };
    const removeListener = (removedTabId) => {
      if (removedTabId === tabId) {
        finish(null);
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.onRemoved.addListener(removeListener);
    getTab(tabId).then(inspect);
  });
};

const openOrNavigateTab = async (url) => {
  const tab = await chrome.tabs.create({ url, active: true });
  await waitForTabComplete(tab.id);
  return tab;
};

const openCheckinTab = async (url) => {
  await hydrateRuntimeState();
  const tab = await chrome.tabs.create({ url, active: true });
  runtimeState.activeTabId = tab.id;
  await waitForTabComplete(tab.id);
  return tab;
};

const ensureTabOnCheckinPage = async (
  tabId,
  origin,
  checkinUrl,
  checkinPath = PERSONAL_PATH,
  attempts = 2,
  options = {},
) => {
  const active = options.active !== false;
  const targetUrl =
    checkinUrl || `${origin}${normalizeCheckinPath(checkinPath)}`;
  const targetOrigin = getOrigin(targetUrl) || origin;
  const parsedTarget = parseUrl(targetUrl);
  const targetPath =
    parsedTarget?.pathname || normalizeCheckinPath(checkinPath);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const currentTab = await getTab(tabId).catch(() => null);
    const currentUrl = currentTab?.url || '';
    const currentParsed = parseUrl(currentUrl);
    if (
      currentParsed?.origin === targetOrigin &&
      isCheckinPathname(currentParsed.pathname, targetPath)
    ) {
      return {
        ok: true,
        currentUrl,
        currentPath: currentParsed.pathname,
      };
    }

    await chrome.tabs
      .update(tabId, {
        url: targetUrl,
        active,
      })
      .catch(() => null);
    await waitForTabComplete(tabId).catch(() => false);
    await sleep(1000);
  }

  const finalTab = await getTab(tabId).catch(() => null);
  const finalUrl = finalTab?.url || '';
  const finalParsed = parseUrl(finalUrl);
  return {
    ok: false,
    currentUrl: finalUrl,
    currentPath: finalParsed?.pathname || '',
  };
};

const prepareKnownCheckinUi = async (tabId, origin) => {
  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  if (!CHECKIN_NAVIGATION_HOSTS.has(hostname)) {
    return { prepared: false, summary: '' };
  }

  const inspectAndActivate = async () =>
    runPageScript(
      tabId,
      [{ origin }],
      ({ origin }) => {
        if (window.location.origin !== origin) {
          return { ready: false, clicked: false, reason: 'origin_mismatch' };
        }
        const isVisible = (element) => {
          if (!element) {
            return false;
          }
          const style = window.getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            Number(style.opacity || 1) !== 0 &&
            rect.width > 0 &&
            rect.height > 0
          );
        };
        const getText = (element) =>
          Array.from(
            new Set(
              [
                element?.innerText,
                element?.textContent,
                element?.value,
                element?.getAttribute?.('aria-label'),
                element?.getAttribute?.('title'),
              ]
                .map((value) =>
                  String(value || '')
                    .replace(/\s+/g, ' ')
                    .trim(),
                )
                .filter(Boolean),
            ),
          ).join(' ');
        const bodyText = String(document.body?.innerText || '')
          .replace(/\s+/g, ' ')
          .trim();
        const hasCheckinModule =
          /每日签到/i.test(bodyText) &&
          /今日未签到|今日已签到|预计|连续|最长连续|签到日|下次刷新/i.test(
            bodyText,
          );
        if (hasCheckinModule) {
          return { ready: true, clicked: false, reason: 'module_ready' };
        }
        const navigationScopes = [
          ...document.querySelectorAll(
            'header, nav, [role="navigation"], .navbar, .navigation',
          ),
        ].filter(isVisible);
        const navigationTargets = navigationScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll(
              'a, button, [role="button"], input[type="button"]',
            ),
          ])
          .filter(isVisible)
          .filter((element, index, list) => list.indexOf(element) === index)
          .filter((element) =>
            /^(?:每日)?签到$/i.test(getText(element).replace(/\s+/g, '')),
          );
        if (navigationTargets.length !== 1) {
          return {
            ready: false,
            clicked: false,
            reason: navigationTargets.length
              ? 'ambiguous_navigation'
              : 'navigation_missing',
          };
        }
        const target = navigationTargets[0];
        target.scrollIntoView({
          block: 'center',
          inline: 'center',
        });
        const eventOptions = { bubbles: true, cancelable: true, view: window };
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
          try {
            target.dispatchEvent(new MouseEvent(type, eventOptions));
          } catch (error) {
            // Fall through to the native click below.
          }
        });
        target.click();
        return {
          ready: false,
          clicked: true,
          reason: 'checkin_navigation_clicked',
        };
      },
    );

  let result = null;
  let clicked = false;
  const activateUntilReady = async (attempts) => {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      result = await inspectAndActivate().catch(() => null);
      clicked = clicked || result?.clicked === true;
      if (result?.ready) {
        return true;
      }
      await sleep(700);
    }
    return false;
  };

  if (await activateUntilReady(6)) {
    return {
      prepared: true,
      summary: clicked
        ? 'page_ui_prepare=navigation_clicked'
        : 'page_ui_prepare=module_ready',
    };
  }

  await chrome.tabs.reload(tabId).catch(() => null);
  await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
  await sleep(700);
  const readyAfterReload = await activateUntilReady(6);
  return {
    prepared: readyAfterReload,
    summary: readyAfterReload
      ? clicked
        ? 'page_ui_prepare=navigation_clicked'
        : 'page_ui_prepare=reloaded_and_ready'
      : `page_ui_prepare=${result?.reason || 'reload_unresolved'}`,
  };
};

const prepareJianzhileCaptchaUi = async (tabId, origin) => {
  const result = await runPageScript(
    tabId,
    [{ origin }],
    async ({ origin }) => {
      if (window.location.origin !== origin) {
        return {
          status: 'not_on_target',
          message: `当前页面不在目标站点：${window.location.origin}`,
        };
      }

      const getText = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean),
          ),
        ).join(' ');
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const hasCaptcha = () =>
        [
          ...document.querySelectorAll(
            [
              '[role="dialog"]',
              '[class*="captcha" i]',
              '[id*="captcha" i]',
              '[class*="verification" i]',
              '[id*="verification" i]',
              'iframe[src*="captcha" i]',
              'iframe[title*="captcha" i]',
            ].join(', '),
          ),
        ]
          .filter(isVisible)
          .some((element) =>
            /验证码|安全验证|人机验证|captcha|verification|challenge|turnstile|security/i.test(
              [
                getText(element),
                element.getAttribute?.('class'),
                element.getAttribute?.('id'),
                element.getAttribute?.('title'),
                element.getAttribute?.('src'),
              ]
                .filter(Boolean)
                .join(' '),
            ),
          );
      const clickElement = (element) => {
        element.scrollIntoView({ block: 'center', inline: 'center' });
        const eventOptions = {
          bubbles: true,
          cancelable: true,
          view: window,
        };
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
          try {
            element.dispatchEvent(new MouseEvent(type, eventOptions));
          } catch (error) {
            // Fall through to the native click below.
          }
        });
        element.click();
      };

      if (hasCaptcha()) {
        return {
          status: 'manual_required',
          message: '已打开验证码窗口，请输入验证码并完成验证后点继续',
          clicked: false,
        };
      }

      const candidates = [
        ...document.querySelectorAll(
          'button, [role="button"], input[type="button"], input[type="submit"]',
        ),
      ]
        .filter(isVisible)
        .filter((element) => {
          const text = getText(element);
          return (
            /立即签到|签到|打卡/i.test(text) &&
            !/今日已签到|已签到|加载中|loading/i.test(text) &&
            !element.disabled &&
            element.getAttribute('aria-disabled') !== 'true' &&
            !element.closest?.(
              'header, nav, [role="navigation"], .navbar, .navigation',
            )
          );
        });
      const target =
        candidates.find((element) => /立即签到/i.test(getText(element))) ||
        candidates[0] ||
        null;
      if (!target) {
        return {
          status: 'button_missing',
          message: '未找到 jianzhile.vip 的立即签到按钮',
          clicked: false,
        };
      }

      clickElement(target);
      const deadline = Date.now() + 3500;
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (hasCaptcha()) {
          return {
            status: 'manual_required',
            message:
              '已点击立即签到并打开验证码窗口，请输入验证码并完成验证后点继续',
            clicked: true,
          };
        }
      }

      return {
        status: 'clicked',
        message: '已点击 jianzhile.vip 的立即签到按钮',
        clicked: true,
      };
    },
  );
  return result?.result || result || null;
};

const clickTargetLoginEntry = async (tabId, origin) => {
  const clickResult = await runPageScript(
    tabId,
    [{ origin }],
    ({ origin }) => {
      if (window.location.origin !== origin) {
        return {
          clicked: false,
          reason: 'origin_mismatch',
          currentUrl: window.location.href,
        };
      }

      const getText = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) =>
                String(value || '')
                  .replace(/\s+/g, ' ')
                  .trim(),
              )
              .filter(Boolean),
          ),
        ).join(' ');
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const hasCheckinContext = (text) =>
        /(?:\u7b7e\u5230|\u6253\u5361|\u9886\u53d6|\u62bd\u53d6|\u62bd\u5956|check\s*-?\s*in|claim|reward|daily)/i.test(
          text,
        );
      const hasLoginContext = (text) =>
        /(?:\u767b\u5f55|\u767b\u9304|log\s*in|sign\s*in|login)/i.test(text);
      const isLinuxDoLoginEntry = (element) => {
        const text = getText(element);
        const hasLinuxDoIcon = Boolean(
          element.querySelector?.('#linuxdo_icon, [data-name="linuxdo_icon"]'),
        );
        return (
          hasLinuxDoIcon ||
          (/Linux\s*\.?\s*DO/i.test(text) &&
            /(?:\u767b\u5f55|\u767b\u9304|\u6ce8\u518c|\u7ee7\u7eed|log\s*in|sign\s*in|register|continue)/i.test(
              text,
            ))
        );
      };
      const isLoginEntry = (element) => {
        const text = getText(element);
        const href = String(element.getAttribute?.('href') || '');
        const marker = [
          element.id,
          element.name,
          element.getAttribute?.('data-testid'),
          element.getAttribute?.('data-test-id'),
          element.getAttribute?.('aria-controls'),
          element.className,
        ]
          .filter(Boolean)
          .join(' ');
        const closestText = getText(
          element.closest?.('section, main, article, form, div') || element,
        );
        const combined = `${text} ${href} ${marker} ${closestText}`;
        const normalizedCombined = combined.replace(/[_-]+/g, ' ');
        const loginForAction =
          hasLoginContext(`${text} ${marker}`) &&
          hasCheckinContext(`${text} ${marker} ${closestText}`);
        const loginHrefForAction =
          /\/(?:login|sign-?in)(?:[/?#]|$)/i.test(href) &&
          hasCheckinContext(`${text} ${marker} ${closestText}`);
        const loginEntryMarker =
          /\blogin\b/i.test(normalizedCombined) &&
          /\b(?:checkin|check\s*in|sign|claim|reward|daily|entry)\b/i.test(
            normalizedCombined,
          );
        return (
          (isLinuxDoLoginEntry(element) ||
            loginForAction ||
            loginHrefForAction ||
            loginEntryMarker) &&
          !/(?:\u9000\u51fa\u767b\u5f55|log\s*out|logout)/i.test(combined) &&
          !element.disabled &&
          element.getAttribute('aria-disabled') !== 'true'
        );
      };
      const candidates = [
        ...document.querySelectorAll(
          'button, [role="button"], a, input[type="button"], input[type="submit"]',
        ),
      ]
        .filter(isVisible)
        .filter((element, index, list) => list.indexOf(element) === index);
      const target =
        candidates.find(isLinuxDoLoginEntry) ||
        candidates.find((element) =>
          /(?:\u767b\u5f55|\u767b\u9304).{0,10}(?:\u7b7e\u5230|\u6253\u5361|\u9886\u53d6|\u62bd\u53d6|\u62bd\u5956)/i.test(
            getText(element),
          ),
        ) ||
        candidates.find(isLoginEntry) ||
        null;
      if (!target) {
        return {
          clicked: false,
          reason: 'login_entry_missing',
          currentUrl: window.location.href,
        };
      }
      target.scrollIntoView({ block: 'center', inline: 'center' });
      const eventOptions = { bubbles: true, cancelable: true, view: window };
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
        try {
          target.dispatchEvent(new MouseEvent(type, eventOptions));
        } catch (error) {
          // Fall through to the native click below.
        }
      });
      target.click();
      return {
        clicked: true,
        text: getText(target),
        currentUrl: window.location.href,
      };
    },
  ).catch(() => null);

  if (!clickResult?.clicked) {
    return clickResult || { clicked: false, reason: 'click_failed' };
  }

  const landingTab = await waitForTabUrl(
    tabId,
    (url) => {
      const current = parseUrl(url);
      return Boolean(
        current &&
          (current.hostname === LINUXDO_HOST ||
            current.hostname === DC_MIAUTH_HOST ||
            current.origin !== origin ||
            isLoginPathname(current.pathname || '') ||
            isPersonalPathname(current.pathname || '') ||
            current.pathname.startsWith('/oauth/linuxdo')),
      );
    },
    10000,
  ).catch(() => null);
  await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
  await sleep(600);
  const currentTab = await getTab(tabId).catch(() => null);
  return {
    ...clickResult,
    navigated: Boolean(landingTab),
    currentUrl: currentTab?.url || clickResult.currentUrl || '',
  };
};

const parseJsonResponseBody = async (response) => {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    return { raw: text };
  }
};

const buildDirectUrl = (origin, path, query = '') => {
  const url = new URL(path, origin);
  if (query) {
    url.search = query;
  }
  return url.toString();
};

const requestDirectJson = async (
  origin,
  path,
  {
    method = 'GET',
    query = '',
    body = undefined,
    headers = {},
    signal = undefined,
    authContext = null,
    cookieBridge = false,
  } = {},
) => {
  const requestHeaders = {
    Accept: 'application/json, text/plain, */*',
    ...headers,
  };
  const cachedUserId = normalizeUserId(authContext?.userId);
  const cachedAuthorization = normalizeAuthorization(authContext?.authorization);
  if (
    cachedAuthorization &&
    !requestHeaders.Authorization &&
    !requestHeaders.authorization
  ) {
    requestHeaders.Authorization = cachedAuthorization;
  }
  if (
    cachedUserId &&
    !requestHeaders['New-Api-User'] &&
    !requestHeaders['New-API-User']
  ) {
    requestHeaders['New-API-User'] = cachedUserId;
  }
  const fetchOptions = {
    method,
    credentials: 'include',
    headers: requestHeaders,
  };
  if (signal) {
    fetchOptions.signal = signal;
  }
  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const requestUrl = buildDirectUrl(origin, path, query);
  const request = async () => {
    const response = await fetch(requestUrl, fetchOptions);
    return {
      httpStatus: response.status,
      ok: response.ok,
      body: await parseJsonResponseBody(response),
      authSource:
        cachedUserId || cachedAuthorization
          ? authContext?.source || 'cached_auth_context'
          : '',
    };
  };
  if (cookieBridge || usesCookieBridgeAuth(authContext)) {
    const bridged = await executeCookieBridgedRequest(requestUrl, request);
    if (bridged.applied && bridged.response) {
      return {
        ...bridged.response,
        cookieBridgeApplied: true,
        cookieBridgeSummary: bridged.summary,
      };
    }
    const response = await request();
    return {
      ...response,
      cookieBridgeApplied: false,
      cookieBridgeSummary: bridged.summary,
    };
  }
  return request();
};

const extractDirectAuthContextFromSelfBody = (body) => {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const objects = [
    body?.data,
    body?.data?.user,
    body?.data?.user_info,
    body?.data?.profile,
    body?.user,
    body,
  ].filter((item) => item && typeof item === 'object');
  for (const item of objects) {
    const userId =
      normalizeUserId(item.id) ||
      normalizeUserId(item.user_id) ||
      normalizeUserId(item.userId) ||
      normalizeUserId(item.uid);
    const authorization =
      normalizeAuthorization(item.access_token) ||
      normalizeAuthorization(item.accessToken) ||
      normalizeAuthorization(item.token) ||
      normalizeAuthorization(item.authToken) ||
      normalizeAuthorization(item.authorization);
    if (userId || authorization) {
      return {
        userId,
        authorization,
        source: authorization
          ? userId
            ? 'direct_user_self_token'
            : 'direct_user_self_bearer'
          : 'direct_user_self',
      };
    }
  }
  return null;
};

const recoverDirectAuthContextFromSelf = async (
  origin,
  { signal = undefined, authContext = null } = {},
) => {
  let response = null;
  let requestError = null;
  try {
    response = await requestDirectJson(origin, USER_SELF_PATH, {
      signal,
      authContext,
    });
  } catch (error) {
    requestError = error;
  }
  let recovered = extractDirectAuthContextFromSelfBody(response?.body);
  if (recovered && response?.cookieBridgeApplied) {
    recovered = {
      ...recovered,
      source: `${recovered.source}_cookie_bridge`,
    };
  }
  let probeSummary = summarizeAuthProbeResult(response, recovered, requestError);
  if (
    !recovered &&
    !authContext?.authorization &&
    (requestError ||
      response?.httpStatus === 401 ||
      response?.httpStatus === 403)
  ) {
    let bridgedResponse = null;
    let bridgeError = null;
    try {
      bridgedResponse = await requestDirectJson(origin, USER_SELF_PATH, {
        signal,
        authContext,
        cookieBridge: true,
      });
    } catch (error) {
      bridgeError = error;
    }
    const bridgeRecovered = extractDirectAuthContextFromSelfBody(
      bridgedResponse?.body,
    );
    probeSummary = appendResponseSummaryParts(
      probeSummary,
      summarizeAuthProbeResult(
        bridgedResponse,
        bridgeRecovered,
        bridgeError,
      ),
    );
    if (bridgeRecovered) {
      response = bridgedResponse;
      recovered = {
        ...bridgeRecovered,
        source: bridgedResponse?.cookieBridgeApplied
          ? `${bridgeRecovered.source}_cookie_bridge`
          : bridgeRecovered.source,
      };
      requestError = null;
    }
  }
  if (!recovered) {
    return {
      userId: '',
      authorization: '',
      source: '',
      cachedAt: 0,
      recovered: false,
      probeSummary,
    };
  }
  const merged = {
    userId: recovered.userId,
    authorization: recovered.authorization,
    source: recovered.source,
    cachedAt: Date.now(),
    recovered: true,
    probeSummary,
  };
  await rememberTargetAuthContext(origin, merged).catch(() => {});
  return merged;
};

const getResponseMessage = (response) => {
  const body = response?.body || {};
  return String(
    body?.message ||
      body?.msg ||
      body?.error ||
      body?.data?.message ||
      body?.data?.msg ||
      '',
  ).trim();
};

const isUnauthenticatedResponse = (response) => {
  const message = getResponseMessage(response);
  return (
    response?.httpStatus === 401 ||
    response?.httpStatus === 403 ||
    /\u767b\u5f55|login|unauthorized|unauthenticated|access token|\u65e0\u6743/i.test(
      message,
    )
  );
};

const hasUnauthenticatedExecutionResult = (result) => {
  return [
    result?.postResponse,
    result?.statusResponse,
    result?.finalStatus,
    result?.adapterResponse,
    result?.challengeResponse,
  ].some((response) => isUnauthenticatedResponse(response));
};

const isUnsupportedDirectResponse = (response) => {
  const message = getResponseMessage(response);
  return (
    response?.httpStatus === 404 ||
    response?.httpStatus === 405 ||
    /not found|unsupported|method not allowed|未接入|未实现|不支持|旧.*链路.*关闭|接口.*关闭|接口.*不可用|service unavailable|not available|not implemented/i.test(
      message,
    )
  );
};

const isDisabledCheckinMessage = (message) => {
  return /签到功能未启用|签到.*未开启|未启用签到|未开启签到|check-?in.*disabled|disabled.*check-?in/i.test(
    message || '',
  );
};

const isExplicitCheckinSuccessBody = (body) => {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const message = getResponseMessage({ body });
  if (
    body.success === false ||
    isDisabledCheckinMessage(message) ||
    /签到失败|领取失败|请求失败|未成功|错误|未接入|未实现|不支持|旧.*链路.*关闭|接口.*关闭|接口.*不可用|check[\s_-]?in failed|request failed|not available|not implemented|unsupported/i.test(
      message,
    )
  ) {
    return false;
  }
  return (
    body.success === true ||
    body.code === 0 ||
    body.code === '0' ||
    isCheckedInToday(body) ||
    extractRewardInfoFromBody(body) !== null ||
    /签到成功|签到完成|打卡成功|领取成功|check[\s_-]?in success|checked in successfully|^success$/i.test(
      message,
    )
  );
};

const shouldRequireManualFromMessage = (message) => {
  return /\u9a8c\u8bc1|\u9a8c\u8bc1\u7801|captcha|hcaptcha|turnstile|shield|security|pow|\u673a\u5668\u4eba/i.test(
    message || '',
  );
};

const buildPageFallbackResult = (
  message,
  {
    adapter = '',
    method = 'direct_api',
    statusResponse = null,
    postResponse = null,
  } = {},
) => {
  return {
    status: 'page_fallback',
    fallbackToPage: true,
    message:
      message ||
      '\u540e\u53f0\u63a5\u53e3\u7b7e\u5230\u672a\u786e\u8ba4\u6210\u529f\uff0c\u56de\u9000\u5230\u9875\u9762\u6d41\u7a0b',
    checkinMethod: method,
    checkinAdapter: adapter,
    statusResponse,
    postResponse,
  };
};

const isCheckedInToday = (body) => {
  const data =
    body?.data && typeof body.data === 'object' ? body.data : body || {};
  const today = getTodayInTimezone();
  const checkinDate = String(
    data?.checkin_date || body?.checkin_date || '',
  ).slice(0, 10);
  return (
    [data?.stats?.checked_in_today, data?.checked_in_today, data?.today_checked_in, data?.is_checked_in, data?.checked, data?.checked_in].some(
      (value) => value === true || value === 1 || value === 'true' || value === '1',
    ) ||
    checkinDate === today
  );
};

const interpretDirectCheckinPost = (
  postResponse,
  {
    adapter,
    method,
    successWhen = isExplicitCheckinSuccessBody,
    statusResponse = null,
  },
) => {
  const postBody = postResponse?.body || {};
  const postMessage = getResponseMessage(postResponse);
  const reward = extractRewardInfoFromResponses(postResponse, statusResponse);

  if (isUnauthenticatedResponse(postResponse)) {
    return buildPageFallbackResult(
      postMessage ||
        '\u76ee\u6807\u7ad9\u70b9\u9700\u8981\u9875\u9762\u767b\u5f55\u4e0a\u4e0b\u6587',
      { adapter, method, statusResponse, postResponse },
    );
  }
  if (isUnsupportedDirectResponse(postResponse)) {
    return buildPageFallbackResult(
      postMessage ||
        '\u8be5\u7ad9\u70b9\u4e0d\u652f\u6301\u6b64\u76f4\u8fde\u63a5\u53e3',
      { adapter, method, statusResponse, postResponse },
    );
  }
  if (isDisabledCheckinMessage(postMessage)) {
    return {
      status: 'disabled',
      message:
        postMessage || '\u5f53\u524d\u7ad9\u70b9\u672a\u5f00\u542f\u7b7e\u5230',
      checkinMethod: method,
      checkinAdapter: adapter,
      statusResponse,
      postResponse,
    };
  }
  if (successWhen(postBody)) {
    return {
      status: 'success',
      message: postMessage || buildDirectSuccessMessage(reward),
      checkinMethod: method,
      checkinAdapter: adapter,
      reward,
      statusResponse,
      postResponse,
    };
  }
  if (/\u4eca\u65e5\u5df2\u7b7e|\u5df2\u7b7e|already/i.test(postMessage)) {
    return {
      status: 'already',
      message: postMessage || '\u4eca\u65e5\u5df2\u7b7e',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward,
      statusResponse,
      postResponse,
    };
  }
  if (shouldRequireManualFromMessage(postMessage)) {
    return buildPageFallbackResult(
      postMessage ||
        '\u68c0\u6d4b\u5230\u4eba\u673a\u9a8c\u8bc1\uff0c\u56de\u9000\u5230\u9875\u9762\u5904\u7406',
      { adapter, method, statusResponse, postResponse },
    );
  }
  return buildPageFallbackResult(
    postMessage ||
      '\u76f4\u63a5\u7b7e\u5230\u8fd4\u56de\u672a\u786e\u8ba4\u6210\u529f\uff0c\u56de\u9000\u5230\u9875\u9762\u6d41\u7a0b',
    { adapter, method, statusResponse, postResponse },
  );
};

const runStandardDirectCheckin = async (
  origin,
  month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('newapi-standard', authContext);
  const method = 'direct_api';
  const statusResponse = await requestDirectJson(origin, STATUS_PATH, {
    query: `month=${encodeURIComponent(month)}`,
    signal,
    authContext,
  });
  const statusBody = statusResponse?.body || {};
  const statusMessage = getResponseMessage(statusResponse);

  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      statusMessage ||
        '\u76ee\u6807\u7ad9\u70b9\u9700\u8981\u9875\u9762\u767b\u5f55\u4e0a\u4e0b\u6587',
      { adapter, method, statusResponse },
    );
  }
  if (isUnsupportedDirectResponse(statusResponse)) {
    return buildPageFallbackResult(
      statusMessage ||
        '\u8be5\u7ad9\u70b9\u6ca1\u6709\u6807\u51c6\u7b7e\u5230\u63a5\u53e3',
      { adapter, method, statusResponse },
    );
  }
  if (isDisabledCheckinMessage(statusMessage)) {
    return {
      status: 'disabled',
      message:
        statusMessage || '\u5f53\u524d\u7ad9\u70b9\u672a\u5f00\u542f\u7b7e\u5230',
      checkinMethod: method,
      checkinAdapter: adapter,
      statusResponse,
    };
  }
  if (statusBody?.success === false) {
    if (shouldRequireManualFromMessage(statusMessage)) {
      return buildPageFallbackResult(statusMessage, {
        adapter,
        method,
        statusResponse,
      });
    }
  }
  if (isCheckedInToday(statusBody)) {
    const reward = extractRewardInfoFromResponses(statusResponse);
    return {
      status: 'already',
      message: '\u4eca\u65e5\u5df2\u7b7e',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward,
      statusResponse,
    };
  }

  const postResponse = await requestDirectJson(origin, CHECKIN_PATH, {
    method: 'POST',
    signal,
    authContext,
  }).catch((error) => ({
    httpStatus: 0,
    ok: false,
    body: { message: error?.message || String(error) },
  }));
  const interpreted = interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse,
  });
  if (interpreted.status !== 'page_fallback') {
    return interpreted;
  }

  const finalStatus = await requestDirectJson(origin, STATUS_PATH, {
    query: `month=${encodeURIComponent(month)}`,
    signal,
    authContext,
  }).catch(() => null);
  if (isCheckedInToday(finalStatus?.body)) {
    const reward = extractRewardInfoFromResponses(
      postResponse,
      finalStatus,
      statusResponse,
    );
    return {
      status: 'success',
      message: buildDirectSuccessMessage(reward),
      checkinMethod: method,
      checkinAdapter: adapter,
      reward,
      statusResponse,
      postResponse,
      finalStatus,
    };
  }
  return {
    ...interpreted,
    finalStatus,
  };
};

const runAnyrouterDirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('anyrouter-sign-in', authContext);
  const method = 'custom_api';
  const postResponse = await requestDirectJson(origin, '/api/user/sign_in', {
    method: 'POST',
    signal,
    authContext,
  });
  return interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
  });
};

const runBmapiDirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('bmapi-v1-checkin', authContext);
  const method = 'custom_api';
  const statusResponse = await requestDirectJson(
    origin,
    '/api/v1/checkin/status',
    {
      query: `timezone=${encodeURIComponent(DIRECT_CHECKIN_TIMEZONE)}`,
      signal,
      authContext,
    },
  ).catch(() => null);
  const postResponse = await requestDirectJson(origin, '/api/v1/checkin', {
    method: 'POST',
    signal,
    authContext,
  });
  return interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse,
  });
};

const runK40DirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('k40-v1-check-in', authContext);
  const method = 'custom_api';
  const statusResponse = await requestDirectJson(
    origin,
    '/api/v1/check-in/status',
    {
      query: `timezone=${encodeURIComponent(DIRECT_CHECKIN_TIMEZONE)}`,
      signal,
      authContext,
    },
  ).catch(() => null);
  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      getResponseMessage(statusResponse) || '目标站点需要页面登录上下文',
      { adapter, method, statusResponse },
    );
  }
  if (isCheckedInToday(statusResponse?.body)) {
    return {
      status: 'already',
      message: '今日已签',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward: extractRewardInfoFromResponses(statusResponse),
      statusResponse,
    };
  }
  const postResponse = await requestDirectJson(origin, '/api/v1/check-in', {
    method: 'POST',
    signal,
    authContext,
  });
  return interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse,
  });
};

const runRanmengDirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('ranmeng-daily-checkin', authContext);
  const method = 'custom_api';
  const statusResponse = await requestDirectJson(
    origin,
    '/api/v1/user/daily-checkin',
    {
      query: `timezone=${encodeURIComponent(DIRECT_CHECKIN_TIMEZONE)}`,
      signal,
      authContext,
    },
  ).catch(() => null);
  const challengeResponse = await requestDirectJson(
    origin,
    '/api/v1/user/daily-checkin/challenge',
    {
      method: 'POST',
      signal,
      authContext,
    },
  );
  if (
    challengeResponse?.body?.code !== 0 &&
    challengeResponse?.body?.success !== true
  ) {
    return buildPageFallbackResult(
      getResponseMessage(challengeResponse) ||
        '\u7b7e\u5230\u6311\u6218\u63a5\u53e3\u672a\u8fd4\u56de\u6210\u529f',
      { adapter, method, statusResponse },
    );
  }
  const waitSeconds = Number(
    challengeResponse?.body?.data?.wait_seconds ||
      challengeResponse?.body?.data?.waitSeconds ||
      0,
  );
  if (Number.isFinite(waitSeconds) && waitSeconds > 0) {
    await sleep(Math.min(waitSeconds * 1000 + 300, 12000));
  }
  const postResponse = await requestDirectJson(
    origin,
    '/api/v1/user/daily-checkin',
    {
      method: 'POST',
      signal,
      authContext,
    },
  );
  return {
    ...interpretDirectCheckinPost(postResponse, {
      adapter,
      method,
      statusResponse,
      successWhen: isExplicitCheckinSuccessBody,
    }),
    challengeResponse,
  };
};

const sha256Hex = async (value) => {
  if (!globalThis.crypto?.subtle || typeof TextEncoder !== 'function') {
    throw new Error('当前浏览器不支持签到签名计算');
  }
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(value || '')),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

const runSignedNonceDirectCheckin = async (
  origin,
  month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel(
    'signed-nonce-checkin',
    authContext,
  );
  const method = 'custom_api';
  const statusResponse = await requestDirectJson(origin, STATUS_PATH, {
    query: `month=${encodeURIComponent(month)}`,
    signal,
    authContext,
  });
  const statusBody = statusResponse?.body || {};
  const statusMessage = getResponseMessage(statusResponse);
  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      statusMessage || '目标站点需要页面登录上下文',
      { adapter, method, statusResponse },
    );
  }
  if (isCheckedInToday(statusBody)) {
    return {
      status: 'already',
      message: '今日已签',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward: extractRewardInfoFromResponses(statusResponse),
      statusResponse,
    };
  }
  if (
    shouldRequireManualFromMessage(statusMessage) ||
    statusBody?.data?.turnstile_required === true ||
    statusBody?.data?.captcha_required === true
  ) {
    return buildPageFallbackResult(
      statusMessage || '目标站点本次签到需要人工验证',
      { adapter, method, statusResponse },
    );
  }
  const nonce = String(
    statusBody?.data?.checkin_nonce ||
      statusBody?.data?.nonce ||
      statusBody?.checkin_nonce ||
      '',
  ).trim();
  const userId = normalizeUserId(
    authContext?.userId ||
      statusBody?.data?.user_id ||
      statusBody?.data?.userId ||
      statusBody?.user_id,
  );
  if (!nonce || !userId) {
    return buildPageFallbackResult(
      !nonce ? '签到状态未返回签名随机数' : '缺少生成签到签名所需的用户 ID',
      { adapter, method, statusResponse },
    );
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await sha256Hex(`${userId}:${timestamp}:${nonce}`);
  const postResponse = await requestDirectJson(origin, CHECKIN_PATH, {
    method: 'POST',
    headers: {
      'X-Checkin-Timestamp': String(timestamp),
      'X-Checkin-Signature': signature,
    },
    signal,
    authContext,
  });
  return interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse,
  });
};

const runDenxioDirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel(
    'denxio-sponsor-checkin',
    authContext,
  );
  const method = 'custom_api';
  const timezoneQuery = `timezone=${encodeURIComponent(
    DIRECT_CHECKIN_TIMEZONE,
  )}`;
  const statusResponse = await requestDirectJson(
    origin,
    '/api/v1/tbe-sponsor-checkin/status',
    {
      query: timezoneQuery,
      signal,
      authContext,
    },
  ).catch(() => null);
  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      getResponseMessage(statusResponse) || '目标站点需要页面登录上下文',
      { adapter, method, statusResponse },
    );
  }
  if (
    isCheckedInToday(statusResponse?.body) ||
    /今日已签|already/i.test(getResponseMessage(statusResponse))
  ) {
    return {
      status: 'already',
      message: getResponseMessage(statusResponse) || '今日已签',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward: extractRewardInfoFromResponses(statusResponse),
      statusResponse,
    };
  }
  const beginResponse = await requestDirectJson(
    origin,
    '/api/v1/tbe-sponsor-checkin/normal/begin',
    {
      method: 'POST',
      query: timezoneQuery,
      body: { timezone: DIRECT_CHECKIN_TIMEZONE },
      signal,
      authContext,
    },
  );
  if (isUnauthenticatedResponse(beginResponse)) {
    return buildPageFallbackResult(
      getResponseMessage(beginResponse) || '目标站点需要页面登录上下文',
      { adapter, method, statusResponse, postResponse: beginResponse },
    );
  }
  const token = String(
    beginResponse?.body?.data?.token ||
      beginResponse?.body?.token ||
      '',
  ).trim();
  if (!token) {
    return {
      ...buildPageFallbackResult(
        getResponseMessage(beginResponse) ||
          '等待签到接口未返回可领取令牌',
        {
          adapter,
          method,
          statusResponse,
          postResponse: beginResponse,
        },
      ),
      challengeResponse: beginResponse,
    };
  }
  const waitSeconds = Number(
    beginResponse?.body?.data?.wait_seconds ||
      beginResponse?.body?.data?.waitSeconds ||
      beginResponse?.body?.wait_seconds ||
      0,
  );
  if (Number.isFinite(waitSeconds) && waitSeconds > 0) {
    await sleep(Math.min(waitSeconds * 1000 + 500, 20000));
  }
  const claimResponse = await requestDirectJson(
    origin,
    '/api/v1/tbe-sponsor-checkin/normal/claim',
    {
      method: 'POST',
      query: timezoneQuery,
      body: {
        token,
        timezone: DIRECT_CHECKIN_TIMEZONE,
      },
      signal,
      authContext,
    },
  );
  return {
    ...interpretDirectCheckinPost(claimResponse, {
      adapter,
      method,
      statusResponse,
    }),
    challengeResponse: beginResponse,
  };
};

const runCdkDirectCheckin = async (
  origin,
  month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('cdk-wheel-checkin', authContext);
  const method = 'custom_api';
  const requestOrigin =
    parseUrl(origin)?.hostname?.toLowerCase() === 'ai.hybgzs.com'
      ? 'https://cdk.hybgzs.com'
      : origin;
  const statusResponse = await requestDirectJson(
    requestOrigin,
    '/api/wheel/stats',
    {
      signal,
      authContext,
    },
  ).catch(() => null);
  const configResponse = await requestDirectJson(
    requestOrigin,
    '/api/wallet/balance',
    {
      signal,
      authContext,
    },
  ).catch(() => null);
  const spinResponses = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await requestDirectJson(requestOrigin, '/api/wheel', {
      method: 'POST',
      signal,
      authContext,
    });
    spinResponses.push(response);
    const remainingSpins = Number(response?.body?.data?.remainingSpins);
    if (
      response?.body?.success !== true ||
      !Number.isFinite(remainingSpins) ||
      remainingSpins <= 0
    ) {
      break;
    }
  }
  const postResponse = spinResponses[spinResponses.length - 1] || null;
  const rewardResponse =
    spinResponses.find((response) => extractRewardInfoFromResponses(response)) ||
    postResponse;
  const reward = extractRewardInfoFromResponses(...spinResponses);
  const interpreted = interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse: statusResponse || configResponse,
    successWhen: isExplicitCheckinSuccessBody,
  });
  return {
    ...interpreted,
    message: reward ? buildDirectSuccessMessage(reward) : interpreted.message,
    reward: reward || interpreted.reward,
    postResponse,
    adapterResponse: rewardResponse,
    finalStatus: configResponse,
  };
};

const runFengwindDirectCheckin = async (
  _origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel(
    'fengwind-welfare-checkin',
    authContext,
  );
  const method = 'custom_api';
  const requestOrigin = `https://${FENGWIND_WELFARE_HOST}`;
  const statusResponse = await requestDirectJson(
    requestOrigin,
    '/api/checkin/status',
    {
      signal,
      authContext,
    },
  ).catch(() => null);
  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      getResponseMessage(statusResponse) || '福利签到接口需要页面登录上下文',
      { adapter, method, statusResponse },
    );
  }
  if (
    isCheckedInToday(statusResponse?.body) ||
    /今日已签|already|claimed/i.test(getResponseMessage(statusResponse))
  ) {
    return {
      status: 'already',
      message: getResponseMessage(statusResponse) || '今日已签',
      checkinMethod: method,
      checkinAdapter: adapter,
      reward: extractRewardInfoFromResponses(statusResponse),
      statusResponse,
    };
  }
  const postResponse = await requestDirectJson(
    requestOrigin,
    '/api/checkin',
    {
      method: 'POST',
      signal,
      authContext,
    },
  );
  return interpretDirectCheckinPost(postResponse, {
    adapter,
    method,
    statusResponse,
  });
};

const runBizDecipherDirectCheckin = async (
  origin,
  _month,
  { signal = undefined, authContext = null } = {},
) => {
  const adapter = getDirectAdapterLabel('bizdecipher-free-status', authContext);
  const method = 'custom_api';
  const statusResponse = await requestDirectJson(
    origin,
    '/api/v1/user/checkin/status',
    {
      query: `timezone=${encodeURIComponent(DIRECT_CHECKIN_TIMEZONE)}`,
      signal,
      authContext,
    },
  );
  const statusBody = statusResponse?.body || {};
  const statusMessage = getResponseMessage(statusResponse);
  if (isUnauthenticatedResponse(statusResponse)) {
    return buildPageFallbackResult(
      statusMessage || 'BizDecipher 需要页面登录上下文',
      { adapter, method, statusResponse },
    );
  }
  if (
    statusBody?.free_claimed === true ||
    statusBody?.data?.free_claimed === true
  ) {
    return {
      status: 'already',
      message: '今日免费额度已领取',
      checkinMethod: method,
      checkinAdapter: adapter,
      statusResponse,
    };
  }
  return buildPageFallbackResult(
    statusMessage || '今日免费额度尚未领取，等待页面签到',
    { adapter, method, statusResponse },
  );
};

const getDirectAdapterForHost = (host) => {
  if (host === 'anyrouter.top') {
    return runAnyrouterDirectCheckin;
  }
  if (host === 'bmapi.020212.xyz') {
    return runBmapiDirectCheckin;
  }
  if (host === 'k40.shengqainbang.cn') {
    return runK40DirectCheckin;
  }
  if (host === 'api.ranmeng.icu') {
    return runRanmengDirectCheckin;
  }
  if (host === 'ai.huaibao.top') {
    return runSignedNonceDirectCheckin;
  }
  if (host === 'api.denxio.top') {
    return runDenxioDirectCheckin;
  }
  if (host === 'ai.hybgzs.com' || host === 'cdk.hybgzs.com') {
    return runCdkDirectCheckin;
  }
  if (host === FENGWIND_PRIMARY_HOST || host === FENGWIND_WELFARE_HOST) {
    return runFengwindDirectCheckin;
  }
  if (host === 'bizdecipher.com' || host === 'www.bizdecipher.com') {
    return runBizDecipherDirectCheckin;
  }
  return runStandardDirectCheckin;
};

const getChannelCheckinStrategy = (channel = {}) => {
  const rawOtherInfo = channel.other_info || channel.otherInfo || '';
  let otherInfo = {};
  if (rawOtherInfo && typeof rawOtherInfo === 'string') {
    try {
      const parsed = JSON.parse(rawOtherInfo);
      otherInfo = parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      otherInfo = {};
    }
  }
  return String(
    channel.checkinStrategy ||
      channel.checkin_strategy ||
      otherInfo.checkin_strategy ||
      '',
  )
    .trim()
    .toLowerCase();
};

const executeBackgroundDirectCheckin = async (
  channel,
  baseUrl,
  month,
  options = {},
) => {
  const directTargetUrl = buildCheckinUrl(
    baseUrl,
    channel?.checkinUrl || channel?.checkin_url || '',
    channel?.checkinPath || channel?.checkin_path || '',
  );
  const origin =
    getOrigin(directTargetUrl) || getOrigin(baseUrl) || normalizeBaseUrl(baseUrl);
  const host = parseUrl(origin)?.hostname?.toLowerCase() || '';
  const strategy = getChannelCheckinStrategy(channel);
  if (!origin || !host) {
    return buildPageFallbackResult('\u6e20\u9053 base_url \u65e0\u6548');
  }
  if (strategy === 'page' || strategy === 'manual') {
    return buildPageFallbackResult(
      '\u6e20\u9053\u5df2\u914d\u7f6e\u4e3a\u9875\u9762\u6216\u4eba\u5de5\u7b7e\u5230',
    );
  }
  if (PAGE_FALLBACK_HOSTS.has(host)) {
    return buildPageFallbackResult(
      '\u8be5\u7ad9\u70b9\u9700\u8981\u9875\u9762\u4e0a\u4e0b\u6587\u6216\u4eba\u673a\u9a8c\u8bc1',
      { adapter: 'page-required' },
    );
  }
  const adapter = getDirectAdapterForHost(host);
  let authContext = await getCachedDirectAuthContext(origin);
  const cacheProbeSummary = `cache=${describeAuthContext(authContext)}`;
  let selfProbeSummary = authContext?.authorization
    ? 'self=skipped_cached_token'
    : '';
  if (!authContext?.authorization) {
    const recoveredAuthContext = await recoverDirectAuthContextFromSelf(origin, {
      signal: options.signal,
      authContext,
    });
    selfProbeSummary =
      recoveredAuthContext?.probeSummary || 'self=no_probe_result';
    if (recoveredAuthContext?.recovered) {
      authContext = {
        userId: recoveredAuthContext.userId,
        authorization: recoveredAuthContext.authorization,
        source: recoveredAuthContext.source || '',
        cachedAt: recoveredAuthContext.cachedAt || 0,
      };
    }
  }
  const authProbeSummary = `auth_probe=${[cacheProbeSummary, selfProbeSummary]
    .filter(Boolean)
    .join(',')}`;
  try {
    const result = await adapter(origin, month, {
      ...options,
      authContext,
    });
    if (hasUnauthenticatedExecutionResult(result)) {
      const cachedAuthRejected = Boolean(
        authContext && (authContext.userId || authContext.authorization),
      );
      if (cachedAuthRejected) {
        await forgetTargetAuthContext(origin).catch(() => {});
      }
      const bootstrapAuthContext = await bootstrapTargetAuthContextFromPage(
        origin,
        {
          signal: options.signal,
        },
      );
      let recoveredAuthContext = bootstrapAuthContext?.recovered
        ? bootstrapAuthContext
        : null;
      if (!recoveredAuthContext && cachedAuthRejected) {
        recoveredAuthContext = await recoverDirectAuthContextFromSelf(origin, {
          signal: options.signal,
          authContext: null,
        });
      }
      const retryAuthContext = recoveredAuthContext?.recovered
        ? {
            userId: recoveredAuthContext.userId,
            authorization: recoveredAuthContext.authorization,
            source: recoveredAuthContext.source || '',
            cachedAt: recoveredAuthContext.cachedAt || 0,
          }
        : null;
      if (!retryAuthContext) {
        return {
          ...result,
          authProbeSummary: appendResponseSummaryParts(
            authProbeSummary,
            cachedAuthRejected ? 'cached_auth_rejected=1' : '',
            bootstrapAuthContext?.bootstrapSummary ||
              'auth_bootstrap=no_result',
            cachedAuthRejected
              ? recoveredAuthContext?.probeSummary ||
                  'retry_self=no_probe_result'
              : '',
            result?.authProbeSummary,
          ),
        };
      }
      const retryResult = await adapter(origin, month, {
        ...options,
        authContext: retryAuthContext,
      });
      return {
        ...retryResult,
        authProbeSummary: appendResponseSummaryParts(
          authProbeSummary,
          cachedAuthRejected ? 'cached_auth_rejected=1' : '',
          bootstrapAuthContext?.bootstrapSummary ||
            'auth_bootstrap=no_result',
          !bootstrapAuthContext?.recovered
            ? recoveredAuthContext?.probeSummary ||
                'retry_self=no_probe_result'
            : '',
          retryResult?.authProbeSummary,
        ),
      };
    }
    return {
      ...result,
      authProbeSummary: appendResponseSummaryParts(
        authProbeSummary,
        result?.authProbeSummary,
      ),
    };
  } catch (error) {
    return {
      ...buildPageFallbackResult(
      error?.message ||
        '\u540e\u53f0\u76f4\u63a5\u8bf7\u6c42\u5931\u8d25\uff0c\u56de\u9000\u5230\u9875\u9762\u6d41\u7a0b',
      ),
      authProbeSummary,
    };
  }
};

const executeDirectCheckinAttempt = async (
  tabId,
  origin,
  month,
  checkinPath = PERSONAL_PATH,
  authContext = null,
) => {
  return runPageScript(
    tabId,
    [
      {
        origin,
        statusPath: STATUS_PATH,
        checkinPath: CHECKIN_PATH,
        personalPath: normalizeCheckinPath(checkinPath),
        personalPathCandidates: PERSONAL_PATH_CANDIDATES,
        month,
        authorization: normalizeAuthorization(authContext?.authorization),
        userId: normalizeUserId(authContext?.userId),
      },
    ],
    async ({
      origin,
      statusPath,
      checkinPath,
      personalPath,
      personalPathCandidates = [],
      month,
      authorization = '',
      userId = '',
    }) => {
      const buildUrl = (path, query = '') => {
        const url = new URL(path, origin);
        if (query) {
          url.search = query;
        }
        return url.toString();
      };

      const parseJson = async (response) => {
        const text = await response.text();
        if (!text) {
          return null;
        }
        try {
          return JSON.parse(text);
        } catch (error) {
          return { raw: text };
        }
      };

      const getAuthHeaders = () => {
        const headers = {
          Accept: 'application/json, text/plain, */*',
        };
        const normalizeToken = (value) => {
          if (value === undefined || value === null) {
            return '';
          }
          const raw = String(value).trim();
          if (!raw || raw.length < 12) {
            return '';
          }
          return /^Bearer\s+/i.test(raw) ? raw.replace(/^Bearer\s+/i, '') : raw;
        };
        const normalizeId = (value) => {
          if (value === undefined || value === null) {
            return '';
          }
          const raw = String(value).trim();
          return raw && raw !== '0' ? raw : '';
        };
        let token = normalizeToken(authorization);
        let resolvedUserId = normalizeId(userId);
        try {
          const safeParse = (value) => {
            if (typeof value !== 'string') {
              return value && typeof value === 'object' ? value : null;
            }
            const trimmed = value.trim();
            if (!trimmed) {
              return null;
            }
            try {
              return JSON.parse(trimmed);
            } catch (error) {
              return null;
            }
          };
          const inspectObject = (value, depth = 0) => {
            if (!value || typeof value !== 'object' || depth > 4) {
              return { token: '', userId: '' };
            }
            const directToken =
              normalizeToken(value.token) ||
              normalizeToken(value.access_token) ||
              normalizeToken(value.accessToken) ||
              normalizeToken(value.authToken) ||
              normalizeToken(value.jwt) ||
              normalizeToken(value.authorization);
            const directUserId =
              normalizeId(value.id) ||
              normalizeId(value.user_id) ||
              normalizeId(value.userId) ||
              normalizeId(value.uid);
            if (directToken || directUserId) {
              return { token: directToken, userId: directUserId };
            }
            for (const child of Object.values(value)) {
              const nested = inspectObject(child, depth + 1);
              if (nested.token || nested.userId) {
                return nested;
              }
            }
            return { token: '', userId: '' };
          };
          const inspectStorage = (storage) => {
            for (const key of [
              'user',
              'auth',
              'auth-storage',
              'token',
              'access_token',
              'accessToken',
            ]) {
              const inspected = inspectObject(safeParse(storage.getItem(key)));
              if (inspected.token || inspected.userId) {
                return inspected;
              }
            }
            for (let index = 0; index < storage.length; index += 1) {
              const key = storage.key(index) || '';
              const value = storage.getItem(key);
              const inspected = inspectObject(safeParse(value));
              if (inspected.token || inspected.userId) {
                return inspected;
              }
              if (/token|access|auth/i.test(key)) {
                const storedToken = normalizeToken(value);
                if (storedToken) {
                  return { token: storedToken, userId: '' };
                }
              }
            }
            return { token: '', userId: '' };
          };
          const inspectDomUserId = () => {
            const text = String(
              document.body?.innerText ||
                document.documentElement?.innerText ||
                '',
            )
              .replace(/\s+/g, ' ')
              .trim();
            const match =
              text.match(
                /(?:\u7528\u6237|User)\s*ID\s*[:\uff1a]?\s*([1-9]\d{0,12})/i,
              ) ||
              text.match(/(?:UID|User\s*#)\s*[:\uff1a]?\s*([1-9]\d{0,12})/i);
            return normalizeId(match?.[1]);
          };
          if (!token || !resolvedUserId) {
            const localAuth = inspectStorage(window.localStorage);
            const sessionAuth = inspectStorage(window.sessionStorage);
            token = token || localAuth.token || sessionAuth.token;
            resolvedUserId =
              resolvedUserId ||
              localAuth.userId ||
              sessionAuth.userId ||
              inspectDomUserId();
          }
        } catch (error) {
          // ignore auth header parse failure
        }
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        if (resolvedUserId) {
          headers['New-API-User'] = resolvedUserId;
        }
        return headers;
      };

      const request = async (method, path, query = '') => {
        const response = await fetch(buildUrl(path, query), {
          method,
          credentials: 'include',
          headers: getAuthHeaders(),
        });
        return {
          httpStatus: response.status,
          body: await parseJson(response),
        };
      };
      const buildLocalSuccessMessage = (quota) => {
        if (quota === undefined || quota === null || quota === '') {
          return '\u7b7e\u5230\u6210\u529f';
        }
        return `\u7b7e\u5230\u6210\u529f\uff0c\u83b7\u5f97\u989d\u5ea6 ${quota}`;
      };
      const getVisibleText = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) =>
                String(value || '')
                  .replace(/\s+/g, ' ')
                  .trim(),
              )
              .filter(Boolean),
          ),
        ).join(' ');
      const getDocumentScopes = () => {
        const scopes = [];
        const visited = new Set();
        const visit = (currentDocument) => {
          if (!currentDocument || visited.has(currentDocument)) {
            return;
          }
          visited.add(currentDocument);
          scopes.push(currentDocument);
          for (const frame of currentDocument.querySelectorAll('iframe')) {
            try {
              visit(frame.contentDocument);
            } catch (error) {
              // Cross-origin frames are intentionally excluded.
            }
          }
        };
        visit(document);
        return scopes;
      };
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const ownerWindow = element.ownerDocument?.defaultView || window;
        const style = ownerWindow.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const isNavigationAction = (element) =>
        Boolean(
          element?.closest?.(
            'nav, [role="navigation"], .navbar, .navigation, [data-slot="navigation-menu"]',
          ),
        );
      const getVisibleCheckinState = () => {
        const documentScopes = getDocumentScopes();
        const actionElements = documentScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll(
              'button, [role="button"], a, input[type="button"], input[type="submit"]',
            ),
          ])
          .filter(isVisible);
        const alreadyElement =
          actionElements.find((element) => {
            const text = getVisibleText(element).replace(/\s+/g, '');
            return /^(?:今日)?(?:签到)?已完成$|^(?:今日)?已签到$|^(?:今日)?已领取$|^(?:今日)?已抽取$|^今日Token已领取$|^免费次数已用完$/i.test(
              text,
            );
          }) || null;
        if (alreadyElement) {
          return {
            status: 'already',
            message: getVisibleText(alreadyElement) || '今日已签到',
          };
        }
        const bodyText = documentScopes
          .map((scope) => String(scope.body?.innerText || ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (
          /每日签到|DAILY CHECK-IN|幸运转盘|抽取祝福|领取今日\s*Token/i.test(
            bodyText,
          ) &&
          /今日签到已完成|奖励已经到账|今日已签到|今日已抽取|当前可用\s*0\s*次|今日\s*Token\s*已领取/i.test(
            bodyText,
          )
        ) {
          return {
            status: 'already',
            message: /今日签到已完成/.test(bodyText)
              ? '今日签到已完成'
              : '今日已签到',
          };
        }
        const actionableElement =
          actionElements.find((element) => {
            const text = getVisibleText(element);
            const hasHeading = Boolean(
              element.querySelector?.('h1, h2, h3, h4, h5, h6'),
            );
            const explicitAction =
              /立即签到|开始签到|点击签到|签到领取|打卡|免费领取|每日领取|领取免费|免费抽奖|每日抽奖|抽取祝福|领取今日\s*Token|领取\s*Token/i.test(
                text,
              );
            const isCheckinModuleHeader =
              hasHeading &&
              /每日签到|签到/i.test(text) &&
              !explicitAction;
            const safeAction =
              /立即签到|每日签到|签到|打卡|免费领取|每日领取|领取免费|免费抽奖|每日抽奖|抽取祝福|领取今日\s*Token|领取\s*Token/i.test(
                text,
              );
            const unsafeAction =
              /购买|付费|充值|消耗|余额|积分抽奖|额外|追加|再抽|继续抽/i.test(
                text,
              );
            return (
              safeAction &&
              !isCheckinModuleHeader &&
              !unsafeAction &&
              !/今日已签到|已签到|今日已领取|已领取|今日已抽取|已抽取|今日\s*Token\s*已领取|加载中|loading/i.test(
                text,
              ) &&
              !isNavigationAction(element) &&
              !element.disabled &&
              element.getAttribute('aria-disabled') !== 'true'
            );
          }) || null;
        return actionableElement
          ? {
              status: 'actionable',
              message: getVisibleText(actionableElement),
            }
          : { status: 'unknown', message: '' };
      };
      const getVisiblePageText = () =>
        getDocumentScopes()
          .map((scope) => String(scope.body?.innerText || ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      const hasLoggedInUiEvidence = () => {
        const pageText = getVisiblePageText();
        if (
          /(?:请先登录|登录后|登錄後|未登录|尚未登录|login\s+required|log\s*in\s+to|sign\s*in\s+to|please\s+log\s*in|not\s+logged\s+in)/i.test(
            pageText,
          )
        ) {
          return false;
        }
        const hasExplicitLogoutAction = getDocumentScopes()
          .flatMap((scope) => [
            ...scope.querySelectorAll('a, button, [role="button"]'),
          ])
          .filter(isVisible)
          .some((element) =>
            /^(?:退出|退出登录|注销|Log\s*out|Sign\s*out)$/i.test(
              getVisibleText(element).trim(),
            ),
          );
        return (
          hasExplicitLogoutAction ||
          /(?:用户|User)\s*ID\s*[:：]?\s*[1-9]\d*|退出登录|注销|Log\s*out|控制台|个人中心|当前登录会话|Active login session/i.test(
            pageText,
          )
        );
      };
      const waitForVisibleCheckinState = async (
        initialState,
        timeoutMs = 5000,
      ) => {
        let state = initialState;
        const startedAt = Date.now();
        while (
          state?.status === 'unknown' &&
          Date.now() - startedAt < timeoutMs
        ) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          state = getVisibleCheckinState();
        }
        return state;
      };

      const current = new URL(window.location.href);
      const normalizedPersonalPathCandidates = Array.from(
        new Set(
          personalPathCandidates
            .map((path) => String(path || '').trim())
            .filter(Boolean),
        ),
      );
      const acceptedPersonalPaths =
        normalizedPersonalPathCandidates.includes(personalPath)
          ? normalizedPersonalPathCandidates
          : [personalPath];
      const onPersonalPage =
        current.origin === origin &&
        acceptedPersonalPaths.some(
          (path) =>
            current.pathname === path ||
            current.pathname.startsWith(`${path}/`),
        );

      if (current.origin !== origin) {
        return {
          status: 'manual_required',
          message: `\u5f53\u524d\u9875\u9762\u4e0d\u5728\u76ee\u6807\u7ad9\u70b9\uff1a${current.origin}`,
        };
      }

      if (!onPersonalPage) {
        window.location.href = `${origin}${personalPath}`;
        return {
          status: 'retry_needed',
          message: `\u5df2\u8df3\u8f6c\u5230\u7b7e\u5230\u9875\uff0c\u539f\u9875\u9762\uff1a${current.pathname}`,
        };
      }

      let visibleCheckinState = getVisibleCheckinState();
      if (visibleCheckinState.status === 'already') {
        return {
          status: 'already',
          message: visibleCheckinState.message || '\u4eca\u65e5\u5df2\u7b7e',
        };
      }

      const statusResponse = await request(
        'GET',
        statusPath,
        `month=${encodeURIComponent(month)}`,
      );
      const statusBody = statusResponse.body || {};
      const statusMessage = String(statusBody?.message || '').trim();

      if (
        statusResponse.httpStatus === 401 ||
        statusResponse.httpStatus === 403
      ) {
        visibleCheckinState = await waitForVisibleCheckinState(
          visibleCheckinState,
        );
        if (visibleCheckinState.status === 'already') {
          return {
            status: 'already',
            message: visibleCheckinState.message || '\u4eca\u65e5\u5df2\u7b7e',
            statusResponse,
          };
        }
        if (visibleCheckinState.status === 'actionable') {
          return {
            status: 'button_fallback',
            message:
              '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u4f7f\u7528\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u64cd\u4f5c',
            statusResponse,
          };
        }
        if (hasLoggedInUiEvidence()) {
          return {
            status: 'button_fallback',
            message:
              '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u7ee7\u7eed\u7b49\u5f85\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u7684\u7b7e\u5230\u6309\u94ae',
            statusResponse,
          };
        }
        return {
          status: 'unauthenticated',
          message:
            '\u76ee\u6807\u7ad9\u70b9\u672a\u767b\u5f55\u6216\u767b\u5f55\u72b6\u6001\u5df2\u5931\u6548',
          statusResponse,
        };
      }

      if (statusBody.success === false) {
        if (/\u672a\u542f\u7528|disabled/i.test(statusMessage)) {
          return {
            status: 'disabled',
            message:
              statusMessage ||
              '\u5f53\u524d\u7ad9\u70b9\u672a\u5f00\u542f\u7b7e\u5230',
            statusResponse,
          };
        }
        if (/\u767b\u5f55|login|unauthorized/i.test(statusMessage)) {
          visibleCheckinState = await waitForVisibleCheckinState(
            visibleCheckinState,
          );
          if (visibleCheckinState.status === 'already') {
            return {
              status: 'already',
              message:
                visibleCheckinState.message || '\u4eca\u65e5\u5df2\u7b7e',
              statusResponse,
            };
          }
          if (visibleCheckinState.status === 'actionable') {
            return {
              status: 'button_fallback',
              message:
                '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u4f7f\u7528\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u64cd\u4f5c',
              statusResponse,
            };
          }
          if (hasLoggedInUiEvidence()) {
            return {
              status: 'button_fallback',
              message:
                '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u7ee7\u7eed\u7b49\u5f85\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u7684\u7b7e\u5230\u6309\u94ae',
              statusResponse,
            };
          }
          return {
            status: 'unauthenticated',
            message:
              statusMessage || '\u76ee\u6807\u7ad9\u70b9\u672a\u767b\u5f55',
            statusResponse,
          };
        }
      }

      if (statusBody?.data?.stats?.checked_in_today === true) {
        return {
          status: 'already',
          message: '\u4eca\u65e5\u5df2\u7b7e',
          statusResponse,
        };
      }

      const postResponse = await request('POST', checkinPath).catch(() => null);
      const postBody = postResponse?.body || {};
      const postMessage = String(postBody?.message || '').trim();

      if (!postResponse) {
        return {
          status: 'button_fallback',
          message:
            '\u76f4\u63a5\u8c03\u7528\u7b7e\u5230\u63a5\u53e3\u5931\u8d25\uff0c\u5c1d\u8bd5\u9875\u9762\u6309\u94ae\u65b9\u5f0f',
          statusResponse,
        };
      }

      if (postResponse.httpStatus === 401 || postResponse.httpStatus === 403) {
        visibleCheckinState = await waitForVisibleCheckinState(
          visibleCheckinState,
        );
        if (visibleCheckinState.status === 'already') {
          return {
            status: 'already',
            message: visibleCheckinState.message || '\u4eca\u65e5\u5df2\u7b7e',
            statusResponse,
            postResponse,
          };
        }
        if (visibleCheckinState.status === 'actionable') {
          return {
            status: 'button_fallback',
            message:
              '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u4f7f\u7528\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u64cd\u4f5c',
            statusResponse,
            postResponse,
          };
        }
        if (hasLoggedInUiEvidence()) {
          return {
            status: 'button_fallback',
            message:
              '\u7b7e\u5230\u63a5\u53e3\u767b\u5f55\u68c0\u67e5\u4e0d\u517c\u5bb9\uff0c\u7ee7\u7eed\u7b49\u5f85\u5f53\u524d\u5df2\u767b\u5f55\u9875\u9762\u7684\u7b7e\u5230\u6309\u94ae',
            statusResponse,
            postResponse,
          };
        }
        return {
          status: 'unauthenticated',
          message:
            '\u76ee\u6807\u7ad9\u70b9\u672a\u767b\u5f55\u6216\u767b\u5f55\u72b6\u6001\u5df2\u5931\u6548',
          statusResponse,
          postResponse,
        };
      }

      if (postBody?.success === true) {
        const quota = postBody?.data?.quota_awarded;
        return {
          status: 'success',
          message: buildLocalSuccessMessage(quota),
          statusResponse,
          postResponse,
        };
      }

      if (/\u4eca\u65e5\u5df2\u7b7e|already/i.test(postMessage)) {
        return {
          status: 'already',
          message: postMessage || '\u4eca\u65e5\u5df2\u7b7e',
          statusResponse,
          postResponse,
        };
      }

      if (/\u672a\u542f\u7528|disabled/i.test(postMessage)) {
        return {
          status: 'disabled',
          message:
            postMessage ||
            '\u5f53\u524d\u7ad9\u70b9\u672a\u5f00\u542f\u7b7e\u5230',
          statusResponse,
          postResponse,
        };
      }

      if (/\u767b\u5f55|login|unauthorized/i.test(postMessage)) {
        return {
          status: 'unauthenticated',
          message: postMessage || '\u76ee\u6807\u7ad9\u70b9\u672a\u767b\u5f55',
          statusResponse,
          postResponse,
        };
      }

      if (
        /\u9a8c\u8bc1|\u9a8c\u8bc1\u7801|captcha|turnstile|shield|security/i.test(
          postMessage,
        )
      ) {
        return {
          status: 'manual_required',
          message:
            postMessage ||
            '\u68c0\u6d4b\u5230\u5b89\u5168\u9a8c\u8bc1\uff0c\u8bf7\u5b8c\u6210\u540e\u518d\u70b9\u7ee7\u7eed',
          statusResponse,
          postResponse,
        };
      }

      const finalStatus = await request(
        'GET',
        statusPath,
        `month=${encodeURIComponent(month)}`,
      ).catch(() => null);
      const finalBody = finalStatus?.body || {};
      if (finalBody?.data?.stats?.checked_in_today === true) {
        const today = new Date().toISOString().slice(0, 10);
        const record = (finalBody?.data?.stats?.records || []).find(
          (item) => item?.checkin_date === today,
        );
        const quota = record?.quota_awarded;
        return {
          status: 'success',
          message: buildLocalSuccessMessage(quota),
          statusResponse,
          postResponse,
          finalStatus,
        };
      }

      return {
        status: 'button_fallback',
        message:
          postMessage ||
          '\u76f4\u63a5\u8c03\u7528\u7b7e\u5230\u63a5\u53e3\u672a\u786e\u8ba4\u6210\u529f\uff0c\u5c1d\u8bd5\u9875\u9762\u6309\u94ae\u65b9\u5f0f',
        statusResponse,
        postResponse,
        finalStatus,
      };
    },
  );
};

const executeTokenFaucetFlow = async (
  tabId,
  origin,
  options = {},
) => {
  const active = options.active !== false;
  const manualResume = options.manualResume === true;
  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  if (!TOKEN_FAUCET_HOSTS.has(hostname)) {
    return null;
  }
  if (!active) {
    return {
      status: 'manual_required',
      message:
        '该站需要在可见页面完成 GitHub 登录领取，将保留到“打开网页”阶段处理',
      responseSummary: 'token_faucet=deferred_to_visible_page',
    };
  }

  const inspectOrAct = async (action = 'inspect') =>
    runPageScript(
      tabId,
      [
        {
          origin,
          action,
          flowStateKey: TOKEN_FAUCET_FLOW_STATE_KEY,
        },
      ],
      ({ origin, action, flowStateKey }) => {
        if (window.location.origin !== origin) {
          return {
            onTarget: false,
            currentUrl: window.location.href,
          };
        }
        const isVisible = (element) => {
          if (!element) {
            return false;
          }
          const style = window.getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            Number(style.opacity || 1) !== 0 &&
            rect.width > 0 &&
            rect.height > 0
          );
        };
        const getText = (element) =>
          Array.from(
            new Set(
              [
                element?.innerText,
                element?.textContent,
                element?.value,
                element?.getAttribute?.('aria-label'),
                element?.getAttribute?.('title'),
              ]
                .map((value) =>
                  String(value || '')
                    .replace(/\s+/g, ' ')
                    .trim(),
                )
                .filter(Boolean),
            ),
          ).join(' ');
        const triggerClick = (element) => {
          if (!element) {
            return false;
          }
          element.scrollIntoView({ block: 'center', inline: 'center' });
          const eventOptions = {
            bubbles: true,
            cancelable: true,
            view: window,
          };
          ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(
            (type) => {
              try {
                element.dispatchEvent(new MouseEvent(type, eventOptions));
              } catch (error) {
                // Fall through to the native click below.
              }
            },
          );
          element.click();
          return true;
        };
        const allActions = [
          ...document.querySelectorAll(
            'button, [role="button"], a, input[type="button"], input[type="submit"]',
          ),
        ].filter(isVisible);
        const claimButton =
          allActions.find(
            (element) =>
              element.matches?.('button.faucet-btn') &&
              /领取|Token|claim/i.test(getText(element)),
          ) ||
          allActions.find((element) =>
            /领取今日\s*Token/i.test(getText(element)),
          ) ||
          null;
        const githubLogin =
          allActions.find((element) =>
            element.matches?.(
              'a.btn-login[href^="/api/auth/github/start"]',
            ),
          ) ||
          allActions.find((element) => {
            const href = String(element.getAttribute?.('href') || '');
            return (
              /使用\s*GitHub\s*登录/i.test(getText(element)) ||
              /^\/api\/auth\/github\/start(?:[/?#]|$)/i.test(href)
            );
          }) || null;
        const bodyText = String(
          document.body?.innerText ||
            document.documentElement?.innerText ||
            '',
        )
          .replace(/\s+/g, ' ')
          .trim();
        const flowState =
          window.sessionStorage.getItem(flowStateKey) || '';
        const claimed =
          /今日\s*Token\s*已领取|已领取今日\s*Token|登录成功[^。；\n]{0,40}(?:Token)?已领取|领取成功/i.test(
            bodyText,
          ) ||
          Boolean(
            claimButton?.disabled &&
              /已领取/i.test(getText(claimButton)),
          );
        const manualChallenge =
          /captcha|challenge|turnstile|security check|验证码|人机验证/i.test(
            bodyText,
          ) ||
          [
            ...document.querySelectorAll(
              [
                'iframe[src]',
                'iframe[title]',
                '[class*="captcha" i]',
                '[id*="captcha" i]',
                '[class*="turnstile" i]',
                '[id*="turnstile" i]',
                '[class*="challenge" i]',
                '[id*="challenge" i]',
              ].join(', '),
            ),
          ].filter(isVisible).some((element) => {
            const marker = [
              element.getAttribute?.('src'),
              element.getAttribute?.('title'),
              element.getAttribute?.('class'),
              element.getAttribute?.('id'),
            ]
              .filter(Boolean)
              .join(' ');
            return /captcha|challenge|turnstile/i.test(marker);
          });

        if (action === 'clear_manual_hold') {
          window.sessionStorage.removeItem(flowStateKey);
          return { onTarget: true, cleared: true };
        }
        if (action === 'set_manual_hold') {
          window.sessionStorage.setItem(flowStateKey, 'manual_hold');
          return { onTarget: true, held: true };
        }
        if (action === 'click_claim') {
          if (!claimButton || claimButton.disabled) {
            return { onTarget: true, clicked: false, reason: 'claim_missing' };
          }
          window.sessionStorage.setItem(flowStateKey, 'claim_clicked');
          return {
            onTarget: true,
            clicked: triggerClick(claimButton),
            reason: 'claim_clicked',
          };
        }
        if (action === 'click_github') {
          if (!githubLogin) {
            return { onTarget: true, clicked: false, reason: 'github_missing' };
          }
          window.sessionStorage.setItem(flowStateKey, 'oauth_started');
          return {
            onTarget: true,
            clicked: triggerClick(githubLogin),
            reason: 'github_clicked',
          };
        }

        return {
          onTarget: true,
          currentUrl: window.location.href,
          flowState,
          claimed,
          manualChallenge,
          claimActionable: Boolean(claimButton && !claimButton.disabled),
          claimText: getText(claimButton),
          githubLoginVisible: Boolean(githubLogin),
          githubLoginText: getText(githubLogin),
          loginModalVisible: Boolean(
            githubLogin?.closest?.(
              '[role="dialog"], .modal, .login-modal, .dialog',
            ),
          ),
        };
      },
    );

  const startedAt = Date.now();
  const timeoutMs = manualResume ? 30000 : 45000;
  let claimClickAttempts = 0;
  let githubClickAttempts = 0;
  let lastClaimClickAt = 0;
  let lastGithubClickAt = 0;
  let leftTargetOrigin = false;
  let lastState = null;

  while (Date.now() - startedAt < timeoutMs) {
    const currentTab = await getTab(tabId).catch(() => null);
    if (!currentTab?.id) {
      return {
        status: 'failed',
        message: 'Token Faucet 页面已关闭，无法继续领取',
        responseSummary: 'token_faucet=tab_closed',
      };
    }
    const currentOrigin = getOrigin(currentTab.url || '');
    if (currentOrigin !== origin) {
      leftTargetOrigin = true;
      await sleep(500);
      continue;
    }

    lastState = await inspectOrAct('inspect').catch(() => null);
    if (!lastState?.onTarget) {
      await sleep(500);
      continue;
    }
    if (lastState.flowState === 'manual_hold') {
      if (manualResume) {
        await inspectOrAct('clear_manual_hold').catch(() => null);
        return {
          status: 'success',
          message: '今日 Token 已领取，已完成该站人工操作',
          responseSummary: 'token_faucet=manual_hold_completed',
        };
      }
      return {
        status: 'manual_required',
        message:
          '今日 Token 已领取；该站还需要你手动进行其他操作，完成后点继续，或直接点跳过',
        responseSummary: 'token_faucet=manual_hold',
      };
    }
    if (lastState.claimed) {
      await inspectOrAct('set_manual_hold').catch(() => null);
      return {
        status: 'manual_required',
        message:
          '已通过 GitHub 登录并完成今日 Token 领取；该站还需要你手动进行其他操作，完成后点继续，或直接点跳过',
        responseSummary: 'token_faucet=claimed_manual_hold',
      };
    }
    if (lastState.manualChallenge) {
      return {
        status: 'manual_required',
        message:
          'Token Faucet 登录或领取过程中检测到安全验证，请人工处理后点继续，或直接点跳过',
        responseSummary: 'token_faucet=manual_challenge',
      };
    }
    if (
      lastState.githubLoginVisible &&
      githubClickAttempts < 3 &&
      Date.now() - lastGithubClickAt >= 1200
    ) {
      const clickResult = await inspectOrAct('click_github').catch(
        () => null,
      );
      githubClickAttempts += 1;
      lastGithubClickAt = Date.now();
      if (clickResult?.clicked) {
        await sleep(1200);
      } else {
        await sleep(500);
      }
      continue;
    }
    if (lastState.claimActionable) {
      const shouldRetryClaim =
        claimClickAttempts < 4 &&
        Date.now() - lastClaimClickAt >= 1200 &&
        (!lastState.githubLoginVisible || claimClickAttempts === 0);
      if (shouldRetryClaim) {
        const clickResult = await inspectOrAct('click_claim').catch(
          () => null,
        );
        claimClickAttempts += 1;
        lastClaimClickAt = Date.now();
        if (clickResult?.clicked) {
          await sleep(900);
        } else {
          await sleep(500);
        }
        continue;
      }
    }
    if (
      (leftTargetOrigin || lastState.flowState === 'oauth_started') &&
      !lastState.loginModalVisible &&
      !lastState.claimActionable
    ) {
      await inspectOrAct('set_manual_hold').catch(() => null);
      return {
        status: 'manual_required',
        message:
          '已完成 GitHub 登录并返回 Token Faucet；该站还需要你手动进行其他操作，完成后点继续，或直接点跳过',
        responseSummary: 'token_faucet=oauth_returned_manual_hold',
      };
    }
    await sleep(500);
  }

  const currentTab = await getTab(tabId).catch(() => null);
  const currentHost = parseUrl(currentTab?.url || '')?.hostname || '';
  return {
    status: 'manual_required',
    message:
      currentHost && currentHost !== hostname
        ? `Token Faucet 正在 ${currentHost} 等待登录或授权，请人工完成后点继续，或直接点跳过`
        : 'Token Faucet 未能自动确认领取完成，请处理当前页面后点继续，或直接点跳过',
    responseSummary: appendResponseSummaryParts(
      'token_faucet=timeout',
      `current_host=${sanitizeDiagnosticValue(currentHost || 'unknown')}`,
      `flow_state=${sanitizeDiagnosticValue(lastState?.flowState || 'unknown')}`,
      `claim_clicks=${claimClickAttempts}`,
      `github_clicks=${githubClickAttempts}`,
      `claim_visible=${lastState?.claimActionable ? 1 : 0}`,
      `github_visible=${lastState?.githubLoginVisible ? 1 : 0}`,
    ),
  };
};

const executeCheckinFlowV2 = async (
  tabId,
  origin,
  month,
  checkinUrl,
  checkinPath = PERSONAL_PATH,
  options = {},
) => {
  const active = options.active !== false;
  const syncFengwindTargetFromTab = async () => {
    const currentTabForOrigin = await getTab(tabId).catch(() => null);
    const effectiveOrigin = getFengwindRelatedOrigin(
      origin,
      currentTabForOrigin?.url || '',
    );
    if (!effectiveOrigin || effectiveOrigin === origin) {
      return;
    }
    origin = effectiveOrigin;
    checkinUrl =
      buildKnownCheckinUrlForOrigin(effectiveOrigin, checkinPath) ||
      checkinUrl;
    checkinPath = parseUrl(checkinUrl)?.pathname || checkinPath;
  };
  await syncFengwindTargetFromTab();
  const configuredHostname =
    parseUrl(origin)?.hostname?.toLowerCase() || '';
  if (TOKEN_FAUCET_HOSTS.has(configuredHostname)) {
    const targetUrl = checkinUrl || `${origin}/`;
    let currentTab = await getTab(tabId).catch(() => null);
    let currentParsed = parseUrl(currentTab?.url || '');
    if (
      currentParsed?.hostname?.toLowerCase() !== configuredHostname ||
      currentParsed.pathname !== '/'
    ) {
      await chrome.tabs
        .update(tabId, {
          url: targetUrl,
          active,
        })
        .catch(() => null);
      await waitForTabComplete(tabId).catch(() => false);
      await sleep(1200);
      currentTab = await getTab(tabId).catch(() => null);
      currentParsed = parseUrl(currentTab?.url || '');
    }
    if (
      currentParsed?.hostname?.toLowerCase() === configuredHostname
    ) {
      return executeTokenFaucetFlow(tabId, currentParsed.origin, {
        active,
        manualResume: options.manualResume === true,
      });
    }
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const personalNavigation = await ensureTabOnCheckinPage(
      tabId,
      origin,
      checkinUrl,
      checkinPath,
      2,
      { active },
    );
    if (!personalNavigation?.ok) {
      const pageState = await inspectAuthPageState(tabId, origin).catch(
        () => null,
      );
      if (isExplicitLoginPageState(pageState)) {
        const loginState = await ensureTargetLogin(tabId, origin).catch(
          () => null,
        );
        if (loginState?.loggedIn) {
          await syncFengwindTargetFromTab();
          continue;
        }
        return {
          status: 'manual_required',
          message:
            loginState?.message ||
            `当前仍是登录页，请完成登录后点继续。当前页面：${
              personalNavigation?.currentPath || '未知'
            }`,
          pageAuthSummary: loginState?.pageAuthSummary || '',
        };
      }
      return {
        status: 'manual_required',
        message: `\u5df2\u68c0\u6d4b\u5230\u767b\u5f55\uff0c\u4f46\u5f53\u524d\u6ca1\u6709\u8fdb\u5165\u7b7e\u5230\u9875\u3002\u5f53\u524d\u9875\u9762\uff1a${personalNavigation?.currentPath || '\u672a\u77e5'}\uff0c\u8bf7\u70b9\u7ee7\u7eed\u91cd\u8bd5\u6216\u76f4\u63a5\u8df3\u8fc7`,
        pageAuthSummary: '',
      };
    }

    const pageUiPreparation = await prepareKnownCheckinUi(
      tabId,
      origin,
    ).catch(() => null);
    const jianzhilePreparation = JIANZHILE_HOSTS.has(configuredHostname)
      ? await prepareJianzhileCaptchaUi(tabId, origin).catch(() => null)
      : null;
    if (jianzhilePreparation?.status === 'manual_required') {
      return {
        status: 'manual_required',
        message:
          jianzhilePreparation.message ||
          '已打开验证码窗口，请输入验证码并完成验证后点继续',
        pageUiPreparation,
      };
    }
    const pageAuthContext = await readTargetAuthContext(tabId, origin).catch(
      () => null,
    );
    const pageAuthSummary = appendResponseSummaryParts(
      pageUiPreparation?.summary,
      summarizePageAuthContext(pageAuthContext),
    );

    const directResult = await executeDirectCheckinAttempt(
      tabId,
      origin,
      month,
      checkinPath,
      pageAuthContext,
    ).catch(() => null);

    if (directResult?.status === 'retry_needed') {
      await waitForTabComplete(tabId).catch(() => false);
      await sleep(1000);
      continue;
    }

    const shouldUsePageButton =
      !directResult ||
      ['button_fallback', 'unauthenticated', 'failed'].includes(
        directResult.status,
      );
    if (shouldUsePageButton) {
      let buttonResult = null;
      try {
        buttonResult = await executeInTabV2(tabId, [
          {
            origin,
            statusPath: STATUS_PATH,
            month,
            authorization: pageAuthContext?.authorization || '',
            userId: pageAuthContext?.userId || '',
            buttonWaitTimeoutMs:
              options.buttonWaitTimeoutMs || 15000,
            postClickTimeoutMs:
              options.postClickTimeoutMs || 12000,
          },
        ]);
      } catch (error) {
        buttonResult = isChromeBlockedPageError(error)
          ? toChromeBlockedManualResult(error)
          : {
              status: 'failed',
              message: `页面按钮签到脚本执行失败：${
                error?.message || '未知错误'
              }`,
              responseSummary: `page_button_error=${sanitizeDiagnosticValue(
                error?.message || error,
                'unknown',
              )}`,
            };
      }
      buttonResult =
        buttonResult ||
        directResult || {
          status: 'failed',
          message: '\u672a\u83b7\u5f97\u6709\u6548\u7b7e\u5230\u7ed3\u679c',
        };
      if (buttonResult?.status === 'login_required') {
        const loginState = await ensureTargetLogin(tabId, origin).catch(
          () => null,
        );
        if (loginState?.loggedIn) {
          await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
          await sleep(800);
          await syncFengwindTargetFromTab();
          continue;
        }
        return {
          status: 'manual_required',
          message:
            loginState?.message ||
            '检测到需要登录后签到，请完成登录后点继续，或直接跳过。',
          pageAuthSummary: appendResponseSummaryParts(
            pageAuthSummary,
            buttonResult?.pageAuthSummary,
            loginState?.pageAuthSummary,
          ),
        };
      }
      return {
        ...buttonResult,
        pageAuthSummary: appendResponseSummaryParts(
          pageAuthSummary,
          buttonResult?.pageAuthSummary,
        ),
      };
    }

    return {
      ...directResult,
      pageAuthSummary: appendResponseSummaryParts(
        pageAuthSummary,
        directResult?.pageAuthSummary,
      ),
    };
  }

  return {
    status: 'failed',
    message:
      '\u8fdb\u5165\u7b7e\u5230\u9875\u540e\u4ecd\u672a\u83b7\u5f97\u6709\u6548\u7b7e\u5230\u7ed3\u679c',
    pageAuthSummary: '',
  };
};

const resolveManualCheckinV2 = async (
  tabId,
  origin,
  month,
  checkinUrl,
  checkinPath = PERSONAL_PATH,
) => {
  const tab = await getTab(tabId);
  if (!tab?.id) {
    return {
      status: 'failed',
      message:
        '\u5f53\u524d\u7ad9\u70b9\u9875\u9762\u5df2\u7ecf\u5173\u95ed\uff0c\u65e0\u6cd5\u7ee7\u7eed\u5904\u7406',
    };
  }

  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  if (TOKEN_FAUCET_HOSTS.has(hostname)) {
    const currentTab = await getTab(tabId).catch(() => null);
    const currentOrigin = getOrigin(currentTab?.url || '');
    return executeTokenFaucetFlow(tabId, currentOrigin || origin, {
      active: true,
      manualResume: true,
    });
  }

  let pageState = await inspectAuthPageState(tabId, origin).catch(() => null);
  if (pageState?.currentOrigin === origin) {
    const callback = extractOAuthCallback(pageState.currentUrl, origin);
    if (callback) {
      const finalizeResponse = await finalizeLinuxDoOAuth(
        tabId,
        origin,
        callback.code,
        callback.state,
      ).catch(() => null);
      if (finalizeResponse?.body?.success === false) {
        return {
          status: 'failed',
          message:
            finalizeResponse?.body?.message ||
            '\u76ee\u6807\u7ad9\u70b9 LinuxDO OAuth \u56de\u8c03\u5931\u8d25',
        };
      }
      await sleep(1000);
    }
  }

  if (isExplicitLoginPageState(pageState)) {
    const loginState = await ensureTargetLogin(tabId, origin).catch(
      () => null,
    );
    if (!loginState?.loggedIn) {
      return {
        status: 'manual_required',
        message:
          loginState?.message ||
          '当前页面仍是登录页，请先完成登录后再点继续，或直接跳过。',
        pageAuthSummary: loginState?.pageAuthSummary || '',
      };
    }
    pageState = await inspectAuthPageState(tabId, origin).catch(() => null);
  }

  const uiProbe = await probeLoggedInUi(tabId, origin).catch(() => null);
  const loginProbe = await probeTargetLogin(tabId, origin).catch(() => null);
  const likelyLoggedIn =
    loginProbe?.loggedIn ||
    uiProbe?.loggedInUi ||
    !!(pageState?.pathname && pageState.pathname.startsWith('/console'));
  if (!likelyLoggedIn) {
    const loginState = await ensureTargetLogin(tabId, origin).catch(
      () => null,
    );
    if (loginState?.loggedIn) {
      const currentTab = await getTab(tabId).catch(() => null);
      const effectiveOrigin = getFengwindRelatedOrigin(
        origin,
        currentTab?.url || '',
      );
      const effectiveCheckinUrl =
        effectiveOrigin !== origin
          ? buildKnownCheckinUrlForOrigin(effectiveOrigin, checkinPath) ||
            checkinUrl
          : checkinUrl;
      const effectiveCheckinPath =
        parseUrl(effectiveCheckinUrl)?.pathname || checkinPath;
      return executeCheckinFlowV2(
        tabId,
        effectiveOrigin,
        month,
        effectiveCheckinUrl,
        effectiveCheckinPath,
      );
    }
    if (loginState?.manualRequired) {
      return {
        status: 'manual_required',
        message:
          loginState.message ||
          '还没有检测到登录完成，请先完成登录后再点继续。',
        pageAuthSummary: loginState.pageAuthSummary || '',
      };
    }
    const currentTab = await getTab(tabId).catch(() => null);
    const currentPath =
      parseUrl(currentTab?.url || '')?.pathname || uiProbe?.pathname || '';
    return {
      status: 'manual_required',
      message: `\u8fd8\u6ca1\u6709\u68c0\u6d4b\u5230\u767b\u5f55\u5b8c\u6210\uff0c\u8bf7\u5148\u5b8c\u6210\u767b\u5f55\u540e\u518d\u70b9\u7ee7\u7eed\u3002\u5f53\u524d\u9875\u9762\uff1a${currentPath || '\u672a\u77e5'}`,
    };
  }

  return executeCheckinFlowV2(tabId, origin, month, checkinUrl, checkinPath);
};

const validateManualActionTarget = (job, message = {}) => {
  const targetChannelId = message.payload?.channelId;
  if (
    targetChannelId &&
    !isSameChannelId(targetChannelId, job.waitingChannelId)
  ) {
    return {
      ok: false,
      message: '当前等待的站点与操作目标不匹配',
    };
  }
  return { ok: true };
};

const resumeManualCheckinTask = async (requestedAction, message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (
    !job ||
    job.status !== 'manual_required' ||
    job.waitingForManual !== true
  ) {
    return {
      success: false,
      message: '当前没有等待人工处理的站点',
    };
  }
  const targetValidation = validateManualActionTarget(job, message);
  if (!targetValidation.ok) {
    return {
      success: false,
      message: targetValidation.message,
    };
  }

  const action = requestedAction === 'skip' ? 'skip' : 'continue';
  const channelIndex = job.waitingChannelIndex;
  const runKey = Number.isInteger(channelIndex)
    ? getChannelRunKey(job.id, channelIndex)
    : '';
  const hasActiveChannelRun =
    Boolean(runKey) && activeChannelRunKeys.has(runKey);
  if (action === 'skip') {
    job.manualRequestedAction = action;
    job.manualSkipRequestedAt = Date.now();
    job.manualActionInProgress = true;
    job.message = '已收到跳过当前网站请求，正在关闭页面';
    await forceCloseManualCheckinTab(job);
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
      job: buildPublicJob(job),
    });
    ensureManualSkipSettlement(
      job.id,
      channelIndex,
      job.manualSkipRequestedAt,
    ).catch(() => {});
    const activeActionWaiter = activeManualActionWaiters.get(job.id);
    if (typeof activeActionWaiter === 'function') {
      activeActionWaiter('skip');
      return {
        success: true,
        job: buildPublicJob(job),
      };
    }
    if (
      activeManualWaiterJobIds.has(job.id) ||
      job.waitingForManual !== true ||
      job.waitingChannelIndex !== channelIndex
    ) {
      return {
        success: true,
        job: buildPublicJob(job),
      };
    }
    if (hasActiveChannelRun) {
      activePausedChannelRunKeys.add(runKey);
      activeChannelRunKeys.delete(runKey);
      return resumeDetachedManualCheckinTask(job, action);
    }
    if (activeDetachedManualResumeJobIds.has(job.id)) {
      return {
        success: true,
        job: buildPublicJob(job),
      };
    }
    return resumeDetachedManualCheckinTask(job, action);
  }
  if (!activeManualWaiterJobIds.has(job.id)) {
    return resumeDetachedManualCheckinTask(job, action);
  }
  job.manualRequestedAction = action;
  job.manualActionInProgress = true;
  job.message =
    action === 'skip'
      ? '已收到跳过当前网站请求'
      : '已收到继续当前网站请求';
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });
  return {
    success: true,
    job: buildPublicJob(job),
  };
};

const waitForManualAction = (
  job,
  timeoutMs = MANUAL_INTERVENTION_TIMEOUT_MS,
) => {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const waitingChannelIndex = job?.waitingChannelIndex;
    const runKey = Number.isInteger(waitingChannelIndex)
      ? getChannelRunKey(job?.id, waitingChannelIndex)
      : '';
    let settled = false;
    activeManualWaiterJobIds.add(job?.id);
    const finish = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      activeManualWaiterJobIds.delete(job?.id);
      activeManualActionWaiters.delete(job?.id);
      resolve(value);
    };
    activeManualActionWaiters.set(job?.id, (action) => {
      const activeJob =
        runtimeState.activeJob?.id === job?.id ? runtimeState.activeJob : job;
      if (action !== 'skip') {
        activeJob.manualRequestedAction = '';
        if (activeJob !== job) {
          job.manualRequestedAction = '';
        }
      }
      finish({ action });
    });
    const check = () => {
      const activeJob =
        runtimeState.activeJob?.id === job?.id ? runtimeState.activeJob : null;
      if (!activeJob || activeJob.status === 'stopped') {
        finish({ action: 'stopped' });
        return;
      }
      if (runKey && activePausedChannelRunKeys.has(runKey)) {
        finish({ action: 'superseded' });
        return;
      }
      if (
        activeJob.waitingForManual !== true ||
        activeJob.waitingChannelIndex !== waitingChannelIndex
      ) {
        finish({ action: 'superseded' });
        return;
      }
      if (activeJob.manualRequestedAction) {
        const action = activeJob.manualRequestedAction;
        if (action !== 'skip') {
          activeJob.manualRequestedAction = '';
          if (activeJob !== job) {
            job.manualRequestedAction = '';
          }
        }
        finish({ action });
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        finish({ action: 'timeout' });
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
};

const runWithManualSkipSignal = async (job, operationFactory) => {
  if (job?.manualRequestedAction === 'skip') {
    return { manualSkipRequested: true, value: null };
  }
  let notifyManualAction = null;
  const skipPromise = new Promise((resolve) => {
    notifyManualAction = (action) => {
      if (action === 'skip') {
        resolve({ manualSkipRequested: true, value: null });
      }
    };
  });
  activeManualActionWaiters.set(job?.id, notifyManualAction);
  try {
    if (job?.manualRequestedAction === 'skip') {
      return { manualSkipRequested: true, value: null };
    }
    return await Promise.race([
      Promise.resolve()
        .then(operationFactory)
        .then((value) => ({ manualSkipRequested: false, value })),
      skipPromise,
    ]);
  } finally {
    if (activeManualActionWaiters.get(job?.id) === notifyManualAction) {
      activeManualActionWaiters.delete(job?.id);
    }
  }
};

const ensureManualSkipSettlement = async (
  jobId,
  channelIndex,
  requestedAt,
) => {
  if (!jobId || activeManualSkipRecoveryJobIds.has(jobId)) {
    return;
  }
  activeManualSkipRecoveryJobIds.add(jobId);
  try {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      await sleep(125);
      await hydrateRuntimeState();
      const job = runtimeState.activeJob;
      if (
        !job ||
        job.id !== jobId ||
        job.waitingForManual !== true ||
        job.waitingChannelIndex !== channelIndex ||
        job.manualSkipRequestedAt !== requestedAt
      ) {
        return;
      }
      job.manualRequestedAction = 'skip';
      const activeActionWaiter = activeManualActionWaiters.get(jobId);
      if (typeof activeActionWaiter === 'function') {
        activeActionWaiter('skip');
        continue;
      }
      if (
        activeManualWaiterJobIds.has(jobId) ||
        activeDetachedManualResumeJobIds.has(jobId)
      ) {
        continue;
      }
      const runKey = getChannelRunKey(jobId, channelIndex);
      if (activeChannelRunKeys.has(runKey)) {
        activePausedChannelRunKeys.add(runKey);
        activeChannelRunKeys.delete(runKey);
      }
      await resumeDetachedManualCheckinTask(job, 'skip');
    }
  } finally {
    activeManualSkipRecoveryJobIds.delete(jobId);
  }
};

const resumeDetachedManualCheckinTask = async (job, action) => {
  if (activeDetachedManualResumeJobIds.has(job.id)) {
    return {
      success: false,
      message: '当前站点正在恢复处理中',
      job: buildPublicJob(job),
    };
  }
  const { channel, channelIndex, baseUrl, personalUrl } =
    getWaitingChannelContext(job);
  if (!channel || !Number.isInteger(channelIndex) || !baseUrl || !personalUrl) {
    return {
      success: false,
      message: '未找到当前站点上下文',
    };
  }

  activeDetachedManualResumeJobIds.add(job.id);
  job.manualRequestedAction = action;
  job.manualActionInProgress = true;
  job.status = 'manual_required';
  job.message =
    action === 'skip'
      ? '已收到跳过当前网站请求'
      : `正在继续处理 ${channel.name || `#${channel.id}`}`;
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });

  runDetachedManualResume(job.id, action, channelIndex).catch((error) =>
    handleJobExecutionError(job, error, '继续人工处理后的页面签到失败'),
  );
  return {
    success: true,
    job: buildPublicJob(job),
  };
};

const runDetachedManualResume = async (jobId, action, channelIndex) => {
  try {
    const runKey = getChannelRunKey(jobId, channelIndex);
    const waitStartedAt = Date.now();
    while (
      activeChannelRunKeys.has(runKey) &&
      !activePausedChannelRunKeys.has(runKey)
    ) {
      if (
        action === 'skip' ||
        runtimeState.activeJob?.manualRequestedAction === 'skip'
      ) {
        action = 'skip';
        break;
      }
      if (Date.now() - waitStartedAt > 5000) {
        await hydrateRuntimeState();
        const waitingJob = runtimeState.activeJob;
        if (waitingJob?.id === jobId) {
          waitingJob.manualActionInProgress = false;
          waitingJob.manualRequestedAction = '';
          waitingJob.message =
            '当前站点自动操作仍在收尾，请稍后重试继续或跳过';
          await persistState();
          await sendToSourcePage(
            'CHECKIN_TASK_PROGRESS',
            waitingJob.requestId,
            {
              job: buildPublicJob(waitingJob),
            },
          );
        }
        return;
      }
      await sleep(250);
    }
    await hydrateRuntimeState();
    const job = runtimeState.activeJob;
    if (!job || job.id !== jobId) {
      return;
    }
    if (
      job.status !== 'manual_required' ||
      job.waitingForManual !== true ||
      job.waitingChannelIndex !== channelIndex
    ) {
      return;
    }
    const { channel, baseUrl, personalUrl } = getWaitingChannelContext(job);
    if (!channel || !baseUrl || !personalUrl) {
      return;
    }
    const startedAt = Date.now();
    let waitingTabId = Number.isInteger(job.waitingTabId)
      ? job.waitingTabId
      : Number.isInteger(runtimeState.activeTabId)
        ? runtimeState.activeTabId
        : null;
    const manualEventsBeforeSettle = getManualNetworkEvents(job, channelIndex);
    let settledResult = null;

    if (action === 'skip' || job.manualRequestedAction === 'skip') {
      const inferredManualResult = inferManualCheckinResult(
        manualEventsBeforeSettle,
      );
      settledResult = buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        inferredManualResult?.status || 'skipped',
        inferredManualResult?.message || '已按你的操作跳过当前网站',
        {
          queueIndex: channelIndex,
          durationMs: Date.now() - startedAt,
          checkinMethod: 'manual_skip',
          checkinPhase: 'manual',
          reward: inferredManualResult?.reward || null,
          rewardText: getRewardText(inferredManualResult?.reward),
          responseSummary: appendManualNetworkSummary(
            inferredManualResult?.evidence
              ? `manual_evidence=${inferredManualResult.evidence}`
              : '',
            manualEventsBeforeSettle,
          ),
        },
      );
    } else {
      const resumeTab = await openManualResumeTab(personalUrl, waitingTabId);
      if (!resumeTab?.id) {
        await publishManualResumeWaitingState(
          job,
          channel,
          channelIndex,
          baseUrl,
          personalUrl,
          '当前签到页面已关闭，已保留当前站点，请点击“继续”重新打开页面，或点击“重新签到”',
        );
        return;
      }
      waitingTabId = resumeTab.id;
      setManualWaitingState(
        job,
        channel,
        channelIndex,
        baseUrl,
        personalUrl,
        waitingTabId,
        `正在继续处理 ${channel.name || `#${channel.id}`}`,
      );
      await persistState();
      await injectManualNetworkRecorder(waitingTabId).catch(() => false);
      {
        const finalOutcome = await runWithManualSkipSignal(job, () =>
          resolveManualCheckinV2(
            waitingTabId,
            getOrigin(personalUrl),
            getCurrentMonth(),
            personalUrl,
            parseUrl(personalUrl)?.pathname || PERSONAL_PATH,
          ),
        );
        const finalResult = finalOutcome.value;
        const manualEvents = getManualNetworkEvents(job, channelIndex);
        if (
          finalOutcome.manualSkipRequested ||
          job.manualRequestedAction === 'skip'
        ) {
          const inferredManualResult = inferManualCheckinResult(manualEvents);
          settledResult = buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            inferredManualResult?.status || 'skipped',
            inferredManualResult?.message || '已按你的操作跳过当前网站',
            {
              queueIndex: channelIndex,
              durationMs: Date.now() - startedAt,
              checkinMethod: 'manual_skip',
              checkinPhase: 'manual',
              reward: inferredManualResult?.reward || null,
              rewardText: getRewardText(inferredManualResult?.reward),
              responseSummary: appendManualNetworkSummary(
                inferredManualResult?.evidence
                  ? `manual_evidence=${inferredManualResult.evidence}`
                  : '',
                manualEvents,
              ),
            },
          );
        }
        const pageClosed =
          /页面已关闭|无法继续处理|no tab with id|tab was closed/i.test(
            String(finalResult?.message || ''),
          );
        if (
          !settledResult &&
          (finalResult?.status === 'manual_required' || pageClosed)
        ) {
          setManualWaitingState(
            job,
            channel,
            channelIndex,
            baseUrl,
            personalUrl,
            waitingTabId,
            pageClosed
              ? '当前签到页面已关闭，已保留当前站点，请点击“继续”重新打开页面，或点击“重新签到”'
              : finalResult.message || MANUAL_LOGIN_REQUIRED_MESSAGE,
          );
          job.manualRequestedAction = '';
          const waitingAgain = upsertChannelResult(
            buildChannelResult(
              channel,
              baseUrl,
              personalUrl,
              'manual_required',
              job.message,
              {
                queueIndex: channelIndex,
                manualActionable: true,
                checkinMethod: 'manual_pause',
                checkinPhase: 'manual',
                responseSummary: appendManualNetworkSummary('', manualEvents),
              },
            ),
          );
          await persistState();
          await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
            job: buildPublicJob(job),
            result: waitingAgain,
          });
          return;
        }

        if (!settledResult) {
          const extras = buildExecutionResultExtras(finalResult, {
            checkinMethod: 'page_fallback',
            checkinAdapter: 'manual-resume',
          });
          settledResult = buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            finalResult?.status || 'failed',
            finalResult?.message || '人工处理后未获得有效签到结果',
            {
              queueIndex: channelIndex,
              durationMs: Date.now() - startedAt,
              checkinPhase: 'page_fallback',
              ...extras,
              responseSummary: appendManualNetworkSummary(
                extras.responseSummary,
                manualEvents,
              ),
            },
          );
        }
      }
    }

    clearManualWaitingState(job);
    if (Number.isInteger(waitingTabId)) {
      await chrome.tabs.remove(waitingTabId).catch(() => {});
      if (runtimeState.activeTabId === waitingTabId) {
        runtimeState.activeTabId = null;
      }
    }
    job.status = 'running';
    upsertChannelResult(settledResult);
    await publishSameOriginResultCopies(
      job,
      settledResult,
      getPageDuplicateIndexes(job, channelIndex),
    );
    clearManualNetworkEvents(job, channelIndex);
    job.done = countSettledResults();
    const originalIndexes = Array.isArray(job.pageFallbackIndexes)
      ? job.pageFallbackIndexes
      : [];
    const currentPosition = originalIndexes.findIndex(
      (index) => index === channelIndex,
    );
    job.pageFallbackIndexes =
      currentPosition >= 0
        ? originalIndexes.slice(currentPosition + 1)
        : originalIndexes.filter((index) => index !== channelIndex);
    job.pagePendingCount = countRemainingPageChannels(job);
    job.currentIndex = job.pageFallbackIndexes[0] ?? channelIndex + 1;
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
      job: buildPublicJob(job),
      result: settledResult,
    });
    if (job.pageFallbackIndexes.length === 0) {
      job.status = 'done';
      job.stage = 'done';
      job.done = countSettledResults();
      job.pagePendingCount = 0;
      job.message = '自动签到完成';
      job.finishedAt = Date.now();
      await persistState();
      await sendToSourcePage('CHECKIN_TASK_DONE', job.requestId, {
        job: buildPublicJob(job),
        results: runtimeState.results,
      });
      await appendLog(
        'info',
        '自动签到任务完成',
        summarizeResults(runtimeState.results),
      );
      return;
    }

    await runPageFallbackJob(job, { resume: true });
  } finally {
    activeDetachedManualResumeJobIds.delete(jobId);
  }
};

const formatQuotaResult = async (tabId, origin, quota) => {
  if (quota === undefined || quota === null || quota === '') {
    return '';
  }
  const fallback = String(quota);
  try {
    const result = await runPageScript(
      tabId,
      [
        {
          origin,
          quota,
        },
      ],
      ({ origin, quota }) => {
        try {
          const current = new URL(window.location.href);
          if (current.origin !== origin) {
            return '';
          }
          const renderNumber = (num) => {
            if (num >= 1000000000) {
              return (num / 1000000000).toFixed(1) + 'B';
            }
            if (num >= 1000000) {
              return (num / 1000000).toFixed(1) + 'M';
            }
            if (num >= 10000) {
              return (num / 1000).toFixed(1) + 'k';
            }
            return String(num);
          };
          let quotaPerUnit = parseFloat(
            window.localStorage.getItem('quota_per_unit'),
          );
          const quotaDisplayType =
            window.localStorage.getItem('quota_display_type') || 'USD';
          const numericQuota = Number(quota);
          if (!Number.isFinite(numericQuota)) {
            return '';
          }
          if (quotaDisplayType === 'TOKENS') {
            return renderNumber(numericQuota);
          }
          if (!Number.isFinite(quotaPerUnit) || quotaPerUnit <= 0) {
            quotaPerUnit = 500000;
          }
          const resultUSD = numericQuota / quotaPerUnit;
          let symbol = '$';
          let value = resultUSD;
          if (quotaDisplayType === 'CNY') {
            let usdRate = 1;
            try {
              const statusStr = window.localStorage.getItem('status');
              if (statusStr) {
                const status = JSON.parse(statusStr);
                usdRate = status?.usd_exchange_rate || 1;
              }
            } catch (error) {
              // ignore parse failure
            }
            value = resultUSD * usdRate;
            symbol = '楼';
          } else if (quotaDisplayType === 'CUSTOM') {
            let rate = 1;
            try {
              const statusStr = window.localStorage.getItem('status');
              if (statusStr) {
                const status = JSON.parse(statusStr);
                symbol = status?.custom_currency_symbol || symbol;
                rate = status?.custom_currency_exchange_rate || rate;
              }
            } catch (error) {
              // ignore parse failure
            }
            value = resultUSD * rate;
          }
          const fixedResult = value.toFixed(2);
          if (parseFloat(fixedResult) === 0 && numericQuota > 0 && value > 0) {
            return `${symbol}${(0.01).toFixed(2)}`;
          }
          return `${symbol}${fixedResult}`;
        } catch (error) {
          return '';
        }
      },
    );
    const formatted = String(result?.result || '').trim();
    return formatted || fallback;
  } catch (error) {
    return fallback;
  }
};

const buildSuccessMessage = async (tabId, origin, quota) => {
  if (quota === undefined || quota === null || quota === '') {
    return '签到成功';
  }
  const formattedQuota = await formatQuotaResult(tabId, origin, quota);
  return `签到成功，获得额度 ${formattedQuota || quota}`;
};

const resolveManualCheckin = async (tabId, origin, month, job) => {
  const tab = await getTab(tabId);
  if (!tab?.id) {
    return {
      status: 'failed',
      message: '当前站点页面已关闭，无法继续处理',
    };
  }

  await chrome.tabs
    .update(tabId, {
      url: `${origin}${PERSONAL_PATH}`,
      active: true,
    })
    .catch(() => null);
  await waitForTabComplete(tabId).catch(() => false);
  await sleep(800);

  const pageState = await inspectAuthPageState(tabId, origin).catch(() => null);
  if (pageState?.currentOrigin === origin) {
    const callback = extractOAuthCallback(pageState.currentUrl, origin);
    if (callback) {
      const finalizeResponse = await finalizeLinuxDoOAuth(
        tabId,
        origin,
        callback.code,
        callback.state,
      ).catch(() => null);
      if (finalizeResponse?.body?.success === false) {
        return {
          status: 'failed',
          message:
            finalizeResponse?.body?.message || '目标站 LinuxDO OAuth 回调失败',
        };
      }
      await sleep(1000);
    }
  }
  if (isExplicitLoginPageState(pageState)) {
    return {
      status: 'manual_required',
      message:
        '当前页面仍是登录页，请先完成登录后再点继续，或直接跳过。',
    };
  }

  const loginProbe = await probeTargetLogin(tabId, origin).catch(() => null);
  const uiProbe = await probeLoggedInUi(tabId, origin).catch(() => null);
  if (!loginProbe?.loggedIn && !uiProbe?.loggedInUi) {
    return {
      status: 'manual_required',
      message: '还没有检测到登录完成，请先完成登录后再点继续',
    };
  }

  const result = await Promise.race([
    executeInTabV2(tabId, [
      {
        origin,
        statusPath: STATUS_PATH,
        month,
      },
    ]),
    sleep(CHANNEL_TIMEOUT_MS).then(() => ({
      status: 'failed',
      message: '目标站签到执行超时',
    })),
  ]);

  return (
    result || {
      status: 'failed',
      message: '人工处理后未获得有效签到结果',
    }
  );
};

const executeScriptWithRetry = async (
  { tabId, args, func },
  maxAttempts = 3,
) => {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        args,
        func,
      });
      return result?.result;
    } catch (error) {
      lastError = error;
      const message = String(error?.message || '');
      const browserErrorPage = isChromeBlockedPageError(error);
      const retryable =
        !browserErrorPage &&
        /executeScript|Cannot access contents|Frame with ID|The tab was closed|No tab with id|context/i.test(
          message,
        );
      if (!retryable || attempt >= maxAttempts) {
        if (browserErrorPage) {
          const currentTab = await getTab(tabId).catch(() => null);
          const blockedError = new Error(
            getChromeBlockedPageMessage(currentTab),
          );
          blockedError.code = 'chrome_blocked_page';
          throw blockedError;
        }
        throw error;
      }
      await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
      await sleep(500 * attempt);
    }
  }
  throw lastError || new Error('executeScript failed');
};

const runPageScript = async (tabId, args, func) => {
  const normalizedArgs = Array.isArray(args)
    ? args
    : args === undefined
      ? []
      : [args];
  return executeScriptWithRetry({ tabId, args: normalizedArgs, func });
};

const injectManualNetworkRecorder = async (tabId) => {
  if (!Number.isInteger(tabId)) {
    return false;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      args: [
        {
          pageSource: MANUAL_NETWORK_PAGE_SOURCE,
          textLimit: MANUAL_NETWORK_TEXT_LIMIT,
        },
      ],
      func: ({ pageSource, textLimit }) => {
        if (window.__NEW_API_CHECKIN_MANUAL_NETWORK_HOOKED__) {
          return true;
        }
        window.__NEW_API_CHECKIN_MANUAL_NETWORK_HOOKED__ = true;

        const clip = (value, limit = textLimit) => {
          if (value === undefined || value === null) {
            return '';
          }
          const text =
            typeof value === 'string' ? value : JSON.stringify(value);
          const compact = String(text).replace(/\s+/g, ' ').trim();
          return compact.length > limit
            ? `${compact.slice(0, limit)}...[truncated ${compact.length - limit}]`
            : compact;
        };
        const readBody = async (body) => {
          try {
            if (!body) {
              return '';
            }
            if (typeof body === 'string') {
              return clip(body, 240);
            }
            if (body instanceof URLSearchParams) {
              return clip(body.toString(), 240);
            }
            if (body instanceof FormData) {
              const entries = [];
              body.forEach((value, key) => {
                entries.push([
                  key,
                  value instanceof File ? `[file:${value.name}]` : String(value),
                ]);
              });
              return clip(JSON.stringify(entries), 240);
            }
            if (body instanceof Blob) {
              return `[blob:${body.type || 'unknown'}:${body.size}]`;
            }
            if (body instanceof ArrayBuffer) {
              return `[arraybuffer:${body.byteLength}]`;
            }
            return clip(String(body), 240);
          } catch (error) {
            return '[unavailable]';
          }
        };
        const post = (payload) => {
          try {
            window.postMessage(
              {
                source: pageSource,
                payload: {
                  ...payload,
                  pageUrl: window.location.href,
                  pageTitle: document.title || '',
                },
              },
              window.location.origin,
            );
          } catch (error) {
            // ignore bridge errors
          }
        };

        const originalFetch = window.fetch;
        if (typeof originalFetch === 'function') {
          window.fetch = async function patchedFetch(input, init = {}) {
            const startedAt = Date.now();
            const url =
              typeof input === 'string'
                ? input
                : input?.url || String(input || '');
            const method = String(
              init?.method || input?.method || 'GET',
            ).toUpperCase();
            const requestBody = await readBody(init?.body);
            try {
              const response = await originalFetch.apply(this, arguments);
              let responseText = '';
              try {
                responseText = clip(await response.clone().text(), textLimit);
              } catch (error) {
                responseText = '[unavailable]';
              }
              post({
                kind: 'fetch',
                method,
                url: new URL(url, window.location.href).toString(),
                status: response.status,
                ok: response.ok,
                durationMs: Date.now() - startedAt,
                requestBody,
                responseText,
              });
              return response;
            } catch (error) {
              post({
                kind: 'fetch',
                method,
                url: new URL(url, window.location.href).toString(),
                status: 0,
                ok: false,
                durationMs: Date.now() - startedAt,
                requestBody,
                responseText: error?.message || String(error),
              });
              throw error;
            }
          };
        }

        const originalOpen = XMLHttpRequest.prototype.open;
        const originalSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function patchedOpen(method, url) {
          this.__newApiCheckinNetworkMeta = {
            method: String(method || 'GET').toUpperCase(),
            url: new URL(url, window.location.href).toString(),
          };
          return originalOpen.apply(this, arguments);
        };
        XMLHttpRequest.prototype.send = function patchedSend(body) {
          const xhr = this;
          const startedAt = Date.now();
          readBody(body).then((requestBody) => {
            xhr.addEventListener('loadend', () => {
              const meta = xhr.__newApiCheckinNetworkMeta || {};
              let responseText = '';
              try {
                if (xhr.responseType === '' || xhr.responseType === 'text') {
                  responseText = clip(xhr.responseText || '', textLimit);
                } else if (xhr.responseType === 'json') {
                  responseText = clip(JSON.stringify(xhr.response), textLimit);
                } else {
                  responseText = `[responseType:${xhr.responseType || 'unknown'}]`;
                }
              } catch (error) {
                responseText = '[unavailable]';
              }
              post({
                kind: 'xhr',
                method: meta.method || 'GET',
                url: meta.url || '',
                status: xhr.status || 0,
                ok: xhr.status >= 200 && xhr.status < 400,
                durationMs: Date.now() - startedAt,
                requestBody,
                responseText,
              });
            });
          });
          return originalSend.apply(this, arguments);
        };
        return true;
      },
    });
    return true;
  } catch (error) {
    await appendLog('error', '人工网络记录注入失败', {
      tabId,
      error: error?.message || String(error),
    });
    return false;
  }
};

const readTargetAuthContext = async (tabId, origin, options = {}) => {
  const authContext = await runPageScript(tabId, [{ origin }], ({ origin }) => {
    try {
      const current = new URL(window.location.href);
      if (current.origin !== origin) {
        return {
          authorization: '',
          userId: '',
          source: 'origin_mismatch',
        };
      }
      const safeParse = (value) => {
        if (typeof value !== 'string') {
          return value && typeof value === 'object' ? value : null;
        }
        const trimmed = value.trim();
        if (!trimmed) {
          return null;
        }
        try {
          return JSON.parse(trimmed);
        } catch (error) {
          return null;
        }
      };
      const normalizeToken = (value) => {
        if (value === undefined || value === null) {
          return '';
        }
        const raw = String(value).trim();
        if (!raw || raw.length < 12) {
          return '';
        }
        return /^Bearer\s+/i.test(raw) ? raw.replace(/^Bearer\s+/i, '') : raw;
      };
      const normalizeId = (value) => {
        if (value === undefined || value === null) {
          return '';
        }
        const raw = String(value).trim();
        return raw && raw !== '0' ? raw : '';
      };
      const inspectDomUserId = () => {
        const texts = [
          document.body?.innerText,
          document.body?.textContent,
          document.documentElement?.innerText,
        ].filter(Boolean);
        const patterns = [
          /(?:\u7528\u6237|User)\s*ID\s*[:\uff1a]?\s*([1-9]\d{0,12})/i,
          /(?:UID|User\s*#)\s*[:\uff1a]?\s*([1-9]\d{0,12})/i,
        ];
        for (const text of texts) {
          const normalized = String(text || '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!normalized) {
            continue;
          }
          for (const pattern of patterns) {
            const match = normalized.match(pattern);
            const userId = normalizeId(match?.[1]);
            if (userId) {
              return userId;
            }
          }
        }
        return '';
      };
      const inspectObject = (value, depth = 0) => {
        if (!value || typeof value !== 'object' || depth > 4) {
          return { token: '', userId: '' };
        }
        const directToken =
          normalizeToken(value.token) ||
          normalizeToken(value.access_token) ||
          normalizeToken(value.accessToken) ||
          normalizeToken(value.authToken) ||
          normalizeToken(value.jwt) ||
          normalizeToken(value.authorization);
        const directUserId =
          normalizeId(value.id) ||
          normalizeId(value.user_id) ||
          normalizeId(value.userId) ||
          normalizeId(value.uid);
        if (directToken || directUserId) {
          return { token: directToken, userId: directUserId };
        }
        for (const child of Object.values(value)) {
          const nested = inspectObject(child, depth + 1);
          if (nested.token || nested.userId) {
            return nested;
          }
        }
        return { token: '', userId: '' };
      };
      const getCandidateScore = (candidate) => {
        if (candidate?.token && candidate?.userId) {
          return 3;
        }
        if (candidate?.token) {
          return 2;
        }
        return candidate?.userId ? 1 : 0;
      };
      const inspectStorage = (storage, preferredKeys = []) => {
        let best = { token: '', userId: '', sourceKey: '' };
        const consider = (candidate) => {
          if (getCandidateScore(candidate) > getCandidateScore(best)) {
            best = candidate;
          }
        };
        for (const key of preferredKeys) {
          const value = storage.getItem(key);
          const inspected = inspectObject(safeParse(value));
          if (inspected.token || inspected.userId) {
            consider({ ...inspected, sourceKey: key });
            if (getCandidateScore(best) === 3) {
              return best;
            }
          }
        }
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index) || '';
          const value = storage.getItem(key);
          const parsed = safeParse(value);
          const inspected = inspectObject(parsed);
          if (inspected.token || inspected.userId) {
            consider({ ...inspected, sourceKey: key });
            if (getCandidateScore(best) === 3) {
              return best;
            }
          }
          if (/token|access|auth/i.test(key)) {
            const token = normalizeToken(value);
            if (token) {
              consider({ token, userId: '', sourceKey: key });
            }
          }
        }
        return best;
      };
      const localAuth = inspectStorage(window.localStorage, [
        'user',
        'auth',
        'auth-storage',
        'token',
        'access_token',
        'accessToken',
      ]);
      const sessionAuth = inspectStorage(window.sessionStorage, [
        'user',
        'auth',
        'auth-storage',
        'token',
        'access_token',
        'accessToken',
      ]);
      const token = localAuth.token || sessionAuth.token;
      const domUserId =
        localAuth.userId || sessionAuth.userId ? '' : inspectDomUserId();
      const userId = localAuth.userId || sessionAuth.userId || domUserId;
      const userFromDom =
        !localAuth.userId && !sessionAuth.userId && Boolean(domUserId);
      const sourceKey = localAuth.sourceKey || sessionAuth.sourceKey || '';
      return {
        authorization: token ? `Bearer ${token}` : '',
        userId,
        source: token
          ? `storage_token:${sourceKey || 'unknown'}${userFromDom ? '+dom_user_id' : ''}`
          : userId
            ? userFromDom
              ? 'dom_user_id'
              : `storage_user:${sourceKey || 'unknown'}`
            : 'missing_storage_auth',
      };
    } catch (error) {
      return {
        authorization: '',
        userId: '',
        source: 'read_failed',
        error: error?.message || String(error),
      };
    }
  }).catch(() => ({
    authorization: '',
    userId: '',
    source: 'probe_failed',
  }));
  const sourceParts = [
    options.sourcePrefix || '',
    authContext?.source || '',
    options.sourceSuffix || '',
  ].filter(Boolean);
  const normalizedAuthContext = {
    ...authContext,
    source: sourceParts.join(':') || authContext?.source || '',
  };
  await rememberTargetAuthContext(origin, normalizedAuthContext).catch(() => {});
  return normalizedAuthContext;
};

const bootstrapTargetAuthContextFromPage = async (
  origin,
  { signal = undefined } = {},
) => {
  const normalizedOrigin = normalizeOriginKey(origin);
  const startedAt = Date.now();
  const emptyResult = (state, extras = {}) => ({
    userId: '',
    authorization: '',
    source: '',
    cachedAt: 0,
    recovered: false,
    bootstrapSummary: appendResponseSummaryParts(
      `auth_bootstrap=${state}`,
      `duration_ms=${Date.now() - startedAt}`,
      extras.summary || '',
    ),
  });
  if (!normalizedOrigin) {
    return emptyResult('invalid_origin');
  }
  if (!chrome.tabs?.create || !chrome.tabs?.remove || !chrome.scripting?.executeScript) {
    return emptyResult('unsupported');
  }
  if (signal?.aborted) {
    return emptyResult('aborted');
  }

  let tab = null;
  let abortListener = null;
  let lastBootstrapSummary = '';
  try {
    for (const targetPath of Array.from(new Set(PERSONAL_PATH_CANDIDATES))) {
      if (signal?.aborted) {
        return emptyResult('aborted');
      }
      try {
        const targetUrl = new URL(targetPath, `${normalizedOrigin}/`).toString();
        tab = await chrome.tabs.create({
          url: targetUrl,
          active: false,
        });
        if (!Number.isInteger(tab?.id)) {
          lastBootstrapSummary = appendResponseSummaryParts(
            'auth_bootstrap=tab_create_failed',
            `path=${sanitizeDiagnosticValue(targetPath)}`,
          );
          continue;
        }

        const loadPromise = waitForTabComplete(
          tab.id,
          DIRECT_AUTH_BOOTSTRAP_TIMEOUT_MS,
        ).then((loaded) => (loaded ? 'complete' : 'timeout'));
        const loadState = signal
          ? await Promise.race([
              loadPromise,
              new Promise((resolve) => {
                if (signal.aborted) {
                  resolve('aborted');
                  return;
                }
                abortListener = () => resolve('aborted');
                signal.addEventListener('abort', abortListener, { once: true });
              }),
            ])
          : await loadPromise;
        if (abortListener) {
          signal.removeEventListener('abort', abortListener);
          abortListener = null;
        }
        if (loadState === 'aborted') {
          return emptyResult('aborted', {
            summary: appendResponseSummaryParts(
              `path=${sanitizeDiagnosticValue(targetPath)}`,
              'load=aborted',
            ),
          });
        }

        const currentTab = await getTab(tab.id).catch(() => null);
        const currentOrigin = getOrigin(currentTab?.url || '');
        if (currentOrigin !== normalizedOrigin) {
          lastBootstrapSummary = appendResponseSummaryParts(
            'auth_bootstrap=origin_mismatch',
            `path=${sanitizeDiagnosticValue(targetPath)}`,
            `load=${loadState}`,
            `current_host=${sanitizeDiagnosticValue(
              parseUrl(currentTab?.url || '')?.hostname || 'unknown',
            )}`,
          );
          continue;
        }

        const pageAuthContext = await readTargetAuthContext(
          tab.id,
          normalizedOrigin,
          {
            sourcePrefix: 'auth_bootstrap',
            sourceSuffix: 'cookie_bridge',
          },
        ).catch(() => null);
        const recovered = Boolean(
          normalizeUserId(pageAuthContext?.userId) ||
            normalizeAuthorization(pageAuthContext?.authorization),
        );
        const bootstrapSummary = appendResponseSummaryParts(
          `auth_bootstrap=${recovered ? 'recovered' : 'no_auth'}`,
          `path=${sanitizeDiagnosticValue(targetPath)}`,
          `load=${loadState}`,
          summarizePageAuthContext(pageAuthContext),
          `duration_ms=${Date.now() - startedAt}`,
        );
        lastBootstrapSummary = bootstrapSummary;
        if (!recovered) {
          continue;
        }
        return {
          userId: normalizeUserId(pageAuthContext.userId),
          authorization: normalizeAuthorization(pageAuthContext.authorization),
          source: pageAuthContext.source || 'auth_bootstrap:cookie_bridge',
          cachedAt: Date.now(),
          recovered: true,
          bootstrapSummary,
        };
      } finally {
        if (abortListener && signal) {
          signal.removeEventListener('abort', abortListener);
          abortListener = null;
        }
        if (Number.isInteger(tab?.id)) {
          await chrome.tabs.remove(tab.id).catch(() => {});
          tab = null;
        }
      }
    }
    if (lastBootstrapSummary) {
      return {
        ...emptyResult('no_auth'),
        bootstrapSummary: lastBootstrapSummary,
      };
    }
    return emptyResult('no_auth');
  } catch (error) {
    return emptyResult('error', {
      summary: appendResponseSummaryParts(
        lastBootstrapSummary,
        `error=${sanitizeDiagnosticValue(error?.message || error, 'unknown')}`,
      ),
    });
  } finally {
    if (abortListener && signal) {
      signal.removeEventListener('abort', abortListener);
    }
    if (Number.isInteger(tab?.id)) {
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
};

const executeTargetRequest = async (tabId, args) => {
  const authContext = await readTargetAuthContext(
    tabId,
    args?.origin || '',
  ).catch(() => null);
  const response = await runPageScript(
    tabId,
    [
      {
        ...args,
        authorization: authContext?.authorization || '',
        userId: authContext?.userId || '',
      },
    ],
    async ({
      origin,
      path,
      method = 'GET',
      query = '',
      authorization = '',
      userId = '',
    }) => {
      const buildUrl = (requestPath, requestQuery = '') => {
        const url = new URL(requestPath, origin);
        if (requestQuery) {
          url.search = requestQuery;
        }
        return url.toString();
      };
      const parseJson = async (response) => {
        const text = await response.text();
        if (!text) {
          return null;
        }
        try {
          return JSON.parse(text);
        } catch (error) {
          return { raw: text };
        }
      };
      const headers = {
        Accept: 'application/json, text/plain, */*',
      };
      if (authorization) {
        headers.Authorization = authorization;
      }
      if (userId) {
        headers['New-API-User'] = userId;
      }
      const response = await fetch(buildUrl(path, query), {
        method,
        credentials: 'include',
        headers,
      });
      return {
        httpStatus: response.status,
        body: await parseJson(response),
      };
    },
  );
  return {
    ...response,
    pageAuthSummary: summarizePageAuthContext(authContext),
  };
};

const probeTargetLogin = async (tabId, origin) => {
  const response = await executeTargetRequest(tabId, {
    origin,
    path: USER_SELF_PATH,
  });
  const message = getResponseMessage(response);
  return {
    loggedIn: response?.httpStatus === 200 && response?.body?.success === true,
    response,
    pageAuthSummary: response?.pageAuthSummary || '',
    probeReason: [
      `http=${Number(response?.httpStatus || 0) || 0}`,
      message ? `msg=${sanitizeDiagnosticValue(message)}` : '',
      `body=${sanitizeDiagnosticValue(describeProbeBody(response?.body))}`,
    ]
      .filter(Boolean)
      .join(','),
  };
};

const probeLoggedInUi = async (tabId, origin) => {
  return runPageScript(tabId, [{ origin }], ({ origin }) => {
    const isVisible = (element) => {
      if (!element) {
        return false;
      }
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const getText = (element) =>
      Array.from(
        new Set(
          [
            element?.innerText,
            element?.textContent,
            element?.getAttribute?.('aria-label'),
            element?.getAttribute?.('title'),
          ]
            .map((value) =>
              String(value || '')
                .replace(/\s+/g, ' ')
                .trim(),
            )
            .filter(Boolean),
        ),
      ).join(' ');
    const current = new URL(window.location.href);
    if (current.origin !== origin) {
      return { loggedInUi: false, reason: 'origin_mismatch' };
    }
    const bodyText = (document.body?.innerText || '')
      .replace(/\s+/g, ' ')
      .trim();
    const visibleActions = [
      ...document.querySelectorAll(
        'a, button, [role="button"], .semi-navigation-item, .semi-nav-item',
      ),
    ].filter(isVisible);
    const visibleNavTexts = visibleActions
      .map(getText)
      .filter(Boolean)
      .join(' | ');
    const hasConsoleShell =
      /控制台|令牌管理|使用日志|钱包管理|个人设置|账户绑定|安全设置|模型广场|首页/i.test(
        `${bodyText} ${visibleNavTexts}`,
      );
    const hasLoggedInUserText =
      /(?:用户|User)\s*ID\s*[:：]?\s*[1-9]\d*|退出登录|注销|Log\s*out|当前登录会话|Active login session/i.test(
        `${bodyText} ${visibleNavTexts}`,
      );
    const hasExplicitLogoutAction = visibleActions.some((element) =>
      /^(?:退出|退出登录|注销|Log\s*out|Sign\s*out)$/i.test(
        getText(element).trim(),
      ),
    );
    const hasLoggedOutEvidence =
      /(?:\u8bf7\u5148\u767b\u5f55|\u767b\u5f55\u540e|\u767b\u9304\u5f8c|\u672a\u767b\u5f55|\u5c1a\u672a\u767b\u5f55|login\s+required|log\s*in\s+to|sign\s*in\s+to|please\s+log\s*in|not\s+logged\s+in)/i.test(
        `${bodyText} ${visibleNavTexts}`,
      );
    const hasLoggedInUserAvatar = !![
      ...document.querySelectorAll(
        'img, [class], [role="img"], .avatar, .semi-avatar',
      ),
    ]
      .filter(isVisible)
      .find((element) =>
        /avatar|用户|user/i.test(
          `${element.className || ''} ${getText(element)}`,
        ),
      );
    if (hasLoggedOutEvidence) {
      return {
        loggedInUi: false,
        reason: 'logged_out_evidence_detected',
        pathname: current.pathname,
      };
    }
    return {
      loggedInUi:
        hasConsoleShell ||
        hasLoggedInUserText ||
        hasExplicitLogoutAction ||
        hasLoggedInUserAvatar,
      reason: hasConsoleShell
        ? 'console_shell_detected'
        : hasLoggedInUserText
          ? 'logged_in_user_text_detected'
          : hasExplicitLogoutAction
            ? 'logout_action_detected'
        : hasLoggedInUserAvatar
          ? 'avatar_detected'
          : 'no_logged_in_ui',
      pathname: current.pathname,
    };
  }).catch(() => ({ loggedInUi: false, reason: 'probe_failed' }));
};

const getTargetStatus = async (tabId, origin) => {
  return executeTargetRequest(tabId, {
    origin,
    path: SITE_STATUS_PATH,
  });
};

const getTargetOAuthState = async (tabId, origin) => {
  return executeTargetRequest(tabId, {
    origin,
    path: OAUTH_STATE_PATH,
  });
};

const logoutTargetSession = async (tabId, origin) => {
  await executeTargetRequest(tabId, {
    origin,
    path: USER_LOGOUT_PATH,
  }).catch(() => null);
};

const finalizeLinuxDoOAuth = async (tabId, origin, code, state) => {
  return executeTargetRequest(tabId, {
    origin,
    path: OAUTH_LINUXDO_PATH,
    query: `code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
  });
};

const extractOAuthCallback = (url, targetOrigin) => {
  if (!url) {
    return null;
  }
  const current = parseUrl(url);
  if (!current || current.origin !== targetOrigin) {
    return null;
  }
  if (!current.pathname.startsWith('/oauth/linuxdo')) {
    return null;
  }
  const code = current.searchParams.get('code') || '';
  const state = current.searchParams.get('state') || '';
  if (!code || !state) {
    return null;
  }
  return { url, code, state };
};

const inspectAuthPageState = async (tabId, origin) => {
  return runPageScript(
    tabId,
    [
      {
        origin,
        linuxDoHost: LINUXDO_HOST,
        dcMiAuthHost: DC_MIAUTH_HOST,
      },
    ],
    ({ origin, linuxDoHost, dcMiAuthHost }) => {
      const getVisibleText = (element) => {
        return [
          element.innerText,
          element.textContent,
          element.value,
          element.getAttribute?.('aria-label'),
          element.getAttribute?.('title'),
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      };
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const detectManualChallenge = () => {
        const challengeResponseElements = [
          ...document.querySelectorAll(
            'input[name="cf-turnstile-response"], textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"]',
          ),
        ];
        const hasCompletedChallengeResponse = challengeResponseElements.some(
          (element) => String(element.value || '').trim().length > 10,
        );
        const isChallengeCompleted = (element) => {
          const marker = [
            getVisibleText(element),
            element?.getAttribute?.('src'),
            element?.getAttribute?.('class'),
            element?.getAttribute?.('id'),
            element?.getAttribute?.('title'),
          ]
            .filter(Boolean)
            .join(' ');
          return (
            hasCompletedChallengeResponse ||
            /(?:验证|校验|挑战)(?:已)?(?:成功|完成|通过)|(?:^|[\s:：])成功[!！.]?(?:$|\s)|(?:verification|challenge)(?:\s+has)?\s+(?:succeeded|successful|completed|passed)|successfully\s+verified|(?:^|[\s:：])success(?:ful)?[!！.]?(?:$|\s)|\bverified\b/i.test(
              marker,
            )
          );
        };
        const challengeWidgetSelectors = [
          'iframe[src*="challenges.cloudflare.com" i]',
          'iframe[src*="recaptcha" i]',
          'iframe[src*="hcaptcha" i]',
          'iframe[src*="captcha" i]',
          'iframe[title*="recaptcha" i]',
          'iframe[title*="hcaptcha" i]',
          'iframe[title*="captcha" i]',
          'iframe[title*="challenge" i]',
          '.cf-turnstile',
          '.g-recaptcha',
          '.h-captcha',
          '.pow-captcha',
          '[id^="cf-chl" i]',
          '[class*="cf-chl-" i]',
          '[data-sitekey][class*="captcha" i]',
          '[data-sitekey][class*="turnstile" i]',
        ];
        const challengeElement = [
          ...document.querySelectorAll(
            challengeWidgetSelectors.join(', '),
          ),
        ]
          .filter(isVisible)
          .find((element) => !isChallengeCompleted(element));
        const visibleDialog = [
          ...document.querySelectorAll(
            '[role="dialog"], [role="alert"], form',
          ),
        ]
          .filter(isVisible)
          .find((element) => {
            const text = getVisibleText(element);
            return (
              /(?:\u9a8c\u8bc1\u7801|\u4eba\u673a\u9a8c\u8bc1|\u5b89\u5168\u9a8c\u8bc1|\u6211\u4e0d\u662f\u673a\u5668\u4eba)|security check|verify (?:that )?you are human|complete (?:the )?(?:captcha|verification)|captcha required/i.test(
                text,
              ) && !isChallengeCompleted(element)
            );
          });
        const unresolvedChallengeResponse = challengeResponseElements.find(
          (element) => !isChallengeCompleted(element),
        );
        if (visibleDialog || challengeElement || unresolvedChallengeResponse) {
          return {
            detected: true,
            message:
              getVisibleText(visibleDialog) ||
              '检测到验证弹窗，请在目标页面手动完成验证，完成后助手会继续签到',
          };
        }
        return { detected: false, message: '' };
      };
      const manualChallenge = detectManualChallenge();
      const actionElements = [
        ...document.querySelectorAll(
          'a, button, [role="button"], input[type="submit"], input[type="button"]',
        ),
      ].filter(isVisible);
      const linuxDoContinueButton =
        actionElements.find((element) => {
          const text = getVisibleText(element);
          const hasLinuxDoIcon = Boolean(
            element.querySelector?.(
              '#linuxdo_icon, [data-name="linuxdo_icon"]',
            ),
          );
          return hasLinuxDoIcon || /Linux\s*\.?\s*DO/i.test(text);
        }) || null;
      const targetContinueButton = linuxDoContinueButton;
      const dcOAuthButton =
        actionElements.find(
          (element) =>
            element.getAttribute?.('data-testid') ===
            'dc-oauth-login-button',
        ) ||
        actionElements.find((element) => {
          const text = getVisibleText(element);
          return (
            /dc\.hhhl\.cc/i.test(text) &&
            /(?:\u767b\u5f55|\u767b\u9304|Log\s*in|Sign\s*in|Continue)/i.test(
              text,
            )
          );
        }) ||
        null;
      const allowButton =
        actionElements.find((element) => {
          const text = getVisibleText(element);
          return /允许|授权|同意|Authorize|Allow|Approve/i.test(text);
        }) || null;
      const passwordInput = [
        ...document.querySelectorAll(
          'input[type="password"], input[name*="password" i], input[id*="password" i]',
        ),
      ].find(isVisible);
      const identityInput = [
        ...document.querySelectorAll(
          [
            'input[type="email"]',
            'input[name*="email" i]',
            'input[id*="email" i]',
            'input[name*="user" i]',
            'input[id*="user" i]',
            'input[autocomplete="username"]',
          ].join(', '),
        ),
      ].find(isVisible);
      const loginLikePath = /(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(
        window.location.pathname,
      );
      const loginActionButton =
        actionElements.find((element) => {
          const text = getVisibleText(element);
          return /(?:\u767b\u5f55|Log\s*in|Sign\s*in|Continue|Linux\s*\.?\s*DO)/i.test(
            text,
          );
        }) || null;
      return {
        currentUrl: window.location.href,
        currentOrigin: window.location.origin,
        host: window.location.host,
        hostname: window.location.hostname,
        pathname: window.location.pathname,
        title: document.title || '',
        targetOrigin: origin,
        isLinuxDoPage: window.location.hostname === linuxDoHost,
        isDcMiAuthPage:
          window.location.hostname === dcMiAuthHost &&
          window.location.pathname.startsWith('/miauth/'),
        manualChallengeDetected: manualChallenge.detected,
        manualChallengeMessage: manualChallenge.message,
        hasTargetContinueButton: Boolean(targetContinueButton),
        targetContinueText: targetContinueButton
          ? getVisibleText(targetContinueButton)
          : '',
        hasDcOAuthButton: Boolean(dcOAuthButton),
        dcOAuthButtonText: dcOAuthButton
          ? getVisibleText(dcOAuthButton)
          : '',
        hasAllowButton: Boolean(allowButton),
        allowButtonText: allowButton ? getVisibleText(allowButton) : '',
        hasVisiblePasswordInput: Boolean(passwordInput),
        hasFilledIdentityInput: Boolean(
          identityInput && String(identityInput.value || '').trim(),
        ),
        hasFilledPasswordInput: Boolean(
          passwordInput && String(passwordInput.value || ''),
        ),
        isLoginLikePath: loginLikePath,
        hasVisibleLoginForm: Boolean(
          loginLikePath && (passwordInput || loginActionButton),
        ),
      };
    },
  );
};

const ensureLoginConsentChecked = async (tabId, origin) => {
  return runPageScript(
    tabId,
    [{ origin }],
    async ({ origin }) => {
      if (
        window.location.origin !== origin ||
        !/(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(
          window.location.pathname,
        )
      ) {
        return { clicked: false, reason: 'unsupported_page' };
      }
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const getText = (element) =>
        [
          element?.innerText,
          element?.textContent,
          element?.getAttribute?.('aria-label'),
          element?.getAttribute?.('title'),
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      const getConsentContext = (element) => {
        const labelledBy = String(
          element.getAttribute?.('aria-labelledby') || '',
        )
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => getText(document.getElementById(id)))
          .join(' ');
        const id = element.getAttribute?.('id') || '';
        let labelText = getText(element.closest?.('label'));
        if (id) {
          try {
            labelText = `${labelText} ${getText(
              document.querySelector(`label[for="${CSS.escape(id)}"]`),
            )}`;
          } catch (error) {
            // Ignore malformed dynamic ids and continue with nearby text.
          }
        }
        const siblingText = [
          getText(element.previousElementSibling),
          getText(element.nextElementSibling),
        ].join(' ');
        const nearbyText = [];
        let parent = element.parentElement;
        for (let depth = 0; parent && depth < 3; depth += 1) {
          if (
            ['BODY', 'MAIN', 'FORM'].includes(parent.tagName) ||
            parent.matches?.('[role="main"], [role="form"]')
          ) {
            break;
          }
          const parentText = getText(parent);
          const checkboxCount = parent.querySelectorAll(
            'input[type="checkbox"], [role="checkbox"], [data-slot="checkbox"]',
          ).length;
          if (
            parentText &&
            parentText.length <= 500 &&
            checkboxCount <= 2
          ) {
            nearbyText.push(parentText);
          }
          parent = parent.parentElement;
        }
        return `${labelledBy} ${labelText} ${siblingText} ${nearbyText.join(
          ' ',
        )}`
          .replace(/\s+/g, ' ')
          .trim();
      };
      const isChecked = (element) =>
        Boolean(
          element?.checked === true ||
            element?.getAttribute?.('aria-checked') === 'true' ||
            element?.hasAttribute?.('data-checked'),
        );
      const consentPattern =
        /用户协议|用户条款|服务条款|使用条款|隐私政策|同意协议|User\s*Agreement|Terms\s*(?:of\s*(?:Use|Service))?|Privacy\s*Policy|legal\s*consent|agree\s+to/i;
      const target = [
        ...document.querySelectorAll(
          'input[type="checkbox"], [role="checkbox"], [data-slot="checkbox"]',
        ),
      ]
        .filter(isVisible)
        .find(
          (element) =>
            !isChecked(element) &&
            element.getAttribute?.('aria-disabled') !== 'true' &&
            !element.disabled &&
            consentPattern.test(getConsentContext(element)),
        );
      if (!target) {
        return { clicked: false, reason: 'consent_not_required' };
      }

      target.scrollIntoView({ block: 'center', inline: 'center' });
      const eventOptions = { bubbles: true, cancelable: true, view: window };
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
        try {
          target.dispatchEvent(new MouseEvent(type, eventOptions));
        } catch (error) {
          // Fall through to the native click below.
        }
      });
      target.click();

      const startedAt = Date.now();
      while (Date.now() - startedAt < 2500) {
        if (isChecked(target)) {
          return {
            clicked: true,
            checked: true,
            text: getConsentContext(target).slice(0, 240),
          };
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return {
        clicked: true,
        checked: isChecked(target),
        reason: 'consent_click_unconfirmed',
      };
    },
  );
};

const clickTargetLinuxDoContinue = async (tabId) => {
  return runPageScript(tabId, [], () => {
    const getText = (element) => {
      return [
        element.innerText,
        element.textContent,
        element.value,
        element.getAttribute('aria-label'),
        element.getAttribute('title'),
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    };
    const normalizeText = (text) =>
      String(text || '')
        .replace(/\s+/g, '')
        .trim();
    const isVisible = (element) => {
      if (!element) {
        return false;
      }
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const target = [
      ...document.querySelectorAll(
        'a, button, [role="button"], input[type="submit"], input[type="button"]',
      ),
    ]
      .filter(isVisible)
      .find((element) => {
        const text = getText(element);
        const normalizedText = normalizeText(text);
        const hasLinuxDoIcon = Boolean(
          element.querySelector?.('#linuxdo_icon, [data-name="linuxdo_icon"]'),
        );
        const classText = `${element.className || ''} ${element.getAttribute?.('class') || ''}`;
        return (
          !element.disabled &&
          element.getAttribute('aria-disabled') !== 'true' &&
          (hasLinuxDoIcon ||
            /Linux\s*\.?\s*DO/i.test(text) ||
            normalizedText.includes('使用LinuxDO继续') ||
            normalizedText.includes('继续使用LinuxDO') ||
            normalizedText.includes('LinuxDO继续') ||
            (/Linux\s*\.?\s*DO/i.test(normalizedText) &&
              /(继续|Continue|登录|Login|Sign\s*in|Bind|绑定)/i.test(text)) ||
            (/semi-button/i.test(classText) &&
              /Linux\s*\.?\s*DO/i.test(normalizedText)))
        );
      });
    if (!target) {
      return { clicked: false };
    }
    target.scrollIntoView({ block: 'center', inline: 'center' });
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(
      (type) => {
        try {
          target.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              cancelable: true,
              view: window,
            }),
          );
        } catch (error) {
          // ignore synthetic click failure
        }
      },
    );
    target.click();
    return { clicked: true, text: getText(target) };
  });
};

const clickTargetDcOAuthLogin = async (tabId, origin) => {
  return runPageScript(tabId, [{ origin }], ({ origin }) => {
    if (window.location.origin !== origin) {
      return {
        clicked: false,
        reason: 'origin_mismatch',
        currentUrl: window.location.href,
      };
    }
    const isVisible = (element) => {
      if (!element) {
        return false;
      }
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const getText = (element) =>
      [
        element?.innerText,
        element?.textContent,
        element?.value,
        element?.getAttribute?.('aria-label'),
        element?.getAttribute?.('title'),
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    const actions = [
      ...document.querySelectorAll(
        'a, button, [role="button"], input[type="submit"], input[type="button"]',
      ),
    ].filter(isVisible);
    const target =
      actions.find(
        (element) =>
          element.getAttribute?.('data-testid') ===
          'dc-oauth-login-button',
      ) ||
      actions.find((element) => {
        const text = getText(element);
        return (
          /dc\.hhhl\.cc/i.test(text) &&
          /(?:\u767b\u5f55|\u767b\u9304|Log\s*in|Sign\s*in|Continue)/i.test(
            text,
          )
        );
      }) ||
      null;
    if (
      !target ||
      target.disabled ||
      target.getAttribute?.('aria-disabled') === 'true'
    ) {
      return {
        clicked: false,
        reason: target ? 'dc_oauth_button_disabled' : 'dc_oauth_button_missing',
        currentUrl: window.location.href,
      };
    }
    target.scrollIntoView({ block: 'center', inline: 'center' });
    const eventOptions = { bubbles: true, cancelable: true, view: window };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
      try {
        target.dispatchEvent(new MouseEvent(type, eventOptions));
      } catch (error) {
        // Fall through to the native click below.
      }
    });
    target.click();
    return {
      clicked: true,
      text: getText(target),
      currentUrl: window.location.href,
    };
  });
};

const inspectDcMiAuthPage = async (tabId) => {
  return runPageScript(
    tabId,
    [
      {
        dcMiAuthHost: DC_MIAUTH_HOST,
        dcMiAuthPathPrefix: DC_MIAUTH_PATH_PREFIX,
      },
    ],
    ({ dcMiAuthHost, dcMiAuthPathPrefix }) => {
      const current = new URL(window.location.href);
      if (
        current.hostname !== dcMiAuthHost ||
        !current.pathname.startsWith(dcMiAuthPathPrefix)
      ) {
        return {
          supported: false,
          reason: 'unexpected_dc_miauth_page',
          currentUrl: current.href,
          hostname: current.hostname,
          pathname: current.pathname,
        };
      }
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const getText = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) =>
                String(value || '')
                  .replace(/\s+/g, ' ')
                  .trim(),
              )
              .filter(Boolean),
          ),
        ).join(' ');
      const normalizeActionText = (value) =>
        String(value || '')
          .replace(/\s+/g, '')
          .trim();
      const accountLabels = [
        ...document.querySelectorAll(
          'label[for^="account-"], label[class*="accountSelectorItem"]',
        ),
      ]
        .filter(isVisible)
        .filter((element, index, elements) => elements.indexOf(element) === index)
        .filter(
          (element) =>
            !/(?:\u6dfb\u52a0\u8d26\u6237|\u6dfb\u52a0\u5e10\u6237|Add\s+account)/i.test(
              getText(element),
            ),
        );
      const accounts = accountLabels.map((label, index) => {
        const forId = label.getAttribute?.('for') || '';
        const input =
          (forId ? document.getElementById(forId) : null) ||
          label.querySelector?.('input[type="radio"], input[type="checkbox"]');
        const selected = Boolean(
          input?.checked === true ||
            input?.getAttribute?.('aria-checked') === 'true' ||
            label.getAttribute?.('aria-checked') === 'true' ||
            input?.hasAttribute?.('data-checked') ||
            label.hasAttribute?.('data-checked'),
        );
        return {
          index,
          forId,
          text: getText(label).slice(0, 240),
          selected,
        };
      });
      const actionElements = [
        ...document.querySelectorAll(
          'a, button, [role="button"], input[type="submit"], input[type="button"]',
        ),
      ].filter(isVisible);
      const continueButton =
        actionElements.find((element) =>
          /^(?:\u7ee7\u7eed|Continue)$/i.test(
            normalizeActionText(getText(element)),
          ),
        ) || null;
      const allowButton =
        actionElements.find((element) =>
          /^(?:\u5141\u8bb8|Allow|Authorize)$/i.test(
            normalizeActionText(getText(element)),
          ),
        ) || null;
      const isEnabled = (element) =>
        Boolean(
          element &&
            !element.disabled &&
            !element.matches?.(':disabled') &&
            element.getAttribute?.('aria-disabled') !== 'true' &&
            !element.hasAttribute?.('data-disabled'),
        );
      return {
        supported: true,
        currentUrl: current.href,
        hostname: current.hostname,
        pathname: current.pathname,
        accountCount: accounts.length,
        selectedAccountCount: accounts.filter((account) => account.selected)
          .length,
        accounts,
        hasContinueButton: Boolean(continueButton),
        continueEnabled: isEnabled(continueButton),
        hasAllowButton: Boolean(allowButton),
        allowEnabled: isEnabled(allowButton),
      };
    },
  );
};

const clickDcMiAuthAction = async (tabId, action) => {
  return runPageScript(
    tabId,
    [
      {
        action,
        dcMiAuthHost: DC_MIAUTH_HOST,
        dcMiAuthPathPrefix: DC_MIAUTH_PATH_PREFIX,
      },
    ],
    ({ action, dcMiAuthHost, dcMiAuthPathPrefix }) => {
      const current = new URL(window.location.href);
      if (
        current.hostname !== dcMiAuthHost ||
        !current.pathname.startsWith(dcMiAuthPathPrefix)
      ) {
        return {
          clicked: false,
          reason: 'unexpected_dc_miauth_page',
          currentUrl: current.href,
        };
      }
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const getText = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) =>
                String(value || '')
                  .replace(/\s+/g, ' ')
                  .trim(),
              )
              .filter(Boolean),
          ),
        ).join(' ');
      const normalizeActionText = (value) =>
        String(value || '')
          .replace(/\s+/g, '')
          .trim();
      const isEnabled = (element) =>
        Boolean(
          element &&
            !element.disabled &&
            !element.matches?.(':disabled') &&
            element.getAttribute?.('aria-disabled') !== 'true' &&
            !element.hasAttribute?.('data-disabled'),
        );
      const clickElement = (element) => {
        element.scrollIntoView({ block: 'center', inline: 'center' });
        const eventOptions = { bubbles: true, cancelable: true, view: window };
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
          try {
            element.dispatchEvent(new MouseEvent(type, eventOptions));
          } catch (error) {
            // Fall through to the native click below.
          }
        });
        element.click();
      };
      if (action === 'select_account') {
        const labels = [
          ...document.querySelectorAll(
            'label[for^="account-"], label[class*="accountSelectorItem"]',
          ),
        ]
          .filter(isVisible)
          .filter(
            (element) =>
              !/(?:\u6dfb\u52a0\u8d26\u6237|\u6dfb\u52a0\u5e10\u6237|Add\s+account)/i.test(
                getText(element),
              ),
          );
        const accounts = labels.map((label) => {
          const forId = label.getAttribute?.('for') || '';
          const input =
            (forId ? document.getElementById(forId) : null) ||
            label.querySelector?.(
              'input[type="radio"], input[type="checkbox"]',
            );
          return {
            label,
            selected: Boolean(
              input?.checked === true ||
                input?.getAttribute?.('aria-checked') === 'true' ||
                label.getAttribute?.('aria-checked') === 'true' ||
                input?.hasAttribute?.('data-checked') ||
                label.hasAttribute?.('data-checked'),
            ),
          };
        });
        const selectedAccounts = accounts.filter(
          (account) => account.selected,
        );
        if (selectedAccounts.length > 1) {
          return {
            clicked: false,
            reason: 'multiple_selected_accounts',
            accountCount: accounts.length,
          };
        }
        const target =
          selectedAccounts[0]?.label ||
          (accounts.length === 1 ? accounts[0].label : null);
        if (!target) {
          return {
            clicked: false,
            reason: accounts.length
              ? 'multiple_unselected_accounts'
              : 'account_missing',
            accountCount: accounts.length,
          };
        }
        clickElement(target);
        return {
          clicked: true,
          reason: selectedAccounts.length
            ? 'selected_account_confirmed'
            : 'sole_account_selected',
          text: getText(target),
          accountCount: accounts.length,
        };
      }

      const actionElements = [
        ...document.querySelectorAll(
          'a, button, [role="button"], input[type="submit"], input[type="button"]',
        ),
      ].filter(isVisible);
      const pattern =
        action === 'continue'
          ? /^(?:\u7ee7\u7eed|Continue)$/i
          : action === 'allow'
            ? /^(?:\u5141\u8bb8|Allow|Authorize)$/i
            : null;
      if (!pattern) {
        return { clicked: false, reason: 'unsupported_action' };
      }
      const target =
        actionElements.find((element) =>
          pattern.test(normalizeActionText(getText(element))),
        ) || null;
      if (!target) {
        return {
          clicked: false,
          reason: `${action}_missing`,
        };
      }
      if (!isEnabled(target)) {
        return {
          clicked: false,
          reason: `${action}_disabled`,
        };
      }
      clickElement(target);
      return {
        clicked: true,
        reason: `${action}_clicked`,
        text: getText(target),
      };
    },
  );
};

const waitForTargetLoginUi = async (
  tabId,
  origin,
  timeoutMs = TARGET_LOGIN_UI_WAIT_TIMEOUT_MS,
) => {
  const deadline = Date.now() + timeoutMs;
  let effectiveOrigin = origin;
  let lastState = null;
  while (Date.now() < deadline) {
    const currentTab = await getTab(tabId).catch(() => null);
    const currentUrl = currentTab?.url || '';
    const current = parseUrl(currentUrl);
    if (current?.hostname === LINUXDO_HOST) {
      return {
        ready: true,
        isLinuxDoPage: true,
        isDcMiAuthPage: false,
        origin: effectiveOrigin,
        state: lastState,
        currentUrl,
      };
    }
    if (
      current?.hostname === DC_MIAUTH_HOST &&
      current.pathname.startsWith(DC_MIAUTH_PATH_PREFIX)
    ) {
      return {
        ready: true,
        isLinuxDoPage: false,
        isDcMiAuthPage: true,
        origin: effectiveOrigin,
        state: lastState,
        currentUrl,
      };
    }
    effectiveOrigin = getFengwindRelatedOrigin(effectiveOrigin, currentUrl);
    lastState = await inspectAuthPageState(tabId, effectiveOrigin).catch(
      () => null,
    );
    if (isExplicitLoginPageState(lastState)) {
      return {
        ready: true,
        isLinuxDoPage: false,
        isDcMiAuthPage: false,
        origin: effectiveOrigin,
        state: lastState,
        currentUrl: lastState.currentUrl || currentUrl,
      };
    }
    await sleep(300);
  }
  return {
    ready: false,
    isLinuxDoPage: false,
    isDcMiAuthPage: false,
    origin: effectiveOrigin,
    state: lastState,
    currentUrl: lastState?.currentUrl || '',
  };
};

const completeDcMiAuthLogin = async (tabId, origin) => {
  const target = parseUrl(origin);
  const targetHostname = target?.hostname?.toLowerCase() || '';
  if (!target?.origin || !DC_MIAUTH_TARGET_HOSTS.has(targetHostname)) {
    return {
      loggedIn: false,
      manualRequired: true,
      message: '当前站点未配置 dc.hhhl.cc 自动登录。',
      probeReason: 'dc_miauth_target_not_supported',
    };
  }

  let currentTab = await getTab(tabId).catch(() => null);
  let current = parseUrl(currentTab?.url || '');
  if (
    !(
      current?.hostname === DC_MIAUTH_HOST &&
      current.pathname.startsWith(DC_MIAUTH_PATH_PREFIX)
    )
  ) {
    const pageState = await inspectAuthPageState(tabId, origin).catch(
      () => null,
    );
    if (
      pageState?.currentOrigin !== origin ||
      !pageState?.hasDcOAuthButton
    ) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          '当前登录页尚未出现“使用 dc.hhhl.cc 登录”按钮，请人工处理后再点继续，或直接跳过。',
        probeReason: 'dc_oauth_button_missing',
      };
    }
    const consentResult = await ensureLoginConsentChecked(
      tabId,
      origin,
    ).catch(() => null);
    if (consentResult?.clicked) {
      await sleep(300);
    }
    const clickResult = await clickTargetDcOAuthLogin(
      tabId,
      origin,
    ).catch(() => null);
    if (!clickResult?.clicked) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          '未能点击“使用 dc.hhhl.cc 登录”按钮，请人工处理后再点继续。',
        probeReason: clickResult?.reason || 'dc_oauth_button_click_failed',
      };
    }
    const startingUrl = pageState.currentUrl || clickResult.currentUrl || '';
    const providerTab = await waitForTabUrl(
      tabId,
      (url) => {
        const parsed = parseUrl(url);
        return Boolean(
          parsed &&
            ((parsed.hostname === DC_MIAUTH_HOST &&
              parsed.pathname.startsWith(DC_MIAUTH_PATH_PREFIX)) ||
              (url !== startingUrl &&
                parsed.origin === origin &&
                !isLoginPathname(parsed.pathname || ''))),
        );
      },
      15000,
    ).catch(() => null);
    if (!providerTab) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          '已点击 dc.hhhl.cc 登录，但没有进入 MiAuth 授权页，请人工处理后再点继续。',
        probeReason: 'dc_miauth_navigation_timeout',
      };
    }
    await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
    currentTab = await getTab(tabId).catch(() => null);
    current = parseUrl(currentTab?.url || '');
  }

  if (
    current?.origin === origin &&
    !isLoginPathname(current.pathname || '')
  ) {
    // The provider may reuse an existing grant and return immediately.
  } else if (
    current?.hostname !== DC_MIAUTH_HOST ||
    !current.pathname.startsWith(DC_MIAUTH_PATH_PREFIX)
  ) {
    return {
      loggedIn: false,
      manualRequired: true,
      message:
        'dc.hhhl.cc 登录跳转到了未识别的页面，请人工确认后再点继续。',
      probeReason: 'dc_miauth_unexpected_navigation',
    };
  } else {
    const accountDeadline = Date.now() + 15000;
    let providerState = null;
    while (Date.now() < accountDeadline) {
      const tab = await getTab(tabId).catch(() => null);
      const parsed = parseUrl(tab?.url || '');
      if (parsed?.origin === origin) {
        current = parsed;
        break;
      }
      providerState = await inspectDcMiAuthPage(tabId).catch(() => null);
      if (providerState?.hasAllowButton) {
        break;
      }
      if (providerState?.accountCount > 1) {
        if (providerState.selectedAccountCount !== 1) {
          return {
            loggedIn: false,
            manualRequired: true,
            message:
              'dc.hhhl.cc 中存在多个账号，请手动选择要用于登录的账号后点继续。',
            probeReason: 'dc_miauth_multiple_accounts',
          };
        }
      }
      if (providerState?.accountCount > 0) {
        const selectResult = await clickDcMiAuthAction(
          tabId,
          'select_account',
        ).catch(() => null);
        if (!selectResult?.clicked) {
          return {
            loggedIn: false,
            manualRequired: true,
            message:
              '未能自动选择 dc.hhhl.cc 账号，请手动选择后点继续。',
            probeReason:
              selectResult?.reason || 'dc_miauth_account_select_failed',
          };
        }
        const continueDeadline = Date.now() + 8000;
        let continueState = null;
        while (Date.now() < continueDeadline) {
          continueState = await inspectDcMiAuthPage(tabId).catch(() => null);
          if (continueState?.continueEnabled) {
            break;
          }
          await sleep(250);
        }
        if (!continueState?.hasContinueButton) {
          return {
            loggedIn: false,
            manualRequired: true,
            message:
              'dc.hhhl.cc 账号页尚未出现“继续”按钮，请人工处理后再点继续。',
            probeReason: 'dc_miauth_continue_missing',
          };
        }
        if (!continueState?.continueEnabled) {
          return {
            loggedIn: false,
            manualRequired: true,
            message:
              'dc.hhhl.cc 的“继续”按钮仍不可用，请人工确认账号选择后再点继续。',
            probeReason: 'dc_miauth_continue_disabled',
          };
        }
        const continueResult = await clickDcMiAuthAction(
          tabId,
          'continue',
        ).catch(() => null);
        if (!continueResult?.clicked) {
          return {
            loggedIn: false,
            manualRequired: true,
            message:
              '未能点击 dc.hhhl.cc 的“继续”按钮，请人工处理后再点继续。',
            probeReason:
              continueResult?.reason || 'dc_miauth_continue_click_failed',
          };
        }
        break;
      }
      await sleep(300);
    }

    const allowDeadline = Date.now() + 15000;
    let allowState = null;
    while (Date.now() < allowDeadline) {
      const tab = await getTab(tabId).catch(() => null);
      const parsed = parseUrl(tab?.url || '');
      if (parsed?.origin === origin) {
        current = parsed;
        break;
      }
      allowState = await inspectDcMiAuthPage(tabId).catch(() => null);
      if (allowState?.allowEnabled) {
        break;
      }
      await sleep(300);
    }
    if (current?.origin !== origin) {
      if (!allowState?.hasAllowButton) {
        return {
          loggedIn: false,
          manualRequired: true,
          message:
            'dc.hhhl.cc 授权页尚未出现“允许”按钮，请人工处理后再点继续。',
          probeReason: 'dc_miauth_allow_missing',
        };
      }
      if (!allowState?.allowEnabled) {
        return {
          loggedIn: false,
          manualRequired: true,
          message:
            'dc.hhhl.cc 的“允许”按钮仍不可用，请人工处理后再点继续。',
          probeReason: 'dc_miauth_allow_disabled',
        };
      }
      const allowResult = await clickDcMiAuthAction(
        tabId,
        'allow',
      ).catch(() => null);
      if (!allowResult?.clicked) {
        return {
          loggedIn: false,
          manualRequired: true,
          message:
            '未能点击 dc.hhhl.cc 的“允许”按钮，请人工处理后再点继续。',
          probeReason:
            allowResult?.reason || 'dc_miauth_allow_click_failed',
        };
      }
      const callbackTab = await waitForTabUrl(
        tabId,
        (url) => parseUrl(url)?.origin === origin,
        AUTO_LOGIN_TIMEOUT_MS,
      ).catch(() => null);
      if (!callbackTab) {
        return {
          loggedIn: false,
          manualRequired: true,
          message:
            'dc.hhhl.cc 已允许授权，但返回目标站点超时，请人工处理后再点继续。',
          probeReason: 'dc_miauth_callback_timeout',
        };
      }
      await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
      current = parseUrl(callbackTab.url || '');
    }
  }

  if (
    current?.origin === origin &&
    current.pathname.startsWith(DC_MIAUTH_CALLBACK_PATH)
  ) {
    const redirectedTab = await waitForTabUrl(
      tabId,
      (url) => {
        const parsed = parseUrl(url);
        return Boolean(
          parsed?.origin === origin &&
            !parsed.pathname.startsWith(DC_MIAUTH_CALLBACK_PATH),
        );
      },
      AUTO_LOGIN_TIMEOUT_MS,
    ).catch(() => null);
    if (!redirectedTab) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          '目标站点仍在处理 dc.hhhl.cc 授权，请等待页面自行完成跳转后再点继续。',
        probeReason: 'dc_miauth_callback_processing_timeout',
      };
    }
    current = parseUrl(redirectedTab.url || '');
    await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
  }

  if (
    current?.origin !== origin ||
    isLoginPathname(current.pathname || '') ||
    current.pathname.startsWith(DC_MIAUTH_CALLBACK_PATH)
  ) {
    return {
      loggedIn: false,
      manualRequired: true,
      message:
        'dc.hhhl.cc 授权尚未自然返回目标站点，请等待页面完成后再点继续。',
      probeReason: 'dc_miauth_natural_redirect_incomplete',
    };
  }

  await waitForTabComplete(tabId, LOAD_TIMEOUT_MS).catch(() => false);
  await sleep(500);

  const loginProbe = await probeTargetLogin(tabId, origin).catch(() => null);
  const uiProbe = await probeLoggedInUi(tabId, origin).catch(() => null);
  const ranmengProbe =
    targetHostname === RANMENG_HOST
      ? await requestDirectJson(origin, '/api/v1/user/daily-checkin', {
          query: `timezone=${encodeURIComponent(DIRECT_CHECKIN_TIMEZONE)}`,
        }).catch(() => null)
      : null;
  const directLoginConfirmed = Boolean(
    ranmengProbe?.httpStatus === 200 &&
      (ranmengProbe?.body?.code === 0 ||
        ranmengProbe?.body?.success === true),
  );
  if (
    !loginProbe?.loggedIn &&
    !uiProbe?.loggedInUi &&
    !directLoginConfirmed
  ) {
    return {
      loggedIn: false,
      manualRequired: true,
      message:
        'dc.hhhl.cc 已完成回跳，但目标站点仍未确认登录，请人工处理后再点继续。',
      probeReason:
        loginProbe?.probeReason || 'dc_miauth_target_login_unconfirmed',
      pageAuthSummary: loginProbe?.pageAuthSummary || '',
    };
  }

  return {
    loggedIn: true,
    loginPerformed: true,
    message: '已通过 dc.hhhl.cc MiAuth 完成登录',
    probeSource: loginProbe?.loggedIn
      ? 'user_self'
      : directLoginConfirmed
        ? 'ranmeng_daily_checkin'
        : 'ui',
    probeReason:
      loginProbe?.probeReason ||
      (directLoginConfirmed
        ? `http=${ranmengProbe.httpStatus},dc_miauth_session_confirmed`
        : uiProbe?.reason || ''),
    pageAuthSummary: loginProbe?.pageAuthSummary || '',
  };
};

const clickLinuxDoAllow = async (tabId) => {
  return runPageScript(
    tabId,
    [{ linuxDoHost: LINUXDO_HOST }],
    ({ linuxDoHost }) => {
      if (window.location.hostname !== linuxDoHost) {
        return { clicked: false, reason: 'not_linuxdo_authorize_page' };
      }
    const isVisible = (element) => {
      if (!element) {
        return false;
      }
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const elements = [
      ...document.querySelectorAll(
        'a, button, input[type="submit"], input[type="button"]',
      ),
    ].filter(isVisible);
    const getText = (element) => {
      return [
        element.innerText,
        element.textContent,
        element.value,
        element.getAttribute('aria-label'),
        element.getAttribute('title'),
      ]
        .filter(Boolean)
        .join(' ')
        .trim();
    };
    const allow =
      elements.find((element) => {
        const href = element.getAttribute?.('href') || '';
        const classText = element.getAttribute?.('class') || '';
        return (
          /^\/oauth2\/approve\//i.test(href) ||
          /btn-pill-primary/i.test(classText)
        );
      }) ||
      elements.find((element) => {
        const text = getText(element);
        return /允许|授权|同意|Authorize|Allow|Approve/i.test(text);
      });
    if (!allow) {
      return { clicked: false };
    }
    allow.scrollIntoView({ block: 'center', inline: 'center' });
    const eventOptions = { bubbles: true, cancelable: true, view: window };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
      try {
        allow.dispatchEvent(new MouseEvent(type, eventOptions));
      } catch (error) {
        // Fall through to the native click below.
      }
    });
    allow.click();
      return { clicked: true, text: getText(allow) };
    },
  );
};

const submitFilledPasswordLogin = async (
  tabId,
  origin,
  storedCredential = null,
) => {
  return runPageScript(
    tabId,
    [
      {
        origin,
        credential: storedCredential
          ? {
              username: String(storedCredential.username || ''),
              password: String(storedCredential.password || ''),
            }
          : null,
      },
    ],
    async ({ origin, credential }) => {
      const current = new URL(window.location.href);
      if (
        current.origin !== origin ||
        !/(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(current.pathname)
      ) {
        return { submitted: false, reason: 'unsupported_page' };
      }
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const normalizeText = (value) =>
        String(value || '')
          .replace(/\s+/g, ' ')
          .trim();
      const getTextValues = (element) =>
        Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map(normalizeText)
              .filter(Boolean),
          ),
        );
      const getText = (element) => getTextValues(element).join(' ');
      const getActionTextValues = (element) =>
        Array.from(
          new Set(
            [
              ...getTextValues(element),
              ...[
                ...(element?.querySelectorAll?.(
                  'span, strong, b, [data-slot*="label" i]',
                ) || []),
              ].flatMap(getTextValues),
            ].filter(Boolean),
          ),
        );
      const loginTextPattern =
        /^(?:登录|登陆|立即登录|继续登录|Log\s*in|Sign\s*in)$/i;
      const repeatedLoginTextPattern =
        /^(?:(?:登录|登陆|立即登录|继续登录)\s*){2,}$/i;
      const isLoginAction = (element) =>
        getActionTextValues(element).some(
          (text) =>
            loginTextPattern.test(text) ||
            repeatedLoginTextPattern.test(text),
        );
      const challengeResponseElements = [
        ...document.querySelectorAll(
          'input[name="cf-turnstile-response"], textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"]',
        ),
      ];
      const hasCompletedChallengeResponse = challengeResponseElements.some(
        (element) => String(element.value || '').trim().length > 10,
      );
      const isChallengeCompleted = (element) => {
        const marker = [
          getText(element),
          element?.getAttribute?.('src'),
          element?.getAttribute?.('title'),
          element?.getAttribute?.('class'),
          element?.getAttribute?.('id'),
        ]
          .filter(Boolean)
          .join(' ');
        return (
          hasCompletedChallengeResponse ||
          /(?:验证|校验|挑战)(?:已)?(?:成功|完成|通过)|(?:^|[\s:：])成功[!！.]?(?:$|\s)|(?:verification|challenge)(?:\s+has)?\s+(?:succeeded|successful|completed|passed)|successfully\s+verified|(?:^|[\s:：])success(?:ful)?[!！.]?(?:$|\s)|\bverified\b/i.test(
            marker,
          )
        );
      };
      const challengeWidgetSelectors = [
        'iframe[src*="challenges.cloudflare.com" i]',
        'iframe[src*="recaptcha" i]',
        'iframe[src*="hcaptcha" i]',
        'iframe[src*="captcha" i]',
        'iframe[title*="recaptcha" i]',
        'iframe[title*="hcaptcha" i]',
        'iframe[title*="captcha" i]',
        'iframe[title*="challenge" i]',
        '.cf-turnstile',
        '.g-recaptcha',
        '.h-captcha',
        '.pow-captcha',
        '[id^="cf-chl" i]',
        '[class*="cf-chl-" i]',
        '[data-sitekey][class*="captcha" i]',
        '[data-sitekey][class*="turnstile" i]',
      ];
      const challengeWidgets = [
        ...document.querySelectorAll(
          challengeWidgetSelectors.join(', '),
        ),
      ].filter(isVisible);
      const explicitChallengeTextElement = [
        ...document.querySelectorAll(
          '[role="dialog"], [role="alert"], form',
        ),
      ]
        .filter(isVisible)
        .find((element) =>
          /(?:\u9a8c\u8bc1\u7801|\u4eba\u673a\u9a8c\u8bc1|\u5b89\u5168\u9a8c\u8bc1|\u6211\u4e0d\u662f\u673a\u5668\u4eba)|security check|verify (?:that )?you are human|complete (?:the )?(?:captcha|verification)|captcha required/i.test(
            getText(element),
          ),
        );
      const challengeElement = [
        ...challengeWidgets,
        ...challengeResponseElements,
        ...(explicitChallengeTextElement ? [explicitChallengeTextElement] : []),
      ].find((element) => !isChallengeCompleted(element));
      if (challengeElement) {
        return {
          submitted: false,
          reason: 'challenge_detected',
          challengeMarker: [
            challengeElement.getAttribute?.('src'),
            challengeElement.getAttribute?.('title'),
            challengeElement.getAttribute?.('class'),
            challengeElement.getAttribute?.('id'),
            getText(challengeElement),
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 500),
        };
      }
      const identitySelectors = [
        'input[autocomplete="username"]',
        'input[autocomplete="email"]',
        'input[type="email"]',
        'input[name*="email" i]',
        'input[id*="email" i]',
        'input[name*="account" i]',
        'input[id*="account" i]',
        'input[name*="login" i]',
        'input[id*="login" i]',
        'input[name*="user" i]',
        'input[id*="user" i]',
        'input[type="text"]',
      ];
      const findPasswordInput = () =>
        [
          ...document.querySelectorAll(
            'input[type="password"], input[name*="password" i], input[id*="password" i]',
          ),
        ].find(isVisible);
      const findIdentityInput = (root, passwordField) =>
        identitySelectors
          .flatMap((selector) => [...root.querySelectorAll(selector)])
          .find(
            (element, index, elements) =>
              elements.indexOf(element) === index &&
              element !== passwordField &&
              isVisible(element),
          );
      const findLoginFields = () => {
        const passwordField = findPasswordInput();
        const loginForm = passwordField?.closest?.('form') || null;
        const identityField =
          (loginForm && findIdentityInput(loginForm, passwordField)) ||
          findIdentityInput(document, passwordField);
        return {
          passwordInput: passwordField,
          identityInput: identityField,
          form: loginForm,
        };
      };
      const setInputValue = (input, value) => {
        if (!input) {
          return;
        }
        try {
          input.focus({ preventScroll: true });
        } catch (error) {
          input.focus?.();
        }
        const prototype = Object.getPrototypeOf(input);
        const descriptor =
          Object.getOwnPropertyDescriptor(prototype, 'value') ||
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (descriptor?.set) {
          descriptor.set.call(input, value);
        } else {
          input.value = value;
        }
        input.dispatchEvent(new InputEvent('input', {
          bubbles: true,
          composed: true,
          inputType: 'insertText',
          data: value,
        }));
        input.dispatchEvent(new Event('change', {
          bubbles: true,
          composed: true,
        }));
        try {
          input.blur();
        } catch (error) {
          input.dispatchEvent(new FocusEvent('blur', {
            bubbles: false,
            composed: true,
          }));
        }
      };
      const configuredCredential =
        credential &&
        String(credential.username || '').trim() &&
        String(credential.password || '');
      let { passwordInput, identityInput, form } = findLoginFields();
      if (configuredCredential && identityInput && passwordInput) {
        setInputValue(identityInput, String(credential.username || '').trim());
        setInputValue(passwordInput, String(credential.password || ''));
      } else {
        const existingIdentity = String(identityInput?.value || '').trim();
        const existingPassword = String(passwordInput?.value || '');
        if (existingIdentity) {
          setInputValue(identityInput, existingIdentity);
        }
        if (existingPassword) {
          setInputValue(passwordInput, existingPassword);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 180));
      ({ passwordInput, identityInput, form } = findLoginFields());
      if (
        !identityInput ||
        !String(identityInput.value || '').trim() ||
        !passwordInput ||
        !String(passwordInput.value || '')
      ) {
        return {
          submitted: false,
          reason: configuredCredential
            ? 'credential_form_fields_missing'
            : 'credentials_not_filled',
        };
      }
      const candidateRoots = form ? [form, document] : [document];
      const loginCandidates = candidateRoots
        .flatMap((root) => [
          ...root.querySelectorAll(
            'button, [role="button"], input[type="submit"], input[type="button"]',
          ),
        ])
        .filter((element, index, elements) => elements.indexOf(element) === index)
        .filter(isVisible)
        .filter((element) => {
          const text = getText(element);
          return (
            isLoginAction(element) &&
            !/LinuxDO|GitHub|Google|Telegram|OAuth/i.test(text)
          );
        });
      const candidates = loginCandidates.filter(
        (element) =>
          !element.disabled &&
          !element.matches?.(':disabled') &&
          element.getAttribute('aria-disabled') !== 'true' &&
          !element.hasAttribute('data-disabled'),
      );
      const formCandidates = form
        ? candidates.filter((element) => form.contains(element))
        : [];
      const submitCandidates = candidates.filter(
        (element) =>
          element.matches?.('button[type="submit"], input[type="submit"]') ||
          element.getAttribute?.('data-slot') === 'button',
      );
      const formSubmitCandidates = formCandidates.filter(
        (element) =>
          element.matches?.('button[type="submit"], input[type="submit"]') ||
          element.getAttribute?.('data-slot') === 'button',
      );
      const target =
        formCandidates.length === 1
          ? formCandidates[0]
          : formSubmitCandidates.length === 1
            ? formSubmitCandidates[0]
            : candidates.length === 1
              ? candidates[0]
              : submitCandidates.length === 1
                ? submitCandidates[0]
                : null;
      if (!target) {
        return {
          submitted: false,
          reason: candidates.length
            ? 'ambiguous_login_button'
            : loginCandidates.length
              ? 'login_button_disabled'
              : 'button_missing',
          loginCandidateCount: loginCandidates.length,
          enabledLoginCandidateCount: candidates.length,
          formLoginCandidateCount: formCandidates.length,
        };
      }
      target.scrollIntoView({ block: 'center', inline: 'center' });
      const targetForm = target.form || target.closest?.('form') || form;
      let submitObserved = false;
      const observeSubmit = () => {
        submitObserved = true;
      };
      targetForm?.addEventListener?.('submit', observeSubmit, true);
      const eventOptions = { bubbles: true, cancelable: true, view: window };
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
        try {
          target.dispatchEvent(new MouseEvent(type, eventOptions));
        } catch (error) {
          // Fall through to the native click below.
        }
      });
      target.click();
      const supportsRequestSubmit =
        targetForm &&
        typeof targetForm.requestSubmit === 'function' &&
        target.matches?.('button[type="submit"], input[type="submit"]');
      if (supportsRequestSubmit) {
        window.setTimeout(() => {
          targetForm.removeEventListener?.('submit', observeSubmit, true);
          if (
            submitObserved ||
            !document.contains(targetForm) ||
            !/(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(
              window.location.pathname,
            )
          ) {
            return;
          }
          try {
            targetForm.requestSubmit(target);
          } catch (error) {
            // The ordinary click remains the primary submission path.
          }
        }, 350);
      } else {
        targetForm?.removeEventListener?.('submit', observeSubmit, true);
      }
      return {
        submitted: true,
        reason: configuredCredential
          ? 'stored_credentials_form'
          : 'filled_password_form',
        inputStateResynchronized: true,
        loginCandidateCount: loginCandidates.length,
        enabledLoginCandidateCount: candidates.length,
        formLoginCandidateCount: formCandidates.length,
        requestSubmitFallbackScheduled: Boolean(supportsRequestSubmit),
      };
    },
  );
};

const submitFilledPasswordLoginWithRetry = async (
  tabId,
  origin,
  storedCredential = null,
  timeoutMs = FILLED_LOGIN_RETRY_TIMEOUT_MS,
) => {
  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  const waitForPassiveChallenge =
    PASSIVE_LOGIN_CHALLENGE_HOSTS.has(hostname);
  const deadline = Date.now() + timeoutMs;
  let lastResult = null;
  do {
    lastResult = await submitFilledPasswordLogin(
      tabId,
      origin,
      storedCredential,
    ).catch(() => null);
    if (
      lastResult?.submitted ||
      lastResult?.reason === 'unsupported_page' ||
      (lastResult?.reason === 'challenge_detected' &&
        !waitForPassiveChallenge)
    ) {
      return lastResult;
    }
    if (Date.now() >= deadline) {
      break;
    }
    await sleep(FILLED_LOGIN_RETRY_INTERVAL_MS);
  } while (Date.now() < deadline);
  return lastResult;
};

const waitForOAuthCallback = (
  tabId,
  targetOrigin,
  timeoutMs = AUTO_LOGIN_TIMEOUT_MS,
) => {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(result);
    };
    const inspectUrl = (url) => {
      const callback = extractOAuthCallback(url, targetOrigin);
      if (callback) {
        finish({ success: true, ...callback });
        return;
      }
      const current = parseUrl(url);
      if (
        current?.origin === targetOrigin &&
        (current.pathname.startsWith('/console') ||
          current.pathname.startsWith('/oauth/linuxdo'))
      ) {
        finish({ success: true, url, returnedToTarget: true });
      }
    };
    const timer = setTimeout(() => {
      finish({ success: false, message: 'LinuxDO OAuth 登录等待超时' });
    }, timeoutMs);
    const listener = (updatedTabId, changeInfo, tab) => {
      if (updatedTabId !== tabId) {
        return;
      }
      inspectUrl(changeInfo.url || tab?.url || '');
    };
    chrome.tabs.onUpdated.addListener(listener);
    getTab(tabId).then((tab) => inspectUrl(tab?.url || ''));
  });
};

const completeLinuxDoOAuthLogin = async (tabId, origin) => {
  let authorizeNavigation = null;
  for (let loginHop = 0; loginHop < 2; loginHop += 1) {
    const loginUi = await waitForTargetLoginUi(tabId, origin).catch(
      () => null,
    );
    if (loginUi?.origin) {
      origin = loginUi.origin;
    }
    if (loginUi?.isLinuxDoPage) {
      authorizeNavigation = {
        authorized: true,
        tab: { url: loginUi.currentUrl || '' },
      };
      break;
    }
    if (!loginUi?.ready || !loginUi.state?.hasTargetContinueButton) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          '当前登录页尚未出现“使用 Linux.do 登录”按钮，请人工处理后再点继续，或直接跳过。',
        probeReason: 'linuxdo_continue_missing',
      };
    }
    const consentResult = await ensureLoginConsentChecked(
      tabId,
      origin,
    ).catch(() => null);
    if (consentResult?.clicked) {
      await sleep(300);
    }
    const startingUrl = loginUi.currentUrl || loginUi.state.currentUrl || '';
    const continueResult = await clickTargetLinuxDoContinue(tabId).catch(
      () => null,
    );
    if (!continueResult?.clicked) {
      return {
        loggedIn: false,
        manualRequired: true,
        message: '当前页面仍是登录页，请先完成登录后再点继续，或直接跳过。',
        probeReason: 'linuxdo_continue_missing',
      };
    }

    authorizeNavigation = await new Promise((resolve) => {
      let settled = false;
      let leftStartingUrl = false;
      const finish = (result) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(result);
      };
      const inspect = (url) => {
        if (!url) {
          return;
        }
        if (url !== startingUrl) {
          leftStartingUrl = true;
        }
        const current = parseUrl(url);
        if (current?.hostname === LINUXDO_HOST) {
          finish({ authorized: true, tab: { url } });
          return;
        }
        const relatedOrigin = getFengwindRelatedOrigin(origin, url);
        if (
          leftStartingUrl &&
          relatedOrigin !== origin &&
          isLoginPathname(current?.pathname || '')
        ) {
          finish({
            authorized: false,
            relatedLoginOrigin: relatedOrigin,
            tab: { url },
          });
          return;
        }
      };
      const timer = setTimeout(
        () => finish({ authorized: false, timedOut: true }),
        12000,
      );
      const listener = (updatedTabId, changeInfo, tab) => {
        if (updatedTabId === tabId) {
          inspect(changeInfo.url || tab?.url || '');
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
      getTab(tabId).then((tab) => inspect(tab?.url || ''));
    });
    if (authorizeNavigation?.authorized) {
      break;
    }
    if (authorizeNavigation?.relatedLoginOrigin) {
      origin = authorizeNavigation.relatedLoginOrigin;
      await waitForTabComplete(tabId).catch(() => false);
      await sleep(500);
      continue;
    }
    break;
  }
  if (!authorizeNavigation?.authorized) {
    const currentTab = await getTab(tabId).catch(() => null);
    const current = parseUrl(currentTab?.url || '');
    const returnedToLogin = Boolean(
      authorizeNavigation?.returnedToLogin ||
        (current?.origin === origin && isLoginPathname(current.pathname || '')),
    );
    return {
      loggedIn: false,
      manualRequired: true,
      message: returnedToLogin
        ? '当前页面仍是登录页，请先完成登录后再点继续，或直接跳过。'
        : '已点击 LinuxDO 登录，但没有进入授权页，请人工完成后再点继续。',
      probeReason: returnedToLogin
        ? 'linuxdo_returned_to_login'
        : 'linuxdo_authorize_navigation_timeout',
    };
  }
  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  const postLoginPath = KNOWN_CHECKIN_PATHS.get(hostname) || PERSONAL_PATH;
  await waitForTabComplete(tabId).catch(() => false);

  let allowResult = null;
  const allowDeadline = Date.now() + 10000;
  while (Date.now() < allowDeadline && !allowResult?.clicked) {
    const authorizeState = await inspectAuthPageState(tabId, origin).catch(
      () => null,
    );
    if (authorizeState?.manualChallengeDetected) {
      return {
        loggedIn: false,
        manualRequired: true,
        message:
          authorizeState.manualChallengeMessage ||
          'LinuxDO 授权页需要人工验证，请完成后再点继续。',
        probeReason: 'linuxdo_manual_challenge',
      };
    }
    allowResult = await clickLinuxDoAllow(tabId).catch(() => null);
    if (!allowResult?.clicked) {
      await sleep(500);
    }
  }
  if (!allowResult?.clicked) {
    return {
      loggedIn: false,
      manualRequired: true,
      message: 'LinuxDO 授权页尚未出现“允许”按钮，请人工处理后再点继续。',
      probeReason: 'linuxdo_allow_missing',
    };
  }

  const callback = await waitForOAuthCallback(tabId, origin).catch(
    () => null,
  );
  if (!callback?.success) {
    return {
      loggedIn: false,
      manualRequired: true,
      message: callback?.message || 'LinuxDO 授权回跳超时，请人工处理后再点继续。',
      probeReason: 'linuxdo_callback_timeout',
    };
  }

  if (callback.code && callback.state) {
    const callbackPageRedirect = await waitForTabUrl(
      tabId,
      (url) => {
        const current = parseUrl(url);
        return (
          current?.origin === origin &&
          !current.pathname.startsWith('/oauth/linuxdo')
        );
      },
      2500,
    );
    if (!callbackPageRedirect) {
      const finalizeResponse = await finalizeLinuxDoOAuth(
        tabId,
        origin,
        callback.code,
        callback.state,
      ).catch(() => null);
      if (finalizeResponse?.body?.success === false) {
        return {
          loggedIn: false,
          manualRequired: true,
          message:
            finalizeResponse.body.message || '目标站 LinuxDO OAuth 回调失败',
          probeReason: 'linuxdo_callback_failed',
        };
      }
    }
  }

  await chrome.tabs
    .update(tabId, { url: `${origin}${postLoginPath}`, active: true })
    .catch(() => null);
  await waitForTabComplete(tabId).catch(() => false);
  await sleep(500);
  const loginProbe = await probeTargetLogin(tabId, origin).catch(() => null);
  const uiProbe = await probeLoggedInUi(tabId, origin).catch(() => null);
  if (!loginProbe?.loggedIn && !uiProbe?.loggedInUi) {
    return {
      loggedIn: false,
      manualRequired: true,
      message: 'LinuxDO 已回跳，但目标站仍未确认登录，请人工处理后再点继续。',
      probeReason: loginProbe?.probeReason || 'linuxdo_target_login_unconfirmed',
      pageAuthSummary: loginProbe?.pageAuthSummary || '',
    };
  }

  return {
    loggedIn: true,
    loginPerformed: true,
    message: '已通过 LinuxDO 授权完成登录',
    probeSource: loginProbe?.loggedIn ? 'user_self' : 'ui',
    probeReason: loginProbe?.probeReason || uiProbe?.reason || '',
    pageAuthSummary: loginProbe?.pageAuthSummary || '',
  };
};

const ensureTargetLogin = async (tabId, origin) => {
  const currentTabForOrigin = await getTab(tabId).catch(() => null);
  origin = getFengwindRelatedOrigin(
    origin,
    currentTabForOrigin?.url || '',
  );
  const hostname = parseUrl(origin)?.hostname?.toLowerCase() || '';
  const currentParsedForOrigin = parseUrl(currentTabForOrigin?.url || '');
  if (
    DC_MIAUTH_TARGET_HOSTS.has(hostname) &&
    currentParsedForOrigin?.hostname === DC_MIAUTH_HOST &&
    currentParsedForOrigin.pathname.startsWith(DC_MIAUTH_PATH_PREFIX)
  ) {
    return completeDcMiAuthLogin(tabId, origin);
  }
  if (TOKEN_FAUCET_HOSTS.has(hostname)) {
    const currentTab = await getTab(tabId).catch(() => null);
    const currentHostname =
      parseUrl(currentTab?.url || '')?.hostname?.toLowerCase() || '';
    if (currentHostname === hostname) {
      return {
        loggedIn: true,
        loginPerformed: false,
        message: 'Token Faucet 将通过领取弹窗完成 GitHub 登录',
        probeSource: 'page_driven_auth',
        probeReason: 'token_faucet_claim_flow',
        pageAuthSummary: 'page_state=token_faucet_page_driven_auth',
      };
    }
  }
  let pageState = await inspectAuthPageState(tabId, origin).catch(() => null);
  if (
    pageState?.currentOrigin === origin &&
    isLoginPathname(pageState.pathname || '') &&
    !isExplicitLoginPageState(pageState)
  ) {
    const waitedLoginUi = await waitForTargetLoginUi(tabId, origin).catch(
      () => null,
    );
    if (waitedLoginUi?.origin) {
      origin = waitedLoginUi.origin;
    }
    pageState = waitedLoginUi?.state || pageState;
    if (waitedLoginUi?.isLinuxDoPage) {
      const linuxDoResult = await completeLinuxDoOAuthLogin(
        tabId,
        origin,
      ).catch(() => null);
      if (linuxDoResult?.loggedIn || linuxDoResult?.manualRequired) {
        return linuxDoResult;
      }
    }
    if (
      waitedLoginUi?.isDcMiAuthPage &&
      DC_MIAUTH_TARGET_HOSTS.has(hostname)
    ) {
      const dcMiAuthResult = await completeDcMiAuthLogin(
        tabId,
        origin,
      ).catch(() => null);
      if (dcMiAuthResult?.loggedIn || dcMiAuthResult?.manualRequired) {
        return dcMiAuthResult;
      }
    }
    if (!isExplicitLoginPageState(pageState)) {
      return {
        loggedIn: false,
        loginPerformed: false,
        manualRequired: true,
        message:
          '当前登录页仍在加载，尚未出现可用的登录按钮，请等待页面完成后再点继续，或直接跳过。',
        probeSource: 'login_page',
        probeReason: 'login_ui_render_timeout',
        pageAuthSummary: 'page_state=login_ui_render_timeout',
      };
    }
  }
  if (isExplicitLoginPageState(pageState)) {
    if (
      DC_MIAUTH_TARGET_HOSTS.has(hostname) &&
      pageState?.hasDcOAuthButton
    ) {
      const dcMiAuthResult = await completeDcMiAuthLogin(
        tabId,
        origin,
      ).catch(() => null);
      if (dcMiAuthResult?.loggedIn || dcMiAuthResult?.manualRequired) {
        return dcMiAuthResult;
      }
    }
    const storedCredential = await getLoginCredential(origin).catch(() => null);
    const consentResult = await ensureLoginConsentChecked(
      tabId,
      origin,
    ).catch(() => null);
    if (consentResult?.clicked) {
      await sleep(300);
    }
    const autoLoginResult = await submitFilledPasswordLoginWithRetry(
      tabId,
      origin,
      storedCredential,
      pageState?.hasTargetContinueButton && !storedCredential
        ? 1800
        : PASSIVE_LOGIN_CHALLENGE_HOSTS.has(hostname)
          ? PASSIVE_LOGIN_CHALLENGE_TIMEOUT_MS
          : FILLED_LOGIN_RETRY_TIMEOUT_MS,
    ).catch(() => null);
    if (autoLoginResult?.submitted) {
      const navigatedTab = await waitForTabUrl(
        tabId,
        (url) => {
          const parsed = parseUrl(url);
          return (
            parsed?.origin === origin &&
            !isLoginPathname(parsed.pathname || '')
          );
        },
        LOAD_TIMEOUT_MS,
      );
      if (navigatedTab) {
        await waitForTabComplete(tabId).catch(() => false);
        await sleep(500);
        pageState = await inspectAuthPageState(tabId, origin).catch(() => null);
        if (!isExplicitLoginPageState(pageState)) {
          const uiProbe = await probeLoggedInUi(tabId, origin).catch(
            () => null,
          );
          if (
            uiProbe?.loggedInUi ||
            isPersonalPathname(pageState?.pathname || '') ||
            pageState?.pathname === KNOWN_CHECKIN_PATHS.get(hostname)
          ) {
            return {
              loggedIn: true,
              loginPerformed: true,
              message: storedCredential
                ? '已使用插件保存的账号密码完成登录'
                : '已使用浏览器自动填充的账号密码完成登录',
              probeSource: storedCredential
                ? 'stored_credentials_form'
                : 'filled_password_form',
              probeReason: pageState?.pathname || 'login_redirect_complete',
              pageAuthSummary: storedCredential
                ? 'page_state=stored_credentials_login_completed'
                : 'page_state=filled_password_login_completed',
            };
          }
        }
      }
    }
    const shouldTryLinuxDoLogin =
      pageState?.hasTargetContinueButton &&
      (!storedCredential || autoLoginResult?.reason === 'challenge_detected');
    if (shouldTryLinuxDoLogin) {
      const linuxDoResult = await completeLinuxDoOAuthLogin(
        tabId,
        origin,
      ).catch(() => null);
      if (linuxDoResult?.loggedIn || linuxDoResult?.manualRequired) {
        return linuxDoResult;
      }
    }
    if (storedCredential) {
      const challengeSummary = String(
        autoLoginResult?.challengeMarker || '',
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240);
      const storedCredentialMessages = {
        challenge_detected:
          '已填入插件保存的账号密码，但登录页存在验证码或安全验证，请人工完成后点继续',
        credential_form_fields_missing:
          '当前登录页未识别到可填充的账号或密码输入框，请人工登录后点继续',
        ambiguous_login_button:
          '已填入插件保存的账号密码，但登录按钮不唯一，请人工确认后点继续',
        login_button_disabled:
          '已填入插件保存的账号密码，但登录按钮仍不可用，请检查用户协议或页面状态后点继续',
        button_missing:
          '已填入插件保存的账号密码，但未识别到登录按钮，请人工提交后点继续',
        stored_credentials_form:
          '已提交插件保存的账号密码，但站点仍停留在登录页，请检查账号密码后点继续',
      };
      return {
        loggedIn: false,
        loginPerformed: false,
        manualRequired: true,
        message:
          storedCredentialMessages[autoLoginResult?.reason] ||
          '插件保存的账号密码未能完成登录，请检查配置或人工登录后点继续',
        probeSource: 'stored_credentials_form',
        probeReason:
          autoLoginResult?.reason ||
          pageState?.pathname ||
          'stored_credentials_login_unconfirmed',
        pageAuthSummary: challengeSummary
          ? `page_state=stored_credentials_login_unconfirmed; challenge=${challengeSummary}`
          : 'page_state=stored_credentials_login_unconfirmed',
      };
    }
    return {
      loggedIn: false,
      loginPerformed: false,
      manualRequired: true,
      message:
        autoLoginResult?.reason === 'challenge_detected'
          ? '当前登录页检测到验证码或安全验证，请手动完成后再点继续，或直接跳过。'
          : '当前页面仍是登录页，请先完成登录后再点继续，或直接跳过。',
      probeSource: 'login_page',
      probeReason:
        autoLoginResult?.reason ||
        pageState?.pathname ||
        'login_page_detected',
      pageAuthSummary: [
        pageState?.hasVisibleLoginForm
          ? 'page_state=login_form_detected'
          : 'page_state=login_page_detected',
        Number.isInteger(autoLoginResult?.loginCandidateCount)
          ? `login_candidates=${autoLoginResult.loginCandidateCount}`
          : '',
        Number.isInteger(autoLoginResult?.enabledLoginCandidateCount)
          ? `enabled_login_candidates=${autoLoginResult.enabledLoginCandidateCount}`
          : '',
        Number.isInteger(autoLoginResult?.formLoginCandidateCount)
          ? `form_login_candidates=${autoLoginResult.formLoginCandidateCount}`
          : '',
      ]
        .filter(Boolean)
        .join('; '),
    };
  }

  const initialProbe = await probeTargetLogin(tabId, origin);
  if (initialProbe.loggedIn) {
    return {
      loggedIn: true,
      loginPerformed: false,
      message: '目标站已登录',
      probeSource: 'user_self',
      probeReason: initialProbe.probeReason || '',
      pageAuthSummary: initialProbe.pageAuthSummary || '',
    };
  }

  const initialUiProbe = await probeLoggedInUi(tabId, origin).catch(() => null);
  if (initialUiProbe?.loggedInUi) {
    return {
      loggedIn: true,
      loginPerformed: false,
      message: '已检测到站点登录界面',
      probeSource: 'ui',
      probeReason: initialUiProbe.reason || '',
      pageAuthSummary: initialProbe.pageAuthSummary || '',
    };
  }

  const currentTab = await getTab(tabId).catch(() => null);
  const currentUrl = currentTab?.url || '';
  const currentParsed = parseUrl(currentUrl);
  if (
    currentParsed?.origin === origin &&
    !isLoginPathname(currentParsed.pathname || '')
  ) {
    const loginEntryResult = await clickTargetLoginEntry(
      tabId,
      origin,
    ).catch(() => null);
    if (loginEntryResult?.clicked) {
      const waitedLoginUi = await waitForTargetLoginUi(tabId, origin).catch(
        () => null,
      );
      const loginEntryOrigin = waitedLoginUi?.origin || origin;
      const loginEntryState = waitedLoginUi?.state || null;
      if (waitedLoginUi?.isLinuxDoPage) {
        const loginResult = await completeLinuxDoOAuthLogin(
          tabId,
          loginEntryOrigin,
        ).catch(() => null);
        if (loginResult?.loggedIn || loginResult?.manualRequired) {
          return {
            ...loginResult,
            probeReason: appendResponseSummaryParts(
              'login_entry_clicked',
              loginResult.probeReason,
            ),
          };
        }
      }
      if (
        waitedLoginUi?.isDcMiAuthPage &&
        DC_MIAUTH_TARGET_HOSTS.has(hostname)
      ) {
        const loginResult = await completeDcMiAuthLogin(
          tabId,
          loginEntryOrigin,
        ).catch(() => null);
        if (loginResult?.loggedIn || loginResult?.manualRequired) {
          return {
            ...loginResult,
            probeReason: appendResponseSummaryParts(
              'login_entry_clicked',
              loginResult.probeReason,
            ),
          };
        }
      }
      if (isExplicitLoginPageState(loginEntryState)) {
        const loginResult = await ensureTargetLogin(tabId, loginEntryOrigin);
        if (loginResult?.loggedIn || loginResult?.manualRequired) {
          return {
            ...loginResult,
            probeReason: appendResponseSummaryParts(
              'login_entry_clicked',
              loginResult.probeReason,
            ),
          };
        }
      }
      if (!waitedLoginUi?.ready) {
        return {
          loggedIn: false,
          loginPerformed: false,
          manualRequired: true,
          message:
            '已进入登录页，但“使用 Linux.do 登录”按钮尚未加载完成，请等待页面完成后再点继续，或直接跳过。',
          probeSource: 'login_entry',
          probeReason: 'login_entry_ui_render_timeout',
          pageAuthSummary: 'page_state=login_entry_ui_render_timeout',
        };
      }
      const postEntryProbe = await probeLoggedInUi(tabId, origin).catch(
        () => null,
      );
      if (postEntryProbe?.loggedInUi) {
        return {
          loggedIn: true,
          loginPerformed: true,
          message: '已通过页面登录入口完成登录',
          probeSource: 'login_entry',
          probeReason: postEntryProbe.reason || 'login_entry_completed',
          pageAuthSummary: initialProbe.pageAuthSummary || '',
        };
      }
    }
  }
  if (
    currentParsed?.origin !== origin ||
    !isLoginPathname(currentParsed.pathname)
  ) {
    await chrome.tabs
      .update(tabId, { url: `${origin}${LOGIN_PATH}`, active: true })
      .catch(() => {});
    await waitForTabComplete(tabId).catch(() => false);
    const waitedLoginUi = await waitForTargetLoginUi(tabId, origin).catch(
      () => null,
    );
    const navigatedOrigin = waitedLoginUi?.origin || origin;
    const navigatedState = waitedLoginUi?.state || null;
    if (waitedLoginUi?.isLinuxDoPage) {
      return completeLinuxDoOAuthLogin(tabId, navigatedOrigin);
    }
    if (
      waitedLoginUi?.isDcMiAuthPage &&
      DC_MIAUTH_TARGET_HOSTS.has(hostname)
    ) {
      return completeDcMiAuthLogin(tabId, navigatedOrigin);
    }
    if (isExplicitLoginPageState(navigatedState)) {
      return ensureTargetLogin(tabId, navigatedOrigin);
    }
  }

  return {
    loggedIn: false,
    loginPerformed: false,
    manualRequired: true,
    message: MANUAL_LOGIN_REQUIRED_MESSAGE,
    probeSource: 'manual_login',
    probeReason: initialProbe.probeReason || initialUiProbe?.reason || '',
    pageAuthSummary: initialProbe.pageAuthSummary || '',
  };
};

const executeInTabV2 = async (tabId, args) => {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    args,
    func: async ({
      origin,
      statusPath,
      month,
      authorization = '',
      userId = '',
      buttonWaitTimeoutMs = 15000,
      postClickTimeoutMs = 12000,
    }) => {
      const buildUrl = (path, query = '') => {
        const url = new URL(path, origin);
        if (query) {
          url.search = query;
        }
        return url.toString();
      };

      const parseJson = async (response) => {
        const text = await response.text();
        if (!text) {
          return null;
        }
        try {
          return JSON.parse(text);
        } catch (error) {
          return { raw: text };
        }
      };

      const getAuthHeaders = () => {
        const headers = {
          Accept: 'application/json, text/plain, */*',
        };
        const normalizeToken = (value) => {
          if (value === undefined || value === null) {
            return '';
          }
          const raw = String(value).trim();
          if (!raw || raw.length < 12) {
            return '';
          }
          return /^Bearer\s+/i.test(raw) ? raw.replace(/^Bearer\s+/i, '') : raw;
        };
        const normalizeId = (value) => {
          if (value === undefined || value === null) {
            return '';
          }
          const raw = String(value).trim();
          return raw && raw !== '0' ? raw : '';
        };
        let token = normalizeToken(authorization);
        let resolvedUserId = normalizeId(userId);
        try {
          const safeParse = (value) => {
            if (typeof value !== 'string') {
              return value && typeof value === 'object' ? value : null;
            }
            const trimmed = value.trim();
            if (!trimmed) {
              return null;
            }
            try {
              return JSON.parse(trimmed);
            } catch (error) {
              return null;
            }
          };
          const inspectObject = (value, depth = 0) => {
            if (!value || typeof value !== 'object' || depth > 4) {
              return { token: '', userId: '' };
            }
            const directToken =
              normalizeToken(value.token) ||
              normalizeToken(value.access_token) ||
              normalizeToken(value.accessToken) ||
              normalizeToken(value.authToken) ||
              normalizeToken(value.jwt) ||
              normalizeToken(value.authorization);
            const directUserId =
              normalizeId(value.id) ||
              normalizeId(value.user_id) ||
              normalizeId(value.userId) ||
              normalizeId(value.uid);
            if (directToken || directUserId) {
              return { token: directToken, userId: directUserId };
            }
            for (const child of Object.values(value)) {
              const nested = inspectObject(child, depth + 1);
              if (nested.token || nested.userId) {
                return nested;
              }
            }
            return { token: '', userId: '' };
          };
          const inspectStorage = (storage) => {
            for (const key of [
              'user',
              'auth',
              'auth-storage',
              'token',
              'access_token',
              'accessToken',
            ]) {
              const inspected = inspectObject(safeParse(storage.getItem(key)));
              if (inspected.token || inspected.userId) {
                return inspected;
              }
            }
            for (let index = 0; index < storage.length; index += 1) {
              const key = storage.key(index) || '';
              const value = storage.getItem(key);
              const inspected = inspectObject(safeParse(value));
              if (inspected.token || inspected.userId) {
                return inspected;
              }
              if (/token|access|auth/i.test(key)) {
                const storedToken = normalizeToken(value);
                if (storedToken) {
                  return { token: storedToken, userId: '' };
                }
              }
            }
            return { token: '', userId: '' };
          };
          const inspectDomUserId = () => {
            const text = String(
              document.body?.innerText ||
                document.documentElement?.innerText ||
                '',
            )
              .replace(/\s+/g, ' ')
              .trim();
            const match =
              text.match(
                /(?:\u7528\u6237|User)\s*ID\s*[:\uff1a]?\s*([1-9]\d{0,12})/i,
              ) ||
              text.match(/(?:UID|User\s*#)\s*[:\uff1a]?\s*([1-9]\d{0,12})/i);
            return normalizeId(match?.[1]);
          };
          if (!token || !resolvedUserId) {
            const localAuth = inspectStorage(window.localStorage);
            const sessionAuth = inspectStorage(window.sessionStorage);
            token = token || localAuth.token || sessionAuth.token;
            resolvedUserId =
              resolvedUserId ||
              localAuth.userId ||
              sessionAuth.userId ||
              inspectDomUserId();
          }
        } catch (error) {
          // ignore auth header parse failure
        }
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        if (resolvedUserId) {
          headers['New-API-User'] = resolvedUserId;
        }
        return headers;
      };

      const request = async (method, path, query = '') => {
        const response = await fetch(buildUrl(path, query), {
          method,
          credentials: 'include',
          headers: getAuthHeaders(),
        });
        return {
          httpStatus: response.status,
          body: await parseJson(response),
        };
      };

      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const normalizeText = (text) =>
        String(text || '')
          .replace(/\s+/g, '')
          .trim();

      const getDocumentScopes = () => {
        const scopes = [];
        const visited = new Set();
        const visit = (currentDocument) => {
          if (!currentDocument || visited.has(currentDocument)) {
            return;
          }
          visited.add(currentDocument);
          scopes.push(currentDocument);
          for (const frame of currentDocument.querySelectorAll('iframe')) {
            try {
              visit(frame.contentDocument);
            } catch (error) {
              // Cross-origin frames are intentionally excluded.
            }
          }
        };
        visit(document);
        return scopes;
      };

      const getVisibleText = (element) => {
        return Array.from(
          new Set(
            [
              element?.innerText,
              element?.textContent,
              element?.value,
              element?.getAttribute?.('aria-label'),
              element?.getAttribute?.('title'),
            ]
              .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean),
          ),
        ).join(' ');
      };

      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const ownerWindow = element.ownerDocument?.defaultView || window;
        const style = ownerWindow.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };

      const detectManualChallenge = () => {
        const documentScopes = getDocumentScopes();
        const hasCompletedChallengeResponse = documentScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll(
              'input[name="cf-turnstile-response"], textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"]',
            ),
          ])
          .some((element) => String(element.value || '').trim().length > 10);
        const isChallengeCompleted = (element) => {
          const marker = [
            getVisibleText(element),
            element?.getAttribute?.('src'),
            element?.getAttribute?.('title'),
            element?.getAttribute?.('class'),
            element?.getAttribute?.('id'),
          ]
            .filter(Boolean)
            .join(' ');
          return (
            hasCompletedChallengeResponse ||
            /(?:验证|校验|挑战)(?:已)?(?:成功|完成|通过)|(?:^|[\s:：])成功[!！.]?(?:$|\s)|(?:verification|challenge)(?:\s+has)?\s+(?:succeeded|successful|completed|passed)|successfully\s+verified|(?:^|[\s:：])success(?:ful)?[!！.]?(?:$|\s)|\bverified\b/i.test(
              marker,
            )
          );
        };
        const challengeElement = documentScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll(
              [
                '[role="dialog"]',
                '.semi-modal',
                '.semi-modal-content',
                '.pow-captcha',
                '.pow-icon[role="button"]',
              ].join(', '),
            ),
          ])
          .filter(isVisible)
          .find((element) => {
            const marker = [
              getVisibleText(element),
              element.className,
              element.id,
              element.getAttribute?.('title'),
            ]
              .filter(Boolean)
              .join(' ');
            return (
              /安全验证|我不是机器人|SHIELD|pow-captcha|Security Check|captcha|challenge|turnstile/i.test(
                marker,
              ) && !isChallengeCompleted(element)
            );
          });

        const iframeChallenge = documentScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll('iframe[src], iframe[title]'),
          ])
          .filter(isVisible)
          .find((element) => {
            const marker = [
              element.getAttribute('src'),
              element.getAttribute('title'),
            ]
              .filter(Boolean)
              .join(' ');
            return (
              /captcha|challenge|turnstile|security/i.test(marker) &&
              !isChallengeCompleted(element)
            );
          });

        if (challengeElement || iframeChallenge) {
          return {
            detected: true,
            message:
              getVisibleText(challengeElement) ||
              '检测到安全验证弹窗，请人工完成验证，完成后助手会继续签到',
          };
        }

        return { detected: false, message: '' };
      };

      const isNavigationAction = (element) =>
        Boolean(
          element?.closest?.(
            'nav, [role="navigation"], .navbar, .navigation, [data-slot="navigation-menu"]',
          ),
        );
      const isKnownLotteryHost =
        window.location.hostname.toLowerCase() === 'sub.vcnovb.cn';

      const findCheckinModule = () => {
        const allVisibleDivs = getDocumentScopes()
          .flatMap((scope) => [
            ...scope.querySelectorAll('div, section, main, article'),
          ])
          .filter(isVisible);
        return (
          allVisibleDivs.find((element) => {
            const text = getVisibleText(element);
            const isKnownLotteryModule =
              isKnownLotteryHost &&
              /(?:\u5e78\u8fd0\u8f6c\u76d8|\u5f00\u59cb\u62bd\u5956|\u5f53\u524d\u53ef\u7528\s*\d+\s*\u6b21)/i.test(
                text,
              );
            if (
              !isKnownLotteryModule &&
              !/每日签到|立即签到|今日已签到|累计签到|签到|打卡|免费领取|每日领取|免费抽奖|每日抽奖|幸运转盘|抽取祝福|领取今日\s*Token|领取\s*Token/i.test(
                text,
              )
            ) {
              return false;
            }
            const hasButton = [
              ...element.querySelectorAll('button, [role="button"]'),
            ].some(isVisible);
            return hasButton;
          }) || null
        );
      };

      const getCheckinButtonState = () => {
        const module = findCheckinModule();
        const candidateScopes = module
          ? [module, ...getDocumentScopes()]
          : getDocumentScopes();
        const candidates = candidateScopes
          .flatMap((scope) => [
            ...scope.querySelectorAll(
              'button, [role="button"], a, input[type="button"], input[type="submit"]',
            ),
          ])
          .filter(isVisible)
          .filter((element, index, list) => list.indexOf(element) === index);

        const isLoginEntryElement = (element) => {
          const text = getVisibleText(element);
          const href = String(element.getAttribute?.('href') || '');
          const marker = [
            element.id,
            element.name,
            element.getAttribute?.('data-testid'),
            element.getAttribute?.('data-test-id'),
            element.getAttribute?.('aria-controls'),
            element.className,
          ]
            .filter(Boolean)
            .join(' ');
          const closestText = getVisibleText(
            element.closest?.('section, main, article, form, div') || element,
          );
          const combined = `${text} ${href} ${marker} ${closestText}`;
          const normalizedCombined = combined.replace(/[_-]+/g, ' ');
          const loginText = `${text} ${marker}`;
          const actionText = `${text} ${marker} ${closestText}`;
          return (
            ((/(?:\u767b\u5f55|\u767b\u9304|log\s*in|sign\s*in|login)/i.test(
              loginText,
            ) &&
              /(?:\u7b7e\u5230|\u6253\u5361|\u9886\u53d6|\u62bd\u53d6|\u62bd\u5956|check\s*-?\s*in|claim|reward|daily)/i.test(
                actionText,
              )) ||
              (/\blogin\b/i.test(normalizedCombined) &&
                /\b(?:checkin|check\s*in|sign|claim|reward|daily|entry)\b/i.test(
                  normalizedCombined,
                ))) &&
            !/(?:\u9000\u51fa\u767b\u5f55|log\s*out|logout)/i.test(combined) &&
            !element.disabled &&
            element.getAttribute('aria-disabled') !== 'true'
          );
        };

        const isActionableElement = (element) => {
          const text = getVisibleText(element);
          const normalizedText = normalizeText(text);
          const classText = `${element.className || ''} ${element.getAttribute?.('class') || ''}`;
          const hasHeading = Boolean(
            element.querySelector?.('h1, h2, h3, h4, h5, h6'),
          );
          const explicitAction =
            /立即签到|开始签到|点击签到|签到领取|打卡|免费领取|每日领取|领取免费|免费抽奖|每日抽奖|抽取祝福|领取今日\s*Token|领取\s*Token/i.test(
              text,
            );
          const isCheckinModuleHeader =
            hasHeading &&
            /每日签到|签到/i.test(text) &&
            !explicitAction;
          const knownLotteryAction =
            isKnownLotteryHost &&
            element.matches?.('button.lottery-cta__btn') &&
            /(?:\u5f00\u59cb\u62bd\u5956|\u62bd\u53d6\u795d\u798f|\u514d\u8d39\u62bd\u5956|\u6bcf\u65e5\u62bd\u5956)/i.test(
              text,
            );
          const loginAction =
            /(?:\u767b\u5f55|\u767b\u9304|log\s*in|sign\s*in|login)/i.test(
              text,
            );
          const safeAction =
            /立即签到|每日签到|签到|打卡|免费领取|每日领取|领取免费|免费抽奖|每日抽奖|抽取祝福|领取今日\s*Token|领取\s*Token/i.test(
              text,
            );
          const unsafeAction =
            /购买|付费|充值|消耗|余额|积分抽奖|额外|追加|再抽|继续抽/i.test(
              text,
            );
          return (
            (safeAction ||
              knownLotteryAction ||
              normalizedText.includes('立即签到')) &&
            !isCheckinModuleHeader &&
            !loginAction &&
            !unsafeAction &&
            !/今日已签到|已签到|今日已领取|已领取|今日已抽取|已抽取|今日\s*Token\s*已领取|加载中|loading/i.test(
              text,
            ) &&
            !/Linux\s*\.?\s*DO/i.test(text) &&
            !/semi-toast|notification/i.test(classText) &&
            !isNavigationAction(element) &&
            !element.disabled &&
            element.getAttribute('aria-disabled') !== 'true'
          );
        };
        const modernNewApiButton =
          candidates.find(
            (element) =>
              element.matches?.('button[data-slot="button"]') &&
              /立即签到/i.test(getVisibleText(element)) &&
              isActionableElement(element),
          ) || null;
        const actionableButton =
          modernNewApiButton || candidates.find(isActionableElement) || null;

        if (actionableButton) {
          return {
            status: 'actionable',
            button: actionableButton,
            text: getVisibleText(actionableButton),
          };
        }

        const alreadyButton =
          candidates.find((element) => {
            const text = getVisibleText(element);
            const knownLotteryAlready =
              isKnownLotteryHost &&
              element.matches?.('button.lottery-cta__btn') &&
              ((element.disabled &&
                !/(?:\u62bd\u5956\u4e2d|\u6b63\u5728\u62bd\u5956|\u8fdb\u884c\u4e2d|loading|\u52a0\u8f7d\u4e2d)/i.test(
                  text,
                )) ||
                /(?:\u4eca\u65e5\u5df2\u62bd\u5956|\u5df2\u62bd\u5956|\u62bd\u5956\u5b8c\u6210|\u6b21\u6570\u5df2\u7528\u5b8c)/i.test(
                  text,
                ));
            return (
              knownLotteryAlready ||
              /今日已签到|已签到|今日已领取|已领取|今日已抽取|已抽取|今日已抽奖|已抽奖|抽奖完成|今日\s*Token\s*已领取|免费次数已用完|抽奖次数已用完/i.test(
                text,
              )
            );
          }) || null;

        if (alreadyButton) {
          return {
            status: 'already',
            text: getVisibleText(alreadyButton),
          };
        }

        const loginEntryButton = candidates.find(isLoginEntryElement) || null;
        if (loginEntryButton) {
          return {
            status: 'login_required',
            button: loginEntryButton,
            text: getVisibleText(loginEntryButton),
          };
        }

        if (!module) {
          return { status: 'module_missing' };
        }

        return {
          status: 'module_present_unknown',
          text: getVisibleText(module),
        };
      };

      const triggerClick = (element) => {
        if (!element) {
          return false;
        }
        element.scrollIntoView({ block: 'center', inline: 'center' });
        const ownerWindow = element.ownerDocument?.defaultView || window;
        const eventOptions = {
          bubbles: true,
          cancelable: true,
          view: ownerWindow,
        };
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(
          (type) => {
            try {
              element.dispatchEvent(new MouseEvent(type, eventOptions));
            } catch (error) {
              // ignore and fall back to element.click()
            }
          },
        );
        if (typeof element.click === 'function') {
          element.click();
        }
        return true;
      };

      const waitForCheckinButton = async (
        timeoutMs = buttonWaitTimeoutMs,
      ) => {
        const startedAt = Date.now();
        let sawModule = false;

        while (Date.now() - startedAt < timeoutMs) {
          const manualChallenge = detectManualChallenge();
          if (manualChallenge.detected) {
            return {
              status: 'manual_required',
              message: manualChallenge.message,
            };
          }

          const buttonState = getCheckinButtonState();
          if (buttonState.status !== 'module_missing') {
            sawModule = true;
          }

          if (buttonState.status === 'actionable') {
            return {
              status: 'found',
              button: buttonState.button,
              message: buttonState.text || '立即签到',
            };
          }

          if (buttonState.status === 'login_required') {
            return {
              status: 'login_required',
              button: buttonState.button,
              message: buttonState.text || '登录后签到',
            };
          }

          if (buttonState.status === 'already') {
            return {
              status: 'already',
              message: buttonState.text || '今日已签到',
            };
          }

          await sleep(500);
        }

        if (!sawModule) {
          return {
            status: 'skipped',
            message: '未发现签到模块，按无需签到处理',
          };
        }

        return {
          status: 'unknown',
          message: '已发现签到模块，但未识别到可点击的签到按钮',
        };
      };

      const readToastMessage = () => {
        const selectors = [
          '.semi-toast-content',
          '.semi-notification-content',
          '.semi-modal-content',
          '[role="alert"]',
        ];
        return selectors
          .flatMap((selector) =>
            getDocumentScopes().flatMap((scope) => [
              ...scope.querySelectorAll(selector),
            ]),
          )
          .filter(isVisible)
          .map(getVisibleText)
          .filter(Boolean)
          .slice(-3)
          .join(' | ');
      };
      const readPageSuccessEvidence = () => {
        const bodyText = getDocumentScopes()
          .map((scope) => String(scope.body?.innerText || ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        const hasCalendarLegend =
          /已签到\s*今天\s*可补签/i.test(bodyText) &&
          /未来\s*7\s*天签到奖励/i.test(bodyText);
        const evidencePatterns = [
          /抽中祝福[^。；\n]{0,80}/i,
          /签到成功[^。；\n]{0,80}/i,
          /今日已签到|已经签到/i,
          /领取成功[^。；\n]{0,80}/i,
          /当前可用\s*0\s*次/i,
          /今日已抽取/i,
          /今日已抽奖|抽奖已完成|抽奖完成/i,
          /今日\s*Token\s*已领取/i,
        ];
        if (!hasCalendarLegend) {
          evidencePatterns.splice(3, 0, /已签到[^。；\n]{0,60}/i);
        }
        for (const pattern of evidencePatterns) {
          const matched = bodyText.match(pattern);
          if (matched?.[0]) {
            return matched[0].trim();
          }
        }
        return '';
      };

      const statusResponse = await request(
        'GET',
        statusPath,
        `month=${encodeURIComponent(month)}`,
      );
      const statusBody = statusResponse.body || {};
      const initialChallenge = detectManualChallenge();
      if (initialChallenge.detected) {
        return {
          status: 'manual_required',
          message: initialChallenge.message,
          statusResponse,
        };
      }
      let initialButtonState = getCheckinButtonState();
      if (
        initialButtonState.status === 'module_missing' &&
        document.querySelector('iframe')
      ) {
        const iframeDeadline = Date.now() + Math.min(buttonWaitTimeoutMs, 5000);
        while (
          initialButtonState.status === 'module_missing' &&
          Date.now() < iframeDeadline
        ) {
          await sleep(250);
          initialButtonState = getCheckinButtonState();
        }
      }
      const pageText = getDocumentScopes()
        .map((scope) => String(scope.body?.innerText || ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      const hasLoggedOutUiEvidence =
        /(?:请先登录|登录后|登錄後|未登录|尚未登录|login\s+required|log\s*in\s+to|sign\s*in\s+to|please\s+log\s*in|not\s+logged\s+in)/i.test(
          pageText,
        );
      const hasExplicitLogoutAction = getDocumentScopes()
        .flatMap((scope) => [
          ...scope.querySelectorAll('a, button, [role="button"]'),
        ])
        .filter(isVisible)
        .some((element) =>
          /^(?:退出|退出登录|注销|Log\s*out|Sign\s*out)$/i.test(
            getVisibleText(element).trim(),
          ),
        );
      const hasLoggedInUiEvidence =
        !hasLoggedOutUiEvidence &&
        (hasExplicitLogoutAction ||
          /(?:用户|User)\s*ID\s*[:：]?\s*[1-9]\d*|退出登录|注销|Log\s*out|控制台|个人中心|当前登录会话|Active login session/i.test(
            pageText,
          ));
      let preflightButtonResult = null;
      const waitForPageActionBeforeAuthFailure = async () => {
        if (initialButtonState.status === 'actionable') {
          return {
            status: 'found',
            button: initialButtonState.button,
            message: initialButtonState.text || '立即签到',
          };
        }
        if (initialButtonState.status === 'already') {
          return {
            status: 'already',
            message: initialButtonState.text || '今日已签到',
          };
        }
        if (initialButtonState.status === 'login_required') {
          return {
            status: 'login_required',
            button: initialButtonState.button,
            message: initialButtonState.text || '登录后签到',
          };
        }
        if (!preflightButtonResult) {
          preflightButtonResult = await waitForCheckinButton();
          if (preflightButtonResult.status === 'found') {
            initialButtonState = {
              status: 'actionable',
              button: preflightButtonResult.button,
              text: preflightButtonResult.message || '立即签到',
            };
          } else if (preflightButtonResult.status === 'already') {
            initialButtonState = {
              status: 'already',
              text: preflightButtonResult.message || '今日已签到',
            };
          }
        }
        return preflightButtonResult;
      };
      const hasPageFallbackEvidence = () => {
        if (hasLoggedInUiEvidence) {
          return true;
        }
        if (initialButtonState.status !== 'actionable') {
          return false;
        }
        const actionText = initialButtonState.text || '';
        const actionButton = initialButtonState.button;
        const isPublicPageAction =
          /抽取祝福|开始抽奖|免费抽奖|每日抽奖|免费领取|每日领取|领取免费|领取今日\s*Token/i.test(
            actionText,
          ) ||
          (isKnownLotteryHost &&
            actionButton?.matches?.('button.lottery-cta__btn'));
        const isModernNewApiCheckinButton =
          /立即签到/i.test(actionText) &&
          Boolean(
            actionButton?.matches?.('button[data-slot="button"]') ||
              /(?:^|\s)group\/button(?:\s|$)/i.test(
                String(actionButton?.className || ''),
              ),
          );
        return isPublicPageAction || isModernNewApiCheckinButton;
      };
      if (initialButtonState.status === 'already') {
        return {
          status: 'already',
          message: initialButtonState.text || '今日已签到',
          statusResponse,
        };
      }

      if (
        statusResponse.httpStatus === 401 ||
        statusResponse.httpStatus === 403
      ) {
        if (!hasPageFallbackEvidence()) {
          const waitedButton = await waitForPageActionBeforeAuthFailure();
          if (waitedButton?.status === 'manual_required') {
            return {
              status: 'manual_required',
              message: waitedButton.message,
              statusResponse,
            };
          }
          if (waitedButton?.status === 'login_required') {
            return {
              status: 'login_required',
              message: waitedButton.message || '登录后签到',
              statusResponse,
            };
          }
          if (waitedButton?.status === 'already') {
            return {
              status: 'already',
              message: waitedButton.message || '今日已签到',
              statusResponse,
            };
          }
        }
        if (!hasPageFallbackEvidence()) {
          return {
            status: 'unauthenticated',
            message: '目标站点未登录或登录状态已失效',
            statusResponse,
          };
        }
      }

      if (statusBody.success === false) {
        const message = statusBody.message || '获取签到状态失败';
        if (/未启用|disabled/i.test(message)) {
          return {
            status: 'disabled',
            message,
            statusResponse,
          };
        }
        if (/登录|login/i.test(message)) {
          if (!hasPageFallbackEvidence()) {
            const waitedButton = await waitForPageActionBeforeAuthFailure();
            if (waitedButton?.status === 'manual_required') {
              return {
                status: 'manual_required',
                message: waitedButton.message,
                statusResponse,
              };
            }
            if (waitedButton?.status === 'login_required') {
              return {
                status: 'login_required',
                message: waitedButton.message || '登录后签到',
                statusResponse,
              };
            }
            if (waitedButton?.status === 'already') {
              return {
                status: 'already',
                message: waitedButton.message || '今日已签到',
                statusResponse,
              };
            }
          }
          if (!hasPageFallbackEvidence()) {
            return {
              status: 'unauthenticated',
              message,
              statusResponse,
            };
          }
        }
      }

      if (statusBody?.data?.stats?.checked_in_today === true) {
        return {
          status: 'already',
          message: '今日已签到',
          statusResponse,
        };
      }

      const buttonResult =
        initialButtonState.status === 'actionable'
          ? {
              status: 'found',
              button: initialButtonState.button,
              message: initialButtonState.text || '立即签到',
            }
            : initialButtonState.status === 'already'
              ? {
                  status: 'already',
                  message: initialButtonState.text || '今日已签到',
                }
            : preflightButtonResult || (await waitForCheckinButton());
      if (buttonResult.status === 'manual_required') {
        return {
          status: 'manual_required',
          message: buttonResult.message,
          statusResponse,
        };
      }
      if (buttonResult.status === 'login_required') {
        if (buttonResult.button) {
          triggerClick(buttonResult.button);
          await sleep(800);
        }
        return {
          status: 'login_required',
          message: buttonResult.message || '登录后签到',
          statusResponse,
          pageAuthSummary: 'login_entry=clicked',
        };
      }
      if (buttonResult.status === 'already') {
        return {
          status: 'already',
          message: buttonResult.message || '今日已签到',
          statusResponse,
        };
      }
      if (buttonResult.status === 'skipped') {
        return {
          status: 'skipped',
          message: buttonResult.message || '未发现签到模块，按无需签到处理',
          statusResponse,
        };
      }
      if (buttonResult.status === 'unknown') {
        return {
          status: 'failed',
          message:
            buttonResult.message ||
            '已发现签到模块，但未识别到可点击的签到按钮',
          statusResponse,
        };
      }

      await sleep(1200);
      triggerClick(buttonResult.button);
      const loginNavigation = await new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          window.removeEventListener('popstate', listener);
          window.removeEventListener('hashchange', listener);
          resolve(value);
        };
        const inspect = () => {
          const current = new URL(window.location.href);
          if (
            current.origin !== origin ||
            /(?:^|\/)(?:login|sign-?in)(?:\/|$)/i.test(current.pathname)
          ) {
            finish({
              url: current.href,
              pathname: current.pathname,
              origin: current.origin,
            });
          }
        };
        const listener = () => {
          setTimeout(inspect, 50);
        };
        const timer = setTimeout(() => finish(null), 2500);
        window.addEventListener('popstate', listener);
        window.addEventListener('hashchange', listener);
        setTimeout(inspect, 350);
        setTimeout(inspect, 900);
      });
      if (loginNavigation) {
        return {
          status: 'login_required',
          message: buttonResult.message || '登录后签到',
          statusResponse,
          pageAuthSummary: `login_entry=${loginNavigation.pathname || 'navigated'}`,
        };
      }

      const startedAt = Date.now();
      const effectivePostClickTimeoutMs =
        /抽取祝福|祝福抽取|开始抽奖|抽奖中/i.test(
          buttonResult.message || '',
        ) ||
        (isKnownLotteryHost &&
          buttonResult.button?.matches?.('button.lottery-cta__btn'))
        ? Math.max(postClickTimeoutMs, 30000)
        : postClickTimeoutMs;
      while (Date.now() - startedAt < effectivePostClickTimeoutMs) {
        await sleep(1000);

        const manualChallenge = detectManualChallenge();
        if (manualChallenge.detected) {
          return {
            status: 'manual_required',
            message: manualChallenge.message,
            statusResponse,
          };
        }

        const postClickStatus = await request(
          'GET',
          statusPath,
          `month=${encodeURIComponent(month)}`,
        ).catch(() => null);
        const postClickBody = postClickStatus?.body || {};

        if (postClickBody?.data?.stats?.checked_in_today === true) {
          const today = new Date().toISOString().slice(0, 10);
          const record = (postClickBody?.data?.stats?.records || []).find(
            (item) => item?.checkin_date === today,
          );
          const quota = record?.quota_awarded;
          return {
            status: 'success',
            message:
              quota === undefined ? '签到成功' : `签到成功，获得额度 ${quota}`,
            statusResponse,
            postClickStatus,
          };
        }

        const toast = readToastMessage();
        if (
          /今日已签到|已签到|今日已领取|已领取|今日已抽取|已抽取|今日已抽奖|已抽奖|今日\s*Token\s*已领取|免费次数已用完|抽奖次数已用完/i.test(
            toast,
          )
        ) {
          return {
            status: 'already',
            message: toast,
            statusResponse,
            postClickStatus,
          };
        }
        if (
          /签到成功|领取成功|抽奖成功|抽奖完成|打卡成功|抽中祝福|获得.{0,40}(?:奖励|祝福|quota|额度)|check.?in successful|claim(?:ed)? successfully/i.test(
            toast,
          )
        ) {
          return {
            status: 'success',
            message: toast,
            statusResponse,
            postClickStatus,
          };
        }
        const postClickButtonState = getCheckinButtonState();
        if (postClickButtonState.status === 'already') {
          return {
            status: 'success',
            message: postClickButtonState.text || '签到成功',
            statusResponse,
            postClickStatus,
          };
        }
        if (postClickButtonState.status !== 'actionable') {
          const pageSuccessEvidence = readPageSuccessEvidence();
          if (pageSuccessEvidence) {
            return {
              status: 'success',
              message: pageSuccessEvidence,
              statusResponse,
              postClickStatus,
            };
          }
        }
        if (
          /安全验证|我不是机器人|SHIELD|Turnstile|captcha|Security Check/i.test(
            toast,
          )
        ) {
          return {
            status: 'manual_required',
            message:
              toast ||
              '检测到安全验证弹窗，请人工完成验证，完成后助手会继续签到',
            statusResponse,
            postClickStatus,
          };
        }
      }

      const finalStatus = await request(
        'GET',
        statusPath,
        `month=${encodeURIComponent(month)}`,
      ).catch(() => null);
      if (finalStatus?.body?.data?.stats?.checked_in_today === true) {
        return {
          status: 'success',
          message: '签到成功',
          statusResponse,
          finalStatus,
        };
      }

      return {
        status: 'failed',
        message: readToastMessage() || '已点击签到按钮，但未确认签到成功',
        statusResponse,
        finalStatus,
      };
    },
  });
  return result?.result;
};

const inspectVisibleCheckinAction = async (tabId, expectedOrigin = '') => {
  if (!Number.isInteger(tabId)) {
    return null;
  }
  const result = await runPageScript(
    tabId,
    [{ expectedOrigin }],
    ({ expectedOrigin }) => {
      const current = new URL(window.location.href);
      if (expectedOrigin && current.origin !== expectedOrigin) {
        return {
          actionable: false,
          reason: 'origin_mismatch',
          origin: current.origin,
          pathname: current.pathname,
        };
      }
      const scopes = [];
      const visited = new Set();
      const visit = (currentDocument) => {
        if (!currentDocument || visited.has(currentDocument)) {
          return;
        }
        visited.add(currentDocument);
        scopes.push(currentDocument);
        for (const frame of currentDocument.querySelectorAll('iframe')) {
          try {
            visit(frame.contentDocument);
          } catch (error) {
            // Cross-origin frames cannot be inspected.
          }
        }
      };
      visit(document);
      const getText = (element) =>
        [
          element?.innerText,
          element?.textContent,
          element?.value,
          element?.getAttribute?.('aria-label'),
          element?.getAttribute?.('title'),
        ]
          .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join(' ');
      const isVisible = (element) => {
        if (!element) {
          return false;
        }
        const ownerWindow = element.ownerDocument?.defaultView || window;
        const style = ownerWindow.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity || 1) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const actionPattern =
        /立即签到|开始签到|点击签到|签到领取|打卡|免费领取|每日领取|领取免费|免费抽奖|每日抽奖|抽取祝福|领取今日\s*Token|领取\s*Token/i;
      const completedPattern =
        /今日已签到|已签到|今日已领取|已领取|今日已抽取|已抽取|今日\s*Token\s*已领取|加载中|loading/i;
      const unsafePattern =
        /购买|付费|充值|消耗|余额|积分抽奖|额外|追加|再抽|继续抽/i;
      const candidates = scopes
        .flatMap((scope) => [
          ...scope.querySelectorAll(
            'button, [role="button"], a, input[type="button"], input[type="submit"]',
          ),
        ])
        .filter(isVisible)
        .filter((element, index, elements) => elements.indexOf(element) === index)
        .filter((element) => {
          const text = getText(element);
          return (
            actionPattern.test(text) &&
            !completedPattern.test(text) &&
            !unsafePattern.test(text) &&
            !/(?:登录|登錄|log\s*in|sign\s*in|login)/i.test(text) &&
            !element.disabled &&
            element.getAttribute?.('aria-disabled') !== 'true' &&
            !element.closest?.(
              'nav, [role="navigation"], .navbar, .navigation, [data-slot="navigation-menu"]',
            )
          );
        });
      const target =
        candidates.find((element) => /立即签到/i.test(getText(element))) ||
        candidates[0] ||
        null;
      return {
        actionable: Boolean(target),
        text: target ? getText(target).slice(0, 120) : '',
        origin: current.origin,
        pathname: current.pathname,
      };
    },
  );
  return result || null;
};

const publishChannelProgress = async (job, result) => {
  if (job && !isCurrentActiveJob(job)) {
    return result;
  }
  const storedResult = upsertChannelResult(result);
  if (job) {
    job.done = countSettledResults();
  }
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result: storedResult,
  });
  return storedResult;
};

const getResultByQueueIndex = (queueIndex) => {
  return (
    runtimeState.results.find((item) => item?.queueIndex === queueIndex) || null
  );
};

const buildChannelCheckinContext = (channel, channelIndex) => {
  const rawBaseUrl = channel.baseUrl || channel.base_url || '';
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const personalUrl = buildCheckinUrl(
    baseUrl,
    channel.checkinUrl || channel.checkin_url || '',
    channel.checkinPath || channel.checkin_path || '',
  );
  const personalPath = parseUrl(personalUrl)?.pathname || PERSONAL_PATH;
  const invalidResult =
    !baseUrl || !personalUrl
      ? buildChannelResult(
          channel,
          rawBaseUrl,
          '',
          'failed',
          '渠道 base_url 无效',
          {
            queueIndex: channelIndex,
            checkinPhase: 'invalid_target',
          },
        )
      : null;

  return {
    baseUrl,
    personalUrl,
    personalPath,
    invalidResult,
  };
};

const getChannelExecutionKey = (channel, channelIndex) => {
  const context = buildChannelCheckinContext(channel, channelIndex);
  if (context.invalidResult) {
    return `invalid:${channelIndex}`;
  }
  const origin =
    normalizeOriginKey(getOrigin(context.personalUrl) || context.baseUrl) ||
    `channel:${channelIndex}`;
  const personalPath =
    parseUrl(context.personalUrl)?.pathname || normalizeCheckinPath('');
  const strategy = getChannelCheckinStrategy(channel) || 'auto';
  return `${origin}|${personalPath}|${strategy}`;
};

const groupChannelIndexesByOrigin = (job, indexes = []) => {
  const groups = new Map();
  indexes.forEach((channelIndex) => {
    const channel = job.channels[channelIndex];
    if (!channel) {
      return;
    }
    const key = getChannelExecutionKey(channel, channelIndex);
    const group = groups.get(key) || [];
    group.push(channelIndex);
    groups.set(key, group);
  });
  return Array.from(groups.values());
};

const buildSameOriginResult = (
  sourceResult,
  channel,
  channelIndex,
  sourceChannelId,
) => {
  const context = buildChannelCheckinContext(channel, channelIndex);
  if (context.invalidResult) {
    return context.invalidResult;
  }
  const {
    queueIndex: _queueIndex,
    channelId: _channelId,
    channelName: _channelName,
    baseUrl: _baseUrl,
    personalUrl: _personalUrl,
    host: _host,
    updatedAt: _updatedAt,
    status,
    message,
    responseSummary,
    ...extras
  } = sourceResult || {};
  return buildChannelResult(
    channel,
    context.baseUrl,
    context.personalUrl,
    status || 'failed',
    message || '同站点签到结果未知',
    {
      ...extras,
      queueIndex: channelIndex,
      responseSummary: appendResponseSummaryParts(
        responseSummary,
        `same_origin_source=${sourceChannelId || 'unknown'}`,
      ),
    },
  );
};

const publishSameOriginResultCopies = async (
  job,
  sourceResult,
  duplicateIndexes = [],
) => {
  const copiedResults = [];
  for (const channelIndex of duplicateIndexes) {
    const channel = job.channels[channelIndex];
    if (!channel) {
      continue;
    }
    const copiedResult = buildSameOriginResult(
      sourceResult,
      channel,
      channelIndex,
      sourceResult?.channelId,
    );
    copiedResults.push(await publishChannelProgress(job, copiedResult));
  }
  return copiedResults;
};

const getPageDuplicateIndexes = (job, leaderIndex) => {
  const duplicates = job?.pageFallbackDuplicateIndexes?.[leaderIndex];
  return Array.isArray(duplicates)
    ? duplicates.filter((index) => Number.isInteger(index))
    : [];
};

const countRemainingPageChannels = (job) => {
  const leaders = Array.isArray(job?.pageFallbackIndexes)
    ? job.pageFallbackIndexes
    : [];
  return leaders.reduce(
    (total, leaderIndex) =>
      total + 1 + getPageDuplicateIndexes(job, leaderIndex).length,
    0,
  );
};

const buildStoppedChannelResult = (
  channel,
  baseUrl,
  personalUrl,
  channelIndex,
  startedAt,
) => {
  return buildChannelResult(
    channel,
    baseUrl,
    personalUrl,
    'stopped',
    '自动签到已停止',
    {
      queueIndex: channelIndex,
      durationMs: Date.now() - startedAt,
      checkinPhase: 'stopped',
    },
  );
};

const runChannelDirectCheckin = async (
  channel,
  job,
  channelIndex,
  { baseUrl, personalUrl },
  { startedAt = Date.now(), phase = 'single' } = {},
) => {
  const checkinPhase = phase === 'batch' ? 'direct_batch' : 'direct_single';
  const runningMessage =
    phase === 'batch' ? '正在批量调用签到接口' : '正在尝试后台接口签到';
  await publishChannelProgress(
    job,
    buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'running',
      runningMessage,
      {
        queueIndex: channelIndex,
        checkinMethod: 'direct_api',
        checkinPhase,
      },
    ),
  );

  const directAbortController = registerDirectAbortController();
  let directTimeoutId = null;
  const directTimeoutMs = Math.min(
    DIRECT_CHECKIN_TIMEOUT_MS,
    CHANNEL_TIMEOUT_MS,
  );
  const directTimeoutPromise = new Promise((resolve) => {
    directTimeoutId = setTimeout(() => {
      directAbortController?.abort();
      resolve(buildPageFallbackResult('后台接口尝试超时，回退到页面流程'));
    }, directTimeoutMs);
  });
  const directResult = await Promise.race([
    executeBackgroundDirectCheckin(channel, baseUrl, getCurrentMonth(), {
      signal: directAbortController?.signal,
    }),
    directTimeoutPromise,
  ]).finally(() => {
    if (directTimeoutId !== null) {
      clearTimeout(directTimeoutId);
    }
    unregisterDirectAbortController(directAbortController);
  });

  if (job.status === 'stopped') {
    return buildStoppedChannelResult(
      channel,
      baseUrl,
      personalUrl,
      channelIndex,
      startedAt,
    );
  }

  if (directResult && isTerminalDirectStatus(directResult.status)) {
    const result = buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      directResult.status || 'failed',
      directResult.message || '后台接口签到结果未知',
      {
        queueIndex: channelIndex,
        durationMs: Date.now() - startedAt,
        checkinPhase,
        ...buildExecutionResultExtras(directResult),
      },
    );
    await publishChannelProgress(job, result);
    return result;
  }

  const pendingMessage =
    directResult?.status && directResult.status !== 'page_fallback'
      ? `接口签到未成功：${directResult.message || directResult.status}，等待页面签到`
      : directResult?.message || '接口签到未确认成功，等待页面签到';

  const pendingResult = buildChannelResult(
    channel,
    baseUrl,
    personalUrl,
    PAGE_PENDING_STATUS,
    pendingMessage,
    {
      queueIndex: channelIndex,
      durationMs: Date.now() - startedAt,
      checkinPhase,
      fallbackToPage: true,
      directStatus: directResult?.status || '',
      ...buildExecutionResultExtras(directResult || {}, {
        checkinMethod: 'direct_api',
      }),
    },
  );
  await publishChannelProgress(job, pendingResult);
  return pendingResult;
};

const buildDirectBatchSummary = (results = []) => {
  const summary = summarizeResults(results);
  const successResults = results.filter(
    (result) => result?.status === 'success',
  );
  const rewardDetails = successResults
    .map((result) => {
      const rewardText = result.rewardText || getRewardText(result.reward);
      return rewardText
        ? `${result.channelName || `#${result.channelId}`}: ${rewardText}`
        : '';
    })
    .filter(Boolean);

  return {
    total: results.length,
    success: summary.success || 0,
    already: summary.already || 0,
    completed: (summary.success || 0) + (summary.already || 0),
    disabled: summary.disabled || 0,
    unauthenticated: summary.unauthenticated || 0,
    failed: summary.failed || 0,
    pagePending: summary[PAGE_PENDING_STATUS] || 0,
    rewardDetails,
  };
};

const formatDirectBatchMessage = (batchSummary) => {
  const parts = [
    `完成 ${batchSummary.completed || 0}`,
    `新签到 ${batchSummary.success || 0}`,
    batchSummary.already ? `原本已签 ${batchSummary.already}` : '',
    batchSummary.disabled ? `未开启 ${batchSummary.disabled}` : '',
    batchSummary.unauthenticated
      ? `未登录 ${batchSummary.unauthenticated}`
      : '',
    batchSummary.failed ? `失败 ${batchSummary.failed}` : '',
    `未成功待页面签到 ${batchSummary.pagePending || 0}`,
  ].filter(Boolean);
  const rewardPreview = (batchSummary.rewardDetails || []).slice(0, 3);
  const rewardText =
    rewardPreview.length > 0
      ? `；奖励：${rewardPreview.join('，')}${
          batchSummary.rewardDetails.length > rewardPreview.length ? ' 等' : ''
        }`
      : '';
  return `接口批量签到完成：${parts.join('，')}${rewardText}`;
};

const runDirectBatchForJob = async (job, startIndex = 0) => {
  const channelIndexes = [];
  for (let index = startIndex; index < job.channels.length; index += 1) {
    const existing = getResultByQueueIndex(index);
    if (
      existing?.status &&
      !['pending', 'running', PAGE_PENDING_STATUS].includes(existing.status)
    ) {
      continue;
    }
    channelIndexes.push(index);
  }

  if (channelIndexes.length === 0) {
    job.directBatchCompleted = true;
    job.directBatch = buildDirectBatchSummary([]);
    return;
  }

  const channelGroups = groupChannelIndexesByOrigin(job, channelIndexes);
  let cursor = 0;
  const workerCount = Math.min(DIRECT_BATCH_CONCURRENCY, channelGroups.length);
  const worker = async () => {
    while (cursor < channelGroups.length) {
      if (
        runtimeState.activeJob?.id !== job.id ||
        job.status === 'stopped' ||
        job.status === 'manual_required'
      ) {
        break;
      }
      const channelGroup = channelGroups[cursor];
      cursor += 1;
      const channelIndex = channelGroup[0];
      const duplicateIndexes = channelGroup.slice(1);
      const channel = job.channels[channelIndex];
      job.currentIndex = channelIndex;
      job.message = `正在批量调用签到接口 ${cursor}/${channelGroups.length} 个站点`;
      await persistState();

      const context = buildChannelCheckinContext(channel, channelIndex);
      if (context.invalidResult) {
        await publishChannelProgress(job, context.invalidResult);
        continue;
      }

      const result = await runChannelDirectCheckin(
        channel,
        job,
        channelIndex,
        context,
        {
          phase: 'batch',
        },
      );
      if (!isCurrentActiveJob(job)) {
        break;
      }
      if (
        ['success', 'already'].includes(result?.status) &&
        channel.canCheckin === false
      ) {
        await updateChannelCheckinEnabled(
          job,
          channelIndex,
          true,
          'batch_success',
        );
      }
      await publishSameOriginResultCopies(job, result, duplicateIndexes);
      await appendLog(
        result.status === 'failed' ? 'error' : 'info',
        result.message,
        {
          channelId: channel.id,
          status: result.status,
          baseUrl: result.baseUrl,
          phase: 'direct_batch',
        },
      );
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  if (!isCurrentActiveJob(job)) {
    return;
  }
  const batchResults = channelIndexes
    .map((channelIndex) => getResultByQueueIndex(channelIndex))
    .filter(Boolean);
  const batchSummary = buildDirectBatchSummary(batchResults);
  job.directBatchCompleted = true;
  job.directBatch = batchSummary;
  job.done = countSettledResults();
  job.currentIndex = startIndex;
  job.message = formatDirectBatchMessage(batchSummary);
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });
  await appendLog('info', job.message, batchSummary);
};

const isSilentPageTerminalStatus = (status) => {
  return ['success', 'already', 'disabled'].includes(status);
};

const runSilentPageCheckin = async (channel, job, channelIndex) => {
  const { baseUrl, personalUrl, personalPath, invalidResult } =
    buildChannelCheckinContext(channel, channelIndex);
  if (invalidResult) {
    return invalidResult;
  }

  const startedAt = Date.now();
  let tab = null;
  clearManualNetworkEvents(job, channelIndex);
  await publishChannelProgress(
    job,
    buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'running',
      '正在静默加载页面并尝试自动签到',
      {
        queueIndex: channelIndex,
        checkinMethod: 'page_ui',
        checkinAdapter: 'silent-page',
        checkinPhase: 'silent_page',
      },
    ),
  );

  try {
    tab = await chrome.tabs.create({
      url: personalUrl,
      active: false,
    });
    if (!Number.isInteger(tab?.id)) {
      throw new Error('静默签到页面创建失败');
    }
    activeSilentPageRuns.set(tab.id, {
      jobId: job.id,
      channelIndex,
      origin: getOrigin(personalUrl) || getOrigin(baseUrl),
    });
    const loaded = await waitForTabComplete(tab.id, LOAD_TIMEOUT_MS);
    if (!loaded) {
      throw new Error('静默签到页面加载超时');
    }
    await injectManualNetworkRecorder(tab.id).catch(() => false);
    await sleep(700);

    let pageResult = await executeCheckinFlowV2(
      tab.id,
      getOrigin(personalUrl) || getOrigin(baseUrl),
      getCurrentMonth(),
      personalUrl,
      personalPath,
      {
        active: false,
        buttonWaitTimeoutMs: SILENT_PAGE_BUTTON_WAIT_TIMEOUT_MS,
        postClickTimeoutMs: SILENT_PAGE_POST_CLICK_TIMEOUT_MS,
      },
    ).catch((error) =>
      isChromeBlockedPageError(error)
        ? toChromeBlockedManualResult(error)
        : {
            status: 'failed',
            message: error?.message || '静默页面自动签到失败',
          },
    );

    await sleep(350);
    const networkEvents = getManualNetworkEvents(job, channelIndex);
    const inferredResult = inferManualCheckinResult(networkEvents);
    const pageActionState = await inspectVisibleCheckinAction(
      tab.id,
      getOrigin(personalUrl) || getOrigin(baseUrl),
    ).catch(() => null);
    const inferenceRejected =
      pageActionState?.actionable === true &&
      ['success', 'already'].includes(inferredResult?.status);
    if (inferredResult && !inferenceRejected) {
      pageResult = isSilentPageTerminalStatus(pageResult?.status)
        ? {
            ...pageResult,
            reward: pageResult?.reward || inferredResult.reward || null,
            responseSummary: appendManualNetworkSummary(
              pageResult?.responseSummary,
              networkEvents,
            ),
          }
        : {
            ...pageResult,
            ...inferredResult,
            checkinMethod: 'page_ui',
            checkinAdapter: 'silent-page-network-inference',
            responseSummary: appendManualNetworkSummary(
              pageResult?.responseSummary,
              networkEvents,
            ),
          };
    } else if (inferenceRejected) {
      pageResult = {
        ...pageResult,
        message:
          ['failed', 'skipped', undefined, null].includes(pageResult?.status)
            ? `页面仍显示可点击的签到按钮“${
                pageActionState.text || '立即签到'
              }”，未采信网络响应中的成功状态`
            : pageResult?.message,
        responseSummary: appendManualNetworkSummary(
          appendResponseSummaryParts(
            pageResult?.responseSummary,
            'network_inference_rejected=actionable_checkin_button_visible',
          ),
          networkEvents,
        ),
      };
    } else if (networkEvents.length > 0) {
      pageResult = {
        ...pageResult,
        responseSummary: appendManualNetworkSummary(
          pageResult?.responseSummary,
          networkEvents,
        ),
      };
    }

    if (isSilentPageTerminalStatus(pageResult?.status)) {
      return publishChannelProgress(
        job,
        buildChannelResult(
          channel,
          baseUrl,
          personalUrl,
          pageResult.status,
          pageResult.message || '静默页面签到完成',
          {
            queueIndex: channelIndex,
            durationMs: Date.now() - startedAt,
            checkinPhase: 'silent_page',
            ...buildExecutionResultExtras(pageResult, {
              checkinMethod: 'page_ui',
              checkinAdapter: 'silent-page',
            }),
          },
        ),
      );
    }

    const pendingMessage =
      pageResult?.status === 'manual_required'
        ? pageResult.message || '静默页面检测到需要人工验证'
        : pageResult?.status === 'unauthenticated'
          ? pageResult.message || '静默页面检测到需要人工登录'
          : pageResult?.message ||
            '静默页面未确认签到成功，等待打开可见页面处理';
    return publishChannelProgress(
      job,
      buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        PAGE_PENDING_STATUS,
        pendingMessage,
        {
          queueIndex: channelIndex,
          durationMs: Date.now() - startedAt,
          fallbackToPage: true,
          directStatus: pageResult?.status || '',
          checkinPhase: 'silent_page',
          ...buildExecutionResultExtras(pageResult || {}, {
            checkinMethod: 'page_ui',
            checkinAdapter: 'silent-page',
          }),
        },
      ),
    );
  } catch (error) {
    if (job.status === 'stopped') {
      return buildStoppedChannelResult(
        channel,
        baseUrl,
        personalUrl,
        channelIndex,
        startedAt,
      );
    }
    return publishChannelProgress(
      job,
      buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        PAGE_PENDING_STATUS,
        error?.message || '静默页面尝试失败，等待打开可见页面处理',
        {
          queueIndex: channelIndex,
          durationMs: Date.now() - startedAt,
          fallbackToPage: true,
          checkinMethod: 'page_ui',
          checkinAdapter: 'silent-page',
          checkinPhase: 'silent_page',
        },
      ),
    );
  } finally {
    clearManualNetworkEvents(job, channelIndex);
    await persistState().catch(() => {});
    if (Number.isInteger(tab?.id)) {
      activeSilentPageRuns.delete(tab.id);
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
};

const runSilentPageBatchForJob = async (job) => {
  const pendingIndexes = Array.isArray(job.pageFallbackIndexes)
    ? job.pageFallbackIndexes.filter(Number.isInteger)
    : [];
  const total = pendingIndexes.reduce(
    (count, index) => count + 1 + getPageDuplicateIndexes(job, index).length,
    0,
  );
  const summary = {
    total,
    completed: 0,
    success: 0,
    already: 0,
    disabled: 0,
    manualPending: total,
  };
  job.silentPageBatch = summary;
  if (pendingIndexes.length === 0) {
    return [];
  }

  let cursor = 0;
  const unresolvedIndexes = [];
  const workerCount = Math.min(
    SILENT_PAGE_CONCURRENCY,
    pendingIndexes.length,
  );
  const worker = async () => {
    while (cursor < pendingIndexes.length) {
      if (
        runtimeState.activeJob?.id !== job.id ||
        job.status === 'stopped'
      ) {
        break;
      }
      const position = cursor;
      cursor += 1;
      const channelIndex = pendingIndexes[position];
      const channel = job.channels[channelIndex];
      if (!channel) {
        continue;
      }
      const duplicateIndexes = getPageDuplicateIndexes(job, channelIndex);
      const channelCount = 1 + duplicateIndexes.length;
      job.currentIndex = channelIndex;
      job.message = `正在静默处理页面 ${position + 1}/${pendingIndexes.length}：${
        channel.name || `#${channel.id}`
      }`;
      await persistState();

      const result = await runSilentPageCheckin(
        channel,
        job,
        channelIndex,
      );
      if (!isCurrentActiveJob(job)) {
        break;
      }
      if (isSilentPageTerminalStatus(result?.status)) {
        await publishSameOriginResultCopies(job, result, duplicateIndexes);
        summary.completed += channelCount;
        summary[result.status] = (summary[result.status] || 0) + channelCount;
      } else {
        unresolvedIndexes.push(channelIndex);
      }
      summary.manualPending = Math.max(0, total - summary.completed);
      job.silentPageBatch = { ...summary };
      job.pagePendingCount = summary.manualPending;
      job.done = countSettledResults();
      await persistState();
      await appendLog(
        result?.status === 'failed' ? 'error' : 'info',
        result?.message || '静默页面签到结果未知',
        {
          channelId: channel.id,
          baseUrl: result?.baseUrl || '',
          status: result?.status || '',
          phase: 'silent_page',
        },
      );
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  if (!isCurrentActiveJob(job)) {
    return [];
  }
  const unresolvedSet = new Set(unresolvedIndexes);
  const orderedUnresolved = pendingIndexes.filter((index) =>
    unresolvedSet.has(index),
  );
  job.silentPageBatch = { ...summary };
  job.pageFallbackIndexes = orderedUnresolved;
  job.pagePendingCount = summary.manualPending;
  job.done = countSettledResults();
  job.message =
    summary.completed > 0
      ? `静默页面批量完成 ${summary.completed} 个，仍需人工打开 ${summary.manualPending} 个`
      : `静默页面未确认成功，仍需人工打开 ${summary.manualPending} 个`;
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });
  await appendLog('info', job.message, summary);
  return orderedUnresolved;
};

const runChannelCheckin = async (channel, job, channelIndex, options = {}) => {
  const { skipDirect = false, fallbackReason = '' } = options;
  const { baseUrl, personalUrl, personalPath, invalidResult } =
    buildChannelCheckinContext(channel, channelIndex);
  if (invalidResult) {
    return invalidResult;
  }

  const startedAt = Date.now();
  let tab = null;
  const runKey = getChannelRunKey(job.id, channelIndex);
  activeChannelRunKeys.add(runKey);
  const isPausedForCurrentChannel = () =>
    activePausedChannelRunKeys.has(runKey);
  const buildPausedResult = () =>
    buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'manual_required',
      job.message || MANUAL_PAUSED_MESSAGE,
      {
        queueIndex: channelIndex,
        durationMs: Date.now() - startedAt,
        manualActionable: true,
        checkinMethod: 'manual_pause',
        checkinPhase: 'manual',
      },
    );
  const buildInactiveResult = () =>
    buildStoppedChannelResult(
      channel,
      baseUrl,
      personalUrl,
      channelIndex,
      startedAt,
    );
  try {
    if (!isCurrentActiveJob(job)) {
      return buildInactiveResult();
    }
    if (!skipDirect) {
      const directResult = await runChannelDirectCheckin(
        channel,
        job,
        channelIndex,
        { baseUrl, personalUrl },
        { startedAt },
      );
      if (isPausedForCurrentChannel()) {
        return buildPausedResult();
      }
      if (directResult?.status !== PAGE_PENDING_STATUS) {
        return directResult;
      }
    }

    await publishChannelProgress(
      job,
      buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        'running',
        fallbackReason || '接口签到未完成，正在打开页面兜底',
        {
          queueIndex: channelIndex,
          checkinMethod: 'page_fallback',
          checkinPhase: 'page_fallback',
          fallbackReason,
        },
      ),
    );

    tab = await openCheckinTab(personalUrl);
    if (!isCurrentActiveJob(job)) {
      return buildInactiveResult();
    }
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }

    const waitForManualResolution = async (message) => {
      if (!isCurrentActiveJob(job)) {
        return buildInactiveResult();
      }
      const waitMessage = message || MANUAL_LOGIN_REQUIRED_MESSAGE;
      await injectManualNetworkRecorder(tab.id).catch(() => false);
      setManualWaitingState(
        job,
        channel,
        channelIndex,
        baseUrl,
        personalUrl,
        tab.id,
        waitMessage,
      );
      const manualResult = upsertChannelResult(
        buildChannelResult(
          channel,
          baseUrl,
          personalUrl,
          'manual_required',
          waitMessage,
          {
            queueIndex: channelIndex,
            manualActionable: true,
            checkinMethod: 'manual_pause',
            checkinPhase: 'manual',
          },
        ),
      );
      await persistState();
      await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
        job: buildPublicJob(job),
        result: manualResult,
      });
      while (true) {
        const actionState = await waitForManualAction(job);
        if (actionState.action === 'stopped') {
          clearManualWaitingState(job);
          return buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            'stopped',
            '自动签到已停止',
            {
              queueIndex: channelIndex,
              durationMs: Date.now() - startedAt,
              checkinPhase: 'stopped',
            },
          );
        }
        if (actionState.action === 'timeout') {
          setManualWaitingState(
            job,
            channel,
            channelIndex,
            baseUrl,
            personalUrl,
            tab.id,
            MANUAL_TIMEOUT_MESSAGE,
          );
          const timeoutResult = upsertChannelResult(
            buildChannelResult(
              channel,
              baseUrl,
              personalUrl,
              'manual_required',
              MANUAL_TIMEOUT_MESSAGE,
              {
                queueIndex: channelIndex,
                manualActionable: true,
                checkinMethod: 'manual_pause',
                checkinPhase: 'manual',
              },
            ),
          );
          await persistState();
          await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
            job: buildPublicJob(job),
            result: timeoutResult,
          });
          continue;
        }
        if (actionState.action === 'superseded') {
          return buildPausedResult();
        }
        if (actionState.action === 'skip') {
          const manualEvents = getManualNetworkEvents(job, channelIndex);
          clearManualWaitingState(job);
          job.status = 'running';
          const inferredManualResult = inferManualCheckinResult(manualEvents);
          const skippedResult = buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            inferredManualResult?.status || 'skipped',
            inferredManualResult?.message || '已按你的操作跳过当前网站',
            {
              queueIndex: channelIndex,
              durationMs: Date.now() - startedAt,
              checkinMethod: 'manual_skip',
              checkinPhase: 'manual',
              reward: inferredManualResult?.reward || null,
              rewardText: getRewardText(inferredManualResult?.reward),
              responseSummary: appendManualNetworkSummary(
                inferredManualResult?.evidence
                  ? `manual_evidence=${inferredManualResult.evidence}`
                  : '',
                manualEvents,
              ),
            },
          );
          upsertChannelResult(skippedResult);
          clearManualNetworkEvents(job, channelIndex);
          await persistState();
          return skippedResult;
        }
        if (actionState.action !== 'continue') {
          continue;
        }

        job.manualActionInProgress = true;
        job.message = `正在继续处理 ${channel.name || `#${channel.id}`}`;
        const continuingResult = upsertChannelResult(
          buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            'running',
            '正在继续处理，请稍候',
            {
              queueIndex: channelIndex,
              checkinMethod: 'manual_resume',
              checkinPhase: 'manual',
            },
          ),
        );
        await persistState();
        await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
          job: buildPublicJob(job),
          result: continuingResult,
        });

        const resumedTab = await openManualResumeTab(personalUrl, tab?.id);
        if (isPausedForCurrentChannel()) {
          return buildPausedResult();
        }
        if (!resumedTab?.id) {
          await publishManualResumeWaitingState(
            job,
            channel,
            channelIndex,
            baseUrl,
            personalUrl,
            '当前签到页面已关闭，已保留当前站点，请点击“继续”重新打开页面，或点击“重新签到”',
          );
          continue;
        }
        tab = resumedTab;
        setManualWaitingState(
          job,
          channel,
          channelIndex,
          baseUrl,
          personalUrl,
          tab.id,
          `正在继续处理 ${channel.name || `#${channel.id}`}`,
        );
        await persistState();
        await injectManualNetworkRecorder(tab.id).catch(() => false);
        if (isPausedForCurrentChannel()) {
          return buildPausedResult();
        }

        const pageAuthOutcome = await runWithManualSkipSignal(job, () =>
          readTargetAuthContext(tab.id, getOrigin(personalUrl)).catch(() => null),
        );
        if (isPausedForCurrentChannel()) {
          return buildPausedResult();
        }
        if (pageAuthOutcome.manualSkipRequested) {
          job.manualRequestedAction = 'skip';
        }
        const pageAuthContext = pageAuthOutcome.value;
        const pageAuthSummary = summarizePageAuthContext(pageAuthContext);

        let finalResult = null;
        if (job.manualRequestedAction !== 'skip') {
          const finalOutcome = await runWithManualSkipSignal(job, () =>
            resolveManualCheckinV2(
              tab.id,
              getOrigin(personalUrl),
              getCurrentMonth(),
              personalUrl,
              personalPath,
            ).catch((error) => toChromeBlockedManualResult(error)),
          );
          if (isPausedForCurrentChannel()) {
            return buildPausedResult();
          }
          if (finalOutcome.manualSkipRequested) {
            job.manualRequestedAction = 'skip';
          }
          finalResult = finalOutcome.value;
        }
        const manualEvents = getManualNetworkEvents(job, channelIndex);

        if (job.manualRequestedAction === 'skip') {
          const inferredManualResult = inferManualCheckinResult(manualEvents);
          clearManualWaitingState(job);
          job.status = 'running';
          const skippedResult = buildChannelResult(
            channel,
            baseUrl,
            personalUrl,
            inferredManualResult?.status || 'skipped',
            inferredManualResult?.message || '已按你的操作跳过当前网站',
            {
              queueIndex: channelIndex,
              durationMs: Date.now() - startedAt,
              checkinMethod: 'manual_skip',
              checkinPhase: 'manual',
              reward: inferredManualResult?.reward || null,
              rewardText: getRewardText(inferredManualResult?.reward),
              responseSummary: appendManualNetworkSummary(
                inferredManualResult?.evidence
                  ? `manual_evidence=${inferredManualResult.evidence}`
                  : '',
                manualEvents,
              ),
            },
          );
          upsertChannelResult(skippedResult);
          clearManualNetworkEvents(job, channelIndex);
          await persistState();
          return skippedResult;
        }

        if (finalResult?.status === 'manual_required') {
          setManualWaitingState(
            job,
            channel,
            channelIndex,
            baseUrl,
            personalUrl,
            tab.id,
            finalResult.message || MANUAL_LOGIN_REQUIRED_MESSAGE,
          );
          const waitingAgain = upsertChannelResult(
            buildChannelResult(
              channel,
              baseUrl,
              personalUrl,
              'manual_required',
              job.message,
              {
                queueIndex: channelIndex,
                manualActionable: true,
                checkinMethod: 'manual_pause',
                checkinPhase: 'manual',
                responseSummary: appendManualNetworkSummary(
                  pageAuthSummary,
                  manualEvents,
                ),
              },
            ),
          );
          await persistState();
          await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
            job: buildPublicJob(job),
            result: waitingAgain,
          });
          continue;
        }

        clearManualWaitingState(job);
        job.status = 'running';
        const finalExtras = buildExecutionResultExtras(finalResult, {
          checkinMethod: 'page_fallback',
          checkinAdapter: 'manual-resume',
        });
        const settledResult = buildChannelResult(
          channel,
          baseUrl,
          personalUrl,
          finalResult?.status || 'failed',
          finalResult?.message || '人工处理后未获得有效签到结果',
          {
            queueIndex: channelIndex,
            durationMs: Date.now() - startedAt,
            checkinPhase: 'page_fallback',
            ...finalExtras,
            responseSummary: appendManualNetworkSummary(
              appendResponseSummaryParts(
                pageAuthSummary,
                finalExtras.responseSummary,
              ),
              manualEvents,
            ),
          },
        );
        upsertChannelResult(settledResult);
        clearManualNetworkEvents(job, channelIndex);
        await persistState();
        return settledResult;
      }
    };

    if (job.status === 'stopped') {
      return buildStoppedChannelResult(
        channel,
        baseUrl,
        personalUrl,
        channelIndex,
        startedAt,
      );
    }
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }
    await sleep(900);
    if (job.status === 'stopped') {
      return buildStoppedChannelResult(
        channel,
        baseUrl,
        personalUrl,
        channelIndex,
        startedAt,
      );
    }
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }
    const loginState = await ensureTargetLogin(
      tab.id,
      getOrigin(personalUrl),
    ).catch((error) => toChromeBlockedLoginState(error));
    if (!isCurrentActiveJob(job)) {
      return buildInactiveResult();
    }
    if (job.status === 'stopped') {
      return buildStoppedChannelResult(
        channel,
        baseUrl,
        personalUrl,
        channelIndex,
        startedAt,
      );
    }
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }
    if (!loginState.loggedIn) {
      if (loginState.manualRequired) {
        return await waitForManualResolution(loginState.message);
      }
      return buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        'unauthenticated',
        loginState.message || '目标站未登录',
        {
          queueIndex: channelIndex,
          durationMs: Date.now() - startedAt,
          checkinMethod: 'page_fallback',
          checkinAdapter: 'login-check',
          checkinPhase: 'page_fallback',
          loginProbeSummary: summarizeLoginState(loginState),
          pageAuthSummary: loginState.pageAuthSummary || '',
        },
      );
    }
    if (loginState.loginPerformed) {
      await appendLog('info', loginState.message, {
        channelId: channel.id,
        baseUrl,
      });
    }
    const pageAuthContext = await readTargetAuthContext(
      tab.id,
      getOrigin(personalUrl),
    ).catch(() => null);
    const pageAuthSummary = appendResponseSummaryParts(
      loginState.pageAuthSummary,
      summarizePageAuthContext(pageAuthContext),
    );
    const result = await Promise.race([
      executeCheckinFlowV2(
        tab.id,
        getOrigin(personalUrl),
        getCurrentMonth(),
        personalUrl,
        personalPath,
      ).catch((error) => toChromeBlockedManualResult(error)),
      sleep(CHANNEL_TIMEOUT_MS).then(() => ({
        status: 'failed',
        message: '目标站签到执行超时',
      })),
    ]);
    if (!isCurrentActiveJob(job)) {
      return buildInactiveResult();
    }
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }
    let finalResult = result;
    if (result?.status === 'manual_required') {
      finalResult = await waitForManualResolution(result.message);
    } else if (result?.status === 'skipped') {
      finalResult = await waitForManualResolution(
        '未发现签到模块，如确认该站无需签到请点跳过；如果你已手动打开签到入口，请点继续',
      );
    } else if (
      result?.status === 'failed' &&
      /未识别到可点击的签到按钮|未确认签到成功/i.test(result?.message || '')
    ) {
      finalResult = await waitForManualResolution(
        '未识别到可点击的签到按钮或无法确认签到结果，请处理当前页面后点继续，或直接点跳过',
      );
    } else if (result?.status === 'unauthenticated') {
      finalResult = await waitForManualResolution(
        '当前站点仍未登录，请手动登录后点继续，或点跳过',
      );
    }
    return buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      finalResult?.status || 'failed',
      finalResult?.message || '签到结果未知',
      {
        queueIndex: channelIndex,
        durationMs: Date.now() - startedAt,
        checkinPhase: 'page_fallback',
        ...buildExecutionResultExtras(finalResult, {
          checkinMethod: 'page_fallback',
          checkinAdapter: 'page-v2',
        }),
        loginProbeSummary: summarizeLoginState(loginState),
        pageAuthSummary: appendResponseSummaryParts(
          pageAuthSummary,
          finalResult?.pageAuthSummary,
        ),
      },
    );
  } catch (error) {
    if (isPausedForCurrentChannel()) {
      return buildPausedResult();
    }
    if (job.status === 'stopped') {
      return buildChannelResult(
        channel,
        baseUrl,
        personalUrl,
        'stopped',
        '自动签到已停止',
        {
          queueIndex: channelIndex,
          durationMs: Date.now() - startedAt,
          checkinPhase: 'stopped',
        },
      );
    }
    return buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'failed',
      error?.message || '签到执行失败',
      {
        queueIndex: channelIndex,
        durationMs: Date.now() - startedAt,
        checkinPhase: 'page_fallback',
      },
    );
  } finally {
    activeChannelRunKeys.delete(runKey);
    if (
      tab?.id &&
      (!isCurrentActiveJob(job) || job.waitingForManual !== true)
    ) {
      await chrome.tabs.remove(tab.id).catch(() => {});
      if (runtimeState.activeTabId === tab.id) {
        runtimeState.activeTabId = null;
      }
    }
  }
};

const finalizeStoppedJob = async (job) => {
  if (!isCurrentActiveJob(job)) {
    return;
  }
  job.done = countSettledResults();
  job.message = '自动签到已停止';
  job.finishedAt = Date.now();
  await persistState();
  if (!job.stopNotified) {
    await sendToSourcePage('CHECKIN_TASK_STOPPED', job.requestId, {
      job: buildPublicJob(job),
      results: runtimeState.results,
      tag: job.tag,
      message: job.message,
    });
    job.stopNotified = true;
  }
  await appendLog(
    'info',
    '自动签到任务已停止',
    summarizeResults(runtimeState.results),
  );
};

const handleJobExecutionError = async (job, error, fallbackMessage) => {
  if (!job || !isCurrentActiveJob(job)) {
    return;
  }
  job.status = 'failed';
  job.stage = 'failed';
  job.message = error?.message || fallbackMessage || '自动签到任务失败';
  job.finishedAt = Date.now();
  await persistState();
  await sendToSourcePage(
    'CHECKIN_TASK_ERROR',
    job.requestId,
    {
      job: buildPublicJob(job),
      tag: job.tag,
      message: job.message,
    },
    job.message,
  );
  await appendLog('error', job.message);
};

const runDirectBatchJob = async (job) => {
  await hydrateRuntimeState();
  await appendLog('info', `开始标签 ${job.tag || '(空标签)'} 批量接口签到`, {
    total: job.total,
  });
  job.status = 'batch_running';
  job.stage = 'batch';
  job.currentIndex = 0;
  job.done = countSettledResults();
  job.message = '正在批量调用所有渠道签到接口';
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });
  await runDirectBatchForJob(job, 0);
  if (!isCurrentActiveJob(job)) {
    return;
  }
  if (job.status === 'stopped') {
    await finalizeStoppedJob(job);
    return;
  }

  const pagePendingIndexes = getPagePendingIndexes();
  const pageFallbackGroups = groupChannelIndexesByOrigin(
    job,
    pagePendingIndexes,
  );
  job.pageFallbackIndexes = pageFallbackGroups.map((group) => group[0]);
  job.pageFallbackAllIndexes = pagePendingIndexes;
  job.pageFallbackDuplicateIndexes = Object.fromEntries(
    pageFallbackGroups.map((group) => [group[0], group.slice(1)]),
  );
  job.pagePendingCount = pagePendingIndexes.length;
  job.pageFallbackTotal = pagePendingIndexes.length;
  job.done = countSettledResults();
  if (pagePendingIndexes.length === 0) {
    job.status = 'done';
    job.stage = 'done';
    job.finishedAt = Date.now();
    job.message = `${formatDirectBatchMessage(job.directBatch || buildDirectBatchSummary(runtimeState.results))}；无需打开网页继续签到`;
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_DONE', job.requestId, {
      job: buildPublicJob(job),
      results: runtimeState.results,
    });
    await appendLog('info', job.message, job.directBatch || {});
    return;
  }

  job.status = 'batch_done';
  job.stage = 'batch_done';
  job.message = formatDirectBatchMessage(
    job.directBatch || buildDirectBatchSummary(runtimeState.results),
  );
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
  });
  await appendLog('info', job.message, {
    ...(job.directBatch || {}),
    pagePendingCount: pagePendingIndexes.length,
  });
};

const runPageFallbackJob = async (job, options = {}) => {
  await hydrateRuntimeState();
  if (!isCurrentActiveJob(job)) {
    return;
  }
  const rawPendingIndexes = Array.isArray(job.pageFallbackIndexes)
    ? job.pageFallbackIndexes.filter((index) => Number.isInteger(index))
    : getPagePendingIndexes();
  const pendingIndexes = rawPendingIndexes;
  if (pendingIndexes.length === 0) {
    job.status = 'done';
    job.stage = 'done';
    job.pagePendingCount = 0;
    job.pageFallbackTotal = 0;
    job.done = countSettledResults();
    job.message = '没有需要打开网页继续签到的渠道';
    job.finishedAt = Date.now();
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_DONE', job.requestId, {
      job: buildPublicJob(job),
      results: runtimeState.results,
    });
    await appendLog('info', job.message);
    return;
  }

  const fallbackReasons = new Map([
    ...Object.entries(job.pageFallbackReasons || {}).map(([index, message]) => [
      Number(index),
      message || '',
    ]),
    ...runtimeState.results
      .filter((result) => Number.isInteger(result?.queueIndex))
      .map((result) => [result.queueIndex, result.message || '']),
  ]);
  if (!options.resume) {
    runtimeState.results = [];
  }
  job.status = 'running';
  job.stage = 'page';
  job.done = options.resume ? countSettledResults() : 0;
  job.currentIndex = pendingIndexes[0];
  job.pageFallbackIndexes = pendingIndexes;
  job.pagePendingCount = countRemainingPageChannels(job);
  job.pageFallbackTotal = options.resume
    ? Math.max(Number(job.pageFallbackTotal || 0), job.pagePendingCount)
    : job.pagePendingCount;
  job.message = `开始打开网页继续签到，待签到 ${job.pagePendingCount} 个`;
  await persistState();
  const progressPayload = {
    job: buildPublicJob(job),
  };
  if (!options.resume) {
    progressPayload.results = [];
  }
  await sendToSourcePage(
    'CHECKIN_TASK_PROGRESS',
    job.requestId,
    progressPayload,
  );
  await appendLog('info', job.message, {
    pagePendingCount: job.pagePendingCount,
  });

  for (
    let pendingPosition = 0;
    pendingPosition < pendingIndexes.length;
    pendingPosition += 1
  ) {
    const channelIndex = pendingIndexes[pendingPosition];
    job.currentIndex = channelIndex;
    const channel = job.channels[channelIndex];
    if (!channel) {
      continue;
    }
    if (
      runtimeState.activeJob?.id !== job.id ||
      job.status === 'stopped' ||
      job.status === 'manual_required'
    ) {
      break;
    }
    job.message = `正在页面签到 ${channel.name || `#${channel.id}`}`;
    await persistState();
    await appendLog('info', job.message, { channelId: channel.id });
    let result = await runChannelCheckin(channel, job, channelIndex, {
      skipDirect: true,
      fallbackReason:
        fallbackReasons.get(channelIndex) || '批量接口未完成，打开页面继续签到',
    });
    if (!isCurrentActiveJob(job)) {
      return;
    }
    const runKey = getChannelRunKey(job.id, channelIndex);
    if (
      activePausedChannelRunKeys.has(runKey) &&
      !(
        job.status === 'manual_required' &&
        job.waitingForManual === true &&
        job.waitingChannelIndex === channelIndex
      )
    ) {
      activePausedChannelRunKeys.delete(runKey);
      return;
    }
    upsertChannelResult(result);
    if (result?.status !== 'manual_required') {
      await publishSameOriginResultCopies(
        job,
        result,
        getPageDuplicateIndexes(job, channelIndex),
      );
    }
    job.done = countSettledResults();
    if (result?.status !== 'manual_required') {
      job.pageFallbackIndexes = pendingIndexes.slice(pendingPosition + 1);
    }
    job.pagePendingCount = countRemainingPageChannels(job);
    job.status =
      job.status === 'stopped'
        ? 'stopped'
        : result?.status === 'manual_required'
          ? 'manual_required'
          : 'running';
    job.message = result.message;
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
      job: buildPublicJob(job),
      result,
    });
    await appendLog(
      result.status === 'failed' ? 'error' : 'info',
      result.message,
      {
        channelId: channel.id,
        status: result.status,
        baseUrl: result.baseUrl,
      },
    );
    if (job.status === 'stopped' || job.status === 'manual_required') {
      break;
    }
    job.currentIndex = job.pageFallbackIndexes[0] ?? channelIndex + 1;
    await sleep(BETWEEN_CHANNEL_DELAY_MS);
  }
  if (job.status === 'manual_required') {
    await persistState();
    await appendLog('info', '自动签到任务等待人工验证', {
      channelId: job.waitingChannelId,
      channelName: job.waitingChannelName,
    });
    return;
  }
  if (job.status === 'stopped') {
    await finalizeStoppedJob(job);
    return;
  }
  job.status = 'done';
  job.stage = 'done';
  job.done = countSettledResults();
  job.pagePendingCount = 0;
  job.message = '自动签到完成';
  job.finishedAt = Date.now();
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_DONE', job.requestId, {
    job: buildPublicJob(job),
    results: runtimeState.results,
  });
  await appendLog(
    'info',
    '自动签到任务完成',
    summarizeResults(runtimeState.results),
  );
};

const runSilentThenPageFallbackJob = async (job) => {
  await hydrateRuntimeState();
  if (!isCurrentActiveJob(job)) {
    return;
  }
  await appendLog('info', '开始静默页面批量签到', {
    pagePendingCount: job.pagePendingCount || 0,
    concurrency: SILENT_PAGE_CONCURRENCY,
  });
  const unresolvedIndexes = await runSilentPageBatchForJob(job);
  if (!isCurrentActiveJob(job)) {
    return;
  }
  if (job.status === 'stopped') {
    await finalizeStoppedJob(job);
    return;
  }
  if (unresolvedIndexes.length === 0) {
    job.status = 'done';
    job.stage = 'done';
    job.pagePendingCount = 0;
    job.done = countSettledResults();
    job.finishedAt = Date.now();
    job.message = `静默页面批量签到完成 ${
      job.silentPageBatch?.completed || 0
    } 个，无需人工打开网页`;
    await persistState();
    await sendToSourcePage('CHECKIN_TASK_DONE', job.requestId, {
      job: buildPublicJob(job),
      results: runtimeState.results,
    });
    await appendLog('info', job.message, job.silentPageBatch || {});
    return;
  }

  job.status = 'running';
  job.stage = 'page';
  job.message = `静默处理完成，开始打开需要人工处理的 ${job.pagePendingCount} 个站点`;
  await persistState();
  await runPageFallbackJob(job, { resume: true });
};

const startCheckinTask = async (message, sender) => {
  await hydrateRuntimeState();
  if (activeChannelRetryKeys.size > 0) {
    return {
      success: false,
      message: '有单站重新签到正在执行，请完成后再开始新任务',
    };
  }
  if (
    runtimeState.activeJob &&
    ACTIVE_JOB_STATUSES.has(runtimeState.activeJob.status) &&
    !runtimeState.activeJob.finishedAt
  ) {
    return {
      success: false,
      message: '已有自动签到任务正在执行',
    };
  }
  const payload = message.payload || {};
  const channels = Array.isArray(payload.channels) ? payload.channels : [];
  if (channels.length === 0) {
    return {
      success: false,
      message: '任务中没有渠道',
    };
  }
  runtimeState.sourceTabId = sender?.tab?.id ?? null;
  runtimeState.results = [];
  activePausedChannelRunKeys.clear();
  runtimeState.activeJob = {
    id: createId('job'),
    requestId: message.requestId,
    tag: payload.tag || '',
    channels,
    total: channels.length,
    done: 0,
    currentIndex: 0,
    status: 'ready',
    stage: 'awaiting_batch',
    message: `已接收 ${channels.length} 个待签到站点，请在插件面板点击“批量签到”`,
    directBatchCompleted: false,
    directBatch: null,
    silentPageBatch: null,
    pagePendingCount: channels.length,
    pageFallbackTotal: 0,
    pageFallbackIndexes: [],
    retryingQueueIndexes: [],
    startedAt: Date.now(),
    finishedAt: null,
  };
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_ACCEPTED', message.requestId, {
    job: buildPublicJob(runtimeState.activeJob),
  });
  return {
    success: true,
    job: buildPublicJob(runtimeState.activeJob),
  };
};

const startDirectBatchFromPanel = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job || !['ready', 'batch_done'].includes(job.status)) {
    return {
      success: false,
      message: '当前没有可批量签到的任务',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message: '当前执行任务与批量签到请求不匹配',
    };
  }
  if (job.status === 'batch_done' && job.directBatchCompleted) {
    return {
      success: false,
      message: '当前任务已经完成批量签到',
      job: buildPublicJob(job),
    };
  }
  job.status = 'batch_running';
  job.stage = 'batch';
  job.message = '正在批量调用所有渠道签到接口';
  await persistState();
  runDirectBatchJob(job).catch((error) =>
    handleJobExecutionError(job, error, '批量签到任务失败'),
  );
  return {
    success: true,
    job: buildPublicJob(job, {
      status: 'batch_running',
      stage: 'batch',
      message: '正在批量调用所有渠道签到接口',
    }),
  };
};

const continuePageCheckinFromPanel = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job || job.status !== 'batch_done') {
    return {
      success: false,
      message: '当前没有等待打开网页继续签到的任务',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message: '当前执行任务与继续签到请求不匹配',
    };
  }
  const pendingCount = job.pagePendingCount || getPagePendingCount();
  job.pageFallbackReasons = runtimeState.results
    .filter((result) => Number.isInteger(result?.queueIndex))
    .reduce((reasons, result) => {
      reasons[result.queueIndex] = result.message || '';
      return reasons;
    }, {});
  runtimeState.results = [];
  job.status = 'running';
  job.stage = 'silent_page';
  job.done = 0;
  job.silentPageBatch = null;
  job.message = `开始静默加载页面批量签到，待处理 ${pendingCount} 个`;
  await persistState();
  runSilentThenPageFallbackJob(job).catch((error) =>
    handleJobExecutionError(job, error, '静默页面批量签到任务失败'),
  );
  return {
    success: true,
    job: buildPublicJob(job, {
      status: 'running',
      stage: 'silent_page',
      message: job.message,
    }),
  };
};

const stopCheckinTask = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job || !STOPPABLE_JOB_STATUSES.has(job.status)) {
    return {
      success: false,
      message: '没有正在执行的自动签到任务',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message: '当前执行任务与停止请求不匹配',
    };
  }
  job.status = 'stopped';
  job.stage = 'stopped';
  job.message = '自动签到已停止';
  job.stoppedAt = Date.now();
  job.waitingForManual = false;
  job.waitingChannelId = null;
  job.waitingChannelName = '';
  job.stopNotified = true;
  job.finishing = true;
  abortActiveDirectRequests();
  await closeActiveTab();
  await closeActiveSilentTabs();
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_STOPPED', job.requestId, {
    job: buildPublicJob(job),
    results: runtimeState.results,
    tag: job.tag,
    message: job.message,
  });
  await appendLog('info', '收到停止执行请求', {
    requestId: message.requestId || '',
    jobId: job.id,
  });
  return {
    success: true,
    job: buildPublicJob(job),
  };
};

const stopCurrentCheckinChannel = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (job?.stage === 'silent_page') {
    return {
      success: false,
      message: '静默页面正在批量处理；可使用顶部“停止”终止整个任务',
    };
  }
  if (!job || !['running', 'manual_required'].includes(job.status)) {
    return {
      success: false,
      message:
        '\u6ca1\u6709\u6b63\u5728\u6267\u884c\u7684\u7b7e\u5230\u7ad9\u70b9',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message:
        '\u5f53\u524d\u6267\u884c\u4efb\u52a1\u4e0e\u6682\u505c\u8bf7\u6c42\u4e0d\u5339\u914d',
    };
  }

  const { channel, channelIndex, baseUrl, personalUrl } =
    getWaitingChannelContext(job);
  const targetChannelId = message.payload?.channelId;
  if (targetChannelId && !isSameChannelId(channel?.id, targetChannelId)) {
    return {
      success: false,
      message:
        '\u5f53\u524d\u6e20\u9053\u4e0e\u6682\u505c\u76ee\u6807\u4e0d\u5339\u914d',
    };
  }
  if (!channel || !baseUrl || !personalUrl) {
    return {
      success: false,
      message: '\u672a\u627e\u5230\u5f53\u524d\u7ad9\u70b9\u4e0a\u4e0b\u6587',
    };
  }

  const waitingTabId = Number.isInteger(job.waitingTabId)
    ? job.waitingTabId
    : Number.isInteger(runtimeState.activeTabId)
      ? runtimeState.activeTabId
      : null;
  await injectManualNetworkRecorder(waitingTabId).catch(() => false);
  const runKey = getChannelRunKey(job.id, channelIndex);
  if (
    activeChannelRunKeys.has(runKey) &&
    !activeManualWaiterJobIds.has(job.id)
  ) {
    activePausedChannelRunKeys.add(runKey);
    activeChannelRunKeys.delete(runKey);
  }
  setManualWaitingState(
    job,
    channel,
    channelIndex,
    baseUrl,
    personalUrl,
    waitingTabId,
    MANUAL_PAUSED_MESSAGE,
  );
  job.stopCurrentRequestedAt = Date.now();
  job.manualRequestedAction = '';
  job.manualActionInProgress = false;
  runtimeState.activeDirectAbortController?.abort();
  const result = upsertChannelResult(
    buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      'manual_required',
      MANUAL_PAUSED_MESSAGE,
      {
        queueIndex: channelIndex,
        manualActionable: true,
        checkinMethod: 'manual_pause',
        checkinPhase: 'manual',
      },
    ),
  );
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result,
  });
  await appendLog('info', MANUAL_PAUSED_MESSAGE, {
    channelId: channel.id,
    baseUrl,
  });
  return {
    success: true,
    job: buildPublicJob(job),
    result,
  };
};

const continueManualCheckinTask = async (message = {}) => {
  return resumeManualCheckinTask('continue', message);
};

const skipManualCheckinTask = async (message = {}) => {
  return resumeManualCheckinTask('skip', message);
};

const setChannelCheckinEnabledFromPanel = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job) {
    return {
      success: false,
      message: '当前没有可修改的签到任务',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message: '当前签到任务与修改请求不匹配',
    };
  }
  const channelId = message.payload?.channelId;
  const channelIndex = job.channels.findIndex((channel) =>
    isSameChannelId(channel?.id, channelId),
  );
  if (channelIndex < 0) {
    return {
      success: false,
      message: '未找到需要修改的渠道',
    };
  }
  return updateChannelCheckinEnabled(
    job,
    channelIndex,
    message.payload?.checkinEnabled === true,
    'manual',
  );
};

const publishChannelRetryProgress = async (job, result) => {
  const storedResult = upsertChannelResult(result);
  await persistState();
  await sendToSourcePage('CHECKIN_TASK_PROGRESS', job.requestId, {
    job: buildPublicJob(job),
    result: storedResult,
  });
  return storedResult;
};

const clearChannelRetryState = (job, channelIndex, retryKey) => {
  activeChannelRetryKeys.delete(retryKey);
  if (!job || !Number.isInteger(channelIndex)) {
    return;
  }
  clearManualNetworkEvents(job, channelIndex);
  job.retryingQueueIndexes = Array.isArray(job.retryingQueueIndexes)
    ? job.retryingQueueIndexes.filter((index) => index !== channelIndex)
    : [];
};

const runChannelRetry = async (
  jobId,
  channelIndex,
  retryKey,
  previousResult,
) => {
  let tab = null;
  let keepTabOpen = false;
  let retryStateCleared = false;
  const publishTerminalResult = async (job, result) => {
    if (!retryStateCleared) {
      clearChannelRetryState(job, channelIndex, retryKey);
      retryStateCleared = true;
    }
    return publishChannelRetryProgress(job, result);
  };
  try {
    await hydrateRuntimeState();
    const job = runtimeState.activeJob;
    if (!job || job.id !== jobId) {
      return;
    }
    const channel = job.channels?.[channelIndex];
    if (!channel) {
      return;
    }
    const { baseUrl, personalUrl, personalPath, invalidResult } =
      buildChannelCheckinContext(channel, channelIndex);
    if (invalidResult) {
      await publishTerminalResult(job, {
        ...invalidResult,
        retryInProgress: false,
        retryAttempt: Number(previousResult?.retryAttempt || 0) + 1,
      });
      return;
    }

    const startedAt = Date.now();
    clearManualNetworkEvents(job, channelIndex);
    tab = await chrome.tabs.create({
      url: personalUrl,
      active: true,
    });
    if (!Number.isInteger(tab?.id)) {
      throw new Error('重新签到页面创建失败');
    }
    const loaded = await waitForTabComplete(tab.id, LOAD_TIMEOUT_MS);
    if (!loaded) {
      throw new Error('重新签到页面加载超时');
    }
    await injectManualNetworkRecorder(tab.id).catch(() => false);
    await sleep(700);

    const pageUiPreparation = await prepareKnownCheckinUi(
      tab.id,
      getOrigin(personalUrl) || getOrigin(baseUrl),
    ).catch(() => null);
    const loginState = await ensureTargetLogin(
      tab.id,
      getOrigin(personalUrl),
    ).catch((error) =>
      isChromeBlockedPageError(error)
        ? toChromeBlockedLoginState(error)
        : null,
    );
    let pageResult = null;
    if (!loginState?.loggedIn) {
      keepTabOpen = true;
      pageResult = {
        status: 'failed',
        message:
          loginState?.message ||
          '重新签到需要人工完成登录或验证，请处理已打开页面后再次点击重新签到',
        retryNeedsManual: true,
        pageAuthSummary: loginState?.pageAuthSummary || '',
      };
    } else {
      pageResult = await Promise.race([
        executeCheckinFlowV2(
          tab.id,
          getOrigin(personalUrl) || getOrigin(baseUrl),
          getCurrentMonth(),
          personalUrl,
          personalPath,
        ).catch((error) => toChromeBlockedManualResult(error)),
        sleep(CHANNEL_TIMEOUT_MS).then(() => ({
          status: 'failed',
          message: '重新签到执行超时，请检查已打开页面后再次尝试',
        })),
      ]);
    }

    await sleep(350);
    const networkEvents = getManualNetworkEvents(job, channelIndex);
    const inferredResult = inferManualCheckinResult(networkEvents);
    const pageActionState = await inspectVisibleCheckinAction(
      tab.id,
      getOrigin(personalUrl) || getOrigin(baseUrl),
    ).catch(() => null);
    const inferenceRejected =
      pageActionState?.actionable === true &&
      ['success', 'already'].includes(inferredResult?.status);
    if (
      inferredResult &&
      !inferenceRejected &&
      !isSilentPageTerminalStatus(pageResult?.status)
    ) {
      pageResult = {
        ...pageResult,
        ...inferredResult,
        responseSummary: appendManualNetworkSummary(
          pageResult?.responseSummary,
          networkEvents,
        ),
      };
    } else if (inferenceRejected) {
      pageResult = {
        ...pageResult,
        message:
          ['failed', 'skipped', undefined, null].includes(pageResult?.status)
            ? `页面仍显示可点击的签到按钮“${
                pageActionState.text || '立即签到'
              }”，未采信网络响应中的成功状态`
            : pageResult?.message,
        responseSummary: appendManualNetworkSummary(
          appendResponseSummaryParts(
            pageResult?.responseSummary,
            'network_inference_rejected=actionable_checkin_button_visible',
          ),
          networkEvents,
        ),
      };
    } else if (networkEvents.length > 0) {
      pageResult = {
        ...pageResult,
        responseSummary: appendManualNetworkSummary(
          pageResult?.responseSummary,
          networkEvents,
        ),
      };
    }

    if (!isSilentPageTerminalStatus(pageResult?.status)) {
      keepTabOpen = true;
      pageResult = {
        ...pageResult,
        status: 'failed',
        message: `重新签到未自动完成：${
          pageResult?.message || '请检查已打开页面'
        }；处理后可再次点击重新签到`,
        retryNeedsManual: true,
      };
    }

    const resultExtras = buildExecutionResultExtras(pageResult || {}, {
      checkinMethod: 'page_retry',
      checkinAdapter: 'single-retry',
    });
    const retryResult = buildChannelResult(
      channel,
      baseUrl,
      personalUrl,
      pageResult?.status || 'failed',
      pageResult?.message || '重新签到结果未知',
      {
        queueIndex: channelIndex,
        durationMs: Date.now() - startedAt,
        checkinPhase: 'page_fallback',
        retryInProgress: false,
        retryAttempt: Number(previousResult?.retryAttempt || 0) + 1,
        retryNeedsManual: pageResult?.retryNeedsManual === true,
        ...resultExtras,
        loginProbeSummary: summarizeLoginState(loginState),
        pageAuthSummary: appendResponseSummaryParts(
          pageUiPreparation?.summary,
          loginState?.pageAuthSummary,
          pageResult?.pageAuthSummary,
        ),
      },
    );
    await appendLog(
      retryResult.status === 'failed' ? 'error' : 'info',
      retryResult.message,
      {
        channelId: channel.id,
        baseUrl,
        status: retryResult.status,
        phase: 'single_retry',
      },
    );
    await publishTerminalResult(job, retryResult);
  } catch (error) {
    await hydrateRuntimeState().catch(() => null);
    const job = runtimeState.activeJob;
    const channel =
      job?.id === jobId ? job.channels?.[channelIndex] || null : null;
    if (job && channel) {
      const context = buildChannelCheckinContext(channel, channelIndex);
      const failedResult = buildChannelResult(
        channel,
        context.baseUrl,
        context.personalUrl,
        'failed',
        `重新签到失败：${error?.message || '未知错误'}`,
        {
          queueIndex: channelIndex,
          checkinMethod: 'page_retry',
          checkinAdapter: 'single-retry',
          checkinPhase: 'page_fallback',
          retryInProgress: false,
          retryAttempt: Number(previousResult?.retryAttempt || 0) + 1,
          retryNeedsManual: true,
        },
      );
      await appendLog('error', failedResult.message, {
        channelId: channel.id,
        baseUrl: context.baseUrl,
        phase: 'single_retry',
      }).catch(() => {});
      await publishTerminalResult(job, failedResult).catch(() => {});
      keepTabOpen = Number.isInteger(tab?.id);
    }
  } finally {
    if (!retryStateCleared) {
      await hydrateRuntimeState().catch(() => null);
      const job = runtimeState.activeJob;
      clearChannelRetryState(
        job?.id === jobId ? job : null,
        channelIndex,
        retryKey,
      );
      retryStateCleared = true;
      if (job?.id === jobId) {
        await persistState().catch(() => {});
      }
    }
    if (Number.isInteger(tab?.id) && !keepTabOpen) {
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
};

const retryChannelCheckinFromPanel = async (message = {}) => {
  await hydrateRuntimeState();
  const job = runtimeState.activeJob;
  if (!job) {
    return {
      success: false,
      message: '当前没有可重新签到的任务',
    };
  }
  const requestedJobId = message.payload?.jobId;
  if (requestedJobId && requestedJobId !== job.id) {
    return {
      success: false,
      message: '当前签到任务与重新签到请求不匹配',
    };
  }
  if (
    ['ready', 'batch_running'].includes(job.status) ||
    (job.status === 'running' && job.waitingForManual !== true)
  ) {
    return {
      success: false,
      message: '当前批量或页面签到仍在自动执行，请稍后再重新签到',
    };
  }

  const requestedQueueIndex = Number(message.payload?.queueIndex);
  const channelIndex =
    Number.isInteger(requestedQueueIndex) && requestedQueueIndex >= 0
      ? requestedQueueIndex
      : job.channels.findIndex((channel) =>
          isSameChannelId(channel?.id, message.payload?.channelId),
        );
  const channel = job.channels?.[channelIndex];
  const previousResult = getResultByQueueIndex(channelIndex);
  if (!channel || !previousResult) {
    return {
      success: false,
      message: '未找到需要重新签到的渠道结果',
    };
  }
  if (
    previousResult.status === 'manual_required' &&
    job.waitingForManual === true &&
    job.waitingChannelIndex === channelIndex
  ) {
    await forceCloseManualCheckinTab(job);
    return resumeManualCheckinTask('continue', message);
  }

  const retryKey = `${job.id}:${channelIndex}`;
  if (activeChannelRetryKeys.has(retryKey)) {
    return {
      success: false,
      message: '该渠道正在重新签到',
    };
  }
  activeChannelRetryKeys.add(retryKey);
  job.retryingQueueIndexes = Array.isArray(job.retryingQueueIndexes)
    ? Array.from(new Set([...job.retryingQueueIndexes, channelIndex]))
    : [channelIndex];
  const context = buildChannelCheckinContext(channel, channelIndex);
  const runningResult = buildChannelResult(
    channel,
    context.baseUrl,
    context.personalUrl,
    'running',
    '正在重新打开该站点并执行签到',
    {
      queueIndex: channelIndex,
      checkinMethod: 'page_retry',
      checkinAdapter: 'single-retry',
      checkinPhase: 'page_fallback',
      retryInProgress: true,
      retryAttempt: Number(previousResult.retryAttempt || 0),
    },
  );
  await publishChannelRetryProgress(job, runningResult);
  runChannelRetry(job.id, channelIndex, retryKey, previousResult).catch(() => {
    activeChannelRetryKeys.delete(retryKey);
  });
  return {
    success: true,
    job: buildPublicJob(job),
    result: runningResult,
  };
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return false;
  }
  if (
    message.type === 'START_CHECKIN_TASK' &&
    message.source === CHANNEL_PAGE_SOURCE
  ) {
    startCheckinTask(message, sender)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '自动签到任务启动失败',
        });
      });
    return true;
  }
  if (
    message.type === 'CHECKIN_CHANNEL_STATUS_UPDATE_RESULT' &&
    message.source === CHANNEL_PAGE_SOURCE
  ) {
    if (
      !Number.isInteger(sender?.tab?.id) ||
      sender.tab.id !== runtimeState.sourceTabId
    ) {
      sendResponse({
        success: false,
        message: '可签到状态回执来源不匹配',
      });
      return false;
    }
    const actionId = message.payload?.actionId;
    const pending = pendingChannelStatusUpdates.get(actionId);
    if (pending) {
      clearTimeout(pending.timeoutId);
      pendingChannelStatusUpdates.delete(actionId);
      pending.resolve({
        success: message.payload?.success === true,
        message: message.payload?.message || '',
      });
    }
    sendResponse({ success: true });
    return false;
  }
  if (
    message.type === 'STOP_CHECKIN_TASK' &&
    message.source === CHANNEL_PAGE_SOURCE
  ) {
    stopCheckinTask(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '自动签到任务停止失败',
        });
      });
    return true;
  }
  if (message.type === 'STOP_CHECKIN_TASK') {
    stopCheckinTask(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '自动签到任务停止失败',
        });
      });
    return true;
  }
  if (message.type === 'START_DIRECT_BATCH_CHECKIN') {
    startDirectBatchFromPanel(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '批量签到启动失败',
        });
      });
    return true;
  }
  if (message.type === 'CONTINUE_PAGE_CHECKIN_TASK') {
    continuePageCheckinFromPanel(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '继续页面签到失败',
        });
      });
    return true;
  }
  if (message.type === 'STOP_CURRENT_CHECKIN_CHANNEL') {
    stopCurrentCheckinChannel(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message:
            error?.message ||
            '\u6682\u505c\u5f53\u524d\u7ad9\u70b9\u81ea\u52a8\u64cd\u4f5c\u5931\u8d25',
        });
      });
    return true;
  }
  if (message.type === 'SET_CHANNEL_CHECKIN_ENABLED') {
    setChannelCheckinEnabledFromPanel(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '修改可签到状态失败',
        });
      });
    return true;
  }
  if (message.type === 'RETRY_CHANNEL_CHECKIN') {
    retryChannelCheckinFromPanel(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '重新签到失败',
        });
      });
    return true;
  }
  if (message.type === 'CONTINUE_MANUAL_CHECKIN_TASK') {
    continueManualCheckinTask(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '继续执行失败',
        });
      });
    return true;
  }
  if (message.type === 'SKIP_MANUAL_CHECKIN_TASK') {
    skipManualCheckinTask(message)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '跳过当前站点失败',
        });
      });
    return true;
  }
  if (
    message.type === 'MANUAL_NETWORK_EVENT' &&
    message.source === MANUAL_NETWORK_BRIDGE_SOURCE
  ) {
    appendManualNetworkEvent(message.payload || {}, sender)
      .then(() => sendResponse({ success: true }))
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '人工接口记录失败',
        });
    });
    return true;
  }
  if (
    message.type === 'GET_LOGIN_CREDENTIALS' &&
    message.source === 'sidepanel'
  ) {
    listLoginCredentials()
      .then((credentials) => sendResponse({ success: true, credentials }))
      .catch((error) => {
        sendResponse({
          success: false,
          credentials: [],
          message: error?.message || '读取登录账号失败',
        });
      });
    return true;
  }
  if (
    message.type === 'SAVE_LOGIN_CREDENTIAL' &&
    message.source === 'sidepanel'
  ) {
    saveLoginCredential(message.payload || {})
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '保存登录账号失败',
        });
      });
    return true;
  }
  if (
    message.type === 'DELETE_LOGIN_CREDENTIAL' &&
    message.source === 'sidepanel'
  ) {
    deleteLoginCredential(message.payload || {})
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          message: error?.message || '删除登录账号失败',
        });
      });
    return true;
  }
  if (message.type === 'GET_ASSISTANT_STATE') {
    getStateSnapshot()
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          job: null,
          results: [],
          logs: [
            {
              id: createId('log'),
              level: 'error',
              message: error?.message || '读取状态失败',
              time: new Date().toISOString(),
            },
          ],
        });
      });
    return true;
  }
  if (message.type === 'CLEAR_ASSISTANT_HISTORY') {
    runtimeState.results = [];
    runtimeState.logs = [];
    chrome.storage.local
      .set({
        [STORAGE_KEY]: {
          job: buildPublicJob(runtimeState.activeJob),
          authUserIds:
            runtimeState.authUserIds &&
            typeof runtimeState.authUserIds === 'object'
              ? runtimeState.authUserIds
              : {},
          results: [],
          logs: [],
          updatedAt: Date.now(),
        },
      })
      .then(() => sendResponse({ success: true }))
      .catch((error) =>
        sendResponse({
          success: false,
          message: error?.message || '清空失败',
        }),
      );
    return true;
  }
  return false;
});

globalThis.__NEW_API_CHECKIN_TEST_API__ = {
  startCheckinTask,
  startDirectBatchFromPanel,
  continuePageCheckinFromPanel,
  stopCheckinTask,
  stopCurrentCheckinChannel,
  executeBackgroundDirectCheckin,
  buildChannelResult,
  inferManualCheckinResult,
  interpretDirectCheckinPost,
  isExplicitCheckinSuccessBody,
  safeManualNetworkUrl,
  redactManualNetworkText,
  continueManualCheckinTask,
  skipManualCheckinTask,
  setChannelCheckinEnabledFromPanel,
  retryChannelCheckinFromPanel,
  saveLoginCredential,
  deleteLoginCredential,
  listLoginCredentials,
  getStateSnapshot,
  inspectAuthPageState,
  ensureLoginConsentChecked,
  submitFilledPasswordLogin,
  isChromeBlockedPageError,
  getChromeBlockedPageMessage,
  isUsableManualResumeTab,
  executeScriptWithRetry,
  resumeDetachedManualForTest: async () => {
    await hydrateRuntimeState();
    const job = runtimeState.activeJob;
    if (
      !job ||
      job.status !== 'manual_required' ||
      job.waitingForManual !== true ||
      !Number.isInteger(job.waitingChannelIndex)
    ) {
      return {
        success: false,
        message: '当前没有可模拟恢复的人工签到站点',
      };
    }
    const channelIndex = job.waitingChannelIndex;
    activeManualWaiterJobIds.delete(job.id);
    activeChannelRunKeys.delete(getChannelRunKey(job.id, channelIndex));
    await runDetachedManualResume(job.id, 'continue', channelIndex);
    return {
      success: true,
      state: await getStateSnapshot(),
    };
  },
  dropManualActionWaiterForTest: async () => {
    await hydrateRuntimeState();
    const job = runtimeState.activeJob;
    if (!job?.id) {
      return { success: false };
    }
    activeManualActionWaiters.delete(job.id);
    activeManualWaiterJobIds.delete(job.id);
    return {
      success: true,
      job: buildPublicJob(job),
    };
  },
  getManualWaiterStateForTest: () => {
    const job = runtimeState.activeJob;
    return {
      jobId: job?.id || '',
      hasManualWaiter: Boolean(job?.id && activeManualWaiterJobIds.has(job.id)),
      hasActionWaiter: Boolean(
        job?.id && activeManualActionWaiters.has(job.id),
      ),
      job: job ? buildPublicJob(job) : null,
    };
  },
  rehydrateRuntimeStateForTest: async () => {
    await hydrateRuntimeState(true);
    return getStateSnapshot();
  },
};

if (chrome.storage?.local?.setAccessLevel) {
  chrome.storage.local
    .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
    .catch(() => {});
}

cleanupStaleCookieBridgeRules().catch(() => {});

hydrateRuntimeState()
  .then(async () => {
    const job = runtimeState.activeJob;
    if (
      job?.status === 'manual_required' &&
      job.waitingForManual === true &&
      (job.manualRequestedAction === 'skip' ||
        Number(job.manualSkipRequestedAt || 0) > 0) &&
      Number.isInteger(job.waitingChannelIndex)
    ) {
      job.manualRequestedAction = 'skip';
      if (!job.manualSkipRequestedAt) {
        job.manualSkipRequestedAt = Date.now();
      }
      await forceCloseManualCheckinTab(job);
      ensureManualSkipSettlement(
        job.id,
        job.waitingChannelIndex,
        job.manualSkipRequestedAt,
      ).catch(() => {});
    }
  })
  .catch(() => {});

if (chrome.sidePanel?.setPanelBehavior) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
}
