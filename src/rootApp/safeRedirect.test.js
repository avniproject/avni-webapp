import { assert } from "chai";
import { markFollowed, removeRedirectUrlParam, safeRedirectPath, isRecentlyFollowed } from "./safeRedirect";

const origin = "https://app.avniproject.org";
const viaMedia = (url) => `/web/media?url=${encodeURIComponent(url)}`;

describe("safeRedirectPath", () => {
  it("follows a path on this site, as the server sends after login for media", () => {
    assert.equal(
      safeRedirectPath("/web/media?url=https%3A%2F%2Fs3.example%2Fa.jpg", origin),
      "/web/media?url=https%3A%2F%2Fs3.example%2Fa.jpg",
    );
    assert.equal(safeRedirectPath("/#/app/subject?uuid=1", origin), "/#/app/subject?uuid=1");
  });

  it("follows a full address on this site as its path, even when it says http", () => {
    assert.equal(safeRedirectPath("http://app.avniproject.org/#/app/subject?uuid=1", origin), "/#/app/subject?uuid=1");
    assert.equal(safeRedirectPath("https://app.avniproject.org/#/app/subject?uuid=1", origin), "/#/app/subject?uuid=1");
  });

  it("sends an old report media link through the server, which signs only its own media", () => {
    const media = "https://prod-user-media.s3.ap-south-1.amazonaws.com/org_name/file_name.png";
    assert.equal(safeRedirectPath(media, origin), viaMedia(media));
  });

  it("never opens another site directly, it goes to the server's media check instead", () => {
    assert.equal(safeRedirectPath("https://evil.example", origin), viaMedia("https://evil.example/"));
    assert.equal(safeRedirectPath("HTTP://evil.example/path", origin), viaMedia("http://evil.example/path"));
    assert.equal(safeRedirectPath("https://evil.example/web/media?url=x", origin), viaMedia("https://evil.example/web/media?url=x"));
  });

  it("keeps a media file name with a space or plus readable by the server", () => {
    assert.equal(
      safeRedirectPath("https://bucket.s3.amazonaws.com/org/a b+c.png", origin),
      viaMedia("https://bucket.s3.amazonaws.com/org/a%20b+c.png"),
    );
  });

  it("rejects protocol-relative and backslash forms that browsers treat as another site", () => {
    assert.isNull(safeRedirectPath("//evil.example", origin));
    assert.isNull(safeRedirectPath("/\\evil.example", origin));
    assert.isNull(safeRedirectPath("/\t/evil.example", origin));
    assert.isNull(safeRedirectPath("/\n/evil.example", origin));
  });

  it("rejects script and data schemes and relative paths without a leading slash", () => {
    assert.isNull(safeRedirectPath("javascript:alert(1)", origin));
    assert.isNull(safeRedirectPath("data:text/html,hi", origin));
    assert.isNull(safeRedirectPath("evil.example", origin));
    assert.isNull(safeRedirectPath(" https://evil.example", origin));
    assert.isNull(safeRedirectPath(" /web/media", origin));
  });

  it("returns null when there is no redirect", () => {
    assert.isNull(safeRedirectPath(null, origin));
    assert.isNull(safeRedirectPath(undefined, origin));
    assert.isNull(safeRedirectPath("", origin));
  });

  it("follows only the app and media paths on this site", () => {
    assert.equal(safeRedirectPath("/", origin), "/");
    assert.equal(safeRedirectPath("/?x=1#/admin", origin), "/?x=1#/admin");
    assert.isNull(safeRedirectPath("/open", origin));
    assert.isNull(safeRedirectPath("/web/media/../open", origin));
    assert.isNull(safeRedirectPath("/web/mediaX?url=a", origin));
    assert.isNull(safeRedirectPath("https://app.avniproject.org/api/anything", origin));
  });
});

describe("following a redirect only once", () => {
  beforeEach(() => sessionStorage.clear());

  it("blocks the same path for 30 seconds after it was followed", () => {
    markFollowed("/web/media?url=a", 1000);
    assert.isTrue(isRecentlyFollowed("/web/media?url=a", 1000 + 29999));
    assert.isFalse(isRecentlyFollowed("/web/media?url=a", 1000 + 30000));
  });

  it("does not block a different path", () => {
    markFollowed("/web/media?url=a", 1000);
    assert.isFalse(isRecentlyFollowed("/web/media?url=b", 1001));
  });

  it("treats the server's decoded bounce of a media link as the same link", () => {
    markFollowed("/web/media?url=https%3A%2F%2Fs3.example%2Forg%2Fa.jpg", 1000);
    assert.isTrue(isRecentlyFollowed("/web/media?url=https://s3.example/org/a.jpg", 1001));
  });

  it("does not fail when the browser blocks storage", () => {
    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    assert.doesNotThrow(() => markFollowed("/web/media?url=a"));
    setItem.mockRestore();
  });

  it("treats nothing stored or unreadable storage as not followed", () => {
    assert.isFalse(isRecentlyFollowed("/web/media?url=a"));
    sessionStorage.setItem("avni.followedRedirect", "{not json");
    assert.isFalse(isRecentlyFollowed("/web/media?url=a"));
  });
});

describe("removeRedirectUrlParam", () => {
  it("drops redirect_url and keeps the rest of the address", () => {
    window.history.replaceState({}, "", "/?a=1&redirect_url=%2F%2Fevil.example#/home");
    removeRedirectUrlParam();
    assert.equal(window.location.pathname + window.location.search + window.location.hash, "/?a=1#/home");
    window.history.replaceState({}, "", "/");
  });
});
