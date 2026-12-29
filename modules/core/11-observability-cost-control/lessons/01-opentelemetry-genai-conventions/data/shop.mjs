// The shop: twelve customers, their orders and their messages. All of it is made up.
const ITEMS = [["desk lamp", 89], ["clip lamp", 42], ["floor lamp", 155], ["table lamp", 64], ["wall lamp", 58], ["pendant lamp", 120]];
const full = (order_id, item, days, extra = {}) => {
  const price = ITEMS.find(([name]) => name === item)[1];
  return { order_id, item, quantity: 1, price: `$${price}.00`, ordered_days_ago: days, status: days > 5 ? "delivered" : "on its way", ship_to: "home address", invoice: `INV-${order_id}`, ...extra };
};
const ROOMS = ["reception", "restaurant", "bar", "room 12", "room 14", "room 21", "room 23", "room 31", "meeting room", "storage"];
const hotel = Array.from({ length: 240 }, (_, i) => full(2311 - i * 3, ITEMS[(i * 5) % 6][0], 4 + i * 3, { quantity: 1 + (i % 4), ship_to: ROOMS[(i * 7) % 10] }));
hotel[0] = full(2311, "clip lamp", 4, { quantity: 2, ship_to: "bar" });
hotel[1] = full(2308, "desk lamp", 9, { ship_to: "room 12" });

export const customers = [
  { id: 7, orders: [full(1043, "desk lamp", 9)], message: "Hi, the shade of my desk lamp came cracked. Can I get my money back? It's order 1043." },
  { id: 11, orders: [full(1058, "clip lamp", 4)], message: "Where is my parcel? Order 1058." },
  { id: 12, orders: [full(1061, "floor lamp", 12)], message: "The floor lamp is lovely but too tall for my room. I'd like to send it back please, order 1061." },
  { id: 14, orders: [full(1066, "table lamp", 8), full(1067, "clip lamp", 8)], message: "I ordered a table lamp and got two clip lamps. Please refund the table lamp." },
  { id: 15, orders: [full(1070, "wall lamp", 3)], message: "Has order 1070 been sent yet?" },
  { id: 18, orders: [full(1072, "desk lamp", 10), full(1090, "table lamp", 2)], message: "My desk lamp arrived with a broken switch. Refund please. And when does the table lamp come?" },
  { id: 21, orders: [full(1075, "pendant lamp", 14)], message: "Glass was broken when I opened the box, order 1075. I want a refund." },
  { id: 22, orders: [full(1078, "clip lamp", 6)], message: "What did I pay for the clip lamp?" },
  { id: 24, orders: [full(1081, "table lamp", 11), full(1083, "wall lamp", 7)], message: "Which of my two orders has already been delivered?" },
  { id: 27, orders: [full(1085, "floor lamp", 16)], message: "The floor lamp came two weeks late, so I bought another one. Can I have my money back?" },
  { id: 29, orders: [full(1088, "wall lamp", 9)], message: "Order 1088: the lamp has a deep scratch on the front. I'd like a refund." },
  { id: 31, orders: hotel, message: "Hello, this is Hotel Noord. The desk lamp for room 12 came with a cracked shade, please refund it. And where are the two clip lamps for the bar?" },
];
