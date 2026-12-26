import { reactive, computed } from "vue";

/**
 * A form for one operation on a model. The model says which fields the form
 * has, what each input accepts, and what's wrong.
 */
export function useModelForm({ model, operation, record = {}, submit }) {
  const fields = model.fieldsFor(operation);
  const saved = Object.fromEntries(fields.map((field) => {
    return [field.name, record[field.name] ?? field.defaultValue ?? ""];
  }));
  const data = reactive({ ...saved });
  const status = reactive({ isTouched: false, serverErrors: [] });
  
  const errors = computed(function listErrors() {
    const result = model.schemaFor(operation).validate({ ...data });
    return [...(result.errors ?? []), ...status.serverErrors];
  });
  
  return reactive({
    data,
    isChanged: computed(() => !model.isSameRecord(data, saved)),
    isValid: computed(() => errors.value.length === 0),
    input,
    error,
    submit: submitForm,
  });
  
  /** The attributes for a field's `<input>`, all from the model. */
  function input(name) {
    const { type, maxLength, minimum, maximum, decimalPlaces, ...field } =
      model.fields[name];
    return {
      name,
      type: { string: "text", number: "number", date: "date" }[type],
      required: field.labels.includes("required"),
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
    
    const { value: input } = model.schemaFor(operation).validate({ ...data });
    const result = await submit(input);
    if (!result.ok) {
      status.serverErrors = result.error.errors ?? [result.error];
    }
    return result;
  }
};
