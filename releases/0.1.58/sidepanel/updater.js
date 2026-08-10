(() => {
  const UPDATE_MANIFEST_URL =
    'https://raw.githubusercontent.com/guaobai/new-api-check-releases/main/update.json';
  const DIRECTORY_DB_NAME = 'newApiCheckinAssistantUpdater';
  const DIRECTORY_DB_VERSION = 1;
  const DIRECTORY_STORE_NAME = 'handles';
  const DIRECTORY_HANDLE_KEY = 'extensionDirectory';
  const DIRECTORY_PICKER_ID = 'new-api-checkin-extension-dir';
  const EXPECTED_BACKGROUND_WORKER = 'background.js';
  const EXPECTED_SIDE_PANEL = 'sidepanel/sidepanel.html';
  const currentVersion =
    chrome.runtime?.getManifest?.()?.version || '';

  let storedDirectoryHandle = null;
  let initializationPromise = null;

  const parseVersion = (value) => {
    const normalized = String(value || '').trim().replace(/^v/i, '');
    if (!/^\d+(?:\.\d+){0,3}$/.test(normalized)) {
      return null;
    }
    return normalized.split('.').map((part) => Number(part));
  };

  const compareVersions = (left, right) => {
    const leftParts = parseVersion(left);
    const rightParts = parseVersion(right);
    if (!leftParts || !rightParts) {
      throw new Error('扩展版本号格式无效');
    }
    const length = Math.max(leftParts.length, rightParts.length);
    for (let index = 0; index < length; index += 1) {
      const leftPart = leftParts[index] || 0;
      const rightPart = rightParts[index] || 0;
      if (leftPart !== rightPart) {
        return leftPart > rightPart ? 1 : -1;
      }
    }
    return 0;
  };

  const normalizeRelativePath = (value) => {
    const path = String(value || '').trim();
    if (!path || path.startsWith('/') || path.includes('\\')) {
      throw new Error(`更新文件路径无效：${path || '(空)'}`);
    }
    const segments = path.split('/');
    if (
      segments.some(
        (segment) => !segment || segment === '.' || segment === '..',
      )
    ) {
      throw new Error(`更新文件路径无效：${path}`);
    }
    return segments.join('/');
  };

  const openDirectoryDatabase = () =>
    new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error('当前 Chrome 无法保存插件目录授权'));
        return;
      }
      const request = indexedDB.open(
        DIRECTORY_DB_NAME,
        DIRECTORY_DB_VERSION,
      );
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(DIRECTORY_STORE_NAME)) {
          database.createObjectStore(DIRECTORY_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error('打开插件目录记录失败'));
    });

  const readStoredDirectoryHandle = async () => {
    const database = await openDirectoryDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(
          DIRECTORY_STORE_NAME,
          'readonly',
        );
        const request = transaction
          .objectStore(DIRECTORY_STORE_NAME)
          .get(DIRECTORY_HANDLE_KEY);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () =>
          reject(request.error || new Error('读取插件目录记录失败'));
      });
    } finally {
      database.close();
    }
  };

  const saveDirectoryHandle = async (handle) => {
    const database = await openDirectoryDatabase();
    try {
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(
          DIRECTORY_STORE_NAME,
          'readwrite',
        );
        transaction.oncomplete = () => resolve();
        transaction.onerror = () =>
          reject(transaction.error || new Error('保存插件目录记录失败'));
        transaction
          .objectStore(DIRECTORY_STORE_NAME)
          .put(handle, DIRECTORY_HANDLE_KEY);
      });
    } finally {
      database.close();
    }
  };

  const initialize = () => {
    if (!initializationPromise) {
      initializationPromise = readStoredDirectoryHandle()
        .then((handle) => {
          storedDirectoryHandle = handle;
          return { success: true, hasDirectory: Boolean(handle) };
        })
        .catch(() => {
          storedDirectoryHandle = null;
          return { success: true, hasDirectory: false };
        });
    }
    return initializationPromise;
  };

  const readJsonFile = async (directoryHandle, path) => {
    const fileHandle = await directoryHandle.getFileHandle(path);
    const file = await fileHandle.getFile();
    return JSON.parse(await file.text());
  };

  const validateExtensionDirectory = async (directoryHandle) => {
    let manifest;
    try {
      manifest = await readJsonFile(directoryHandle, 'manifest.json');
    } catch (error) {
      throw new Error('所选目录中没有可读取的 manifest.json');
    }
    if (
      manifest?.manifest_version !== 3 ||
      manifest?.background?.service_worker !== EXPECTED_BACKGROUND_WORKER ||
      manifest?.side_panel?.default_path !== EXPECTED_SIDE_PANEL
    ) {
      throw new Error('所选目录不是“NewAPI 渠道自动签到助手”目录');
    }
    if (!parseVersion(manifest.version)) {
      throw new Error('所选插件目录中的版本号无效');
    }
    return manifest;
  };

  const pickExtensionDirectory = async () => {
    try {
      return await globalThis.showDirectoryPicker({
        id: DIRECTORY_PICKER_ID,
        mode: 'readwrite',
      });
    } catch (error) {
      if (error?.name !== 'TypeError') {
        throw error;
      }
      return globalThis.showDirectoryPicker({
        mode: 'readwrite',
      });
    }
  };

  const ensureDirectoryAccess = async () => {
    if (typeof globalThis.showDirectoryPicker !== 'function') {
      throw new Error(
        '当前 Chrome 不支持直接更新目录，请升级 Chrome 后重试',
      );
    }
    await initialize();
    let handle = storedDirectoryHandle;
    if (handle) {
      const permission = await handle
        .queryPermission({ mode: 'readwrite' })
        .catch(() => 'prompt');
      if (permission !== 'granted') {
        const requested = await handle.requestPermission({
          mode: 'readwrite',
        });
        if (requested !== 'granted') {
          handle = null;
        }
      }
    }
    if (!handle) {
      handle = await pickExtensionDirectory();
    }
    await validateExtensionDirectory(handle);
    storedDirectoryHandle = handle;
    await saveDirectoryHandle(handle);
    return handle;
  };

  const bytesToHex = (bytes) =>
    Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join(
      '',
    );

  const sha256 = async (bytes) => {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return bytesToHex(new Uint8Array(digest));
  };

  const fetchUpdateManifest = async (
    fetchImpl = globalThis.fetch.bind(globalThis),
    manifestUrl = UPDATE_MANIFEST_URL,
  ) => {
    const requestUrl = new URL(manifestUrl);
    requestUrl.searchParams.set('_', String(Date.now()));
    const response = await fetchImpl(requestUrl.href, {
      cache: 'no-store',
      credentials: 'omit',
    });
    if (!response.ok) {
      throw new Error(`检查更新失败：HTTP ${response.status}`);
    }
    const metadata = await response.json();
    if (
      metadata?.schemaVersion !== 1 ||
      !parseVersion(metadata.version) ||
      !Array.isArray(metadata.files) ||
      metadata.files.length === 0
    ) {
      throw new Error('服务器返回的插件更新清单无效');
    }
    const metadataUrl = new URL(response.url || requestUrl.href);
    const filesBaseUrl = new URL(
      String(metadata.filesBaseUrl || ''),
      metadataUrl,
    );
    if (filesBaseUrl.origin !== metadataUrl.origin) {
      throw new Error('插件更新文件必须与更新清单来自同一服务器');
    }
    const seenPaths = new Set();
    const files = metadata.files.map((entry) => {
      const path = normalizeRelativePath(entry?.path);
      const expectedHash = String(entry?.sha256 || '').toLowerCase();
      const size = Number(entry?.size);
      if (seenPaths.has(path)) {
        throw new Error(`更新清单存在重复文件：${path}`);
      }
      if (!/^[a-f0-9]{64}$/.test(expectedHash)) {
        throw new Error(`更新文件校验值无效：${path}`);
      }
      if (!Number.isSafeInteger(size) || size < 0) {
        throw new Error(`更新文件大小无效：${path}`);
      }
      const url = new URL(path, filesBaseUrl);
      if (url.origin !== metadataUrl.origin) {
        throw new Error(`更新文件地址无效：${path}`);
      }
      seenPaths.add(path);
      return { path, sha256: expectedHash, size, url: url.href };
    });
    if (!seenPaths.has('manifest.json')) {
      throw new Error('更新清单缺少 manifest.json');
    }
    const deletePaths = Array.isArray(metadata.deletePaths)
      ? metadata.deletePaths.map(normalizeRelativePath)
      : [];
    return {
      ...metadata,
      files,
      deletePaths,
      manifestUrl: metadataUrl.href,
    };
  };

  const downloadUpdateFiles = async (
    metadata,
    fetchImpl = globalThis.fetch.bind(globalThis),
    onProgress = () => {},
  ) => {
    const downloaded = [];
    for (let index = 0; index < metadata.files.length; index += 1) {
      const entry = metadata.files[index];
      onProgress({
        stage: 'downloading',
        current: index + 1,
        total: metadata.files.length,
        path: entry.path,
      });
      const response = await fetchImpl(entry.url, {
        cache: 'no-store',
        credentials: 'omit',
      });
      if (!response.ok) {
        throw new Error(
          `下载更新文件失败：${entry.path}（HTTP ${response.status}）`,
        );
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== entry.size) {
        throw new Error(`更新文件大小校验失败：${entry.path}`);
      }
      const actualHash = await sha256(bytes);
      if (actualHash !== entry.sha256) {
        throw new Error(`更新文件完整性校验失败：${entry.path}`);
      }
      downloaded.push({ ...entry, bytes });
    }
    const manifestEntry = downloaded.find(
      (entry) => entry.path === 'manifest.json',
    );
    let downloadedManifest;
    try {
      downloadedManifest = JSON.parse(
        new TextDecoder().decode(manifestEntry.bytes),
      );
    } catch (error) {
      throw new Error('下载的 manifest.json 无法解析');
    }
    if (
      downloadedManifest?.version !== metadata.version ||
      downloadedManifest?.manifest_version !== 3 ||
      downloadedManifest?.background?.service_worker !==
        EXPECTED_BACKGROUND_WORKER ||
      downloadedManifest?.side_panel?.default_path !== EXPECTED_SIDE_PANEL
    ) {
      throw new Error('下载的插件清单与更新版本不一致');
    }
    return downloaded;
  };

  const getParentDirectory = async (
    rootDirectory,
    path,
    create = false,
  ) => {
    const segments = normalizeRelativePath(path).split('/');
    const name = segments.pop();
    let parent = rootDirectory;
    for (const segment of segments) {
      parent = await parent.getDirectoryHandle(segment, { create });
    }
    return { parent, name };
  };

  const writeFile = async (rootDirectory, path, bytes) => {
    const { parent, name } = await getParentDirectory(
      rootDirectory,
      path,
      true,
    );
    const fileHandle = await parent.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    try {
      await writable.write(bytes);
      await writable.close();
    } catch (error) {
      await writable.abort?.().catch(() => {});
      throw error;
    }
  };

  const removePath = async (rootDirectory, path) => {
    const { parent, name } = await getParentDirectory(
      rootDirectory,
      path,
      false,
    );
    try {
      await parent.removeEntry(name, { recursive: true });
    } catch (error) {
      if (error?.name !== 'NotFoundError') {
        throw error;
      }
    }
  };

  const applyDownloadedFiles = async (
    directoryHandle,
    metadata,
    downloaded,
    onProgress = () => {},
  ) => {
    const regularFiles = downloaded.filter(
      (entry) => entry.path !== 'manifest.json',
    );
    const manifestEntry = downloaded.find(
      (entry) => entry.path === 'manifest.json',
    );
    let completed = 0;
    const total =
      regularFiles.length + metadata.deletePaths.length + 1;
    for (const entry of regularFiles) {
      completed += 1;
      onProgress({
        stage: 'writing',
        current: completed,
        total,
        path: entry.path,
      });
      await writeFile(directoryHandle, entry.path, entry.bytes);
    }
    for (const path of metadata.deletePaths) {
      completed += 1;
      onProgress({
        stage: 'cleaning',
        current: completed,
        total,
        path,
      });
      await removePath(directoryHandle, path);
    }
    onProgress({
      stage: 'writing_manifest',
      current: total,
      total,
      path: 'manifest.json',
    });
    await writeFile(
      directoryHandle,
      'manifest.json',
      manifestEntry.bytes,
    );
  };

  const applyUpdateToDirectory = async (
    directoryHandle,
    {
      fetchImpl = globalThis.fetch.bind(globalThis),
      manifestUrl = UPDATE_MANIFEST_URL,
      onProgress = () => {},
    } = {},
  ) => {
    const selectedManifest = await validateExtensionDirectory(
      directoryHandle,
    );
    onProgress({ stage: 'checking' });
    const metadata = await fetchUpdateManifest(fetchImpl, manifestUrl);
    const latestRuntimeComparison = compareVersions(
      metadata.version,
      currentVersion,
    );
    const directoryComparison = compareVersions(
      selectedManifest.version,
      metadata.version,
    );
    if (latestRuntimeComparison < 0) {
      throw new Error(
        `更新服务器版本 ${metadata.version} 低于当前版本 ${currentVersion}`,
      );
    }
    if (
      directoryComparison >= 0 &&
      selectedManifest.version !== currentVersion
    ) {
      return {
        success: true,
        applied: true,
        currentVersion,
        latestVersion: metadata.version,
        installedVersion: selectedManifest.version,
        directoryName: directoryHandle.name || '',
        message: `版本 ${selectedManifest.version} 已拉取至本地，请自行重新加载`,
      };
    }
    if (directoryComparison === 0) {
      return {
        success: true,
        applied: false,
        currentVersion,
        latestVersion: metadata.version,
        directoryName: directoryHandle.name || '',
        message: '当前已是最新版本',
      };
    }
    const downloaded = await downloadUpdateFiles(
      metadata,
      fetchImpl,
      onProgress,
    );
    onProgress({ stage: 'writing', current: 0, total: downloaded.length });
    await applyDownloadedFiles(
      directoryHandle,
      metadata,
      downloaded,
      onProgress,
    );
    const installedManifest = await validateExtensionDirectory(
      directoryHandle,
    );
    if (installedManifest.version !== metadata.version) {
      throw new Error('更新文件已写入，但插件目录版本校验失败');
    }
    return {
      success: true,
      applied: true,
      currentVersion,
      latestVersion: metadata.version,
      installedVersion: metadata.version,
      directoryName: directoryHandle.name || '',
      message: `版本 ${metadata.version} 已拉取至本地，请自行重新加载`,
    };
  };

  const updateFromBrowserDirectory = async ({
    onProgress = () => {},
  } = {}) => {
    onProgress({ stage: 'selecting_directory' });
    const directoryHandle = await ensureDirectoryAccess();
    return applyUpdateToDirectory(directoryHandle, { onProgress });
  };

  globalThis.NewApiExtensionUpdater = {
    initialize,
    updateFromBrowserDirectory,
    parseVersion,
    compareVersions,
    normalizeRelativePath,
    fetchUpdateManifest,
    downloadUpdateFiles,
    applyUpdateToDirectory,
    validateExtensionDirectory,
    pickExtensionDirectory,
    getCurrentVersion: () => currentVersion,
    getDirectoryPickerId: () => DIRECTORY_PICKER_ID,
    getUpdateManifestUrl: () => UPDATE_MANIFEST_URL,
  };
})();
