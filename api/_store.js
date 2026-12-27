// Small JSON storage for the live chat, in the private Vercel Blob store "anne-live-chat"
// (free within the Hobby plan's Blob allowance). Uses Blob's HTTP API directly: this site has no npm install.
// Each chat is one private JSON file that Blob deletes by itself 1 day after it is created.
const env = process.env;
const token = () => env.BLOB_READ_WRITE_TOKEN || "";
const storeId = () => (token().split("_")[3] || "");
const enabled = () => !!storeId();

async function getJSON(pathname) {
  const r = await fetch(`https://${storeId()}.private.blob.vercel-storage.com/${pathname}?cache=0`, {
    headers: { authorization: `Bearer ${token()}` },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`blob get ${r.status}`);
  return { data: await r.json(), etag: r.headers.get("etag") || "" };
}

async function putJSON(pathname, data, { ifMatch, ttlDays } = {}) {
  const headers = {
    authorization: `Bearer ${token()}`,
    "x-api-version": "13",
    "x-vercel-blob-store-id": storeId(),
    "x-vercel-blob-access": "private",
    "x-add-random-suffix": "0",
    "x-allow-overwrite": "1",
    "x-content-type": "application/json",
    "x-cache-control-max-age": "60",
  };
  if (ifMatch) headers["x-if-match"] = ifMatch;
  if (ttlDays) headers["x-ttl-days"] = String(ttlDays);
  const r = await fetch(`https://vercel.com/api/blob/?pathname=${encodeURIComponent(pathname)}`, { method: "PUT", headers, body: JSON.stringify(data) });
  if (r.status === 412) return { conflict: true };
  if (!r.ok) throw new Error(`blob put ${r.status} ${(await r.text()).slice(0, 200)}`);
  return { ok: true };
}

// Read, change and write back, retrying if someone else wrote in between.
async function update(pathname, fn) {
  for (let i = 0; i < 4; i++) {
    const cur = await getJSON(pathname);
    if (!cur) return null;
    const next = await fn(cur.data);
    if (next === undefined) return cur.data;
    const w = await putJSON(pathname, next, { ifMatch: cur.etag });
    if (!w.conflict) return next;
  }
  throw new Error("blob busy");
}

module.exports = { getJSON, putJSON, update, storeEnabled: enabled };
