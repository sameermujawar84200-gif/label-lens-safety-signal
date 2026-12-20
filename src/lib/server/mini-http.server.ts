// Tiny request/response adapter so the original Express-style LabelSense handlers
// run unchanged inside a TanStack server route on the Worker runtime.
export interface Request {
  body: any;
  params: Record<string, string>;
  query: Record<string, string>;
}

export interface Response {
  status(code: number): Response;
  json(data: unknown): void;
  setHeader(name: string, value: string): void;
  flushHeaders?(): void;
  write(chunk: string): void;
  end(): void;
  on(event: "close", listener: () => void): void;
  readonly writableEnded: boolean;
}

type Handler = (req: Request, res: Response) => unknown;
interface RouteEntry {
  method: string;
  parts: string[];
  handler: Handler;
}

export interface MiniApp {
  get(path: string, handler: Handler): void;
  post(path: string, handler: Handler): void;
  handle(request: globalThis.Request): Promise<globalThis.Response>;
}

const MAX_BODY_BYTES = 10 * 1024 * 1024;

export function createMiniApp(): MiniApp {
  const routes: RouteEntry[] = [];
  const add = (method: string) => (path: string, handler: Handler) => {
    routes.push({ method, parts: path.split("/").filter(Boolean), handler });
  };

  function match(method: string, pathname: string) {
    const segs = pathname.split("/").filter(Boolean);
    for (const route of routes) {
      if (route.method !== method || route.parts.length !== segs.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      route.parts.forEach((part, i) => {
        const seg = segs[i] ?? "";
        if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(seg);
        else if (part !== seg) ok = false;
      });
      if (ok) return { route, params };
    }
    return null;
  }

  async function handle(request: globalThis.Request): Promise<globalThis.Response> {
    const url = new URL(request.url);
    const found = match(request.method.toUpperCase(), url.pathname);
    if (!found) {
      return Response.json({ code: "NOT_FOUND", message: "Not found." }, { status: 404 });
    }

    let body: unknown = {};
    if (request.method.toUpperCase() === "POST") {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) {
        return Response.json(
          { code: "PAYLOAD_TOO_LARGE", message: "Request is too large." },
          { status: 413 },
        );
      }
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        return Response.json(
          { code: "INVALID_INPUT", message: "Invalid JSON body." },
          { status: 400 },
        );
      }
    }

    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    return new Promise<globalThis.Response>((resolve) => {
      let statusCode = 200;
      const headers = new Headers();
      let resolved = false;
      let ended = false;
      let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
      const closeListeners: Array<() => void> = [];
      const encoder = new TextEncoder();

      const startStream = () => {
        if (resolved) return;
        resolved = true;
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            controller = c;
          },
          cancel() {
            closeListeners.forEach((fn) => fn());
          },
        });
        resolve(new Response(stream, { status: statusCode, headers }));
      };

      const res: Response = {
        status(code) {
          statusCode = code;
          return res;
        },
        json(data) {
          if (resolved) return;
          resolved = true;
          ended = true;
          headers.set("Content-Type", "application/json; charset=utf-8");
          resolve(new Response(JSON.stringify(data), { status: statusCode, headers }));
        },
        setHeader(name, value) {
          // "Connection" is a hop-by-hop header the Worker runtime manages itself.
          if (name.toLowerCase() !== "connection") headers.set(name, value);
        },
        flushHeaders() {
          startStream();
        },
        write(chunk) {
          startStream();
          if (ended) return;
          try {
            controller?.enqueue(encoder.encode(chunk));
          } catch {
            /* stream already closed by the client */
          }
        },
        end() {
          if (ended) return;
          ended = true;
          startStream();
          try {
            controller?.close();
          } catch {
            /* already closed */
          }
        },
        on(_event, listener) {
          closeListeners.push(listener);
        },
        get writableEnded() {
          return ended;
        },
      };

      Promise.resolve()
        .then(() => found.route.handler({ body, params: found.params, query }, res))
        .catch((err) => {
          console.error("[LabelSense API] unhandled error", err);
          if (!resolved) {
            res.status(500).json({ code: "API_ERROR", message: "Unexpected server error." });
          } else {
            res.end();
          }
        });
    });
  }

  return { get: add("GET"), post: add("POST"), handle };
}
