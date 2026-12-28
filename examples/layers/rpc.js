import { NoReplyError } from "./errors.js";

/**
 * Carries calls to the server and replies back. It doesn't look inside either
 * one. `send` takes text and returns text, or throws when no reply comes.
 */
export function createRPC(path, send) {
  return new Proxy({}, {
    get(target, name) {
      return async function call(...args) {
        const reply = await askServer(JSON.stringify({ path, name, args }));
        const { ok, value, error } = JSON.parse(reply);
        if (ok) return value;
        throw Object.assign(new Error(error.message), error);
      };
    },
  });
  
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
    const { path, name, args: [ input ] } = JSON.parse(text);
    const { ok, value, error } = await services[path][name](input);
    return JSON.stringify(ok ? { ok, value } : { ok, error: toPlain(error) });
  };
};

function toPlain(error) {
  const { name, message, ...rest } = error;
  return { name, message, ...rest };
}
