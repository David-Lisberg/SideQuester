const initialState = {
  quests: [
    { id: 1, title: "Sunset picnic in the park", description: "Pack snacks and watch the sunset together.", points: 25, completed: false },
    { id: 2, title: "Cook a new recipe together", description: "Choose a recipe nobody has tried before.", points: 25, completed: false },
    { id: 3, title: "Take a silly group photo", description: "Recreate a famous album cover or movie poster.", points: 10, completed: false },
  ],
  players: [
    { name: "Maya", points: 85 }, { name: "You", points: 60, you: true },
    { name: "Jordan", points: 45 }, { name: "Sam", points: 25 },
  ],
};

const state = JSON.parse(localStorage.getItem("dailyQuester") || JSON.stringify(initialState));
const $ = (selector) => document.querySelector(selector);
const API_BASE = window.DAILY_QUESTER_API_URL || "";
const api = (path) => `${API_BASE}${path}`;

function saveState() { localStorage.setItem("dailyQuester", JSON.stringify(state)); }

function showNotice(message) {
  const notice = $("#notice");
  if (!notice) { window.alert(message); return; }
  notice.textContent = message;
  notice.classList.remove("hidden");
  window.setTimeout(() => notice.classList.add("hidden"), 2400);
}

function renderFeaturedQuest() {
  const featured = $("#featuredQuest");
  if (!featured) return;
  const quest = state.quests.find((item) => !item.completed);
  featured.innerHTML = quest
    ? `<div><p class="kicker">UP NEXT / QUEST ${String(quest.id).padStart(2, "0")}</p><h3>${quest.title}</h3><p>${quest.description}</p></div><div class="featured-footer">${quest.points} POINTS / READY FOR THE GROUP</div>`
    : `<div><p class="kicker">ALL CLEAR</p><h3>Every quest is complete.</h3><p>Add a new quest to keep the adventure going.</p></div><div class="featured-footer">THE BOARD IS WAITING</div>`;
}

function renderQuestList() {
  const list = $("#questList");
  if (!list) return;
  list.innerHTML = state.quests.map((quest) => `<article class="quest ${quest.completed ? "completed" : ""}"><div><h3>${quest.title}</h3><p>${quest.description}</p></div><div class="quest-meta"><span class="points">${quest.points} PTS</span>${quest.completed ? '<span class="complete-label">COMPLETED ✓</span>' : `<button class="complete-btn" data-complete="${quest.id}">Complete</button>`}</div></article>`).join("");
  document.querySelectorAll("[data-complete]").forEach((button) => button.addEventListener("click", () => completeQuest(Number(button.dataset.complete))));
}

function renderLeaderboard() {
  const leaderboard = $("#leaderboard");
  if (!leaderboard) return;
  const sortedPlayers = [...state.players].sort((a, b) => b.points - a.points);
  leaderboard.innerHTML = sortedPlayers.map((player, index) => `<div class="leader-row ${player.you ? "you" : ""}"><span class="rank">0${index + 1}</span><span>${player.name}${player.you ? " (you)" : ""}</span><span class="score">${player.points}</span></div>`).join("");
}

function renderProfile() {
  const player = state.players.find((item) => item.you);
  const points = $("#profilePoints");
  const quests = $("#profileQuests");
  if (points) points.textContent = player.points;
  if (quests) quests.textContent = state.quests.filter((quest) => quest.completed).length;
}

async function loadDatabaseViewer() {
  const table = $("#usersTable");
  if (!table) return;
  try {
    const response = await fetch(api("/api/admin/users"));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load users");
    $("#userCount").textContent = `${data.users.length} profile${data.users.length === 1 ? "" : "s"}`;
    table.innerHTML = data.users.length
      ? data.users.map((user) => `<tr><td>${user.id}</td><td><strong>${user.username}</strong></td><td>${new Date(user.createdAt).toLocaleString()}</td></tr>`).join("")
      : '<tr><td colspan="3">No profiles yet.</td></tr>';
  } catch (error) {
    $("#databaseError").textContent = error.message;
  }
}

