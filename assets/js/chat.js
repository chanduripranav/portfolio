/* PranavaAI chat: Gemini through the Cloudflare Worker, with a labelled offline fallback. */
(function () {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const panel = byId("pranava-ai-panel");
  const toggleButton = byId("pranava-ai-toggle");
  if (!panel || !toggleButton) return;

  const closeButton = byId("pranava-ai-panel-close");
  const resetButton = byId("pranava-ai-reset");
  const messages = byId("pranava-ai-messages");
  const chips = byId("pranava-ai-chips");
  const chipsToggle = byId("pranava-ai-chips-toggle");
  const form = byId("pranava-ai-form");
  const input = byId("pranava-ai-input");
  const sendButton = byId("pranava-ai-send");
  const status = byId("pranava-ai-status");

  const config = window.PORTFOLIO_CONFIG || {};
  const fallback = window.PORTFOLIO_FALLBACK;
  const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
  const endpoint = (isLocal && config.localChatEndpoint) || config.chatEndpoint || "";

  // Same limits as backend/src/validation.js.
  const MAX_MESSAGE_CHARS = 600;
  const MAX_HISTORY = 10;
  const MAX_HISTORY_ITEM_CHARS = 4000;
  const CLIENT_TIMEOUT_MS = 25000;
  const LINK_HOSTS = new Set(["github.com", "www.linkedin.com", "chanduripranav.github.io"]);

  const GREETING =
    "Hi! I'm PranavaAI, Pranava's AI portfolio assistant. Ask me about his experience, research, projects or skills.";
  const REASONS = {
    rate_limited: "Too many messages in a short time. AI replies resume in about a minute.",
    daily_limit: "The AI assistant has reached its daily limit.",
    quota_exhausted: "The AI service has reached its usage limit.",
    upstream_timeout: "The AI service took too long to respond.",
    timeout: "The AI service took too long to respond.",
  };
  const DEFAULT_REASON = "The AI service is unavailable right now.";

  let history = []; // Kept in memory only, so it disappears on reload.
  let pending = null; // { controller } while a reply is loading.
  let started = false;

  /* ---- Safe rendering: text nodes and a small set of elements, never innerHTML ---- */

  function safeHref(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (url.protocol === "mailto:" || url.protocol === "tel:") return url.href;
    return url.protocol === "https:" && LINK_HOSTS.has(url.hostname) ? url.href : null;
  }

  function appendLink(parent, label, target) {
    const href = safeHref(target);
    if (!href) {
      parent.append(label);
      return;
    }
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (href.startsWith("https:")) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    parent.append(link);
  }

  function appendInline(parent, text) {
    const token =
      /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s<>()[\]]+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
    let last = 0;
    for (const match of text.matchAll(token)) {
      parent.append(text.slice(last, match.index));
      const [whole, bold, label, target, url, email] = match;
      if (bold) {
        const strong = document.createElement("strong");
        appendInline(strong, bold);
        parent.append(strong);
      } else if (label) {
        appendLink(parent, label, target);
      } else if (url) {
        const clean = url.replace(/[.,;:!?*]+$/, "");
        appendLink(parent, clean, clean);
        parent.append(url.slice(clean.length));
      } else {
        appendLink(parent, email, `mailto:${email}`);
      }
      last = match.index + whole.length;
    }
    parent.append(text.slice(last));
  }

  function renderMarkdown(parent, text) {
    let list = null;
    for (const line of text.split(/\r?\n/)) {
      const item = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (item) {
        const tag = item[1] ? "OL" : "UL";
        if (list?.tagName !== tag) {
          list = document.createElement(tag);
          parent.append(list);
        }
        const li = document.createElement("li");
        appendInline(li, item[2]);
        list.append(li);
      } else if (line.trim()) {
        list = null;
        const paragraph = document.createElement("p");
        appendInline(paragraph, line.trim().replace(/^#{1,6}\s+/, ""));
        parent.append(paragraph);
      }
    }
  }

  function scrollToEnd() {
    messages.scrollTop = messages.scrollHeight;
  }

  function addMessage(text, sender, label) {
    const message = document.createElement("div");
    message.className = `pranava-ai-msg pranava-ai-msg--${sender}`;

    const bubble = document.createElement("div");
    bubble.className = "pranava-ai-msg__bubble";
    if (sender === "user") bubble.textContent = text;
    else renderMarkdown(bubble, text);

    if (label) {
      const tag = document.createElement("span");
      tag.className = "pranava-ai-msg__label";
      tag.textContent = label;
      message.append(tag);
    }
    const time = document.createElement("span");
    time.className = "pranava-ai-msg__time";
    time.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    message.append(bubble, time);
    messages.append(message);
    scrollToEnd();
    return message;
  }

  function addNotice(text) {
    const notice = document.createElement("p");
    notice.className = "pranava-ai-msg pranava-ai-msg--notice";
    notice.textContent = text;
    messages.append(notice);
    scrollToEnd();
  }

  function showTyping() {
    const typing = document.createElement("div");
    typing.className = "pranava-ai-msg pranava-ai-msg--bot";
    const bubble = document.createElement("div");
    bubble.className = "pranava-ai-msg__bubble";
    const dots = document.createElement("div");
    dots.className = "pranava-ai-typing";
    dots.setAttribute("role", "img");
    dots.setAttribute("aria-label", "PranavaAI is typing");
    dots.append(...Array.from({ length: 3 }, () => document.createElement("span")));
    bubble.append(dots);
    typing.append(bubble);
    messages.append(typing);
    scrollToEnd();
    return typing;
  }

  /* ---- State ---- */

  function setMode(basic) {
    panel.classList.toggle("is-basic", basic);
    status.textContent = basic
      ? ""
      : "AI assistant powered by Google Gemini";
  }

  function setPending(value) {
    pending = value;
    panel.classList.toggle("is-pending", Boolean(value));
    messages.setAttribute("aria-busy", String(Boolean(value)));
    sendButton.setAttribute("aria-label", value ? "Stop response" : "Send message");
    chips.querySelectorAll("button").forEach((chip) => {
      chip.disabled = Boolean(value);
    });
  }

  function setChipsOpen(open) {
    chips.classList.toggle("is-collapsed", !open);
    chipsToggle.setAttribute("aria-expanded", String(open));
    chipsToggle.textContent = open ? "Hide suggested questions" : "Show suggested questions";
  }

  function answerOffline(question, reason) {
    setMode(true);
    if (reason) addNotice(`${reason} Here is a scripted answer instead.`);
    addMessage(fallback.answer(question), "bot", "Scripted answer, not AI");
  }

  /* ---- Network ---- */

  class ChatError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  async function askWorker(message, signal) {
    let response;
    let data;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history: history.slice(-MAX_HISTORY) }),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal,
      });
      data = await response.json();
    } catch {
      if (signal.aborted) throw new ChatError(signal.reason === "timeout" ? "timeout" : "cancelled");
      throw new ChatError("network");
    }
    if (!response.ok) throw new ChatError(data?.error?.code || "network", data?.error?.message);
    if (data?.source !== "gemini" || typeof data.reply !== "string" || !data.reply.trim()) {
      throw new ChatError("invalid_response");
    }
    return data;
  }

  async function ask(raw) {
    const question = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!question || pending) return;

    addMessage(question, "user");
    input.value = "";
    setChipsOpen(false);

    if (!endpoint) {
      answerOffline(question);
      return;
    }

    const controller = new AbortController();
    const current = { controller };
    setPending(current);
    const typing = showTyping();
    const timer = setTimeout(() => controller.abort("timeout"), CLIENT_TIMEOUT_MS);

    try {
      const { reply, truncated } = await askWorker(question, controller.signal);
      if (pending !== current) return; // The conversation was cleared.
      typing.remove();
      setMode(false);
      addMessage(reply, "bot");
      if (truncated) addNotice("This reply was cut short. Ask a follow-up for more.");
      history.push(
        { role: "user", content: question },
        { role: "assistant", content: reply.slice(0, MAX_HISTORY_ITEM_CHARS) },
      );
      history = history.slice(-MAX_HISTORY);
    } catch (error) {
      if (pending !== current) return;
      typing.remove();
      if (error.code === "cancelled") {
        addNotice("Response stopped.");
        if (!input.value) input.value = question;
      } else if (error.code === "blocked" || error.code === "invalid_request") {
        addNotice(error.message || "That message couldn't be processed. Please rephrase it.");
      } else {
        answerOffline(question, REASONS[error.code] || DEFAULT_REASON);
      }
    } finally {
      clearTimeout(timer);
      if (pending === current) setPending(null);
    }
  }

  function resetConversation() {
    const active = pending;
    setPending(null);
    active?.controller.abort("cancelled");
    history = [];
    messages.replaceChildren();
    setMode(!endpoint);
    addMessage(GREETING, "bot");
    if (!endpoint) addNotice("AI replies aren't connected, so answers here are scripted.");
    setChipsOpen(true);
    input.value = "";
  }

  /* ---- Panel ---- */

  function setOpen(open) {
    panel.classList.toggle("is-open", open);
    toggleButton.classList.toggle("is-open", open);
    toggleButton.setAttribute("aria-expanded", String(open));
    if (!open) {
      toggleButton.focus();
      return;
    }
    if (!started) {
      started = true;
      resetConversation();
    }
    // Avoid opening the on-screen keyboard over the greeting on touch devices.
    const target = window.matchMedia("(pointer: fine)").matches ? input : panel;
    setTimeout(() => {
      // The visitor may already be typing; leave their focus where it is.
      if (!panel.contains(document.activeElement)) target.focus();
    }, 350);
  }

  fallback.suggestions.forEach((text) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "pranava-ai-chip";
    chip.textContent = text;
    chip.addEventListener("click", () => ask(text));
    chips.append(chip);
  });

  toggleButton.addEventListener("click", () => setOpen(!panel.classList.contains("is-open")));
  closeButton.addEventListener("click", () => setOpen(false));
  resetButton.addEventListener("click", () => {
    resetConversation();
    input.focus();
  });
  chipsToggle.addEventListener("click", () => {
    setChipsOpen(chips.classList.contains("is-collapsed"));
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  // Enter submits the form. While a reply is loading, only the button stops it.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!pending) ask(input.value);
  });
  sendButton.addEventListener("click", (event) => {
    if (!pending || event.detail === 0 && document.activeElement !== sendButton) return;
    event.preventDefault();
    pending.controller.abort("cancelled");
  });
})();
