const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

function snapshot(savedAt = 123) {
  return {
    format: "vocabtrim-snapshot",
    schemaVersion: 1,
    lists: [],
    settings: { keepDuration: 60, crossDuration: 205, defaultDetails: false },
    savedAt
  };
}

function installBrowserMocks() {
  const previous = new Map();
  for (const name of ["localStorage", "location", "prompt", "confirm", "fetch", "VOCABTRIM_APP", "VOCABTRIM_SYNC_ADAPTER"]) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  }
  Object.defineProperties(globalThis, {
    localStorage: { configurable: true, writable: true, value: createMemoryStorage() },
    location: { configurable: true, writable: true, value: { protocol: "https:" } }
  });
  delete globalThis.VOCABTRIM_SYNC_ADAPTER;
  return () => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  };
}

test("首次上传询问长期密钥并携带 If-None-Match", async () => {
  const restore = installBrowserMocks();
  try {
    let captured;
    globalThis.prompt = () => "my-long-key";
    globalThis.fetch = async (url, options) => {
      captured = { url, options };
      return new Response(JSON.stringify({ ok: true, etag: '"cloud-1"' }), {
        status: 200,
        headers: { "Content-Type": "application/json", "ETag": '"cloud-1"' }
      });
    };
    await VT.syncAdapter.resolveAdapter().upload(snapshot());
    assert.equal(captured.url, "/api/snapshot");
    assert.equal(captured.options.headers.Authorization, "Bearer my-long-key");
    assert.equal(captured.options.headers["If-None-Match"], "*");
    assert.equal(VT.syncKeyStore.getUploadKey(), "my-long-key");
    assert.equal(VT.syncKeyStore.getCloudEtag(), '"cloud-1"');
  } finally {
    restore();
  }
});

test("版本冲突经确认后执行一次强制覆盖", async () => {
  const restore = installBrowserMocks();
  try {
    VT.syncKeyStore.setUploadKey("fixed-key");
    VT.syncKeyStore.setCloudEtag('"old"');
    globalThis.confirm = () => true;
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ code: "SYNC_CONFLICT" }), {
          status: 409,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({ ok: true, etag: '"new"' }), {
        status: 200,
        headers: { "Content-Type": "application/json", "ETag": '"new"' }
      });
    };
    await VT.syncAdapter.resolveAdapter().upload(snapshot());
    assert.equal(calls.length, 2);
    assert.equal(calls[0].options.headers["If-Match"], '"old"');
    assert.equal(calls[1].url, "/api/snapshot?force=1");
    assert.equal(calls[1].options.headers["If-Match"], undefined);
    assert.equal(VT.syncKeyStore.getCloudEtag(), '"new"');
  } finally {
    restore();
  }
});

test("下载只有在用户确认覆盖并应用后才记住云端 ETag", async () => {
  const restore = installBrowserMocks();
  try {
    const downloaded = snapshot(456);
    globalThis.fetch = async () => new Response(JSON.stringify(downloaded), {
      status: 200,
      headers: { "Content-Type": "application/json", "ETag": '"downloaded"' }
    });
    const result = await VT.syncAdapter.resolveAdapter().download();
    assert.equal(VT.syncKeyStore.getCloudEtag(), "");
    globalThis.VOCABTRIM_APP = { store: { data: result } };
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(VT.syncKeyStore.getCloudEtag(), '"downloaded"');
  } finally {
    restore();
  }
});

test("服务器拒绝旧密钥时清除并只重新询问一次", async () => {
  const restore = installBrowserMocks();
  try {
    VT.syncKeyStore.setUploadKey("old-key");
    let prompts = 0;
    globalThis.prompt = () => { prompts += 1; return "new-key"; };
    const authorizations = [];
    globalThis.fetch = async (url, options) => {
      authorizations.push(options.headers.Authorization);
      if (authorizations.length === 1) {
        return new Response(JSON.stringify({ code: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json", "ETag": '"after-retry"' }
      });
    };
    await VT.syncAdapter.resolveAdapter().upload(snapshot());
    assert.deepEqual(authorizations, ["Bearer old-key", "Bearer new-key"]);
    assert.equal(prompts, 1);
    assert.equal(VT.syncKeyStore.getUploadKey(), "new-key");
  } finally {
    restore();
  }
});