async function completeQuest(id) {
  const quest = state.quests.find((item) => item.id === id);
  const currentPlayer = state.players.find((player) => player.you);
  if (!quest || quest.completed) return;
  const group = selectedGroup();
  if (group) {
    const response = await fetch(api(`/api/groups/${group.id}/quests/${id}/complete`), { method: "POST", headers: authHeaders() });
    if (!response.ok) { showNotice("Could not complete quest."); return; }
    await loadSelectedGroup(); render(); showNotice("Quest complete."); return;
  }
  quest.completed = true;
  currentPlayer.points += quest.points;
  saveState();
  render();
  showNotice(`Quest complete. You earned ${quest.points} points.`);
}

function setupQuestPage() {
  const randomButton = $("#randomBtn");
  const addButton = $("#addQuestBtn");
  const form = $("#questForm");
  if (randomButton) randomButton.addEventListener("click", () => {
    const available = state.quests.filter((quest) => !quest.completed);
    if (!available.length) return showNotice("Add another quest to keep playing.");
    const quest = available[Math.floor(Math.random() * available.length)];
    $("#featuredQuest").scrollIntoView({ behavior: "smooth", block: "center" });
    showNotice(`Random quest: ${quest.title}`);
  });
  if (addButton) addButton.addEventListener("click", () => { $("#questDialog").showModal(); $("#titleInput").focus(); });
  if (form) form.addEventListener("submit", (event) => {
    event.preventDefault();
    const group = selectedGroup();
    if (group) {
      fetch(api(`/api/groups/${group.id}/quests`), { method: "POST", headers: authHeaders(), body: JSON.stringify({ title: $("#titleInput").value.trim(), description: $("#descriptionInput").value.trim() || "A new challenge for the group.", points: Number($("#pointsInput").value) }) }).then(async (response) => { if (!response.ok) { showNotice("Could not add quest."); return; } await loadSelectedGroup(); render(); $("#questDialog").close(); event.target.reset(); showNotice("Quest added to the group."); });
      return;
    }
    state.quests.push({ id: Date.now(), title: $("#titleInput").value.trim(), description: $("#descriptionInput").value.trim() || "A new challenge for the group.", points: Number($("#pointsInput").value), completed: false });
    saveState(); render(); $("#questDialog").close(); event.target.reset(); showNotice("Quest added to the board.");
  });
}

function renderQuestList() {
  const list = $("#questList");
  if (!list) return;
  list.innerHTML = state.quests.map((quest) => `<article class="quest ${quest.completed ? "completed" : ""}"><div><h3>${quest.title}</h3><p>${quest.description}${quest.imageRequired ? ` · IMAGE REQUIRED${quest.imagePrompt ? ` — ${quest.imagePrompt}` : ""}` : ""}</p></div><div class="quest-meta"><span class="points">${quest.points} PTS</span>${quest.completed ? '<span class="complete-label">COMPLETED ✓</span>' : `<button class="complete-btn" data-complete="${quest.id}" data-image-required="${quest.imageRequired}">Complete</button>`}</div></article>`).join("");
  list.querySelectorAll("[data-complete]").forEach((button) => button.addEventListener("click", () => {
    const complete = () => completeQuest(Number(button.dataset.complete));
    if (button.dataset.imageRequired === "true") { const picker = document.createElement("input"); picker.type = "file"; picker.accept = "image/*"; picker.onchange = () => { if (picker.files[0]) openImagePreview(Number(button.dataset.complete), picker.files[0]); }; picker.click(); } else complete();
  }));
}

