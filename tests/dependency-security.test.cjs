const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

// Resolve through the actual consumers, rather than adding direct dependencies
// that could hide a vulnerable transitive copy.
function consumerRequire(workspace, packages) {
  let load = createRequire(path.resolve(__dirname, "..", workspace, "package.json"));
  for (const name of packages) load = createRequire(load.resolve(name));
  return load;
}

const web = consumerRequire("apps/web", []);
const postcss = consumerRequire("apps/web", ["next", "postcss"]);
const cache = consumerRequire("apps/desktop", [
  "electron-builder", "app-builder-lib", "@electron/get", "got", "cacheable-request",
]);

test("max-stale cannot reuse private, no-store or cookie-bearing responses", () => {
  const CachePolicy = cache("http-cache-semantics");
  const request = { url: "https://example.test/book", method: "GET", headers: { host: "example.test" } };
  for (const headers of [
    { "cache-control": "private", "set-cookie": "session=test-only" },
    { "cache-control": "no-store" },
    { "cache-control": "no-cache" },
    { "set-cookie": "session=test-only" },
  ]) {
    const policy = new CachePolicy(request, { status: 200, headers });
    if (["private", "no-store"].includes(headers["cache-control"])) assert.equal(policy.storable(), false);
    for (const directive of ["max-stale=999999", "max-stale"]) {
      assert.equal(policy.satisfiesWithoutRevalidation({
        ...request, headers: { ...request.headers, "cache-control": directive },
      }), false);
    }
  }
  const publicPolicy = new CachePolicy(request, {
    status: 200, headers: { "cache-control": "public, max-age=3600" },
  });
  assert.equal(publicPolicy.storable(), true);
  assert.equal(publicPolicy.satisfiesWithoutRevalidation(request), true);
  const privateCache = new CachePolicy(request, {
    status: 200, headers: { "cache-control": "private, max-age=3600", "set-cookie": "session=test-only" },
  }, { shared: false });
  assert.equal(privateCache.satisfiesWithoutRevalidation(request), true);
  const publicStale = new CachePolicy(request, {
    status: 200, headers: { "cache-control": "public, max-age=0", "set-cookie": "session=test-only" },
  });
  assert.equal(publicStale.satisfiesWithoutRevalidation({
    ...request, headers: { ...request.headers, "cache-control": "max-stale" },
  }), true);
});

test("indexed source maps reject excessive and invalid section offsets", () => {
  const { SourceMapConsumer, SourceNode } = postcss("source-map-js");
  const basic = { version: 3, sources: ["book.ts"], sourcesContent: ["hello"], names: [], mappings: "AAAA" };
  const indexed = (line, column = 0, map = basic) => ({ version: 3, sections: [{ offset: { line, column }, map }] });
  for (const line of [1e12, Infinity, -1, 0.5, "1"]) {
    assert.throws(() => new SourceMapConsumer(indexed(line)), /offset/i);
  }
  assert.throws(() => new SourceMapConsumer(indexed(0, -1)), /offset/i);
  assert.throws(() => new SourceMapConsumer(indexed(6e6, 0, indexed(6e6))), /offset/i);
  const consumer = new SourceMapConsumer(indexed(0));
  assert.equal(SourceNode.fromStringWithSourceMap("hello", consumer).toString(), "hello");
  assert.deepEqual(consumer.sources, ["book.ts"]);
});

test("DOCX library conversion does not load the vulnerable CLI formatter", async () => {
  const mammoth = web("mammoth");
  await assert.rejects(mammoth.convertToHtml({ buffer: Buffer.from("invalid DOCX %0.999f") }));
  await assert.rejects(mammoth.extractRawText({ buffer: Buffer.from("invalid DOCX") }));
  assert.equal(Object.keys(require.cache).some((file) => /[/\\](argparse|sprintf-js)[/\\]/.test(file)), false);
});


test("removed CLI dependency chains cannot reintroduce the unpatched packages", () => {
  const lockfile = fs.readFileSync(path.resolve(__dirname, "../pnpm-lock.yaml"), "utf8");
  assert.doesNotMatch(lockfile, /^ {2}(?:braces|sprintf-js|shadcn|roarr)@/m);
  assert.doesNotMatch(lockfile, /^ {2}(?:argparse@1\.|global-agent@3\.)/m);
});

