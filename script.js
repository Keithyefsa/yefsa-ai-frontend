"use strict";

// Yefsa AI: guest chat works immediately; accounts are optional for cloud sync.
const API_BASE_URL = "https://api.yefsatech.online";
const TOKEN_KEY = "yefsa_ai_account_token_v1";
const GUEST_CHATS_KEY = "yefsa_ai_guest_chats_v1";
const LEGACY_CONVERSATIONS_KEY = "yefsa_ai_conversations_v1";
const LEGACY_MEMORY_KEY = "yefsa_ai_memory_v1";

const FIRST_MESSAGE = "Hi, I'm Yefsa. What would you like to inquire?";
const OLD_FIRST_MESSAGE = "Yooo, I'm Yefsa...\n\nLet's chat, ask anything.";
// ?embed=1 (used by yefsatech.online) opens straight to the chat screen; ?chat=1 does the same without embed tweaks.
const QUERY = new URLSearchParams(location.search);
const EMBED = QUERY.has("embed"), OPEN_CHAT = EMBED || QUERY.has("chat");
if (EMBED) document.documentElement.classList.add("embed");
const $ = (id) => document.getElementById(id);
const chatBox = $("chatBox"), userInput = $("userInput"), sendBtn = $("sendBtn");
const homeScreen = $("homeScreen"), chatScreen = $("chatScreen");
const accountPanel = $("accountPanel"), accountForm = $("accountForm");
const accountTitle = $("accountTitle"), accountDescription = $("accountDescription");
const accountError = $("accountError"), accountSubmit = $("accountSubmit");
const nameField = $("nameField"), accountSignedIn = $("accountSignedIn");
const accountUserLabel = $("accountUserLabel"), switchAccountMode = $("switchAccountMode");
const historyPanel = $("historyPanel"), historyList = $("historyList");

let token = ""; // Signed-in accounts enable cloud chat and personal memory.
let currentUser = null;
let cloudConversations = [];
let guestConversations = loadGuestChats();
let activeConversationId = null;
let activeGuestChatId = null;
let accountMode = "login";
let sending = false;
let dataLoadingCount = 0;

function showDataLoading(message = "Fetching your data...") {
  dataLoadingCount += 1;
  $("dataLoadingText").textContent = message;
  $("dataLoadingOverlay").hidden = false;
}
function hideDataLoading() {
  dataLoadingCount = Math.max(0, dataLoadingCount - 1);
  if (dataLoadingCount === 0) $("dataLoadingOverlay").hidden = true;
}
async function withDataLoading(message, task) {
  showDataLoading(message);
  try { return await task(); }
  finally { hideDataLoading(); }
}
function scrollToLatest(smooth = true) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  $("scrollLatestBtn").hidden = true;
}
function updateScrollLatestButton() {
  const awayFromLatest = (window.innerHeight + window.scrollY) < (document.documentElement.scrollHeight - 180);
  $("scrollLatestBtn").hidden = !awayFromLatest || chatScreen.hidden;
}

