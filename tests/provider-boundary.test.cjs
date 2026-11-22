const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function loadHelper(name) {
    const helperPath = path.join(__dirname, "../apps/web/src/lib", name + ".ts");
    const source = fs.readFileSync(helperPath, "utf8");
    const code = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
    }}).outputText;
    const exports = {};
    vm.runInNewContext(code, { exports, URL, Object, Error, Boolean, Number, RegExp });
    // Convert values to the test realm for Node's strict prototype comparison.
    return exports;
}
const { credentialsPatch, normalizeProviderEndpoint, providerChatUrl, publicSettings } = loadHelper("provider-settings");
const { isLocalRequest } = loadHelper("loopback-request");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("provider settings never serialize stored key strings", () => {
    const view = publicSettings({ apiKey: "fixture-stored-value", model: "dummy" });
    assert.deepEqual(plain(view), { apiKey: "********", model: "dummy", hasApiKey: true });
    assert.equal(publicSettings({ apiKey: null }).apiKey, null);
});
test("changing saved endpoint never keeps an existing key", () => {
    const encrypt = (value) => `fixture:${value}`;
    const current = { apiEndpoint: "https://one.example/v1", apiKey: "fixture-old" };
    assert.deepEqual(plain(credentialsPatch(current, "https://one.example/v1/", undefined, encrypt)), {
        ok: true, data: { apiEndpoint: "https://one.example/v1" },
    });
    assert.deepEqual(plain(credentialsPatch(current, "https://two.example/v1", undefined, encrypt)), {
        ok: true, data: { apiEndpoint: "https://two.example/v1", apiKey: null },
    });
    assert.deepEqual(plain(credentialsPatch(current, "https://two.example/v1", "fixture-new", encrypt)), {
        ok: true, data: { apiEndpoint: "https://two.example/v1", apiKey: "fixture:fixture-new" },
    });
});
test("provider endpoint requires HTTPS unless it is loopback", () => {
    assert.equal(normalizeProviderEndpoint("http://127.0.0.1:11434/v1/"), "http://127.0.0.1:11434/v1");
    assert.equal(normalizeProviderEndpoint("http://provider.example/v1"), null);
    assert.throws(() => providerChatUrl("http://provider.example/v1"), /valid provider URL/);
    assert.equal(providerChatUrl("https://provider.example/v1/"), "https://provider.example/v1/chat/completions");
});
test("loopback authority and matching HTTP origin guard all local mutations", () => {
    assert.equal(isLocalRequest("GET", "127.0.0.1:3002", null), true);
    assert.equal(isLocalRequest("PATCH", "127.0.0.1:51327", "http://127.0.0.1:51327"), true);
    assert.equal(isLocalRequest("POST", "localhost:3002", null), false);
    assert.equal(isLocalRequest("POST", "localhost:3002", "http://localhost:3001"), false);
    assert.equal(isLocalRequest("GET", "unrelated.example:3002", null), false);
    assert.equal(isLocalRequest("GET", "127.0.0.1:99999", null), false);
});
