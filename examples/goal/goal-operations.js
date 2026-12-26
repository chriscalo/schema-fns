import { operation, validateWithSchema } from "./operation.js";

/** Every operation on a goal. The rules are in the model. */
export function createGoalOperations({ Goal, database, today }) {
  return {
    create: operation(
      validateWithSchema(Goal.createSchema, { expose: true }),
      saveNewGoal,
      validateWithSchema(Goal.outputSchema),
    ),
    
    get: operation(
      findGoal,
      validateWithSchema(Goal.outputSchema),
    ),
    
    update: operation(
      validateWithSchema(Goal.updateSchema, { expose: true }),
      replaceFields,
      saveGoal,
      validateWithSchema(Goal.outputSchema),
    ),
    
    patch: operation(
      validateWithSchema(Goal.patchSchema, { expose: true }),
      changeFields,
      saveGoal,
      validateWithSchema(Goal.outputSchema),
    ),
  };
  
  async function saveNewGoal(goal) {
    return await database.insert({ ...goal, createdOn: today() });
  }
  
  async function findGoal(id) {
    const row = await database.find(id);
    if (!row) throw new NotFoundError("goal");
    return Goal.from(row);
  }
  
  async function replaceFields(input) {
    const goal = await findGoal(input.id);
    return exposeErrors(() => goal.update(input));
  }
  
  async function changeFields(changes) {
    const goal = await findGoal(changes.id);
    return exposeErrors(() => goal.patch(changes));
  }
  
  async function saveGoal(goal) {
    return await database.replace(goal);
  }
};

export class NotFoundError extends Error {
  name = "NotFoundError";
  expose = true;
  
  constructor(kind) {
    super(`This ${kind} doesn't exist. It may have been deleted.`);
  }
};

// The caller's change can break a rule with a field that they didn't send.
function exposeErrors(change) {
  try {
    return change();
  } catch (error) {
    error.expose = true;
    throw error;
  }
}
