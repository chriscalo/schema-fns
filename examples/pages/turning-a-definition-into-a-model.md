# Turning a definition into a model

A class can say what a goal is, and a step after it can turn that into a class that works:

```javascript
const Goal = model(class {
  name = new TitleField();
  targetAmount = new MoneyField(min(0));
  
  get label() {
    return this.name.toUpperCase();
  }
});

const goal = new Goal(record);
goal.name; // "Boat"
```

## How it works

`model()` returns a class that extends the definition. Its constructor runs last, so it can put the values in after the fields have run:

```javascript
let isReading = false;

export function model(Definition) {
  const fields = readFields(Definition);
  
  return class extends Definition {
    static name = Definition.name;
    static fields = fields;
    
    constructor(record) {
      super(record); // 1. The fields run: this.name = a TitleField
      if (isReading) return;
      check(fields, record);
      for (const name of Object.keys(fields)) {
        this[name] = record[name]; // 2. Then this.name = "Boat"
      }
    }
  };
};

function readFields(Definition) {
  isReading = true;
  try {
    const entries = Object.entries(new Definition());
    return Object.fromEntries(
      entries.filter(([ , value ]) => value instanceof Field),
    );
  } finally {
    isReading = false;
  }
}
```

There's no Proxy, and nothing depends on the order of the fields. Private fields, methods, getters, `structuredClone(goal)`, and extending a model all work. [The same tests](../fields/fields.test.js) run on this version and on both of the [ones without this step](functions-or-field-classes.md).

## Ways to write the step

**Unnamed.** The name is written once. But `Goal.name` is empty, so a goal is logged as `{ name: "Boat" }` and not `Goal { name: "Boat" }`.

```javascript
const Goal = model(class { … });
```

**Named.** Logs say `Goal`, and the name is written twice.

```javascript
const Goal = model(class Goal { … });
```

**Afterward.** Node.js runs this, and an editor marks it as an error. Inside the class, `Goal` still means the definition, so `new Goal(…)` there makes the wrong thing.

```javascript
class Goal { … }
Goal = model(Goal);
```

**As a decorator.** This has no drawbacks to read, and Node.js can't run it without a build step.

```javascript
@model
class Goal { … }
```

**All at once, in another file.** Each class is written plainly, and one file converts them all:

```javascript
// goal.js
export class Goal extends Model {
  name = new TitleField();
}

// definitions.js
export * from "./goal.js";
export * from "./account.js";

// models.js
import * as definitions from "./definitions.js";
export const { Goal, Account } = models(definitions);
```

Logs say `Goal`. There are two classes with that name, so importing the one in `goal.js` by mistake has to be an error: "Goal is only a definition. Import it from models.js." Each name is also listed again in `models.js`.

## Why the class can't convert itself

- **JavaScript doesn't tell `Model` that a class extends it.** Ruby and Python can.
- **A class's fields can't be changed once it's written.** The step has to make a new class.
- **Code inside a class can't replace it.** In a `static` block, `Goal` is a constant.

So the new class has to be handed over from outside: by a function, by a decorator, or by a build step that adds one of those.

## Functions or field classes, with this step

Both are simple now. `title()` always returns a definition, the same as `new TitleField()`. One difference is left in an editor, inside the class:

```javascript
get label() {
  return this.name.toUpperCase();
}
```

With `new TitleField()`, the editor marks this line as an error, because in the definition `name` is a `TitleField`. With `title()`, a type file can say that it gives text. Outside the class, `goal.name` is text either way, and `goal.nmae` is an error.