test("DOCX conversion preserves content and rejects malformed XML with the secure parser", async () => {
  const mammoth = web("mammoth");
  const { Document, Packer, Paragraph, TextRun } = web("docx");
  const buffer = await Packer.toBuffer(new Document({ sections: [{ children: [
    new Paragraph({ children: [new TextRun({ text: "Probe %0.999f", bold: true })] }),
  ] }] }));
  assert.match((await mammoth.convertToHtml({ buffer })).value, /<strong>Probe %0\.999f<\/strong>/);
  assert.match((await mammoth.extractRawText({ buffer })).value, /Probe %0\.999f/);
  const zip = await web("jszip").loadAsync(buffer);
  zip.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body></bad></w:document>');
  const malformed = await zip.generateAsync({ type: "nodebuffer" });
  await assert.rejects(mammoth.convertToHtml({ buffer: malformed }));
  await assert.rejects(mammoth.extractRawText({ buffer: malformed }));

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "forge-docx-test-"));
  try {
    const input = path.join(directory, "probe.docx");
    fs.writeFileSync(input, buffer);
    const bin = web.resolve("mammoth/bin/mammoth");
    for (const args of [["--help"], [input], [input, "--output-format", "markdown"]]) {
      const result = spawnSync(process.execPath, [bin, ...args], { encoding: "utf8", timeout: 10000 });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout.replaceAll("\\.", "."), args[0] === "--help" ? /docx-path/ : /Probe %0\.999f/);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("Electron downloader initialization preserves HTTP proxy and NO_PROXY routing", () => {
  const downloader = consumerRequire("apps/desktop", ["electron-builder", "app-builder-lib"]);
  const proxyModule = path.join(path.dirname(downloader.resolve("@electron/get")), "proxy.js");
  const result = spawnSync(process.execPath, ["-e", `
    const assert = require("node:assert/strict");
    const http = require("node:http");
    (async () => {
      let proxied = 0, direct = 0;
      const origin = http.createServer((req,res) => { direct++; res.end("direct"); });
      const proxy = http.createServer((req,res) => { proxied++; res.end("proxied"); });
      await Promise.all([new Promise(resolve=>origin.listen(0,"127.0.0.1",resolve)),new Promise(resolve=>proxy.listen(0,"127.0.0.1",resolve))]);
      try {
        process.env.GLOBAL_AGENT_HTTP_PROXY = "http://127.0.0.1:" + proxy.address().port;
        process.env.GLOBAL_AGENT_HTTPS_PROXY = process.env.GLOBAL_AGENT_HTTP_PROXY;
        delete process.env.NO_PROXY; delete process.env.no_proxy;
        process.env.GLOBAL_AGENT_NO_PROXY = "";
        require(${JSON.stringify(proxyModule)}).initializeProxy();
        const get = () => new Promise((resolve,reject) => {
          http.get("http://127.0.0.1:" + origin.address().port,res=>{let body="";res.on("data",chunk=>body+=chunk);res.on("end",()=>resolve(body));}).on("error",reject);
        });
        assert.equal(await get(), "proxied");
        global.GLOBAL_AGENT.NO_PROXY = "127.0.0.1";
        assert.equal(await get(), "direct");
        assert.equal(proxied, 1); assert.equal(direct, 1);
      } finally {
        origin.closeAllConnections(); proxy.closeAllConnections();
        await Promise.all([new Promise(resolve=>origin.close(resolve)),new Promise(resolve=>proxy.close(resolve))]);
      }
    })().catch(error=>{console.error(error);process.exitCode=1;});
  `], { encoding: "utf8", timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
});

test("HTTPS proxy requests preserve TLS trust, client identity and SNI options", () => {
  const downloader = consumerRequire("apps/desktop", ["electron-builder", "app-builder-lib", "@electron/get"]);
  const agentPath = path.join(path.dirname(downloader.resolve("global-agent")), "classes/HttpsProxyAgent.js");
  const { default: HttpsProxyAgent } = require(agentPath);
  const { EventEmitter } = require("node:events");
  const agent = new HttpsProxyAgent(
    () => true, () => true, () => ({ hostname: "127.0.0.1", port: 8080 }),
    {}, 1000, "configured-ca",
  );
  let connection;
  agent.createConnection = (configuration) => { connection = configuration; };
  const request = new EventEmitter();
  request.path = "/electron.zip";
  request.method = "GET";
  const options = {
    host: "download.example", port: 443, servername: "download.example",
    ca: "request-ca", cert: "client-cert", key: "client-key", rejectUnauthorized: true,
  };
  agent.addRequest(request, options);
  for (const key of ["servername", "ca", "cert", "key", "rejectUnauthorized"]) {
    assert.equal(connection.tls[key], options[key]);
  }
  agent.addRequest(request, { host: "download.example", port: 443 });
  assert.equal(connection.tls.ca, "configured-ca");
  assert.equal(connection.tls.servername, "download.example");
  assert.equal(connection.tls.rejectUnauthorized, true);
});