function loadGuestChats() {
  try {
    const value = JSON.parse(localStorage.getItem(GUEST_CHATS_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (_) { return []; }
}
function saveGuestChats() {
  localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(guestConversations.slice(0, 50)));
}
function authHeaders(json = true) {
  const headers = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { ...authHeaders(), ...(options.headers || {}) }
    });
  } catch (error) {
    console.error(`Yefsa AI API request failed for ${path}:`, error);
    throw new Error("Cannot reach the Yefsa AI server. Check your internet connection and try again.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error || `Yefsa AI server returned an error (${response.status}).`;
    throw new Error(message);
  }
  return data;
}
function setToken(value) {
  token = value || "";
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}
function showAccount() {
  $("comingSoonPanel").hidden = true;
  accountPanel.hidden = false;
  accountError.textContent = "";
  renderAccountPanel();
}
function hideAccount() {
  accountPanel.hidden = true;
  $("comingSoonPanel").hidden = true;
}
function setGreeting() {
  const firstName = currentUser ? (currentUser.full_name || currentUser.name || "there").split(" ")[0] : "";
  $("welcomeGreeting").textContent = currentUser ? `Welcome, ${firstName}` : "Welcome to Yefsa AI";
  $("homeAccountBtn").textContent = "Sign in";
}
function renderAccountPanel() {
  const signedIn = Boolean(currentUser);
  accountSignedIn.hidden = !signedIn;
  accountForm.hidden = signedIn;
  if (signedIn) {
    accountTitle.textContent = "Your Yefsa AI account";
    accountDescription.textContent = "Your conversations and saved memories are synced to your account. Yefsa AI can also save useful, non-sensitive details from your chats.";
    accountUserLabel.textContent = `${currentUser.full_name || currentUser.name} · ${currentUser.email}`;
  } else {
    accountTitle.textContent = accountMode === "register" ? "Create your account" : "Sign in to sync";
    accountDescription.textContent = accountMode === "register"
      ? "Create an account if you want cloud-saved conversations and memories. You can also keep chatting without an account."
      : "An account is optional. You can close this window and chat for free without signing in.";
    nameField.hidden = accountMode !== "register";
    $("accountName").required = accountMode === "register";
    $("accountPassword").autocomplete = accountMode === "register" ? "new-password" : "current-password";
    accountSubmit.textContent = accountMode === "register" ? "Create account" : "Sign in";
    switchAccountMode.textContent = accountMode === "register" ? "Already have an account? Sign in" : "Create a new account";
  }
}
function appendInlineMarkdown(parent, source) {
  // Safe inline Markdown renderer: creates DOM nodes and never injects raw HTML.
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|~~[^~\n]+~~|\[[^\]]+\]\((?:https?:\/\/)[^)]+\))/g;
  let last = 0;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > last) {
      parent.appendChild(document.createTextNode(source.slice(last, match.index)));
    }

    const token = match[0];
    let node = null;

    if (token.startsWith("`")) {
      node = document.createElement("code");
      node.textContent = token.slice(1, -1);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      node = document.createElement("strong");
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("~~")) {
      node = document.createElement("del");
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("*") || token.startsWith("_")) {
      node = document.createElement("em");
      node.textContent = token.slice(1, -1);
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        node = document.createElement("a");
        node.textContent = linkMatch[1];
        node.href = linkMatch[2];
        node.target = "_blank";
        node.rel = "noopener noreferrer";
      }
    }

    if (node) parent.appendChild(node);
    else parent.appendChild(document.createTextNode(token));
    last = pattern.lastIndex;
  }

  if (last < source.length) {
    parent.appendChild(document.createTextNode(source.slice(last)));
  }
}

