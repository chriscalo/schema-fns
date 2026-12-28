import { hashOf } from "#/examples/fields/computed-hash.js";
import { ChangedElsewhereError, NotFoundError } from "./errors.js";

/** A model's records, in memory, for a test or a demo. */
export function createMemoryRecords(Model) {
  const records = new Map();
  const submissions = new Map();
  let lastID = 0;
  
  return {
    list: async () => Array.from(records.values(), toMessage),
    get: async (id) => toMessage(find(id)),
    
    async create({ record, metadata }) {
      return once(metadata, () => {
        lastID += 1;
        const saved = { ...record, id: String(lastID) };
        records.set(saved.id, saved);
        return saved.id;
      });
    },
    
    async update({ record, metadata }) {
      return once(metadata, () => {
        requireVersion(record.id, metadata);
        records.set(record.id, { ...find(record.id), ...record });
        return record.id;
      });
    },
    
    async delete({ record, metadata }) {
      once(metadata, () => {
        requireVersion(record.id, metadata);
        records.delete(record.id);
        return record.id;
      });
    },
  };
  
  function once({ submissionID }, action) {
    if (!submissions.has(submissionID)) submissions.set(submissionID, action());
    const record = records.get(submissions.get(submissionID));
    return record && toMessage(record);
  }
  
  function requireVersion(id, { version }) {
    const current = toMessage(find(id));
    if (current.metadata.version !== version) {
      throw new ChangedElsewhereError(current);
    }
  }
  
  function find(id) {
    const record = records.get(id);
    if (!record) throw new NotFoundError();
    return record;
  }
  
  function toMessage(record) {
    const { value } = Model.recordSchema.assert(record);
    const metadata = { version: hashOf(Model, value) };
    return { record: new Model(value).toJSON(), metadata };
  }
};
