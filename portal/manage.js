// VendiDesk administration page (VendiDesk addition; LGPL-3.0).
// Every value from the server is inserted as text, never as HTML.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  let csrf = "";
  let me = null;
  let data = { technicians: [], groups: [], devices: [], online_not_enrolled: [] };
  let auditBefore = 0;

  const errors = {
    not_signed_in: "Your sign-in has expired. Please sign in again.",
    admin_only: "Only admins can do this.",
    csrf_failed: "Please reload the page and try again.",
    invalid_username: "User names: 3–64 characters, letters, digits and . _ - @, starting with a letter or digit.",
    invalid_display_name: "Please enter a name (up to 100 characters).",
    weak_password: "Temporary password: at least 12 characters, not containing the user name.",
    duplicate_username: "That user name is already taken.",
    duplicate_name: "That name is already used by another group.",
    last_admin: "There must always be at least one enabled admin.",
    own_account: "You cannot do this to your own account. Ask another admin.",
    invalid_device_id: "Device IDs are 9 digits.",
    unknown_device: "No device with that ID has connected to this server yet. Install VendiDesk on it and start it first.",
    already_enrolled: "That device is already in the library.",
    invalid_name: "Please enter a name (up to 100 characters).",
    invalid_notes: "Notes are too long.",
    not_found: "It no longer exists. Reloading.",
    not_enrolled: "That device is no longer in the library. Reloading.",
    unknown_technician: "One of the technicians no longer exists. Reloading.",
    unknown_group: "One of the groups no longer exists. Reloading.",
    invalid_label: "Please enter a label (up to 100 characters).",
    invalid_days: "A code can be valid for 1 to 90 days.",
    invalid_uses: "A code can be used 1 to 1000 times.",
    too_many_codes: "Too many active codes. Revoke some first.",
    bad_request: "Please check the values and try again.",
  };
  // Plain-language reasons in the connection log.
  const reasonText = {
    "ticket issued": "Pass issued, not used", "checking password": "Checking password",
    ticket_unknown: "Unknown pass", ticket_already_used: "Pass already used", ticket_expired: "Pass expired",
    ticket_for_other_device: "Pass for another device", account_disabled: "Account disabled",
    account_changed: "Account changed (password or role reset)", not_signed_in_on_this_connection: "Not signed in on that connection",
    not_assigned: "Device not assigned", password_not_allowed: "Password refused (library device)",
    invite_not_allowed: "Temporary code refused (library device)", sign_in_required: "Sign-in required",
    too_many_wrong_passwords: "Too many wrong passwords", password_verification_failed: "Wrong password",
    password_record_unavailable: "Wrong password or code", invite_rejected: "Temporary code refused",
    authentication_throttled: "Too many attempts (wait)", device_offline: "Device offline",
    ticket_not_accepted: "Pass refused", member_query_password_not_allowed: "Password refused",
    access_removed: "Access removed", device_removed_from_library: "Device taken out of the library",
    device_now_in_library: "Device put into the library", policy_check_failed: "Server error",
  };
  const methodText = { ticket: "My devices", password: "Device password", invite: "Temporary code" };
  const actionNames = {
    create_account: "Added account", update_account: "Changed account", reset_password: "Set temporary password",
    reset_two_step: "Reset two-step sign-in", create_group: "Added group", update_group: "Changed group",
    delete_group: "Deleted group", enrol_device: "Enrolled device", update_device: "Changed device",
    remove_device: "Removed device", create_enrol_code: "Created enrolment code",
    revoke_enrol_code: "Revoked enrolment code",
  };

  // ------------------------------------------------------------ helpers
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (key === "class") node.className = value;
      else if (key === "on") for (const [event, fn] of Object.entries(value)) node.addEventListener(event, fn);
      else if (value === true) node.setAttribute(key, "");
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    for (const child of children.flat()) {
      if (child == null) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }
  const when = (t) => (t ? new Date(t * 1000).toLocaleString() : "never");
  const say = (text, ok, box = $("message")) => {
    box.textContent = text || "";
    box.classList.toggle("ok", !!ok);
    box.hidden = !text;
  };
  const errorText = (body, status) => errors[body && body.error] || `Something went wrong (${status}).`;
  const byId = (list, id) => list.find((x) => x.id === id);

  async function api(method, path, body) {
    const options = { method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (method === "POST") {
      options.headers["Content-Type"] = "application/json";
      options.headers["X-VendiDesk-CSRF"] = csrf;
      options.body = JSON.stringify(body || {});
    }
    let response;
    try { response = await fetch("api/portal/" + path, options); }
    catch (e) { return { status: 0, body: { error: "unavailable" } }; }
    let json = {};
    try { json = await response.json(); } catch (e) { json = {}; }
    if (response.status === 401) { window.location.replace("./"); }
    return { status: response.status, body: json };
  }

  async function load() {
    const result = await api("GET", "admin/overview");
    if (result.status !== 200) { say(errorText(result.body, result.status)); return; }
    data = result.body;
    renderDevices();
    renderTechnicians();
    renderGroups();
  }

  // ------------------------------------------------------------ editor dialog
  let save = null;
  function openEditor(title, fields, onSave, danger) {
    $("editor-title").textContent = title;
    $("editor-body").replaceChildren(...fields);
    $("editor-danger").replaceChildren(...(danger || []));
    say("", false, $("editor-message"));
    save = onSave;
    $("editor").showModal();
    const first = $("editor-body").querySelector("input, textarea, select");
    if (first) first.focus();
  }
  $("editor-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!save) return;
    $("editor-save").disabled = true;
    try {
      const result = await save();
      if (result && result.status === 200) { $("editor").close(); await load(); say("Saved.", true); }
      else if (result) say(errorText(result.body, result.status), false, $("editor-message"));
    } finally { $("editor-save").disabled = false; }
  });
  $("editor-cancel").addEventListener("click", () => $("editor").close());

  function textField(label, value, opts = {}) {
    const input = el(opts.multiline ? "textarea" : "input", {
      type: opts.type || (opts.multiline ? null : "text"), maxlength: opts.max || 100, required: !!opts.required,
      autocomplete: opts.autocomplete || "off", spellcheck: "false", inputmode: opts.inputmode || null,
      pattern: opts.pattern || null, rows: opts.multiline ? 3 : null,
    });
    input.value = value || "";
    return { node: el("label", { class: "field" }, label, input), get: () => input.value.trim(), input };
  }
  function selectField(label, value, options) {
    const select = el("select", {}, options.map(([v, text]) => el("option", { value: v }, text)));
    select.value = value;
    return { node: el("label", { class: "field" }, label, select), get: () => select.value };
  }
  function checkField(label, checked) {
    const box = el("input", { type: "checkbox" });
    box.checked = !!checked;
    return { node: el("label", { class: "check" }, box, label), get: () => box.checked };
  }
  function checklist(label, items, selected) {
    const chosen = new Set(selected);
    const boxes = items.map((item) => {
      const box = el("input", { type: "checkbox", value: String(item.value) });
      box.checked = chosen.has(item.value);
      return { box, item, node: el("label", { class: "check" }, box, item.label) };
    });
    const list = el("div", { class: "checklist" },
      boxes.length ? boxes.map((b) => b.node) : el("span", { class: "hint" }, "None yet."));
    return {
      node: el("fieldset", {}, el("legend", {}, label), list),
      get: () => boxes.filter((b) => b.box.checked).map((b) => b.item.value),
    };
  }
  const technicianItems = () => data.technicians.map((t) => ({ value: t.id, label: `${t.display_name} (${t.username})${t.disabled ? " – disabled" : ""}` }));
  const groupItems = () => data.groups.map((g) => ({ value: g.id, label: g.name }));
  const deviceItems = () => data.devices.map((d) => ({ value: d.device_id, label: `${d.name} (${d.device_id})` }));
  function dangerButton(text, confirmText, run) {
    return el("button", { type: "button", class: "danger-button", on: { click: async () => {
      if (confirmText && !window.confirm(confirmText)) return;
      const result = await run();
      if (result && result.status === 200) { $("editor").close(); await load(); say("Done.", true); }
      else if (result) say(errorText(result.body, result.status), false, $("editor-message"));
    } } }, text);
  }

  // ------------------------------------------------------------ devices
  function status(online) {
    return el("span", { class: online ? "dot on" : "dot" }, online ? "Online" : "Offline");
  }
  function renderDevices() {
    const body = $("devices-table").tBodies[0];
    body.replaceChildren(...(data.devices.length ? data.devices.map((d) => el("tr", {},
      el("td", {}, el("strong", {}, d.name), d.notes ? el("div", { class: "hint small" }, d.notes) : null),
      el("td", { class: "mono" }, d.device_id),
      el("td", {}, status(d.online)),
      el("td", {}, d.platform || "–"),
      el("td", {}, d.groups.join(", ") || "–"),
      el("td", {}, d.technician_ids.map((id) => byId(data.technicians, id)?.username || "?").join(", ") || "–"),
      el("td", {}, el("button", { type: "button", class: "small", on: { click: () => editDevice(d) } }, "Edit")),
    )) : [el("tr", {}, el("td", { colspan: 7, class: "hint" }, "No devices enrolled yet."))]));
    const waiting = $("waiting-table").tBodies[0];
    waiting.replaceChildren(...(data.online_not_enrolled.length ? data.online_not_enrolled.map((d) => el("tr", {},
      el("td", { class: "mono" }, d.device_id), el("td", {}, d.platform || "–"), el("td", {}, d.version || "–"),
      el("td", {}, el("button", { type: "button", class: "small", on: { click: () => enrolDevice(d.device_id) } }, "Enrol")),
    )) : [el("tr", {}, el("td", { colspan: 4, class: "hint" }, "None."))]));
  }
  function enrolDevice(id) {
    const deviceId = textField("Device ID (9 digits)", id, { required: true, max: 9, inputmode: "numeric", pattern: "[1-9][0-9]{8}" });
    const name = textField("Name, for example “Front desk PC – Suva”", "", { required: true });
    const notes = textField("Notes (optional)", "", { multiline: true, max: 1000 });
    const groups = checklist("Groups", groupItems(), []);
    const techs = checklist("Technicians (directly)", technicianItems(), []);
    openEditor("Enrol a device", [deviceId.node, name.node, notes.node, groups.node, techs.node], () =>
      api("POST", "admin/devices/enrol", { device_id: deviceId.get(), name: name.get(), notes: notes.get(),
        group_ids: groups.get(), technician_ids: techs.get() }));
  }
  function editDevice(d) {
    const name = textField("Name", d.name, { required: true });
    const notes = textField("Notes", d.notes, { multiline: true, max: 1000 });
    const groups = checklist("Groups", groupItems(), d.group_ids);
    const techs = checklist("Technicians (directly)", technicianItems(), d.technician_ids);
    const info = el("p", { class: "hint" }, `Device ID ${d.device_id} · ${d.online ? "online" : "offline"} · ${d.platform || "unknown platform"} ${d.version || ""} · enrolled ${when(d.enrolled_at)} by ${d.enrolled_by}`);
    openEditor("Device: " + d.name, [info, name.node, notes.node, groups.node, techs.node], () =>
      api("POST", "admin/devices/update", { device_id: d.device_id, name: name.get(), notes: notes.get(),
        group_ids: groups.get(), technician_ids: techs.get() }),
      [dangerButton("Remove from library", `Remove “${d.name}” from the library? Nobody will be able to reach it through VendiDesk until it is enrolled again.`,
        () => api("POST", "admin/devices/remove", { device_id: d.device_id }))]);
  }
  $("add-device").addEventListener("click", () => enrolDevice(""));

  // ------------------------------------------------------------ technicians
  function renderTechnicians() {
    $("technicians-table").tBodies[0].replaceChildren(...data.technicians.map((t) => {
      const flags = [];
      if (t.disabled) flags.push("Disabled");
      if (!t.totp_enabled) flags.push("Two-step not set up");
      if (t.must_change_password) flags.push("Must choose password");
      return el("tr", { class: t.disabled ? "muted" : null },
        el("td", {}, el("strong", {}, t.display_name)),
        el("td", { class: "mono" }, t.username),
        el("td", {}, t.role === "admin" ? "Admin" : "Technician"),
        el("td", {}, flags.join(" · ") || "Active"),
        el("td", {}, t.group_ids.map((id) => byId(data.groups, id)?.name || "?").join(", ") || "–"),
        el("td", {}, when(t.last_login_at)),
        el("td", {}, el("button", { type: "button", class: "small", on: { click: () => editTechnician(t) } }, "Edit")));
    }));
  }
  const roleOptions = [["technician", "Technician"], ["admin", "Admin (can use these pages)"]];
  $("add-technician").addEventListener("click", () => {
    const username = textField("User name", "", { required: true, max: 64, autocomplete: "off" });
    const display = textField("Full name", "", { required: true });
    const role = selectField("Role", "technician", roleOptions);
    const password = textField("Temporary password (12+ characters; give it to them privately)", "", { required: true, max: 256, type: "password", autocomplete: "new-password" });
    const groups = checklist("Groups", groupItems(), []);
    openEditor("Add a technician", [username.node, display.node, role.node, password.node,
      el("p", { class: "hint" }, "At first sign-in they choose their own password and set up two-step sign-in."), groups.node], () =>
      api("POST", "admin/technicians/create", { username: username.get(), display_name: display.get(), role: role.get(),
        password: password.input.value, group_ids: groups.get() }));
  });
  function editTechnician(t) {
    const self = me && t.id === me.id;
    const display = textField("Full name", t.display_name, { required: true });
    const role = selectField("Role", t.role, roleOptions);
    const enabled = checkField("Account enabled", !t.disabled);
    const groups = checklist("Groups", groupItems(), t.group_ids);
    const temp = textField("New temporary password (12+ characters)", "", { max: 256, type: "password", autocomplete: "new-password" });
    const danger = self ? [el("p", { class: "hint" }, "To change your own password, use “Change password” on the My devices page.")] : [
      el("div", { class: "inline-form" }, temp.node, dangerButton("Set temporary password", null,
        () => api("POST", "admin/technicians/reset-password", { id: t.id, password: temp.input.value }))),
      dangerButton("Reset two-step sign-in", `Reset two-step sign-in for ${t.username}? They will be signed out and must set it up again (for example after losing their phone).`,
        () => api("POST", "admin/technicians/reset-2fa", { id: t.id })),
    ];
    openEditor("Account: " + t.username, [display.node, role.node, enabled.node, groups.node], () => {
      const body = { id: t.id, display_name: display.get(), group_ids: groups.get() };
      if (!self) { body.role = role.get(); body.disabled = !enabled.get(); }
      return api("POST", "admin/technicians/update", body);
    }, danger);
  }

  // ------------------------------------------------------------ groups
  function renderGroups() {
    $("groups-table").tBodies[0].replaceChildren(...(data.groups.length ? data.groups.map((g) => el("tr", {},
      el("td", {}, el("strong", {}, g.name)),
      el("td", {}, g.description || "–"),
      el("td", {}, g.technician_ids.map((id) => byId(data.technicians, id)?.username || "?").join(", ") || "–"),
      el("td", {}, g.device_ids.map((id) => data.devices.find((d) => d.device_id === id)?.name || id).join(", ") || "–"),
      el("td", {}, el("button", { type: "button", class: "small", on: { click: () => editGroup(g) } }, "Edit")),
    )) : [el("tr", {}, el("td", { colspan: 5, class: "hint" }, "No groups yet."))]));
  }
  $("add-group").addEventListener("click", () => {
    const name = textField("Group name, for example “Suva branch”", "", { required: true });
    const description = textField("Description (optional)", "", { multiline: true, max: 1000 });
    openEditor("Add a group", [name.node, description.node], () =>
      api("POST", "admin/groups/create", { name: name.get(), description: description.get() }));
  });
  function editGroup(g) {
    const name = textField("Name", g.name, { required: true });
    const description = textField("Description", g.description, { multiline: true, max: 1000 });
    const techs = checklist("Technicians in this group", technicianItems(), g.technician_ids);
    const devices = checklist("Devices in this group", deviceItems(), g.device_ids);
    openEditor("Group: " + g.name, [name.node, description.node, techs.node, devices.node], () =>
      api("POST", "admin/groups/update", { id: g.id, name: name.get(), description: description.get(),
        technician_ids: techs.get(), device_ids: devices.get() }),
      [dangerButton("Delete group", `Delete the group “${g.name}”? Its technicians lose access to its devices (unless given them another way).`,
        () => api("POST", "admin/groups/delete", { id: g.id }))]);
  }

  // ------------------------------------------------------------ enrolment codes
  async function loadCodes() {
    const result = await api("GET", "admin/enrol-codes");
    if (result.status !== 200) { say(errorText(result.body, result.status)); return; }
    const now = Date.now() / 1000;
    const codes = result.body.codes;
    $("codes-table").tBodies[0].replaceChildren(...(codes.length ? codes.map((c) => {
      const state = c.revoked_at ? "Revoked" : c.expires_at <= now ? "Expired" : c.uses >= c.max_uses ? "Used up" : "Active";
      return el("tr", { class: state === "Active" ? null : "muted" },
        el("td", {}, el("strong", {}, c.label)),
        el("td", {}, c.group_name || "–"),
        el("td", {}, `${c.uses} of ${c.max_uses}`),
        el("td", {}, when(c.expires_at)),
        el("td", {}, `${when(c.created_at)} by ${c.created_by}`),
        el("td", {}, state),
        el("td", {}, state === "Active" ? el("button", { type: "button", class: "small secondary", on: { click: async () => {
          if (!window.confirm(`Revoke the code “${c.label}”? PCs not yet installed with it will no longer be able to add themselves.`)) return;
          const r = await api("POST", "admin/enrol-codes/revoke", { id: c.id });
          if (r.status === 200) { say("Revoked.", true); loadCodes(); } else say(errorText(r.body, r.status));
        } } }, "Revoke") : null));
    }) : [el("tr", {}, el("td", { colspan: 7, class: "hint" }, "No codes yet."))]));
  }
  $("add-code").addEventListener("click", async () => {
    if (!data.groups.length) await load();
    const label = textField("Label, for example “Suva branch roll-out”", "", { required: true });
    const days = selectField("Valid for", "7", [["1", "1 day"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]);
    const uses = textField("Number of PCs (1–1000)", "10", { required: true, max: 4, inputmode: "numeric", pattern: "[0-9]{1,4}" });
    const group = selectField("Put the PCs into the group", "0", [["0", "No group"], ...data.groups.map((g) => [String(g.id), g.name])]);
    openEditor("Create an enrolment code", [label.node, days.node, uses.node, group.node], async () => {
      const result = await api("POST", "admin/enrol-codes/create", { label: label.get(), days: Number(days.get()),
        max_uses: Number(uses.get()), group_id: Number(group.get()) });
      if (result.status !== 200) return result;
      // Show the code once, in the dialog; it cannot be shown again.
      const code = result.body.code;
      $("editor").close();
      openEditor("Your new enrolment code", [
        el("p", {}, "Copy it now. It will not be shown again."),
        el("p", { class: "code-display mono" }, code),
        el("p", { class: "hint" }, "Silent install with it:"),
        el("p", { class: "mono small" }, `crossdesk-win-x64-1.7.10.exe /S /ENROL=${code}`),
      ], async () => ({ status: 200 }));
      $("editor-cancel").hidden = true;
      $("editor-save").textContent = "I have copied it";
      $("editor").addEventListener("close", () => { $("editor-cancel").hidden = false; $("editor-save").textContent = "Save"; loadCodes(); }, { once: true });
      return null;
    });
  });

  // ------------------------------------------------------------ connection log
  let logBefore = 0;
  function logQuery() {
    const params = [];
    const username = $("log-username").value.trim(), device = $("log-device").value.trim();
    if (username) params.push("username=" + encodeURIComponent(username));
    if (device) params.push("device=" + encodeURIComponent(device));
    if ($("log-outcome").value) params.push("outcome=" + $("log-outcome").value);
    const day = (value, add) => {
      const parts = value.split("-").map(Number);
      return Math.floor(new Date(parts[0], parts[1] - 1, parts[2] + add).getTime() / 1000);
    };
    if ($("log-from").value) params.push("from=" + day($("log-from").value, 0));
    if ($("log-to").value) params.push("to=" + day($("log-to").value, 1));
    return params;
  }
  const outcomeText = (e) => e.outcome === "connected" ? "Connected" : e.outcome === "refused"
    ? "Refused: " + (reasonText[e.reason] || e.reason) : reasonText[e.reason] || "Allowed";
  const sessionText = (e) => !e.connected_at ? "–" : !e.ended_at ? "Still open (or not reported)"
    : `${when(e.connected_at)} → ${when(e.ended_at)}` + (e.end_reason ? ` (ended: ${reasonText[e.end_reason] || e.end_reason})` : "");
  async function fetchLog(before, limit) {
    const params = logQuery();
    if (before) params.push("before=" + before);
    params.push("limit=" + limit);
    return api("GET", "admin/connections?" + params.join("&"));
  }
  async function loadLog(more) {
    const result = await fetchLog(more ? logBefore : 0, 200);
    if (result.status !== 200) { say(errorText(result.body, result.status)); return; }
    const rows = result.body.entries.map((e) => el("tr", { class: e.outcome === "refused" ? "muted" : null },
      el("td", {}, when(e.at)),
      el("td", { class: "mono" }, e.username || "– (not signed in)"),
      el("td", {}, e.device_name ? `${e.device_name} ` : "", el("span", { class: "mono" }, e.device_id)),
      el("td", {}, methodText[e.method] || "My devices"),
      el("td", {}, outcomeText(e)),
      el("td", { class: "small" }, sessionText(e)),
      el("td", { class: "mono" }, e.source)));
    const body = $("log-table").tBodies[0];
    if (more) body.append(...rows); else body.replaceChildren(...rows);
    if (!more && !rows.length) body.replaceChildren(el("tr", {}, el("td", { colspan: 7, class: "hint" }, "Nothing found.")));
    const entries = result.body.entries;
    logBefore = entries.length ? entries[entries.length - 1].id : 0;
    $("log-more").hidden = entries.length < 200;
  }
  $("log-filter").addEventListener("submit", (event) => { event.preventDefault(); loadLog(false); });
  $("log-more").addEventListener("click", () => loadLog(true));
  // A spreadsheet cell must never start like a formula (=, +, -, @).
  const csvCell = (value) => {
    let text = value == null ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const isoTime = (t) => (t ? new Date(t * 1000).toISOString() : "");
  $("log-export").addEventListener("click", async () => {
    $("log-export").disabled = true;
    try {
      const lines = [["Time (UTC)", "Technician", "Device ID", "Device name", "How", "Outcome", "Reason",
        "Connected (UTC)", "Ended (UTC)", "Ended because", "From address", "Client ID"].map(csvCell).join(",")];
      let before = 0, total = 0;
      for (let page = 0; page < 40; page++) {  // at most 20,000 rows per export
        const result = await fetchLog(before, 500);
        if (result.status !== 200) { say(errorText(result.body, result.status)); return; }
        for (const e of result.body.entries) {
          lines.push([isoTime(e.at), e.username, e.device_id, e.device_name, methodText[e.method] || "My devices",
            e.outcome, reasonText[e.reason] || e.reason, isoTime(e.connected_at), isoTime(e.ended_at),
            reasonText[e.end_reason] || e.end_reason, e.source, e.client_id].map(csvCell).join(","));
        }
        total += result.body.entries.length;
        if (result.body.entries.length < 500) break;
        before = result.body.entries[result.body.entries.length - 1].id;
      }
      const blob = new Blob(["\ufeff" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
      const link = el("a", { href: URL.createObjectURL(blob), download: `vendidesk-connections-${new Date().toISOString().slice(0, 10)}.csv` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      say(`Exported ${total} entries.`, true);
    } finally { $("log-export").disabled = false; }
  });

  // ------------------------------------------------------------ audit
  async function loadAudit(more) {
    const result = await api("GET", "admin/audit" + (more && auditBefore ? "?before=" + auditBefore : ""));
    if (result.status !== 200) { say(errorText(result.body, result.status)); return; }
    const rows = result.body.entries.map((e) => el("tr", {},
      el("td", {}, when(e.at)), el("td", { class: "mono" }, e.actor), el("td", {}, actionNames[e.action] || e.action),
      el("td", {}, e.target), el("td", { class: "small" }, e.detail), el("td", { class: "mono" }, e.source)));
    const body = $("audit-table").tBodies[0];
    if (more) body.append(...rows); else body.replaceChildren(...rows);
    if (!more && !rows.length) body.replaceChildren(el("tr", {}, el("td", { colspan: 6, class: "hint" }, "Nothing yet.")));
    const entries = result.body.entries;
    auditBefore = entries.length ? entries[entries.length - 1].id : 0;
    $("audit-more").hidden = entries.length < 200;
  }
  $("audit-more").addEventListener("click", () => loadAudit(true));

  // ------------------------------------------------------------ tabs, start
  for (const tab of document.querySelectorAll("[data-tab]")) {
    tab.addEventListener("click", () => {
      for (const other of document.querySelectorAll("[data-tab]")) other.classList.toggle("active", other === tab);
      for (const name of ["devices", "technicians", "groups", "codes", "log", "audit"]) $("tab-" + name).hidden = name !== tab.dataset.tab;
      say("");
      if (tab.dataset.tab === "audit") loadAudit(false);
      else if (tab.dataset.tab === "codes") loadCodes();
      else if (tab.dataset.tab === "log") loadLog(false);
      else load();
    });
  }
  $("signout").addEventListener("click", async () => {
    await api("POST", "logout");
    window.location.replace("./?signed_out=1");
  });

  (async function start() {
    const result = await api("GET", "session");
    if (result.status !== 200 || result.body.stage !== "active" || result.body.role !== "admin") {
      window.location.replace("./");
      return;
    }
    csrf = result.body.csrf;
    me = data.technicians.find((t) => t.username === result.body.username) || { username: result.body.username };
    $("who").textContent = result.body.display_name;
    await load();
    me = data.technicians.find((t) => t.username === result.body.username) || me;
  })();
})();