function renderMarkdown(container, markdown) {
  // Normalize common line-break tags emitted by some models without allowing arbitrary HTML.
  const source = String(markdown ?? "").replace(/<br\s*\/?\s*>/gi, "\n").replace(/\r\n?/g, "\n");
  const lines = source.split("\n");
  let i = 0;
  let paragraph = [];

  function flushParagraph() {
    if (!paragraph.length) return;
    const p = document.createElement("p");
    appendInlineMarkdown(p, paragraph.join(" "));
    container.appendChild(p);
    paragraph = [];
  }

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      flushParagraph();
      i++;
      continue;
    }

    const fence = line.match(/^\s*```(\w*)\s*$/);
    if (fence) {
      flushParagraph();
      i++;
      const codeLines = [];
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.appendChild(code);
      container.appendChild(pre);
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flushParagraph();
      const h = document.createElement(`h${heading[1].length}`);
      appendInlineMarkdown(h, heading[2]);
      container.appendChild(h);
      i++;
      continue;
    }

    if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
      flushParagraph();
      container.appendChild(document.createElement("hr"));
      i++;
      continue;
    }

    // GitHub-flavoured Markdown table: header row followed by a separator row.
    const splitTableRow = (value) => {
      let row = value.trim();
      if (row.startsWith("|")) row = row.slice(1);
      if (row.endsWith("|")) row = row.slice(0, -1);
      return row.split(/\|/).map(cell => cell.replace(/\\\|/g, "|").trim());
    };
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
      flushParagraph();
      const headers = splitTableRow(line);
      i += 2; // consume header and alignment separator
      const tableWrap = document.createElement("div");
      tableWrap.className = "markdown-table-wrap";
      const table = document.createElement("table");
      table.className = "markdown-table";
      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");
      headers.forEach(value => {
        const th = document.createElement("th");
        appendInlineMarkdown(th, value);
        headerRow.appendChild(th);
      });
      thead.appendChild(headerRow);
      table.appendChild(thead);
      const tbody = document.createElement("tbody");
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        const cells = splitTableRow(lines[i]);
        const tr = document.createElement("tr");
        headers.forEach((_, index) => {
          const td = document.createElement("td");
          appendInlineMarkdown(td, cells[index] || "");
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
        i++;
      }
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      container.appendChild(tableWrap);
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      const blockquote = document.createElement("blockquote");
      const q = document.createElement("p");
      appendInlineMarkdown(q, quote[1]);
      blockquote.appendChild(q);
      container.appendChild(blockquote);
      i++;
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph();
      const list = document.createElement(unordered ? "ul" : "ol");
      while (i < lines.length) {
        const itemMatch = lines[i].match(unordered ? /^\s*[-*+]\s+(.+)$/ : /^\s*\d+[.)]\s+(.+)$/);
        if (!itemMatch) break;
        const li = document.createElement("li");
        appendInlineMarkdown(li, itemMatch[1]);
        list.appendChild(li);
        i++;
      }
      container.appendChild(list);
      continue;
    }

    paragraph.push(line.trim());
    i++;
  }

  flushParagraph();
}

function addMessage(text, sender) {
  const el = document.createElement("div");
  const isUser = sender === "user";
  el.className = `message ${isUser ? "user" : "bot"}`;
  if (isUser) el.textContent = String(text ?? "");
  else renderMarkdown(el, text);
  chatBox.appendChild(el);
  requestAnimationFrame(() => { window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" }); updateScrollLatestButton(); });
  return el;
}
function renderMessages(messages) {
  // chats saved earlier still hold the old greeting
  messages = messages.map(m => m.text === OLD_FIRST_MESSAGE ? { ...m, text: FIRST_MESSAGE } : m);
  chatBox.innerHTML = "";
  for (const item of messages || []) {
    const role = item.role === "user" || item.sender === "user" ? "user" : "bot";
    addMessage(item.text ?? item.content ?? "", role);
  }
  requestAnimationFrame(() => { window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" }); updateScrollLatestButton(); });
}
function makeGuestChat() {
  const id = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const chat = {
    id,
    title: "New chat",
    updated_at: new Date().toISOString(),
    messages: [{ role: "assistant", text: FIRST_MESSAGE }]
  };
  guestConversations.unshift(chat);
  activeGuestChatId = id;
  activeConversationId = null;
  saveGuestChats();
  renderMessages(chat.messages);
  renderHistory();
  return chat;
}
function activeGuestChat() {
  return guestConversations.find(c => c.id === activeGuestChatId) || null;
}
function openChatScreen() {
  homeScreen.hidden = true;
  chatScreen.hidden = false;
  hideAccount();
  userInput.focus();
  updateScrollLatestButton();
}
async function loadCloudConversation(id) {
  return withDataLoading("Loading conversation...", async () => {
  const result = await api(`/conversations/${encodeURIComponent(id)}`, { method: "GET" });
  const messages = (result.messages || []).map(m => ({
    role: m.role,
    text: m.content ?? m.text ?? ""
  }));
  const item = {
    ...(result.conversation || {}),
    conversation_id: (result.conversation || {}).id ?? id,
    messages
  };
  const index = cloudConversations.findIndex(c => String(c.id ?? c.conversation_id) === String(id));
  if (index >= 0) cloudConversations[index] = { ...cloudConversations[index], ...item };
  else cloudConversations.unshift(item);
  activeConversationId = item.conversation_id;
  renderMessages(messages);
  renderHistory();
  return item;
  });
}
async function loadCloudConversations(preferredId = null) {
  return withDataLoading("Fetching your saved conversations...", async () => {
  const result = await api("/conversations", { method: "GET" });
  cloudConversations = result.conversations || [];
  if (!cloudConversations.length) {
    activeConversationId = null;
    renderMessages([{ role: "assistant", text: FIRST_MESSAGE }]);
    renderHistory();
    return;
  }
  const selected = cloudConversations.find(c => String(c.id ?? c.conversation_id) === String(preferredId))
    || cloudConversations[0];
  await loadCloudConversation(selected.id ?? selected.conversation_id);
  });
}
function renderHistory() {
  historyList.innerHTML = "";
  const list = currentUser ? cloudConversations : guestConversations;
  if (!list.length) {
    historyList.textContent = "Your conversations will appear here.";
    return;
  }
  list.forEach(c => {
    const row = document.createElement("div");
    row.className = "history-row";

    const openBtn = document.createElement("button");
    openBtn.className = "history-item history-open-btn";
    openBtn.type = "button";
    openBtn.textContent = c.title || "New chat";
    openBtn.addEventListener("click", async () => {
      historyPanel.hidden = true;
      if (currentUser) {
        try { await loadCloudConversation(c.id ?? c.conversation_id); }
        catch (error) { addMessage(error.message, "bot"); }
      } else {
        activeGuestChatId = c.id;
        activeConversationId = null;
        renderMessages(c.messages || []);
      }
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "history-delete-btn";
    deleteBtn.type = "button";
    deleteBtn.textContent = "Delete";
    deleteBtn.setAttribute("aria-label", `Delete conversation: ${c.title || "New chat"}`);
    deleteBtn.addEventListener("click", async () => {
      const conversationId = c.id ?? c.conversation_id;
      if (!confirm("Delete this conversation permanently? This cannot be undone.")) return;
      deleteBtn.disabled = true;
      deleteBtn.textContent = "Deleting...";
      try {
        if (currentUser) {
          await withDataLoading("Deleting conversation...", () =>
            api(`/conversations/${encodeURIComponent(conversationId)}`, { method: "DELETE" })
          );
          cloudConversations = cloudConversations.filter(item =>
            String(item.id ?? item.conversation_id) !== String(conversationId)
          );
          if (String(activeConversationId) === String(conversationId)) {
            activeConversationId = null;
            if (cloudConversations.length) {
              await loadCloudConversation(cloudConversations[0].id ?? cloudConversations[0].conversation_id);
            } else {
              renderMessages([{ role: "assistant", text: "Conversation deleted. Start a new chat whenever you're ready." }]);
            }
          }
        } else {
          guestConversations = guestConversations.filter(item => item.id !== conversationId);
          saveGuestChats();
          if (activeGuestChatId === conversationId) {
            activeGuestChatId = null;
            if (guestConversations.length) {
              activeGuestChatId = guestConversations[0].id;
              renderMessages(guestConversations[0].messages || []);
            } else {
              makeGuestChat();
            }
          }
        }
        renderHistory();
      } catch (error) {
        deleteBtn.disabled = false;
        deleteBtn.textContent = "Delete";
        alert(`Couldn't delete this conversation: ${error.message}`);
      }
    });

    row.append(openBtn, deleteBtn);
    historyList.appendChild(row);
  });
}
async function refreshAccount() {
  if (!token) { currentUser = null; setGreeting(); return; }
  try {
    const result = await api("/auth/me", { method: "GET" });
    currentUser = result.user;
    await loadCloudConversations();
  } catch (error) {
    setToken("");
    currentUser = null;
    console.warn("Account session could not be restored:", error.message);
  }
  setGreeting();
}

