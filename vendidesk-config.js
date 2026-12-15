// VendiDesk Web Client - server settings. This is the only place they are set.
//
// By default the page talks to the VendiDesk server on the same machine it
// was loaded from. To point it somewhere else, fill in SERVER_HOST, e.g.
//   const SERVER_HOST = "172.16.1.189";
// The certificate the server presents must be valid for this exact address.
//
// When SERVER_HOST is empty the page talks to the server through the same
// address it was loaded from (our nginx front door passes the connection on),
// so the technician's sign-in travels with it and no extra port is needed.
(function () {
  const SERVER_HOST = "";        // empty = same machine as this page
  const SIGNAL_PORT = 9099;      // CROSSDESK_SERVER_PORT on the server
  const STUN_PORT = 3478;        // COTURN_PORT on the server
  // VendiDesk: the relay's own DNS name (not behind Cloudflare's proxy).
  // Filled in by vendidesk/deploy/deploy.sh from VENDIDESK_RELAY_HOST.
  const RELAY_HOST = "";         // empty = this page's host
  const here = window.location;
  const host = SERVER_HOST || here.hostname;
  const singleEntry = !SERVER_HOST;
  const scheme = here.protocol === "http:" ? "ws" : "wss";
  window.CROSSDESK_CONFIG = {
    signalingUrl: singleEntry ? `${scheme}://${here.host}/` : `wss://${host}:${SIGNAL_PORT}`,
    iceServers: [{ urls: [`stun:${RELAY_HOST || host}:${STUN_PORT}`] }],
    // Connect with one-time tickets from the technician portal, not passwords.
    vendideskTickets: true,
  };
})();
