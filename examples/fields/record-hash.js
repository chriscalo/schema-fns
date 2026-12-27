// One way to hash a record, with the same result everywhere: SHA-256 of its
// canonical JSON (RFC 8785). It runs the same in Node.js and in a browser.
// 
// It takes a record and never a row, because each database writes a row in its
// own way: Postgres gives an amount as "5000.00", and SQLite gives 5000.

/** The same record always gives the same text, whatever order it's in. */
export function canonicalJSON(record) {
  const names = Object.keys(record).sort();
  const fields = names.map((name) => {
    return `${JSON.stringify(name)}:${JSON.stringify(record[name])}`;
  });
  return `{${fields.join(",")}}`;
};

export async function hashOf(record) {
  const bytes = new TextEncoder().encode(canonicalJSON(record));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return new Uint8Array(hash).toHex();
};
