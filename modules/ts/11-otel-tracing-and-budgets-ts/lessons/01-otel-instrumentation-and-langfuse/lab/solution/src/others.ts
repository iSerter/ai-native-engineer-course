import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { Client } from "./connections.ts";
import { mailService } from "./mail-service.ts";
import { signInService } from "./sign-in-service.ts";
import { TRACKER_OFFERS, trackerService } from "./tracker-service.ts";

const ATLAS_OFFERS = { "documents:read": "read your documents", "tasks:draft": "see your team's tasks and draft new ones" };

/** Asks for all ports before it lets go of the first, or the system could give us the same one twice. */
async function freePorts() {
  const servers = [1, 2, 3, 4].map(() => http.createServer());
  for (const server of servers) await once(server.listen(0, "127.0.0.1"), "listening");
  const [atlas, tracker, signIn, mail] = servers.map((server) => (server.address() as AddressInfo).port) as [number, number, number, number];
  for (const server of servers) server.close();
  return { atlas, tracker, signIn, mail };
}

/**
 * Starts the services that belong to others: the shop's sign-in service, the tracker of another company, and a mail service. Each has a port of its own, as if it ran on another computer.
 * LOSE_ANSWERS=1 npm start: the tracker creates the first task without telling us. LOSE_MAIL=1 does the same with a mail. TOKEN_SECONDS=5 npm start: tokens end soon. Without `ports`, it finds free ones, for the tests.
 */
export async function startOthers({ ports, secret = "only-for-the-lab", tokenSeconds, loseAnswers, loseMail, log }: { ports?: { atlas: number; tracker: number; signIn: number; mail: number }; secret?: string; tokenSeconds?: number; loseAnswers?: number; loseMail?: number; log?: (line: string) => void } = {}) {
  const port = ports ?? await freePorts();
  const atlas = new URL(`http://127.0.0.1:${port.atlas}/mcp`), trackerUrl = new URL(`http://127.0.0.1:${port.tracker}/mcp`), issuer = `http://127.0.0.1:${port.signIn}`;
  const client: Client = { id: "atlas", secret, redirectUrl: new URL("/tracker/connected", atlas).href, issuer, server: trackerUrl };
  const signIn = await signInService(issuer, {
    atlas: { name: "Atlas Workspace", redirectUrl: client.redirectUrl, secret },
    digest: { name: "Daily Digest", redirectUrl: "http://127.0.0.1:4500/done" },
    "claude-code": { name: "Claude Code", redirectUrl: "http://localhost:4600/callback" },
  }, { [atlas.href]: ATLAS_OFFERS, [trackerUrl.href]: TRACKER_OFFERS }, tokenSeconds, log);
  const tracker = trackerService(trackerUrl, signIn.metadata, { loseAnswers, log });
  const mail = mailService({ loseAnswers: loseMail, log });
  await Promise.all([once(signIn.server.listen(port.signIn, "127.0.0.1"), "listening"), once(tracker.server.listen(port.tracker, "127.0.0.1"), "listening"), once(mail.server.listen(port.mail, "127.0.0.1"), "listening")]);
  const stop = () => { for (const { server } of [signIn, tracker, mail]) { server.closeAllConnections(); server.close(); } };
  return { atlas, client, signIn, tracker, mail, mailUrl: new URL(`http://127.0.0.1:${port.mail}/mails`), stop };
}
