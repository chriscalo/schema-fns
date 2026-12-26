import { Field } from "#/model.js";
import { id, money } from "./checks.js";

export class MoneyField extends Field {
  constructor(options) {
    super(options, money());
  }
};

/** The ID of some other record, such as the account a goal belongs to. */
export class ReferenceField extends Field {
  constructor(options) {
    super(options, id());
  }
};
