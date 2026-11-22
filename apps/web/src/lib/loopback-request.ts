// This is a single-user local application, not network authentication.
export function isLocalRequest(method: string, host: string | null, origin: string | null) {
    const authority = host?.toLowerCase();
    if (!authority || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?$/.test(authority)) return false;
    const port = /:(\d+)$/.exec(authority)?.[1];
    if (port && Number(port) > 65535) return false;
    const url = new URL(`http://${authority}`);
    if (origin !== null) return origin === url.origin;
    return method === "GET" || method === "HEAD";
}
