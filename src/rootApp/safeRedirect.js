const REDIRECT_PARAM = "redirect_url";
const FOLLOWED_KEY = "avni.followedRedirect";
const REFOLLOW_BLOCK_MS = 30 * 1000;
const ALLOWED_PATHS = ["/", "/web/media"];

const isWebAddress = (url) => /^https?:\/\//i.test(url);

const pathOnThisSite = (url) => (ALLOWED_PATHS.includes(url.pathname) ? url.pathname + url.search + url.hash : null);

export function safeRedirectPath(redirectUrl, origin = window.location.origin) {
  if (typeof redirectUrl !== "string") return null;
  if (isWebAddress(redirectUrl)) {
    let target;
    try {
      target = new URL(redirectUrl);
    } catch {
      return null;
    }
    if (target.host === new URL(origin).host) return pathOnThisSite(target);
    return `/web/media?url=${encodeURIComponent(target.href)}`;
  }
  if (!redirectUrl.startsWith("/")) return null;
  if (redirectUrl.startsWith("//") || redirectUrl.startsWith("/\\")) return null;
  let resolved;
  try {
    resolved = new URL(redirectUrl, origin);
  } catch {
    return null;
  }
  if (resolved.origin !== origin) return null;
  return pathOnThisSite(resolved);
}

function redirectUrlParam() {
  return new URLSearchParams(window.location.search).get(REDIRECT_PARAM);
}

export function removeRedirectUrlParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(REDIRECT_PARAM)) return;
  url.searchParams.delete(REDIRECT_PARAM);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

function followKey(path) {
  const url = new URL(path, "http://avni.invalid");
  return url.pathname === "/web/media" ? `media:${url.searchParams.get("url")}` : path;
}

export function isRecentlyFollowed(path, now = Date.now()) {
  try {
    const followed = JSON.parse(sessionStorage.getItem(FOLLOWED_KEY));
    return followed?.key === followKey(path) && now - followed.at < REFOLLOW_BLOCK_MS;
  } catch {
    return false;
  }
}

export function markFollowed(path, now = Date.now()) {
  try {
    sessionStorage.setItem(FOLLOWED_KEY, JSON.stringify({ key: followKey(path), at: now }));
  } catch {
    return;
  }
}

export function redirectTargetAfterSignIn() {
  const path = safeRedirectPath(redirectUrlParam());
  return path && !isRecentlyFollowed(path) ? path : null;
}

export function navigateTo(path) {
  removeRedirectUrlParam();
  window.location.replace(path);
}