function renderCompletionFeed() {
  const feed = $("#completionFeed"); if (!feed) return;
  const completed = state.completionFeed || [];
  feed.innerHTML = completed.length ? completed.map((quest) => `<article class="feed-card">${quest.imageUrl ? `<img src="${quest.imageUrl}" alt="Completion image for ${quest.title}">` : ""}<div><strong>${quest.title}</strong><span>Completed by ${quest.completedBy || "a group member"}</span><span>Completed at ${quest.completedAt ? new Date(quest.completedAt).toLocaleString() : "Unknown time"}</span>${state.groupPermissions?.remove_completions ? `<button class="leave-button" data-remove-completion="${quest.questId}" data-user-id="${quest.completedUserId}">Remove completion</button>` : ""}</div></article>`).join("") : '<p class="empty-feed">No completions yet.</p>';
  feed.querySelectorAll("[data-remove-completion]").forEach((button) => button.onclick = async () => { if (!confirm("Remove this user completion?")) return; const group = selectedGroup(); await fetch(api(`/api/groups/${group.id}/quests/${button.dataset.removeCompletion}/completions/${button.dataset.userId}`), { method: "DELETE", headers: authHeaders() }); await loadSelectedGroup(); render(); });
}

async function completeQuest(id, imageFile = null) {
  const quest = state.quests.find((item) => item.id === id); if (!quest || quest.completed) return;
  const group = selectedGroup();
  if (group) { const authentication = getAuthentication(); const formData = new FormData(); if (imageFile) formData.append("image", imageFile); const response = await fetch(api(`/api/groups/${group.id}/quests/${id}/complete`), { method: "POST", headers: { Authorization: `Bearer ${authentication?.token || ""}` }, body: formData }); if (!response.ok) { const data = await response.json().catch(() => ({})); showNotice(data.error || "Could not complete quest."); return; } await loadSelectedGroup(); render(); showNotice("Quest complete."); return; }
  quest.completed = true; saveState(); render(); showNotice(`Quest complete. You earned ${quest.points} points.`);
}

function setupQuestPage() {
  const randomButton = $("#randomBtn"); const addButton = $("#addQuestBtn"); const form = $("#questForm");
  if (addButton) addButton.hidden = !state.canAddQuests;
  const closeButton = $("#questDialog .close-button");
  if (closeButton) { closeButton.type = "button"; closeButton.onclick = () => $("#questDialog").close(); }
  if (randomButton) randomButton.addEventListener("click", () => { const available = state.quests.filter((quest) => !quest.completed); if (!available.length) return showNotice("Add another quest to keep playing."); const quest = available[Math.floor(Math.random() * available.length)]; $("#featuredQuest").scrollIntoView({ behavior: "smooth", block: "center" }); showNotice(`Random quest: ${quest.title}`); });
  if (addButton) addButton.addEventListener("click", () => { $("#questDialog").showModal(); $("#titleInput").focus(); });
  if (form) form.addEventListener("submit", async (event) => { event.preventDefault(); const group = selectedGroup(); const quest = { title: $("#titleInput").value.trim(), description: $("#descriptionInput").value.trim() || "A new challenge for the group.", points: Number($("#pointsInput").value), imageRequired: $("#imageRequiredInput")?.checked || false, imagePrompt: $("#imagePromptInput")?.value.trim() || "" }; if (group) { const response = await fetch(api(`/api/groups/${group.id}/quests`), { method: "POST", headers: authHeaders(), body: JSON.stringify(quest) }); if (!response.ok) { showNotice("Could not add quest."); return; } await loadSelectedGroup(); render(); $("#questDialog").close(); event.target.reset(); showNotice("Quest added to the group."); return; } state.quests.push({ ...quest, id: Date.now(), completed: false }); saveState(); render(); $("#questDialog").close(); event.target.reset(); showNotice("Quest added to the board."); });
}

function render() { renderFeaturedQuest(); renderQuestList(); renderCompletionFeed(); renderLeaderboard(); renderProfile(); }

function isGroupsPage() { return window.location.pathname.endsWith("groups.html"); }
function isAdminPage() { return window.location.pathname.endsWith("group-admin.html"); }

function authHeaders() {
  const authentication = getAuthentication();
  return { "Content-Type": "application/json", Authorization: `Bearer ${authentication?.token || ""}` };
}

function selectedGroup() { return JSON.parse(sessionStorage.getItem("dailyQuesterGroup") || "null"); }

