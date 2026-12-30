import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { mailerAt } from "../src/mail.ts";
import { mailService } from "../src/mail-service.ts";

const { server, sent } = mailService({ loseAnswers: 1 });
await once(server.listen(0, "127.0.0.1"), "listening");
after(() => { server.closeAllConnections(); server.close(); });
const send = mailerAt(new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mails`), 200), { signal } = new AbortController();
const mail = { from: "mia@shop.example", to: "omar@shop.example", subject: "November", text: "41 of 180" };

test("the answer gets lost, we ask again with the same key, and there is one mail", async () => {
  await assert.rejects(send(mail, "a", signal));
  await send(mail, "a", signal);
  assert.deepEqual(sent, [mail]);
});

test("the same key with another text is an error, and nothing is sent", async () => {
  await assert.rejects(send({ ...mail, text: "42 of 180" }, "a", signal), /409/);
  assert.equal(sent.length, 1);
});