$("openYefsaAiBtn").addEventListener("click", () => {
  if (currentUser) {
    if (!cloudConversations.length) loadCloudConversations().catch(e => addMessage(e.message, "bot"));
  } else if (!activeGuestChat()) {
    makeGuestChat();
  }
  openChatScreen();
});
$("homeAccountBtn").addEventListener("click", showAccount);
$("accountMenuBtn").addEventListener("click", () => { $("dropdownMenu").hidden = true; showAccount(); });
$("closeAccountBtn").addEventListener("click", hideAccount);
$("closeAccountGuest").addEventListener("click", hideAccount);
$("closeComingSoonBtn").addEventListener("click", hideAccount);
switchAccountMode.addEventListener("click", () => {
  accountMode = accountMode === "login" ? "register" : "login";
  accountError.textContent = "";
  renderAccountPanel();
});
accountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  accountError.textContent = "";
  accountSubmit.disabled = true;
  const payload = { email: $("accountEmail").value.trim(), password: $("accountPassword").value };
  if (accountMode === "register") payload.name = $("accountName").value.trim();
  showDataLoading(accountMode === "register" ? "Creating your account..." : "Signing in and fetching your data...");
  try {
    const result = await api(accountMode === "register" ? "/auth/register" : "/auth/login", {
      method: "POST", body: JSON.stringify(payload)
    });
    setToken(result.token);
    currentUser = result.user;
    await loadCloudConversations();
    setGreeting();
    renderAccountPanel();
    openChatScreen();
  } catch (error) {
    accountError.textContent = error.message;
  } finally {
    hideDataLoading();
    accountSubmit.disabled = false;
  }
});
$("signOutBtn").addEventListener("click", () => {
  accountMode = "login";
  setToken("");
  currentUser = null;
  cloudConversations = [];
  activeConversationId = null;
  activeGuestChatId = guestConversations[0]?.id || null;
  setGreeting();
  renderAccountPanel();
  hideAccount();
  homeScreen.hidden = false;
  chatScreen.hidden = true;
});
$("backHomeFromChatBtn").addEventListener("click", () => {
  chatScreen.hidden = true;
  homeScreen.hidden = false;
});
$("menuBtn").addEventListener("click", () => {
  $("dropdownMenu").hidden = !$("dropdownMenu").hidden;
});
document.addEventListener("click", e => {
  if (!e.target.closest(".menu-container")) $("dropdownMenu").hidden = true;
});
$("newChatBtn").addEventListener("click", () => {
  $("dropdownMenu").hidden = true;
  if (currentUser) {
    activeConversationId = null;
    activeGuestChatId = null;
    renderMessages([{ role: "assistant", text: FIRST_MESSAGE }]);
  } else {
    makeGuestChat();
  }
  userInput.focus();
});
$("historyBtn").addEventListener("click", async () => {
  $("dropdownMenu").hidden = true;
  if (currentUser) {
    try { await loadCloudConversations(activeConversationId); }
    catch (e) { addMessage(e.message, "bot"); return; }
  }
  renderHistory();
  historyPanel.hidden = false;
});
$("closeHistoryBtn").addEventListener("click", () => historyPanel.hidden = true);
$("memoriesBtn").addEventListener("click", async () => {
  $("dropdownMenu").hidden = true;
  if (!currentUser) {
    showAccount();
    return;
  }
  try {
    const result = await withDataLoading("Fetching your saved memories...", () => api("/memory", { method: "GET" }));
    const list = $("memoriesList");
    list.innerHTML = "";
    if (!(result.memories || []).length) list.textContent = "No saved memories yet. In chat, type: Remember that ...";
    (result.memories || []).forEach(memory => {
      const row = document.createElement("div");
      row.className = "history-item";
      const content = document.createElement("span");
      content.textContent = memory.content ?? memory.memory_text ?? "";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.style.cssText = "float:right;margin-left:10px;background:#7f1d1d;color:white;border:0;border-radius:6px;padding:5px 8px";
      remove.addEventListener("click", async () => {
        try {
          await api(`/memory/${memory.id ?? memory.memory_id}`, { method: "DELETE" });
          row.remove();
        } catch (err) { alert(err.message); }
      });
      row.append(content, remove);
      list.appendChild(row);
    });
    $("memoriesPanel").hidden = false;
  } catch (error) { addMessage(error.message, "bot"); }
});
$("closeMemoriesBtn").addEventListener("click", () => $("memoriesPanel").hidden = true);
$("deleteChatBtn").addEventListener("click", async () => {
  $("dropdownMenu").hidden = true;
  if (currentUser) {
    if (!activeConversationId) return;
    if (!confirm("Delete this conversation permanently from your Yefsa AI account?")) return;
    try {
      await api(`/conversations/${activeConversationId}`, { method: "DELETE" });
      cloudConversations = cloudConversations.filter(c => String(c.id ?? c.conversation_id) !== String(activeConversationId));
      activeConversationId = null;
      renderHistory();
      renderMessages([{ role: "assistant", text: "Conversation deleted. Start a new chat whenever you're ready." }]);
    } catch (e) { addMessage(e.message, "bot"); }
  } else {
    const chat = activeGuestChat();
    if (!chat) return;
    guestConversations = guestConversations.filter(c => c.id !== chat.id);
    activeGuestChatId = null;
    saveGuestChats();
    makeGuestChat();
  }
});

