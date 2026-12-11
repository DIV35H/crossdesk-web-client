// VendiDesk Web Client - server settings. This is the only place they are set.
//
// By default the page talks to the VendiDesk server on the same machine it
// was loaded from. To point it somewhere else, fill in SERVER_HOST, e.g.
//   const SERVER_HOST = "172.16.1.189";
// The certificate the server presents must be valid for this exact address.
//
// When the page is opened on a standard web address with no port number
// (for example through a tunnel, https://desk.example.com/), the same address
// also carries the connection to the server, so no extra port is needed.
(function () {
  const SERVER_HOST = "";        // empty = same machine as this page
  const SIGNAL_PORT = 9099;      // CROSSDESK_SERVER_PORT on the server
  const STUN_PORT = 3478;        // COTURN_PORT on the server
  const here = window.location;
  const host = SERVER_HOST || here.hostname;
  const singleEntry = !SERVER_HOST && here.port === "";
  const scheme = here.protocol === "http:" ? "ws" : "wss";
  window.CROSSDESK_CONFIG = {
    signalingUrl: singleEntry ? `${scheme}://${here.host}/` : `wss://${host}:${SIGNAL_PORT}`,
    iceServers: [{ urls: [`stun:${host}:${STUN_PORT}`] }],
  };
})();
