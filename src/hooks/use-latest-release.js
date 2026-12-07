import { useSyncExternalStore } from "react";

const REPO = "bilals2008/QuickPrompt";
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const VERSIONS_URL = `https://data.jsdelivr.com/v1/package/gh/${REPO}`;
const FALLBACK_VERSION = "3.0.0";
const RELEASE_URL = `https://github.com/${REPO}/releases/latest`;

const initialState = {
  version: FALLBACK_VERSION,
  notes: "",
  publishedAt: null,
  assets: [],
  windows: null,
  mac: null,
  linux: null,
  releaseUrl: RELEASE_URL,
  loading: true,
  error: null,
};

let state = initialState;
let request = null;
const listeners = new Set();

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// shortcut: fallback file names follow Tauri's bundle naming in release.yml, update if that changes
function urlsFromVersion(version) {
  const base = `https://github.com/${REPO}/releases/download/v${version}/`;
  return {
    windows: `${base}QuickPrompt_${version}_x64-setup.exe`,
    mac: `${base}QuickPrompt_${version}_aarch64.dmg`,
    linux: `${base}QuickPrompt_${version}_amd64.AppImage`,
  };
}

function fromApi(data) {
  const version = (data.tag_name || FALLBACK_VERSION).replace(/^v/, "");
  const assets = (data.assets || []).map((a) => ({
    name: a.name,
    url: a.browser_download_url,
    size: a.size,
  }));
  return {
    version,
    notes: data.body || "",
    publishedAt: data.published_at || null,
    assets,
    windows: assets.find((a) => a.name.endsWith(".exe"))?.url || null,
    mac: assets.find((a) => a.name.endsWith(".dmg"))?.url || null,
    linux: assets.find((a) => a.name.endsWith(".AppImage"))?.url || null,
    releaseUrl: data.html_url || RELEASE_URL,
    loading: false,
    error: null,
  };
}

function fromVersions(data) {
  const version = (data.versions || []).find((v) => /^\d+\.\d+\.\d+$/.test(v)) || FALLBACK_VERSION;
  return {
    ...initialState,
    version,
    ...urlsFromVersion(version),
    releaseUrl: `https://github.com/${REPO}/releases/tag/v${version}`,
    loading: false,
  };
}

async function load() {
  try {
    return fromApi(await fetchJson(API_URL));
  } catch {
    return fromVersions(await fetchJson(VERSIONS_URL));
  }
}

function ensureLoaded() {
  if (request) return request;
  request = load()
    .then((next) => { state = next; })
    .catch((err) => { state = { ...initialState, ...urlsFromVersion(FALLBACK_VERSION), loading: false, error: err.message }; })
    .finally(() => listeners.forEach((listener) => listener()));
  return request;
}

export function useLatestRelease() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      ensureLoaded();
      return () => listeners.delete(listener);
    },
    () => state
  );
}
