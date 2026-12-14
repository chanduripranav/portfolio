/**
 * Durable Object holding the strict daily budget: one global counter plus one
 * counter per client. Client addresses are only kept as hashes with a random
 * salt, and everything is deleted by an alarm when the UTC day ends.
 */
export class UsageGuard {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const { client, globalLimit, clientLimit } = await request.json();
    // Serialized, so simultaneous requests cannot share one remaining slot.
    const result = await this.state.blockConcurrencyWhile(() =>
      this.consume(client, globalLimit, clientLimit),
    );
    return Response.json(result);
  }

  async consume(client, globalLimit, clientLimit, now = Date.now()) {
    const { storage } = this.state;
    const day = new Date(now).toISOString().slice(0, 10);
    let meta = await storage.get("meta");
    if (meta?.day !== day) {
      await storage.deleteAll();
      meta = { day, total: 0, salt: crypto.randomUUID() };
      await storage.setAlarm(Date.parse(`${day}T00:00:00Z`) + 86_400_000);
    }

    const key = `client:${await sha256(`${meta.salt}|${client}`)}`;
    const used = (await storage.get(key)) ?? 0;
    if (used >= clientLimit) return { allowed: false, scope: "client" };
    if (meta.total >= globalLimit) return { allowed: false, scope: "global" };

    meta.total += 1;
    await storage.put({ meta, [key]: used + 1 });
    return { allowed: true };
  }

  async alarm() {
    await this.state.storage.deleteAll();
  }
}

async function sha256(text) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
