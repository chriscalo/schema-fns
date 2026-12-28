// What can go wrong when an entity is saved, besides a value that's wrong

/** Someone else changed the same entity first, so nothing was saved. */
export class ChangedElsewhereError extends Error {
  name = "ChangedElsewhereError";
  expose = true;
  
  constructor(newer, message = "Someone else changed this first.") {
    super(message);
    this.newer = newer;
  }
};

export class NotFoundError extends Error {
  name = "NotFoundError";
  expose = true;
  
  constructor(message = "This doesn't exist. It may have been deleted.") {
    super(message);
  }
};

/** It may or may not have been saved. It's safe to save it again. */
export class NoReplyError extends Error {
  name = "NoReplyError";
  
  constructor(message = "No reply came. Try saving again.") {
    super(message);
  }
};
