// A small stand-in for the operation() in Viaticus, so that this example runs
// on its own.

export function operation(...steps) {
  return async function runSteps(input) {
    try {
      let value = input;
      for (const step of steps) {
        value = await step(value);
      }
      return { ok: true, value };
    } catch (error) {
      return { ok: false, error };
    }
  };
};

export function validateWithSchema(schema, { expose = false } = {}) {
  return function validate(input) {
    const { valid, value, error } = schema.validate(input);
    if (valid) return value;
    error.expose = expose;
    throw error;
  };
};