async function loadSelectedGroup() {
  const group = selectedGroup();
  if (!group) { renderGroupRequired(); return false; }
  const [questsResponse, leaderboardResponse] = await Promise.all([
    fetch(api(`/api/groups/${group.id}/quests`), { headers: authHeaders() }),
    fetch(api(`/api/groups/${group.id}/leaderboard`), { headers: authHeaders() }),
  ]);
  if (!questsResponse.ok || !leaderboardResponse.ok) { sessionStorage.removeItem("dailyQuesterGroup"); window.location.href = "groups.html"; return false; }
  const questData = await questsResponse.json();
  const leaderboardData = await leaderboardResponse.json();
  const permissionsResponse = await fetch(api(`/api/groups/${group.id}/permissions`), { headers: authHeaders() });
  const permissionsData = permissionsResponse.ok ? await permissionsResponse.json() : { permissions: {} };
  state.groupPermissions = permissionsData.permissions || {};
  if (permissionsData.role === "Admin" || group.role === "Admin") {
    state.groupPermissions.remove_completions = true;
  }
  state.canAddQuests = Boolean(permissionsData.permissions.add_quests);
  if (permissionsData.role === "Admin" || group.role === "Admin") state.canAddQuests = true;
  state.quests = questData.quests.map((quest) => ({ ...quest, completed: quest.completed }));
  state.completionFeed = questData.completionFeed || [];
  state.players = leaderboardData.leaderboard.map((player) => ({ name: player.username, points: player.points, you: player.username === getAuthentication().user.username }));
  document.querySelectorAll(".section-number").forEach((element) => { if (element.textContent === "WEEKEND CREW") element.textContent = group.name; });
  return true;
}

function renderGroupRequired() {
  const main = document.querySelector("main");
  if (!main) return;
  main.innerHTML = `<section class="shell group-required"><p class="kicker">GROUP ACCESS REQUIRED</p><h1>Choose a group<br><em>to get started.</em></h1><p>Quests and leaderboards belong to a friend group. Create one or join an existing group before continuing.</p><a class="button button-accent" href="groups.html">Find a group <span>↗</span></a></section>`;
}

async function setupGroupsPage() {
  const list = $("#groupList");
  if (!list) return;
  const loadGroups = async (search = "") => {
    const response = await fetch(api(`/api/groups${search ? `?search=${encodeURIComponent(search)}` : ""}`), { headers: authHeaders() });
    const data = await response.json();
    $("#groupCount").textContent = `${data.groups.length} GROUP${data.groups.length === 1 ? "" : "S"}`;
    list.innerHTML = data.groups.length ? data.groups.map((group) => `<article class="group-card"><div><h3>${group.name}</h3><p>CODE / ${group.code}</p></div><div class="group-actions-inline"><span class="group-code">${group.code}</span>${search ? `<button class="complete-btn" data-group="${group.id}" data-action="join">Join</button>` : `<button class="complete-btn" data-group="${group.id}" data-action="open">Open</button><button class="leave-button" data-group="${group.id}" data-action="leave">Leave</button>`}</div></article>`).join("") : "<p>No groups found yet.</p>";
    document.querySelectorAll("[data-group]").forEach((button) => button.addEventListener("click", async () => {
      const group = data.groups.find((item) => String(item.id) === button.dataset.group);
      if (button.dataset.action === "leave") {
        if (!window.confirm(`Leave ${group.name}? This cannot be undone.`)) return;
        const response = await fetch(api(`/api/groups/${group.id}/leave`), { method: "DELETE", headers: authHeaders() });
        if (!response.ok) { showNotice("Could not leave group."); return; }
        if (selectedGroup()?.id === group.id) sessionStorage.removeItem("dailyQuesterGroup");
        await loadGroups(search);
        showNotice("You left the group.");
        return;
      }
      if (button.dataset.action === "join") {
        const response = await fetch(api("/api/groups/join"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ code: group.code }) });
        if (!response.ok) { showNotice("Could not join group."); return; }
        const joinData = await response.json();
        if (joinData.pending) { showNotice("Your membership is waiting for admin approval."); await loadGroups(search); return; }
        sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(joinData.group));
        window.location.href = "quests.html";
        return;
      }
      sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(group));
      window.location.href = "quests.html";
    }));
  };
  await loadGroups();
	$("#createGroupForm").addEventListener("submit", async (event) => { event.preventDefault(); const response = await fetch(api("/api/groups"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ name: $("#groupName").value, joinMode: $("#joinMode").value, approvalRequired: $("#approvalRequired").checked }) }); const data = await response.json(); if (!response.ok) return showNotice(data.error); sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(data.group)); window.location.href = "quests.html"; });
  $("#joinGroupForm").addEventListener("submit", async (event) => { event.preventDefault(); const response = await fetch(api("/api/groups/join"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ code: $("#groupCode").value }) }); const data = await response.json(); if (!response.ok) return showNotice(data.error); sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(data.group)); window.location.href = "quests.html"; });
  $("#searchGroupForm").addEventListener("submit", (event) => { event.preventDefault(); loadGroups($("#groupSearch").value); });
}

