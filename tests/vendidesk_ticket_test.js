"use strict";
// VendiDesk addition: the web client connects with one-time tickets from the
// technician portal (Phase 4, step 5).

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../web_client.js"), "utf8");
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
const TICKET_A = "ticket:" + "a".repeat(64);
const TICKET_B = "ticket:" + "b".repeat(64);

function createClient({ search = "?device=123456789", connectReplies = [], sessionStatus = 200 } = {}) {
  const messages = [];
  const requests = [];
  const assigned = [];
  const timers = new Map();
  let nextTimer = 0;
  const element = (value = "") => ({
    value, style: {}, dataset: {}, textContent: "",
    addEventListener() {}, setAttribute() {},
  });
  // No password field on the VendiDesk page.
  const elements = {
    "transmission-id": element(""),
    "connection-feedback": element(),
    connect: element(), disconnect: element(), media: element(),
  };
  class MockSocket extends EventTarget {
    static OPEN = 1;
    static CONNECTING = 0;
    readyState = MockSocket.OPEN;
    constructor(url) { super(); this.url = url; sockets.push(this); }
    send(payload) { messages.push(JSON.parse(payload)); }
    receive(message) {
      const event = new Event("message");
      event.data = JSON.stringify(message);
      this.dispatchEvent(event);
    }
    close() { this.readyState = 3; }
  }
  const sockets = [];
  const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  const fetch = async (url, options = {}) => {
    requests.push({ url, options });
    if (url === "/api/portal/session") {
      return sessionStatus === 200 ? reply(200, { stage: "active", csrf: "c".repeat(64) }) : reply(sessionStatus, {});
    }
    if (url === "/api/portal/connect") {
      const next = connectReplies.shift() || [200, { ticket: TICKET_A }];
      return reply(next[0], next[1]);
    }
    return reply(404, {});
  };
  const window = {
    CrossDeskControl: { setDataChannel() {} },
    CROSSDESK_CONFIG: { signalingUrl: "wss://example.test/", vendideskTickets: true },
    location: { search, pathname: "/connect/", assign: (url) => assigned.push(url) },
    history: { replaceState() {} },
  };
  vm.runInNewContext(source, {
    window, fetch, URLSearchParams,
    document: { getElementById: (id) => elements[id] || null, addEventListener() {} },
    WebSocket: MockSocket,
    RTCPeerConnection: class extends EventTarget { close() {} getSenders() { return []; } },
    console: { warn() {}, error() {} },
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: (id) => timers.delete(id),
    setInterval: () => ++nextTimer,
    clearInterval() {},
  });
  const socket = sockets[0];
  socket.dispatchEvent(new Event("open"));
  socket.receive({ type: "login", user_id: "web-123", join_delivery_version: 1 });
  return {
    window, socket, messages, requests, elements, assigned,
    joins: () => messages.filter(({ type }) => type === "join_transmission"),
    runTimers() { for (const [id, callback] of [...timers]) { timers.delete(id); callback(); } },
  };
}

test("the page talks to the server through its own address", () => {
  const c = createClient();
  assert.equal(c.socket.url, "wss://example.test/");
});

test("Connect on My devices opens the page, which connects once with a fresh ticket", async () => {
  const c = createClient();
  assert.equal(c.elements["transmission-id"].value, "123456789");
  c.runTimers();
  await settle();
  const connect = c.requests.find(({ url }) => url === "/api/portal/connect");
  assert.ok(connect, "a ticket was requested");
  assert.equal(connect.options.method, "POST");
  assert.equal(connect.options.credentials, "same-origin");
  assert.equal(connect.options.headers["X-VendiDesk-CSRF"], "c".repeat(64));
  assert.deepEqual(JSON.parse(connect.options.body), { device_id: "123456789" });
  assert.equal(c.joins().length, 1);
  assert.equal(c.joins()[0].transmission_id, `123456789@${TICKET_A}`);
  c.runTimers();
  await settle();
  assert.equal(c.joins().length, 1, "auto-connect happens only once");
});

test("every attempt gets a new ticket", async () => {
  const c = createClient({ connectReplies: [[200, { ticket: TICKET_A }], [200, { ticket: TICKET_B }]] });
  c.runTimers();
  await settle();
  c.window.disconnect();
  c.window.connect();
  await settle();
  assert.deepEqual(c.joins().map(({ transmission_id }) => transmission_id),
    [`123456789@${TICKET_A}`, `123456789@${TICKET_B}`]);
});

test("a device that is not assigned: explained, nothing sent", async () => {
  const c = createClient({ connectReplies: [[403, { error: "not_assigned" }]] });
  c.runTimers();
  await settle();
  assert.equal(c.joins().length, 0);
  assert.match(c.elements["connection-feedback"].textContent, /not assigned to you/);
});

test("signed out: back to the sign-in page", async () => {
  const c = createClient({ sessionStatus: 401 });
  c.runTimers();
  await settle();
  assert.equal(c.joins().length, 0);
  assert.deepEqual(c.assigned, ["../?next=connect"]);
});

test("a malformed ticket from the server is not used", async () => {
  const c = createClient({ connectReplies: [[200, { ticket: "ticket:<script>" }]] });
  c.runTimers();
  await settle();
  assert.equal(c.joins().length, 0);
});

test("an odd ?device= value is ignored", async () => {
  const c = createClient({ search: "?device=12345678x" });
  c.runTimers();
  await settle();
  assert.equal(c.elements["transmission-id"].value, "");
  assert.equal(c.requests.length, 0);
});

test("a refused join explains it without mentioning passwords", async () => {
  const c = createClient();
  c.runTimers();
  await settle();
  c.socket.receive({ type: "user_join_transmission", status: "failed", transmission_id: "123456789",
                     request_id: String(c.joins()[0].request_id), reason: "Incorrect password",
                     error_code: "AUTHENTICATION_FAILED" });
  assert.match(c.elements["connection-feedback"].textContent, /Not allowed/);
});
