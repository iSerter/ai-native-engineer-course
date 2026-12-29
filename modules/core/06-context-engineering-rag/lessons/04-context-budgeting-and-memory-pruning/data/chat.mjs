/**
 * One support chat in the lamp shop, with everything that code put in front of the model.
 * We made up the chat and the tool results. The three searches are real: they come from the last lessons.
 */
import { readFileSync } from "node:fs";
import { by_meaning, unpack, vectors } from "../../01-why-naive-rag-fails/data/search.mjs";
import { by_words, fuse, questions, texts } from "../../02-hybrid-retrieval-bm25-and-vectors/data/hybrid.mjs";
import { asks, filter_for } from "../../03-metadata-filtering-and-reranking/data/rerank.mjs";

export const instructions = `You help customers of a lamp shop. Use only the facts and texts below. If they don't answer the question, say so and offer to pass it to a person. Never promise a refund: call prepare_refund and let the shop decide.`;

/** What get_order returns: everything the order system knows. */
export const order = {
  id: 1043, uuid: "0b8f6f0e-6a55-4a0c-9d1b-3f1f2b7c9a10", number: "1043", channel: "web", locale: "en-US", currency: "USD",
  status: "delivered", payment_status: "paid", fulfillment_status: "fulfilled", test: false, tags: [], note: null,
  created_at: "2026-12-18T09:12:44Z", updated_at: "2026-12-24T14:03:10Z", paid_at: "2026-12-18T09:12:51Z", cancelled_at: null,
  customer: { id: 7, created_at: "2025-02-03T18:40:02Z", accepts_marketing: false, orders_count: 3, language: "en", segment: "returning" },
  lines: [
    {
      id: 88121, product_id: 412, variant_id: 90417, sku: "ARDEN-26-WHT", title: "Arden desk lamp", year: 2026, quantity: 1,
      price: "89.00", discount: "0.00", tax: "0.00", weight_grams: 2150, requires_shipping: true, gift_card: false,
      image: "https://cdn.shop.example/p/412/90417/main_1200x1200.jpg", warehouse: "RTM-2", bin: "C-14-07", returned_quantity: 0,
    },
  ],
  totals: { subtotal: "89.00", discount: "0.00", shipping: "0.00", tax: "0.00", total: "89.00", refunded: "0.00" },
  payment: { id: "pay_71c2e0", gateway: "cards", method: "card", brand: "visa", last4: "4242", captured: true, risk_score: 4, risk_level: "low" },
  shipping: { method: "standard", carrier: "Parcel Post", tracking_number: "PP004417882901", promised_by: "2026-12-29", delivered_at: "2026-12-24T14:02:31Z" },
  links: { self: "https://api.shop.example/v3/orders/1043", refunds: "https://api.shop.example/v3/orders/1043/refunds", events: "https://api.shop.example/v3/orders/1043/events" },
};

const stops = [
  ["2026-12-18T16:20:11Z", "label_created", "Rotterdam"], ["2026-12-19T07:45:02Z", "picked_up", "Rotterdam"],
  ["2026-12-19T19:10:37Z", "arrived_at_hub", "Utrecht"], ["2026-12-20T02:31:55Z", "sorted", "Utrecht"],
  ["2026-12-20T05:02:18Z", "left_hub", "Utrecht"], ["2026-12-21T11:26:40Z", "arrived_at_hub", "Zwolle"],
  ["2026-12-22T03:15:09Z", "sorted", "Zwolle"], ["2026-12-23T06:58:21Z", "left_hub", "Zwolle"],
  ["2026-12-24T08:11:47Z", "out_for_delivery", "Groningen"], ["2026-12-24T14:02:31Z", "delivered", "Groningen"],
];
/** What track_parcel returns: every scan on the way. */
export const parcel = {
  tracking_number: "PP004417882901", carrier: "Parcel Post", service: "standard", weight_grams: 2480,
  events: stops.map(([at, code, city], i) => ({ sequence: i + 1, at, code, city, country: "NL", facility: `${city.slice(0, 3).toUpperCase()}-0${(i % 3) + 1}`, device: `scan-${4100 + i * 7}` })),
};

export const messages = [
  ["customer", "Hi, my lamp came last week and it was smashed when I opened the box."],
  ["assistant", "I'm sorry to hear that. Is it the lamp from order 1043, the Arden desk lamp?"],
  ["customer", "Yes that one. The box looked fine from the outside, so I guess it was packed badly."],
  ["assistant", "Thank you, that helps. Which part is broken?"],
  ["customer", "Only the glass shade. The rest of the lamp works, I tried it with a bulb."],
  ["assistant", "Good to know. You can get a refund for the lamp, or a new shade for free. Which would you like?"],
  ["customer", "When did it arrive exactly? I was away for a few days."],
  ["assistant", "It was delivered on 24 December at 14:02."],
  ["customer", "OK, so I'm still in time. I'd like to keep the lamp then."],
  ["assistant", "Then a new shade is the right choice. I'll look up which one fits."],
];
export const question = "My Arden is broken. Which shade do I need?";

// The three searches in this chat, with the ten best texts of each.
const order_facts = { lamp: "Arden", year: 2026 };
const ask_vectors = unpack(JSON.parse(readFileSync(new URL("../../03-metadata-filtering-and-reranking/data/scores.json", import.meta.url), "utf8")).asks);
const find = (ask, vector) => {
  const fit = filter_for(ask, order_facts);
  return fuse([by_meaning(vector, vectors.texts).filter(fit), by_words(ask).filter(fit)]).slice(0, 10).map(({ i }) => texts[i]);
};
const old = (ask) => find(ask, questions.find((q) => q.ask === ask).vector);
export const searches = [
  { ask: "it was smashed when I opened the box", found: old("it was smashed when I opened the box") },
  { ask: "until when can I get my money back for a broken lamp", found: old("until when can I get my money back for a broken lamp") },
  { ask: question, found: find(question, ask_vectors[asks.findIndex(({ ask }) => ask === question)]) },
];