async function sendMessage() {
  const message = userInput.value.trim();
  if (!message || sending) return;
  if (!currentUser && !activeGuestChat()) makeGuestChat();

  const guestChat = currentUser ? null : activeGuestChat();
  const rememberMatch = message.match(/^(?:please\s+)?remember(?:\s+that)?\s*[:,-]?\s+(.+)/i);

  if (rememberMatch && currentUser) {
    sending = true;
    sendBtn.disabled = true;
    userInput.value = "";
    addMessage(message, "user");

    try {
      await api("/memory", {
        method: "POST",
        body: JSON.stringify({ memory: rememberMatch[1].trim() })
      });
      addMessage("Saved to your Yefsa AI cloud memory.", "bot");
    } catch (error) {
      addMessage(`I couldn't save that memory: ${error.message}`, "bot");
    } finally {
      sending = false;
      sendBtn.disabled = false;
      userInput.focus();
    }
    return;
  }

  sending = true;
  sendBtn.disabled = true;
  userInput.value = "";

  const targetMessages = currentUser ? null : guestChat.messages;
  if (targetMessages) {
    targetMessages.push({ role: "user", text: message });
    guestChat.title = guestChat.title === "New chat" ? message.slice(0, 55) : guestChat.title;
    guestChat.updated_at = new Date().toISOString();
    saveGuestChats();
  }

  addMessage(message, "user");
  const typing = addMessage("Typing...", "bot");
  typing.classList.add("typing");

  try {
    let result;

    if (currentUser) {
      result = await api("/chat", {
        method: "POST",
        body: JSON.stringify({ message, conversation_id: activeConversationId })
      });

      activeConversationId = result.conversation_id;
      const conversation = await loadCloudConversation(activeConversationId);
      typing.remove();

      // Normally the saved conversation includes the new assistant reply.
      // Keep a fallback in case the server returns an empty message list.
      if (!conversation.messages.length && result.reply) {
        addMessage(result.reply, "bot");
      }
    } else {
      const history = guestChat.messages
        .filter(item => item.role === "user" || item.role === "assistant")
        .map(item => ({
          role: item.role,
          content: item.text ?? item.content ?? ""
        }));

      result = await api("/chat", {
        method: "POST",
        body: JSON.stringify({ message, history })
      });

      // Replace the temporary typing indicator with the formatted AI reply.
      typing.replaceChildren();
      typing.classList.remove("typing");
      renderMarkdown(typing, result.reply);

      guestChat.messages.push({ role: "assistant", text: result.reply });
      guestChat.updated_at = new Date().toISOString();
      saveGuestChats();
      renderHistory();
    }
  } catch (error) {
    // The indicator may have been detached when a cloud conversation reloaded.
    if (typing.isConnected) {
      typing.classList.remove("typing");
      typing.textContent = error.message;
    } else {
      addMessage(error.message, "bot");
    }

    if (targetMessages) {
      targetMessages.push({
        role: "assistant",
        text: `Sorry, I couldn't respond: ${error.message}`
      });
      saveGuestChats();
    }
  } finally {
    sending = false;
    sendBtn.disabled = false;
    userInput.focus();
  }
}
$("scrollLatestBtn").addEventListener("click", () => scrollToLatest(true));
window.addEventListener("scroll", updateScrollLatestButton, { passive: true });
window.addEventListener("resize", updateScrollLatestButton);
sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});


