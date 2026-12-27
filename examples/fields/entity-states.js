// The smallest version of an entity that knows which state it's in. It keeps
// its values, the record it started from, and what was submitted. Its state is
// worked out from those, so it can't contradict them.

import { randomUUID } from "node:crypto";

export class Entity {
  #check;
  #hashOf;
  #defaults;
  #saved;
  #submission = null;
  #refusal = null;
  #isDeleted = false;
  #newer = null;
  
  /**
   * `check` returns a list of what's wrong with some values, and `hashOf` makes
   * their hash.
   */
  constructor({ check, hashOf, defaults, saved }) {
    this.#check = check;
    this.#hashOf = hashOf;
    this.#defaults = defaults;
    this.#saved = saved ?? null;
    this.values = { ...this.#start };
  }
  
  get #start() {
    return this.#saved?.record ?? this.#defaults;
  }
  
  /** The record that the store last sent, and the hash that came with it. */
  get saved() {
    return this.#saved;
  }
  
  /** The hash of the values as they are now. */
  get hash() {
    return this.#hashOf(this.values);
  }
  
  get isChanged() {
    return !isSame(this.values, this.#start);
  }
  
  get errors() {
    const isStillRefused =
      this.#refusal && isSame(this.#refusal.values, this.values);
    const refusals = isStillRefused ? [this.#refusal.message] : [];
    return [...this.#check(this.values), ...refusals];
  }
  
  get state() {
    if (this.#isDeleted) return "deleted";
    if (this.#submission?.isLost) return "unconfirmed";
    if (this.#submission) return "submitting";
    if (this.#newer) return "out of date";
    if (!this.isChanged) return this.#saved ? "saved" : "empty";
    return this.errors.length > 0 ? "has errors" : "ready";
  }
  
  /**
   * Returns what to send. After a lost reply, that's the same submission with
   * the same ID, so the server can tell that it isn't a second one.
   */
  submit(operation = this.#saved ? "update" : "create") {
    if (this.state === "submitting") throw new Error("Already submitting");
    if (this.state === "out of date") {
      throw new Error("Start from the newer record first");
    }
    if (this.state === "unconfirmed") {
      this.#submission.isLost = false;
    } else {
      if (operation !== "delete" && this.errors.length > 0) {
        throw new Error("Can't submit with errors");
      }
      const values = { ...this.values };
      this.#submission = {
        id: randomUUID(),
        operation,
        values,
        startedFrom: this.#saved?.hash ?? null,
        isLost: false,
      };
    }
    const { isLost, ...toSend } = this.#submission;
    return toSend;
  }
  
  /** The store did it. Keeps anything that was typed in the meantime. */
  succeed(saved) {
    const { operation, values: submitted } = this.#submission;
    this.#submission = null;
    if (operation === "delete") {
      this.#isDeleted = true;
      return;
    }
    const typedSince = Object.entries(this.values)
      .filter(([ name, value ]) => value !== submitted[name]);
    this.#saved = saved;
    this.values = { ...saved.record, ...Object.fromEntries(typedSince) };
  }
  
  /** The store refused it, because the record has changed since the start. */
  refuseAsOutOfDate(newer) {
    this.#newer = newer;
    this.#submission = null;
  }
  
  /** The record and hash in the store now, while this is out of date. */
  get newer() {
    return this.#newer;
  }
  
  /** The fields that were changed in the store since this started. */
  get changedElsewhere() {
    if (!this.#newer) return [];
    const { record } = this.#newer;
    return Object.keys(this.#start)
      .filter((name) => record[name] !== this.#start[name]);
  }
  
  /** Starts again from the newer record, and keeps what was changed here. */
  startFromNewer() {
    const changedHere = Object.entries(this.values)
      .filter(([ name, value ]) => value !== this.#start[name]);
    this.#saved = this.#newer;
    this.#newer = null;
    this.values = { ...this.#start, ...Object.fromEntries(changedHere) };
  }
  
  /** The store refused it, such as when a name is already taken. */
  refuse(message) {
    this.#refusal = { message, values: this.#submission.values };
    this.#submission = null;
  }
  
  /** No reply came, so it may or may not have been saved. */
  loseReply() {
    this.#submission.isLost = true;
  }
}

function isSame(record, other) {
  return JSON.stringify(record) === JSON.stringify(other);
}
