// The smallest version of an entity that knows which state it's in. It keeps
// its values, the record it started from, and what was submitted. Its state is
// worked out from those, so it can't contradict them.

import { randomUUID } from "node:crypto";

export class Entity {
  #check;
  #start;
  #hashOf;
  #isSaved;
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
    this.#start = saved ?? defaults;
    this.#hashOf = hashOf;
    this.#isSaved = saved !== undefined;
    this.values = { ...this.#start };
  }
  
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
    if (!this.isChanged) return this.#isSaved ? "saved" : "empty";
    return this.errors.length > 0 ? "has errors" : "ready";
  }
  
  /**
   * Returns what to send. After a lost reply, that's the same submission with
   * the same ID, so the server can tell that it isn't a second one.
   */
  submit(operation = this.#isSaved ? "update" : "create") {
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
        startedFrom: this.#isSaved ? this.#hashOf(this.#start) : null,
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
    this.#start = saved;
    this.#isSaved = true;
    this.values = { ...saved, ...Object.fromEntries(typedSince) };
  }
  
  /** The store refused it, because the record has changed since the start. */
  refuseAsOutOfDate(record) {
    this.#newer = record;
    this.#submission = null;
  }
  
  /** What the store has now, while this is out of date. */
  get newer() {
    return this.#newer;
  }
  
  /** Starts again from the newer record, and keeps what was changed here. */
  startFromNewer() {
    const record = this.#newer;
    const changedHere = Object.entries(this.values)
      .filter(([ name, value ]) => value !== this.#start[name]);
    this.#start = record;
    this.#newer = null;
    this.values = { ...record, ...Object.fromEntries(changedHere) };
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
