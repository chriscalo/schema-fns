import { reactive, computed } from "vue";

/**
 * A form for one operation on a model. The model says which fields the form
 * has, what each input accepts, and what's wrong.
 */
export function useModelForm({ model, operation, record = {}, submit }) {
  const { fields } = model.description;
  const schema = model[`${operation}Schema`];
  const names = model.fieldsFor(operation);
  const saved = Object.fromEntries(names.map((name) => {
    return [name, record[name] ?? fields[name].default ?? ""];
  }));
  const data = reactive({ ...saved });
  const status = reactive({ isTouched: false, serverErrors: [] });
  
  const errors = computed(function listErrors() {
    const result = schema.validate({ ...data });
    return [...(result.errors ?? []), ...status.serverErrors];
  });
  
  return reactive({
    data,
    isChanged: computed(() => names.some((name) => data[name] !== saved[name])),
    isValid: computed(() => errors.value.length === 0),
    input,
    error,
    submit: submitForm,
  });
  
  /** The attributes for a field's `<input>`, all from the model. */
  function input(name) {
    const { type, maxLength, minimum, maximum, decimalPlaces, optional } =
      fields[name];
    return {
      name,
      type: type === "boolean" ? "checkbox" : type,
      required: !optional && fields[name].default === undefined,
      maxlength: maxLength,
      min: minimum,
      max: maximum,
      step: decimalPlaces === undefined ? undefined : 10 ** -decimalPlaces,
    };
  }
  
  /** What's wrong with a field, once the person has tried to submit. */
  function error(name) {
    if (!status.isTouched) return undefined;
    return errors.value.find(({ path }) => path[0] === name)?.message;
  }
  
  async function submitForm() {
    status.isTouched = true;
    status.serverErrors = [];
    if (errors.value.length > 0) return;
    
    const { value: input } = schema.validate({ ...data });
    const result = await submit(input);
    if (!result.ok) {
      status.serverErrors = result.error.errors ?? [result.error];
    }
    return result;
  }
};