async function setupGroupsPage() {
  const ownedList = $("#groupList");
  const searchableList = $("#searchableGroupList");
  if (!ownedList || !searchableList) return;

  const renderCards = (list, groups, searchable) => {
    const action = (group) => {
      if (searchable && group.status === "pending") return '<span class="pending-label">AWAITING APPROVAL</span>';
      if (searchable && group.status === "active") return `<button class="complete-btn" data-group="${group.id}" data-action="open">Open</button>`;
      if (searchable) return `<button class="complete-btn" data-group="${group.id}" data-action="join">Join</button>`;
      return `<button class="complete-btn" data-group="${group.id}" data-action="open">Open</button><button class="leave-button" data-group="${group.id}" data-action="leave">Leave</button>`;
    };
    list.innerHTML = groups.length ? groups.map((group) => { const selected = String(selectedGroup()?.id) === String(group.id); return `<article class="group-card ${selected ? "selected-group" : ""}"><div><h3>${group.name}</h3><p>CODE / ${group.code}</p></div><div class="group-actions-inline">${selected ? '<span class="selected-label">SELECTED</span>' : ""}<span class="group-code">${group.code}</span>${action(group)}</div></article>`; }).join("") : "<p>No groups found yet.</p>";
    list.querySelectorAll("[data-group]").forEach((button) => button.addEventListener("click", async () => {
      const group = groups.find((item) => String(item.id) === button.dataset.group);
      if (button.dataset.action === "leave") {
        if (!window.confirm(`Leave ${group.name}? This cannot be undone.`)) return;
        const response = await fetch(api(`/api/groups/${group.id}/leave`), { method: "DELETE", headers: authHeaders() });
        if (!response.ok) { showNotice("Could not leave group."); return; }
        if (selectedGroup()?.id === group.id) sessionStorage.removeItem("dailyQuesterGroup");
        await loadOwnedGroups(); await loadSearchableGroups($("#groupSearch").value); showNotice("You left the group."); return;
      }
      if (button.dataset.action === "join") {
        const response = await fetch(api("/api/groups/join"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ code: group.code }) });
        const joinData = await response.json();
        if (!response.ok) { showNotice(joinData.error || "Could not join group."); return; }
        if (joinData.pending) { showNotice("Your membership is waiting for admin approval."); await loadSearchableGroups($("#groupSearch").value); return; }
        sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(joinData.group)); window.location.href = "quests.html"; return;
      }
      sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(group)); window.location.href = "quests.html";
    }));
  };
  const loadOwnedGroups = async () => { const response = await fetch(api("/api/groups"), { headers: authHeaders() }); const data = await response.json(); $("#groupCount").textContent = `${data.groups.length} GROUP${data.groups.length === 1 ? "" : "S"}`; renderCards(ownedList, data.groups, false); };
  const loadSearchableGroups = async (search = "") => { const response = await fetch(api(`/api/groups${search ? `?search=${encodeURIComponent(search)}` : "?search="}`), { headers: authHeaders() }); const data = await response.json(); $("#searchGroupCount").textContent = `${data.groups.length} GROUP${data.groups.length === 1 ? "" : "S"}`; renderCards(searchableList, data.groups, true); };
  await loadOwnedGroups(); await loadSearchableGroups();
  $("#createGroupForm").addEventListener("submit", async (event) => { event.preventDefault(); const response = await fetch(api("/api/groups"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ name: $("#groupName").value, joinMode: $("#joinMode").value, approvalRequired: $("#approvalRequired").checked }) }); const data = await response.json(); if (!response.ok) return showNotice(data.error); sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(data.group)); window.location.href = "quests.html"; });
  $("#joinGroupForm").addEventListener("submit", async (event) => { event.preventDefault(); const response = await fetch(api("/api/groups/join"), { method: "POST", headers: authHeaders(), body: JSON.stringify({ code: $("#groupCode").value }) }); const data = await response.json(); if (!response.ok) return showNotice(data.error); if (data.pending) return showNotice("Your membership is waiting for admin approval."); sessionStorage.setItem("dailyQuesterGroup", JSON.stringify(data.group)); window.location.href = "quests.html"; });
  $("#searchGroupForm").addEventListener("submit", (event) => { event.preventDefault(); loadSearchableGroups($("#groupSearch").value.trim()); });
}

