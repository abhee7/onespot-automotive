// A small stand-in for Supabase Auth: the same addresses and answers the library uses, everything in memory.
// It checks our side of the conversation. It is not proof of how the real service is set up (see docs/SUPABASE-ACCOUNTS.md).
import { randomBytes, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

type FakeUser = { id: string; email: string; password: string | null; confirmed: boolean; metadata: Record<string, unknown> };
type FakeSession = { id: string; userId: string; refresh: string; access: string };
export type FakeMail = { to: string; type: "email" | "recovery"; token: string };

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of req) text += chunk;
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

export async function startFakeSupabase(port = 0) {
  const state = { users: [] as FakeUser[], sessions: [] as FakeSession[], mails: [] as FakeMail[], links: new Map<string, { userId: string; type: string }>(), down: false, expiresIn: 3600, refreshes: 0 };

  const view = (u: FakeUser) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.confirmed ? new Date().toISOString() : null, user_metadata: u.metadata, app_metadata: {}, identities: [], created_at: new Date().toISOString() });
  function open(u: FakeUser) {
    const id = randomUUID();
    const exp = Math.floor(Date.now() / 1000) + state.expiresIn;
    const access = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, session_id: id, exp, role: "authenticated" })}.${randomBytes(16).toString("base64url")}`;
    const s: FakeSession = { id, userId: u.id, refresh: randomBytes(8).toString("hex"), access };
    state.sessions.push(s);
    return { access_token: s.access, token_type: "bearer", expires_in: state.expiresIn, expires_at: exp, refresh_token: s.refresh, user: view(u) };
  }
  function mail(u: FakeUser, type: FakeMail["type"]) {
    const token = randomBytes(28).toString("hex");
    state.links.set(token, { userId: u.id, type });
    state.mails.push({ to: u.email, type, token });
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const send = (status: number, value: unknown = {}) => {
      res.writeHead(status, { "content-type": "application/json", "x-supabase-api-version": "2024-01-01" });
      res.end(status === 204 ? undefined : JSON.stringify(value));
    };
    const refuse = (status: number, code: string) => send(status, { code, message: code });
    if (state.down) return refuse(503, "unavailable");
    const data = await body(req);
    const bearer = req.headers.authorization?.replace(/^Bearer /, "");
    const session = state.sessions.find((s) => s.access === bearer);
    const me = session && state.users.find((u) => u.id === session.userId);
    const byEmail = state.users.find((u) => u.email === data.email);

    switch (`${req.method} ${url.pathname.replace("/auth/v1", "")}`) {
      case "POST /otp": {
        let user = byEmail;
        if (!user) state.users.push((user = { id: randomUUID(), email: String(data.email), password: null, confirmed: false, metadata: (data.data as Record<string, unknown>) ?? {} }));
        mail(user, "email");
        return send(200);
      }
      case "POST /recover":
        if (byEmail) mail(byEmail, "recovery");
        return send(200);
      case "POST /verify": {
        const found = state.links.get(String(data.token_hash));
        if (!found || found.type !== data.type) return refuse(403, "otp_expired");
        state.links.delete(String(data.token_hash));
        const user = state.users.find((u) => u.id === found.userId)!;
        user.confirmed = true;
        return send(200, open(user));
      }
      case "POST /token": {
        if (url.searchParams.get("grant_type") === "refresh_token") {
          const old = state.sessions.find((s) => s.refresh === data.refresh_token);
          if (!old) return refuse(400, "refresh_token_not_found");
          state.refreshes++;
          state.sessions = state.sessions.filter((s) => s !== old);
          return send(200, open(state.users.find((u) => u.id === old.userId)!));
        }
        if (!byEmail || !byEmail.password || byEmail.password !== data.password) return refuse(400, "invalid_credentials");
        if (!byEmail.confirmed) return refuse(400, "email_not_confirmed");
        return send(200, open(byEmail));
      }
      case "GET /user":
        return me ? send(200, view(me)) : refuse(403, "session_not_found");
      case "PUT /user":
        if (!me) return refuse(403, "session_not_found");
        if (data.password === me.password) return refuse(422, "same_password");
        if (typeof data.password === "string") me.password = data.password;
        return send(200, view(me));
      case "POST /logout": {
        const scope = url.searchParams.get("scope");
        state.sessions = state.sessions.filter((s) => s.userId !== me?.id || (scope === "others" ? s === session : scope === "local" ? s !== session : false));
        return send(204);
      }
      default:
        return refuse(404, "not_found");
    }
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, state, close: () => new Promise((resolve) => server.close(resolve)) };
}
