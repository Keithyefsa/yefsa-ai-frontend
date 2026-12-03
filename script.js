"use strict";

// Yefsa AI frontend: independent account, cloud conversations and cloud memory.
const API_BASE_URL = "https://YOUR-YEFSA-AI-BACKEND.onrender.com"; // Replace after deploying the independent Yefsa AI backend.
const API = `${API_BASE_URL}`;
const TOKEN_KEY = "yefsa_ai_account_token_v1";
const LEGACY_CONVERSATIONS_KEY = "yefsa_ai_conversations_v1";
const LEGACY_MEMORY_KEY = "yefsa_ai_memory_v1";

const $ = (id) => document.getElementById(id);
const chatBox = $("chatBox"), userInput = $("userInput"), sendBtn = $("sendBtn");
const homeScreen = $("homeScreen"), chatScreen = $("chatScreen");
const accountPanel = $("accountPanel"), accountForm = $("accountForm");
const accountTitle = $("accountTitle"), accountDescription = $("accountDescription");
const accountError = $("accountError"), accountSubmit = $("accountSubmit");
const nameField = $("nameField"), accountSignedIn = $("accountSignedIn");
const accountUserLabel = $("accountUserLabel"), switchAccountMode = $("switchAccountMode");
const historyPanel = $("historyPanel"), historyList = $("historyList");
let token = localStorage.getItem(TOKEN_KEY) || "";
let currentUser = null;
let conversations = [];
let activeConversationId = null;
let accountMode = "login";
let sending = false;