async function setupAdminPage() {
  const group = selectedGroup();
  if (!group) { window.location.href = "groups.html"; return; }
  $("#adminGroupName").textContent = group.name;
  const loadAdminData = async () => {
    const [membersResponse, rolesResponse] = await Promise.all([fetch(api(`/api/groups/${group.id}/members`), { headers: authHeaders() }), fetch(api(`/api/groups/${group.id}/roles`), { headers: authHeaders() })]);
    if (!membersResponse.ok || !rolesResponse.ok) { showNotice("You do not have group admin permissions."); return; }
    const members = (await membersResponse.json()).members;
    const roles = (await rolesResponse.json()).roles;
    $("#memberList").innerHTML = members.map((member) => `<div class="admin-row"><div><strong>${member.username}</strong><small>${member.status} / ${member.role}</small></div><div>${member.status === "pending" ? `<button class="complete-btn" data-approve="${member.id}">Approve</button>` : ""}<select data-role="${member.id}">${roles.map((role) => `<option ${role.name === member.role ? "selected" : ""}>${role.name}</option>`).join("")}</select><button class="leave-button" data-remove="${member.id}">Remove</button></div></div>`).join("");
    const currentUserId = getAuthentication()?.user?.id;
    document.querySelector(`[data-role="${currentUserId}"]`)?.remove();
    document.querySelector(`[data-remove="${currentUserId}"]`)?.remove();
    $("#roleList").innerHTML = roles.map((role) => `<div class="admin-row"><strong>${role.name}</strong>${role.name === "Admin" || role.name === "Member" ? "" : `<button class="leave-button" data-delete-role="${role.id}">Delete</button>`}</div>`).join("");
    document.querySelectorAll("[data-approve]").forEach((button) => button.onclick = async () => { await fetch(api(`/api/groups/${group.id}/members/${button.dataset.approve}/approve`), { method: "POST", headers: authHeaders() }); loadAdminData(); });
    document.querySelectorAll("[data-remove]").forEach((button) => button.onclick = async () => { if (!confirm("Remove this member?")) return; await fetch(api(`/api/groups/${group.id}/members/${button.dataset.remove}`), { method: "DELETE", headers: authHeaders() }); loadAdminData(); });
    document.querySelectorAll("[data-role]").forEach((select) => select.onchange = async () => { await fetch(api(`/api/groups/${group.id}/members/${select.dataset.role}`), { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ role: select.value }) }); loadAdminData(); });
    document.querySelectorAll("[data-delete-role]").forEach((button) => button.onclick = async () => { if (!confirm("Delete this role?")) return; await fetch(api(`/api/groups/${group.id}/roles/${button.dataset.deleteRole}`), { method: "DELETE", headers: authHeaders() }); loadAdminData(); });
  };
  $("#roleForm").onsubmit = async (event) => { event.preventDefault(); const permissions = [...document.querySelectorAll("#roleForm input[type=checkbox]:checked")].map((input) => input.value); await fetch(api(`/api/groups/${group.id}/roles`), { method: "POST", headers: authHeaders(), body: JSON.stringify({ name: $("#roleName").value, permissions }) }); event.target.reset(); loadAdminData(); };
  loadAdminData();
}

