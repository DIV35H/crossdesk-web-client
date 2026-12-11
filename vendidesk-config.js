// VendiDesk Web Client - server settings. This is the only place they are set.
//
// By default the page talks to the VendiDesk server on the same machine it
// was loaded from. To point it somewhere else, fill in SERVER_HOST, e.g.
//   const SERVER_HOST = "172.16.1.189";
// The certificate the server presents must be valid for this exact address.
(function () {
  const SERVER_HOST = "";        // empty = same machine as this page
  const SIGNAL_PORT = 9099;      // CROSSDESK_SERVER_PORT on the server
  const STUN_PORT = 3478;        // COTURN_PORT on the server
  const host = SERVER_HOST || window.location.hostname;
  window.CROSSDESK_CONFIG = {
    signalingUrl: `wss://${host}:${SIGNAL_PORT}`,
    iceServers: [{ urls: [`stun:${host}:${STUN_PORT}`] }],
  };
})();
