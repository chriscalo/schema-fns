import { reactive } from "vue";

/**
 * Everything that a form does for an entity, for any model: getting it, saving
 * it, and saying what a person needs to know when it can't be saved.
 */
export function useEntityForm({ repository, Model, id, start, whenSaved }) {
  const { fields } = Model.describe();
  
  const form = reactive({
    entity: null,
    labels: {},
    notice: null,
    isSaving: false,
    save,
    type,
    inputFor,
    problemWith,
    
    // Problems wait for the first try at saving, so that nobody's told that a
    // name is missing before they've had a chance to type one.
    hasTried: false,
    refused: {},
  });
  
  open();
  return form;
  
  async function open() {
    try {
      form.entity = id ? await repository.get(Model, id) : new Model(start);
    } catch (error) {
      form.notice = error.message;
    }
  }
  
  async function save() {
    form.hasTried = true;
    form.notice = null;
    const { errors } = form.entity;
    if (Object.keys(errors).length > 0) {
      explainFieldsNotShown(errors);
      return;
    }
    
    form.isSaving = true;
    try {
      await repository.save(form.entity);
      whenSaved(form.entity);
    } catch (error) {
      explain(error);
    } finally {
      form.isSaving = false;
    }
  }
  
  function explain(error) {
    if (error.name === "ChangedElsewhereError") {
      const changed = listOf(error.fields.map(inSentence));
      form.notice =
        "This was changed somewhere else after you opened it, so it hasn't " +
        `been saved yet. The new ${changed} ` +
        `${error.fields.length === 1 ? "is" : "are"} filled in. ` +
        "Check the form, and then save again.";
    } else if (error.name === "NoReplyError") {
      form.notice =
        "The connection was lost, so this may not have been saved. Save " +
        "again to be sure. It won't be saved twice.";
    } else if (error.errors) {
      for (const { path, message } of error.errors) {
        form.refused[path[0]] = message;
      }
      explainFieldsNotShown(form.refused);
    } else {
      form.notice = error.message;
    }
  }
  
  // Otherwise nothing on the page would say why it can't be saved.
  function explainFieldsNotShown(problems) {
    const messages = Object.entries(problems)
      .filter(([ name ]) => !Object.hasOwn(form.labels, name))
      .map(([ , message ]) => message);
    if (messages.length === 0) return;
    form.notice = `This can't be saved: ${listOf(messages)}.`;
  }
  
  /** Puts what was typed into the entity, as the type that its field has. */
  function type(name, typed) {
    const isNumber = fields[name].type === "number";
    const isAmount = isNumber && typed !== "" && Number.isFinite(Number(typed));
    form.entity[name] = isAmount ? Number(typed) : typed;
    delete form.refused[name];
  }
  
  /** An input's attributes, all from the model. */
  function inputFor(name) {
    const { type: kind, maxLength, minimum, maximum, decimalPlaces } =
      fields[name];
    return {
      name,
      type: kind,
      maxlength: maxLength,
      min: minimum,
      max: maximum,
      step: decimalPlaces === undefined ? undefined : 10 ** -decimalPlaces,
    };
  }
  
  function problemWith(name) {
    if (!form.hasTried) return undefined;
    const message = form.refused[name] ?? form.entity.errors[name];
    return message && withLabels(message);
  }
  
  // "targetDate must be after startDate" becomes "Target date must be after
  // start date".
  function withLabels(message) {
    const labeled = message.replace(/\w+/g, (word) => {
      return Object.hasOwn(form.labels, word) ? inSentence(word) : word;
    });
    return labeled[0].toUpperCase() + labeled.slice(1);
  }
  
  function inSentence(name) {
    return (form.labels[name] ?? name).toLowerCase();
  }
};

function listOf(names) {
  return new Intl.ListFormat("en").format(names);
}
