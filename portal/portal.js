// VendiDesk technician portal (VendiDesk addition; LGPL-3.0).
// The page only shows forms; the server decides everything. Text from the
// server is always inserted with textContent, never as HTML.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const views = ["loading", "signin", "change-password", "totp-setup", "totp", "home",
                 "change-password-active", "download"];
  let csrf = "";
  let username = "";

  const messages = {
    invalid_credentials: "Wrong user name or password.",
    account_disabled: "This account is disabled. Ask your administrator.",
    too_many_attempts: "Too many attempts. Please wait and try again.",
    invalid_current_password: "Your current password is not correct.",
    weak_password: "That password is not allowed. Use at least 12 characters, not containing your user name, and different from the current one.",
    invalid_code: "That code is not correct, or was already used. Wait for the next code and try again.",
    not_signed_in: "Your sign-in has expired. Please sign in again.",
    csrf_failed: "Please reload the page and try again.",
    unavailable: "The server is busy. Please try again in a moment.",
    busy: "The server is busy. Please try again in a moment.",
  };

  function show(view) {
    for (const name of views) $(name).hidden = name !== view;
    // VendiDesk: the licence link is shown only after sign-in, not on the
    // sign-in screens (owner's request, 2026-12-15).
    $("footer").hidden = !["home", "download", "change-password-active"].includes(view);
    const first = $(view).querySelector("input:not([hidden])");
    if (first) first.focus();
  }

  function say(text, ok) {
    const box = $("message");
    box.textContent = text || "";
    box.classList.toggle("ok", !!ok);
    box.hidden = !text;
  }

  function errorText(body, status) {
    let text = messages[body && body.error] || "Something went wrong (" + status + "). Please try again.";
    if (body && body.retry_after) {
      const minutes = Math.ceil(body.retry_after / 60);
      text += " (about " + minutes + " minute" + (minutes === 1 ? "" : "s") + ")";
    }
    return text;
  }

  async function api(method, path, body) {
    const options = { method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (method === "POST") {
      options.headers["Content-Type"] = "application/json";
      if (csrf) options.headers["X-VendiDesk-CSRF"] = csrf;
      options.body = JSON.stringify(body || {});
    }
    let response;
    try {
      response = await fetch("api/portal/" + path, options);
    } catch (error) {
      return { status: 0, body: { error: "unavailable" } };
    }
    let data = {};
    try { data = await response.json(); } catch (error) { data = {}; }
    if (data && typeof data.csrf === "string") csrf = data.csrf;
    return { status: response.status, body: data };
  }

  function wantsWebClient() {
    return new URLSearchParams(window.location.search).get("next") === "connect";
  }

  function enter(stage, body) {
    if (body && body.username) username = body.username;
    for (const field of document.querySelectorAll('input[name="username"][hidden]')) field.value = username;
    switch (stage) {
      case "change_password": show("change-password"); break;
      case "totp_setup": show("totp-setup"); startSetup(); break;
      case "totp": show("totp"); break;
      case "active":
        if (wantsWebClient()) window.history.replaceState(null, "", window.location.pathname);  // VendiDesk: start from home
        $("display-name").textContent = (body && body.display_name) || username;
        $("signed-in-as").textContent = username;
        $("admin-link").hidden = !(body && body.role === "admin");
        show("home");
        showSessionNotice();
        loadDevices();
        startDeviceRefresh();
        break;
      default:
        csrf = "";
        show("signin");
    }
  }

  // Online status is refreshed every 15 seconds while the list is on screen.
  let refreshTimer = 0;
  function startDeviceRefresh() {
    if (refreshTimer) return;
    refreshTimer = window.setInterval(() => {
      if (!$("home").hidden && document.visibilityState === "visible") loadDevices();
    }, 15000);
    document.addEventListener("visibilitychange", () => {
      if (!$("home").hidden && document.visibilityState === "visible") loadDevices();
    });
  }

  // Home page: "Unattended devices" (the technician's list) or "Temporary
  // devices" (any other PC, with its password or the app's temporary code).
  function choose(temporary) {
    $("choose-unattended").classList.toggle("active", !temporary);
    $("choose-unattended").setAttribute("aria-selected", String(!temporary));
    $("choose-temporary").classList.toggle("active", temporary);
    $("choose-temporary").setAttribute("aria-selected", String(temporary));
    $("pane-unattended").hidden = temporary;
    $("pane-temporary").hidden = !temporary;
    say("");
    if (temporary) $("temp-device").focus();
  }
  $("choose-unattended").addEventListener("click", () => choose(false));
  $("choose-temporary").addEventListener("click", () => choose(true));
  const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  $("pane-temporary").addEventListener("submit", (event) => {
    event.preventDefault();
    const device = $("temp-device").value.replace(/[\s-]/g, "");
    const secret = $("temp-secret").value.trim();
    if (!/^[1-9][0-9]{8}$/.test(device)) { say("The device ID has 9 digits."); $("temp-device").focus(); return; }
    const code = secret.replace("-", "").toUpperCase();
    const isCode = code.length === 8 && [...code].every((c) => CODE_ALPHABET.includes(c));
    if (secret.length !== 6 && !isCode) {
      say("Enter the 6-character password or the 8-character temporary code (XXXX-XXXX).");
      $("temp-secret").focus();
      return;
    }
    // Handed to the web client through this tab's session storage, never the
    // address bar; the web client removes it as soon as it reads it.
    try {
      sessionStorage.setItem("vendidesk_temporary", JSON.stringify({ device, secret, at: Date.now() }));
    } catch (error) {
      say("This browser blocks session storage. Open the web client and enter the details there.");
      return;
    }
    $("temp-secret").value = "";
    window.location.href = "connect/?temporary=1";
  });

  // Why the last session ended, left by the web client in this tab's session
  // storage (our own text; shown with textContent).
  // The installer details come from downloads/latest.json, which only a
  // signed-in browser may read (nginx asks the server first).
  async function loadDownload() {
    const link = $("download-link"), details = $("download-details"), none = $("download-none");
    link.hidden = details.hidden = none.hidden = true;
    let info = null;
    try {
      const response = await fetch("downloads/latest.json", { cache: "no-store", credentials: "same-origin", redirect: "manual" });
      if (response.ok && (response.headers.get("content-type") || "").includes("json")) info = await response.json();
    } catch (_) { info = null; }
    const safeName = info && typeof info.file === "string" && /^[A-Za-z0-9._-]+\.exe$/.test(info.file);
    if (!safeName) { none.hidden = false; return; }
    link.href = "downloads/" + encodeURIComponent(info.file);
    link.setAttribute("download", info.file);
    link.textContent = "Download " + info.file;
    $("download-version").textContent = String(info.version || "—");
    $("download-size").textContent = Number.isFinite(info.size) ? (info.size / 1048576).toFixed(1) + " MB" : "—";
    $("download-date").textContent = String(info.published || "—");
    $("download-sha").textContent = String(info.sha256 || "—");
    link.hidden = details.hidden = false;
  }

  function showSessionNotice() {
    let notice = "";
    try {
      notice = sessionStorage.getItem("vendidesk_notice") || "";
      sessionStorage.removeItem("vendidesk_notice");
    } catch (error) {}
    if (notice) say("Session ended: " + notice.slice(0, 300));
  }

  async function loadDevices() {
    const list = $("devices");
    const result = await api("GET", "devices");
    if (result.status === 401) { enter(""); say(messages.not_signed_in); return; }
    if (result.status !== 200) return;  // keep the last list on a passing hiccup
    const devices = result.body.devices || [];
    if (!devices.length) {
      const empty = document.createElement("li");
      empty.className = "hint";
      empty.textContent = "No devices have been given to you yet. Ask your administrator.";
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...devices.map((d) => {
      const item = document.createElement("li");
      const dot = document.createElement("span");
      dot.className = d.online ? "dot on" : "dot";
      dot.textContent = d.online ? "Online" : "Offline";
      const name = document.createElement("strong");
      name.textContent = d.name;
      const details = document.createElement("span");
      details.className = "hint small";
      details.textContent = [d.device_id, d.groups.join(", "), d.platform].filter(Boolean).join(" · ");
      const side = document.createElement("span");
      side.className = "device-actions";
      side.append(dot);
      if (d.online) {
        const connect = document.createElement("a");
        connect.className = "button small";
        connect.href = "connect/?device=" + encodeURIComponent(d.device_id);
        connect.textContent = "Connect";
        connect.setAttribute("aria-label", "Connect to " + d.name);
        side.append(connect);
      }
      item.append(name, side, details);
      return item;
    }));
  }

  async function refresh() {
    const result = await api("GET", "session");
    if (result.status === 200) enter(result.body.stage, result.body);
    else enter("signin");
  }

  async function startSetup() {
    $("qr").removeAttribute("src");
    $("secret").textContent = "";
    const result = await api("POST", "totp/setup/start");
    if (result.status !== 200) { say(errorText(result.body, result.status)); return refresh(); }
    $("secret").textContent = result.body.secret.replace(/(.{4})/g, "$1 ").trim();
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(result.body.uri);
      qr.make();
      $("qr").src = qr.createDataURL(5, 2);
    } catch (error) {
      $("qr").hidden = true;  // the typed key still works
    }
  }

  async function submit(form, run) {
    const buttons = form.querySelectorAll("button");
    buttons.forEach((b) => { b.disabled = true; });
    try { await run(); } finally { buttons.forEach((b) => { b.disabled = false; }); }
  }

  // Outcome of a request that may move the sign-in forward.
  function follow(result) {
    if (result.status === 200) { say(""); enter(result.body.stage, result.body); return true; }
    say(errorText(result.body, result.status));
    if (result.status === 401 && result.body.error === "not_signed_in") enter("signin");
    return false;
  }

  $("signin").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.target, async () => {
      const result = await api("POST", "login", { username: $("username").value.trim(), password: $("password").value });
      $("password").value = "";
      follow(result);
    });
  });

  function passwordForm(formId, currentId, newId, confirmId) {
    $(formId).addEventListener("submit", (event) => {
      event.preventDefault();
      if ($(newId).value !== $(confirmId).value) { say("The two new passwords are not the same."); return; }
      submit(event.target, async () => {
        const result = await api("POST", "password", { current_password: $(currentId).value, new_password: $(newId).value });
        if (follow(result)) {
          for (const id of [currentId, newId, confirmId]) $(id).value = "";
          if (result.body.stage === "active") say("Your password has been changed.", true);
        }
      });
    });
  }
  passwordForm("change-password", "current-password", "new-password", "confirm-password");
  passwordForm("change-password-active", "active-current", "active-new", "active-confirm");

  $("totp-setup").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.target, async () => {
      const result = await api("POST", "totp/setup/finish", { code: $("setup-code").value.trim() });
      $("setup-code").value = "";
      if (follow(result)) say("Two-step sign-in is set up.", true);
    });
  });

  $("totp").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.target, async () => {
      const result = await api("POST", "totp", { code: $("code").value.trim() });
      $("code").value = "";
      follow(result);
    });
  });

  document.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    event.preventDefault();
    if (action === "signout") {
      await api("POST", "logout");
      csrf = "";
      say("You have signed out.", true);
      enter("signin");
    } else if (action === "change-password") {
      say("");
      show("change-password-active");
    } else if (action === "download") {
      say("");
      show("download");
      loadDownload();
    } else if (action === "home") {
      say("");
      refresh();
    }
  });

  if (new URLSearchParams(window.location.search).get("signed_out") === "1") say("You have signed out.", true);
  refresh();
})();
