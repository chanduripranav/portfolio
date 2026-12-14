/*
 * Public frontend settings. Never put an API key in this file.
 *
 * chatEndpoint: the deployed Cloudflare Worker, used everywhere the site is hosted.
 * localChatEndpoint: used instead only when the page itself is served from
 *   localhost or 127.0.0.1, for development with `wrangler dev`.
 * Leave both empty to run the chatbot on its scripted answers only.
 */
window.PORTFOLIO_CONFIG = {
  chatEndpoint: "https://pranava-ai.chanduripranav.workers.dev/api/chat",
  localChatEndpoint: "http://127.0.0.1:8787/api/chat",
};