function authHeaders(json = true) {
  const headers = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
async function api(path, options = {}) {
  if (API_BASE_URL.includes("YOUR-YEFSA-AI-BACKEND")) {
    throw new Error("Yefsa AI backend is not connected yet. Deploy the independent backend, then set its URL in script.js.");
  }
  const response = await fetch(`${API}${path}`, { ...options, headers: { ...authHeaders(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function showAccount() {
  accountPanel.hidden = false;
  accountError.textContent = "";
  renderAccountPanel();
}
function hideAccount() { accountPanel.hidden = true; }
function renderAccountPanel() {
  const signedIn = Boolean(currentUser);
  accountSignedIn.hidden = !signedIn;
  accountForm.hidden = signedIn;
  if (signedIn) {
    accountTitle.textContent = "Your Yefsa AI account";
    accountDescription.textContent = "Your chats and saved memories are stored securely in your account.";
    accountUserLabel.textContent = `${currentUser.full_name} · ${currentUser.email}`;
  } else {
    accountTitle.textContent = accountMode === "register" ? "Create your account" : "Welcome back";
    accountDescription.textContent = accountMode === "register" ? "Create a Yefsa AI account to keep your chats and memories in the cloud." : "Sign in to sync your conversations and memories across devices.";
    nameField.hidden = accountMode !== "register";
    $("accountName").required = accountMode === "register";
    $("accountPassword").autocomplete = accountMode === "register" ? "new-password" : "current-password";
    accountSubmit.textContent = accountMode === "register" ? "Create account" : "Sign in";
    switchAccountMode.textContent = accountMode === "register" ? "Already have an account? Sign in" : "Create a new account";
  }
}
function setToken(value) {
  token = value || "";
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}
function setGreeting() {
  $("welcomeGreeting").textContent = currentUser ? `Welcome, ${currentUser.full_name.split(" ")[0]}` : "Welcome to Yefsa AI";
  $("homeAccountBtn").textContent = currentUser ? "My Account" : "Sign in";
}
function newLocalConversation() {
  activeConversationId = null;
  renderMessages([{ role: "assistant", text: "Hello! I'm Yefsa AI. What would you like to work on today?" }]);
}
function renderMessages(messages) {
  chatBox.innerHTML = "";
  for (const item of messages || []) {
    const role = item.role === "user" || item.sender === "user" ? "user" : "bot";
    addMessage(item.text ?? item.content ?? "", role);
  }
  chatBox.scrollTop = chatBox.scrollHeight;
}
function addMessage(text, sender) {
  const el = document.createElement("div");
  el.className = `message ${sender === "user" ? "user" : "bot"}`;
  el.textContent = text;
  chatBox.appendChild(el);
  chatBox.scrollTop = chatBox.scrollHeight;
  return el;
}
function activeConversation() { return conversations.find(c => String(c.conversation_id) === String(activeConversationId)); }
async function loadCloudConversations() {
  const result = await api("/conversations", { method: "GET" });
  conversations = result.conversations || [];
  if (conversations.length) {
    const selected = conversations.find(c => String(c.conversation_id) === String(activeConversationId)) || conversations[0];
    activeConversationId = selected.conversation_id;
    renderMessages(selected.messages || []);
  } else newLocalConversation();
  renderHistory();
}
function renderHistory() {
  historyList.innerHTML = "";
  if (!conversations.length) {
    historyList.textContent = "Your saved chats will appear here.";
    return;
  }
  conversations.forEach(c => {
    const btn = document.createElement("button");
    btn.className = "history-item";
    btn.type = "button";
    btn.textContent = c.title || "New chat";
    btn.addEventListener("click", () => {
      activeConversationId = c.conversation_id;
      renderMessages(c.messages || []);
      historyPanel.hidden = true;
    });
    historyList.appendChild(btn);
  });
}
async function refreshAccount() {
  if (!token) { currentUser = null; setGreeting(); return; }
  try {
    const result = await api("/auth/me", { method: "GET" });
    currentUser = result.user;
    await loadCloudConversations();
  } catch (error) {
    setToken(""); currentUser = null;
    console.warn("Account session could not be restored:", error.message);
  }
  setGreeting();
}

$("openYefsaAiBtn").addEventListener("click", async () => {
  if (!currentUser) { showAccount(); return; }
  homeScreen.hidden = true; chatScreen.hidden = false;
  if (!conversations.length) await loadCloudConversations().catch(e => addMessage(e.message, "bot"));
  userInput.focus();
});
$("homeAccountBtn").addEventListener("click", showAccount);
$("accountMenuBtn").addEventListener("click", () => { $("dropdownMenu").hidden = true; showAccount(); });
$("closeAccountBtn").addEventListener("click", hideAccount);
$("closeAccountGuest").addEventListener("click", hideAccount);
switchAccountMode.addEventListener("click", () => { accountMode = accountMode === "login" ? "register" : "login"; accountError.textContent = ""; renderAccountPanel(); });
accountForm.addEventListener("submit", async (event) => {
  event.preventDefault(); accountError.textContent = ""; accountSubmit.disabled = true;
  const payload = { email: $("accountEmail").value.trim(), password: $("accountPassword").value };
  if (accountMode === "register") payload.full_name = $("accountName").value.trim();
  try {
    const result = await api(accountMode === "register" ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify(payload) });
    setToken(result.token); currentUser = result.user;
    await loadCloudConversations(); setGreeting(); renderAccountPanel();
    homeScreen.hidden = true; chatScreen.hidden = false; hideAccount(); userInput.focus();
  } catch (error) { accountError.textContent = error.message; }
  finally { accountSubmit.disabled = false; }
});
$("signOutBtn").addEventListener("click", () => {
  accountMode = "login";
  setToken(""); currentUser = null; conversations = []; activeConversationId = null;
  setGreeting(); renderAccountPanel(); hideAccount(); homeScreen.hidden = false; chatScreen.hidden = true;
  renderMessages([{ role: "assistant", text: "You have signed out. Sign in again to access your cloud chats and memories." }]);
});
$("backHomeFromChatBtn").addEventListener("click", () => { chatScreen.hidden = true; homeScreen.hidden = false; });
$("menuBtn").addEventListener("click", () => { $("dropdownMenu").hidden = !$("dropdownMenu").hidden; });
document.addEventListener("click", e => { if (!e.target.closest(".menu-container")) $("dropdownMenu").hidden = true; });
$("newChatBtn").addEventListener("click", () => { activeConversationId = null; newLocalConversation(); $("dropdownMenu").hidden = true; userInput.focus(); });
$("historyBtn").addEventListener("click", async () => { $("dropdownMenu").hidden = true; try { await loadCloudConversations(); historyPanel.hidden = false; } catch (e) { addMessage(e.message, "bot"); } });
$("closeHistoryBtn").addEventListener("click", () => historyPanel.hidden = true);
$("memoriesBtn").addEventListener("click", async () => {
  $("dropdownMenu").hidden = true;
  try {
    const result = await api("/memory", { method: "GET" });
    const list = $("memoriesList"); list.innerHTML = "";
    if (!result.memories.length) list.textContent = "No saved memories yet. In chat, type: Remember that ...";
    result.memories.forEach(memory => {
      const row = document.createElement("div"); row.className = "history-item";
      const content = document.createElement("span"); content.textContent = memory.memory_text;
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Delete";
      remove.style.cssText = "float:right;margin-left:10px;background:#7f1d1d;color:white;border:0;border-radius:6px;padding:5px 8px";
      remove.addEventListener("click", async () => { try { await api(`/memory/${memory.memory_id}`, { method: "DELETE" }); row.remove(); } catch (err) { alert(err.message); } });
      row.append(content, remove); list.appendChild(row);
    });
    $("memoriesPanel").hidden = false;
  } catch (error) { addMessage(error.message, "bot"); }
});
$("closeMemoriesBtn").addEventListener("click", () => $("memoriesPanel").hidden = true);
$("deleteChatBtn").addEventListener("click", async () => {
  $("dropdownMenu").hidden = true;
  if (!activeConversationId) { newLocalConversation(); return; }
  if (!confirm("Delete this conversation permanently from your Yefsa AI account?")) return;
  try { await api(`/conversations/${activeConversationId}`, { method: "DELETE" }); conversations = conversations.filter(c => String(c.conversation_id) !== String(activeConversationId)); activeConversationId = null; renderHistory(); newLocalConversation(); }
  catch (e) { addMessage(e.message, "bot"); }
});

async function sendMessage() {
  const message = userInput.value.trim();
  if (!message || sending) return;
  if (!currentUser) { showAccount(); accountError.textContent = "Sign in to chat and save your conversations in the cloud."; return; }
  const rememberMatch = message.match(/^remember that\s+(.+)/i);
  if (rememberMatch) {
    sending = true; sendBtn.disabled = true; userInput.value = ""; addMessage(message, "user");
    try { await api("/memory", { method: "POST", body: JSON.stringify({ memory: rememberMatch[1].trim() }) }); addMessage("Saved to your Yefsa AI cloud memory.", "bot"); }
    catch (error) { addMessage(`I couldn't save that memory: ${error.message}`, "bot"); }
    finally { sending = false; sendBtn.disabled = false; userInput.focus(); }
    return;
  }
  sending = true; sendBtn.disabled = true; userInput.value = "";
  addMessage(message, "user");
  const thinking = addMessage("Thinking...", "bot"); thinking.classList.add("thinking");
  try {
    const result = await api("/chat", { method: "POST", body: JSON.stringify({ message, conversation_id: activeConversationId }) });
    activeConversationId = result.conversation_id;
    thinking.textContent = result.reply; thinking.classList.remove("thinking");
    await loadCloudConversations();
    const active = activeConversation(); if (active) renderMessages(active.messages || []);
  } catch (error) { thinking.textContent = error.message; thinking.classList.remove("thinking"); }
  finally { sending = false; sendBtn.disabled = false; userInput.focus(); }
}
sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keydown", e => { if (e.key === "Enter") sendMessage(); });

// Keep the old local chat and memory data intact. Cloud account data is stored separately.
(async function start() {
  setGreeting();
  const oldChats = localStorage.getItem(LEGACY_CONVERSATIONS_KEY);
  const oldMemories = localStorage.getItem(LEGACY_MEMORY_KEY);
  if (oldChats || oldMemories) console.info("Existing device-only Yefsa AI data was preserved in this browser.");
  await refreshAccount();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js").catch(err => console.warn("Service worker registration failed:", err));
  }
  if (currentUser) {
    homeScreen.hidden = true; chatScreen.hidden = false;
    userInput.focus();
  } else {
    // Open directly at the independent Yefsa AI account screen.
    homeScreen.hidden = true; chatScreen.hidden = true;
    showAccount();
    if (API_BASE_URL.includes("YOUR-YEFSA-AI-BACKEND")) {
      accountError.textContent = "Backend setup required: deploy the independent Yefsa AI backend and add its URL in script.js.";
    }
  }
})();