// PWA installation reminder. Browsers require a user gesture before showing
// their native install prompt, so the reminder itself is custom UI.
let deferredInstallPrompt = null;
let installReminderTimer = null;
let installReminderRetry = null;

function isYefsaAppInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
}
function hideInstallReminder() {
  $("installReminder").hidden = true;
}
function scheduleInstallReminder(delay = 10000) {
  if (installReminderTimer) clearTimeout(installReminderTimer);
  if (isYefsaAppInstalled()) return;
  installReminderTimer = setTimeout(() => {
    if (!isYefsaAppInstalled()) $("installReminder").hidden = false;
  }, delay);
}
function closeInstallReminderAndRetry() {
  hideInstallReminder();
  scheduleInstallReminder(10000);
}
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  if (installReminderTimer) clearTimeout(installReminderTimer);
  if (installReminderRetry) clearTimeout(installReminderRetry);
  hideInstallReminder();
});
$("installAppBtn").addEventListener("click", async () => {
  // The native browser install sheet can only be opened when the browser
  // has supplied beforeinstallprompt, and this click is the required gesture.
  const installEvent = deferredInstallPrompt;
  if (!installEvent) {
    $("installReminderText").textContent =
      "App installation is not available in this browser right now.";
    $("installAppBtn").hidden = true;
    setTimeout(() => {
      $("installAppBtn").hidden = false;
      closeInstallReminderAndRetry();
    }, 2200);
    return;
  }

  deferredInstallPrompt = null;
  try {
    installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice?.outcome === "accepted") {
      hideInstallReminder();
      if (installReminderTimer) clearTimeout(installReminderTimer);
    } else {
      closeInstallReminderAndRetry();
    }
  } catch (error) {
    console.warn("App installation prompt could not be opened:", error);
    $("installReminderText").textContent =
      "App installation could not be started. Please try again later.";
    closeInstallReminderAndRetry();
  }
});
$("laterInstallBtn").addEventListener("click", closeInstallReminderAndRetry);
$("closeInstallReminder").addEventListener("click", closeInstallReminderAndRetry);

// Restore account sessions when available. Guests can still start chatting immediately.
(async function start() {
  if (!isYefsaAppInstalled() && !EMBED) scheduleInstallReminder(10000);
  const oldChats = localStorage.getItem(LEGACY_CONVERSATIONS_KEY);
  const oldMemories = localStorage.getItem(LEGACY_MEMORY_KEY);
  if (oldChats || oldMemories) console.info("Existing legacy device-only Yefsa AI data was left untouched.");

  token = localStorage.getItem(TOKEN_KEY) || "";
  currentUser = null;
  setGreeting();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(err => console.warn("Service worker registration failed:", err));
  }

  if (token) await withDataLoading("Restoring your account and fetching your data...", () => refreshAccount());

  if (currentUser) {
    homeScreen.hidden = true;
    chatScreen.hidden = false;
    renderAccountPanel();
    userInput.focus();
  } else {
    homeScreen.hidden = false;
    chatScreen.hidden = true;
    if (guestConversations.length) {
      activeGuestChatId = guestConversations[0].id;
      renderMessages(guestConversations[0].messages || []);
    }
    if (OPEN_CHAT) {
      if (!activeGuestChat()) makeGuestChat();
      openChatScreen();
    }
  }
})();