function isLoginPage() {
  return window.location.pathname.endsWith("index.html") || window.location.pathname === "/";
}

function saveAuthentication(user, token) {
  sessionStorage.setItem("dailyQuesterAuth", JSON.stringify({ user, token }));
}

function getAuthentication() {
  try { return JSON.parse(sessionStorage.getItem("dailyQuesterAuth")); } catch { return null; }
}

async function verifyAuthentication() {
  const authentication = getAuthentication();
  if (!authentication?.token) { window.location.href = "index.html"; return false; }
  try {
    const response = await fetch(api("/api/profile"), { headers: { Authorization: `Bearer ${authentication.token}` } });
    if (!response.ok) throw new Error("Session expired");
    const data = await response.json();
    document.querySelectorAll(".user-chip").forEach((chip) => { chip.textContent = data.user.username.toUpperCase(); });
    const navigation = document.querySelector(".header-nav");
    if (navigation && !navigation.querySelector('a[href="groups.html"]')) {
      const groupsLink = document.createElement("a"); groupsLink.href = "groups.html"; groupsLink.textContent = "Groups"; navigation.prepend(groupsLink);
    }
    if (navigation && !navigation.querySelector(".logout-button")) {
      const logoutButton = document.createElement("button");
      logoutButton.className = "logout-button";
      logoutButton.type = "button";
      logoutButton.textContent = "Log out";
      logoutButton.addEventListener("click", () => {
        sessionStorage.removeItem("dailyQuesterAuth");
        sessionStorage.removeItem("dailyQuesterGroup");
        window.location.href = "index.html";
      });
      navigation.insertBefore(logoutButton, navigation.querySelector(".user-chip"));
    }
    if (navigation && selectedGroup()?.role === "Admin" && !navigation.querySelector('a[href="group-admin.html"]')) {
      const adminLink = document.createElement("a"); adminLink.href = "group-admin.html"; adminLink.textContent = "Admin"; navigation.insertBefore(adminLink, navigation.querySelector(".user-chip"));
    }
    if (navigation) {
      const navigationOrder = ["groups.html", "quests.html", "leaderboard.html", "group-admin.html"];
      navigationOrder.forEach((href) => { const link = navigation.querySelector(`a[href="${href}"]`); if (link) navigation.appendChild(link); });
      const profileLink = navigation.querySelector(".user-chip");
      const logoutButton = navigation.querySelector(".logout-button");
      if (profileLink) navigation.appendChild(profileLink);
      if (logoutButton) navigation.appendChild(logoutButton);
    }
    if (navigation && selectedGroup()) {
      const groupsResponse = await fetch(api("/api/groups"), { headers: { Authorization: `Bearer ${authentication.token}` } });
      if (groupsResponse.ok) {
        const groupsData = await groupsResponse.json();
        const currentGroup = groupsData.groups.find((group) => String(group.id) === String(selectedGroup().id));
        const adminLink = navigation.querySelector('a[href="group-admin.html"]');
        if (currentGroup?.role === "Admin" && !adminLink) {
          const newAdminLink = document.createElement("a"); newAdminLink.href = "group-admin.html"; newAdminLink.textContent = "Admin"; navigation.insertBefore(newAdminLink, navigation.querySelector(".user-chip"));
        } else if (currentGroup?.role !== "Admin" && adminLink) {
          adminLink.remove();
        }
      }
    }
    const profileUsername = $("#profileUsername");
    const profileAvatar = $("#profileAvatar");
    if (profileUsername) profileUsername.textContent = data.user.username;
    if (profileAvatar) profileAvatar.textContent = data.user.username.charAt(0).toUpperCase();
    return true;
  } catch {
    sessionStorage.removeItem("dailyQuesterAuth");
    window.location.href = "index.html";
    return false;
  }
}

