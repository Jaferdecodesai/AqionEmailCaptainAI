import { buildImapAppend } from "@emailcapain/domain";

export type ImapLogin = {
  host: string;
  port: number;
  secure: true;
  username: string;
  password: string;
};

export type ImapSession = {
  login(input: ImapLogin): Promise<{ ok: true } | { ok: false; error: "auth_failed" | "transport" }>;
  append(
    input: ImapLogin & { folder: string; raw: string },
  ): Promise<{ ok: true; uid: string; command: string } | { ok: false; error: "auth_failed" | "transport" | "append_failed"; command: string }>;
};

type ByteSocket = {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  close(): void;
};

function quote(value: string): string {
  return `"${value.replace(/[\\"\r\n]/g, "")}"`;
}

async function exchange(socket: ByteSocket, command: string, tag: string): Promise<string> {
  const writer = socket.writable.getWriter();
  await writer.write(new TextEncoder().encode(`${tag} ${command}\r\n`));
  writer.releaseLock();
  const reader = socket.readable.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (!buffer.includes(`${tag} `)) {
    const next = await reader.read();
    if (next.done) break;
    buffer += decoder.decode(next.value);
    if (buffer.length > 8000) break;
  }
  reader.releaseLock();
  return buffer;
}

async function greeting(socket: ByteSocket): Promise<void> {
  const reader = socket.readable.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (!buffer.includes("\n")) {
    const next = await reader.read();
    if (next.done) break;
    buffer += decoder.decode(next.value);
  }
  reader.releaseLock();
}

export function createSocketImapSession(open: (host: string, port: number) => Promise<ByteSocket>): ImapSession {
  return {
    async login(input) {
      let socket: ByteSocket | null = null;
      try {
        socket = await open(input.host, input.port);
        await greeting(socket);
        const line = await exchange(socket, `LOGIN ${quote(input.username)} ${quote(input.password)}`, "A1");
        if (!/\bA1\s+OK\b/i.test(line)) return { ok: false, error: "auth_failed" };
        return { ok: true };
      } catch {
        return { ok: false, error: "transport" };
      } finally {
        socket?.close();
      }
    },
    async append(input) {
      const planned = buildImapAppend({ folder: input.folder, raw: input.raw });
      let socket: ByteSocket | null = null;
      try {
        socket = await open(input.host, input.port);
        await greeting(socket);
        const login = await exchange(socket, `LOGIN ${quote(input.username)} ${quote(input.password)}`, "A1");
        if (!/\bA1\s+OK\b/i.test(login)) return { ok: false, error: "auth_failed", command: planned.command };
        const writer = socket.writable.getWriter();
        const encoder = new TextEncoder();
        await writer.write(encoder.encode(`A2 ${planned.command}\r\n${input.raw}\r\n`));
        writer.releaseLock();
        const reader = socket.readable.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!buffer.includes("A2 ")) {
          const next = await reader.read();
          if (next.done) break;
          buffer += decoder.decode(next.value);
          if (buffer.length > 8000) break;
        }
        reader.releaseLock();
        if (!/\bA2\s+OK\b/i.test(buffer)) return { ok: false, error: "append_failed", command: planned.command };
        return { ok: true, uid: "imap-draft", command: planned.command };
      } catch {
        return { ok: false, error: "transport", command: planned.command };
      } finally {
        socket?.close();
      }
    },
  };
}

export function createTlsImapSession(): ImapSession {
  return createSocketImapSession(async (host, port) => {
    const sockets = (await import(`cloudflare:${"sockets"}`)) as {
      connect: (address: { hostname: string; port: number }, options: { secureTransport: "on" }) => ByteSocket;
    };
    return sockets.connect({ hostname: host, port }, { secureTransport: "on" });
  });
}
