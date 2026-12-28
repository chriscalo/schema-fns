import { NoReplyError } from "./errors.js";

/**
 * Carries calls to the server and replies back: `rpc.Account.get("1")` calls the
 * service named Account. It doesn't look inside a call or a reply. `send` takes
 * text and returns text, or throws when no reply comes.
 */
export function createRPC(send, path = []) {
  return new Proxy(call, {
    get: (target, name) => createRPC(send, [...path, name]),
  });
  
  async function call(...args) {
    const reply = await askServer(JSON.stringify({ path, args }));
    const { ok, value, error } = JSON.parse(reply);
    if (ok) return value;
    throw Object.assign(new Error(error.message), error);
  }
  
  async function askServer(text) {
    try {
      return await send(text);
    } catch {
      throw new NoReplyError();
    }
  }
};

export function createServer(services) {
  return async function receive(text) {
    const { path: [ service, name ], args: [ input ] } = JSON.parse(text);
    const { ok, value, error } = await services[service][name](input);
    return JSON.stringify(ok ? { ok, value } : { ok, error: toPlain(error) });
  };
};

/** Calls the same services without a server, for code that runs beside them. */
export function callDirectly(services) {
  return Object.fromEntries(
    Object.entries(services).map(([ service, operations ]) => {
      return [service, Object.fromEntries(
        Object.entries(operations).map(([ name, run ]) => [name, unwrap(run)]),
      )];
    }),
  );
};

function unwrap(run) {
  return async function call(input) {
    const { ok, value, error } = await run(input);
    if (ok) return value;
    throw error;
  };
}

function toPlain(error) {
  const { name, message, ...rest } = error;
  return { name, message, ...rest };
}
