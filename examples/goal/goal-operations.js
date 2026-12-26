import { operation, validateWithSchema } from "./operation.js";

/** Every operation on a goal. The model has the rules, and this has the steps. */
export function createGoalOperations({ GoalModel, database, today }) {
  return {
    create: operation(
      validateWithSchema(GoalModel.schemaFor("create"), { expose: true }),
      saveNewGoal,
      validateWithSchema(GoalModel.schemaFor("output")),
    ),
    
    get: operation(
      findGoal,
      validateWithSchema(GoalModel.schemaFor("output")),
    ),
    
    update: operation(
      validateWithSchema(GoalModel.schemaFor("update"), { expose: true }),
      replaceFields,
      saveGoal,
      validateWithSchema(GoalModel.schemaFor("output")),
    ),
    
    patch: operation(
      validateWithSchema(GoalModel.schemaFor("patch"), { expose: true }),
      changeFields,
      saveGoal,
      validateWithSchema(GoalModel.schemaFor("output")),
    ),
  };
  
  async function saveNewGoal(goal) {
    return await database.insert({ ...goal, createdOn: today() });
  }
  
  async function findGoal(id) {
    const goal = await database.find(id);
    if (!goal) throw new NotFoundError("goal");
    return goal;
  }
  
  async function replaceFields(input) {
    const goal = await findGoal(input.id);
    return exposeErrors(() => GoalModel.update(goal, input));
  }
  
  async function changeFields(changes) {
    const goal = await findGoal(changes.id);
    return exposeErrors(() => GoalModel.patch(goal, changes));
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