function setupAuthenticationPage() {
  const form = $("#authForm");
  const switchButton = $("#authSwitch");
  if (!form) return;
  if (getAuthentication()?.token) {
    window.location.href = "quests.html";
    return;
  }
  let createAccount = false;
  switchButton.addEventListener("click", () => {
    createAccount = !createAccount;
    $("#authKicker").textContent = createAccount ? "NEW HERE" : "WELCOME BACK";
    $("#authTitle").innerHTML = createAccount ? "Create your<br><em>group profile.</em>" : "Sign in to your<br><em>group board.</em>";
    $("#authSubmit").innerHTML = createAccount ? "Create account <span>↗</span>" : "Sign in <span>↗</span>";
    switchButton.textContent = createAccount ? "Already have an account? Sign in ↗" : "Need an account? Create one ↗";
    $("#authPassword").autocomplete = createAccount ? "new-password" : "current-password";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("#authError");
    error.textContent = "";
    const endpoint = createAccount ? "/api/auth/register" : "/api/auth/login";
    try {
      const response = await fetch(api(endpoint), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: $("#authUsername").value, password: $("#authPassword").value }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Authentication failed");
      saveAuthentication(data.user, data.token);
      window.location.href = "quests.html";
    } catch (requestError) { error.textContent = requestError.message; }
  });
}

let pendingImageQuestId = null;
let pendingImageFile = null;

function openImagePreview(questId, file) {
  pendingImageQuestId = questId;
  pendingImageFile = file;
  $("#imagePreview").src = URL.createObjectURL(file);
  const quest = state.quests.find((item) => item.id === questId);
  $("#imagePreviewPrompt").textContent = quest?.imagePrompt ? `Instruction: ${quest.imagePrompt}` : "Review this image before submitting it to the group feed.";
  $("#imagePreviewDialog").showModal();
}

function setupImagePrompt() {
  const previewCloseButton = $("#imagePreviewDialog .close-button");
  if (previewCloseButton) { previewCloseButton.type = "button"; previewCloseButton.onclick = () => $("#imagePreviewDialog").close(); }
  const checkbox = $("#imageRequiredInput");
  const promptField = $("#imagePromptField");
  if (checkbox && promptField) {
    const updatePromptVisibility = () => { promptField.hidden = !checkbox.checked; $("#imagePromptInput").required = checkbox.checked; };
    checkbox.addEventListener("change", updatePromptVisibility);
    updatePromptVisibility();
  }
  const submitButton = $("#submitImageButton");
  if (submitButton) submitButton.addEventListener("click", async () => { const questId = pendingImageQuestId; const file = pendingImageFile; $("#imagePreviewDialog").close(); pendingImageQuestId = null; pendingImageFile = null; if (file) await completeQuest(questId, file); });
  const cancelButton = $("#cancelImageButton");
  if (cancelButton) cancelButton.addEventListener("click", () => { pendingImageQuestId = null; pendingImageFile = null; });
}

setupImagePrompt();

if (isLoginPage()) {
  setupAuthenticationPage();
} else if (isGroupsPage()) {
  verifyAuthentication().then((authenticated) => { if (authenticated) setupGroupsPage(); });
} else if (isAdminPage()) {
  verifyAuthentication().then((authenticated) => { if (authenticated) setupAdminPage(); });
} else {
  verifyAuthentication().then(async (authenticated) => { if (authenticated && await loadSelectedGroup()) { setupQuestPage(); render(); } });
}

loadDatabaseViewer();
