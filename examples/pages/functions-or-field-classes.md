# Functions or field classes

This compares them when the class is used as it's written. With [a step that turns the definition into a model](turning-a-definition-into-a-model.md), most of these differences go away.

```javascript
class Goal extends Model {
  name = title();
  targetAmount = money(min(0));
}
```

```javascript
class Goal extends Model {
  name = new TitleField();
  targetAmount = new MoneyField(min(0));
}
```

Both can work with `new Goal(record)`. What differs is how a goal ends up with `"Boat"` in `name`.

## The problem

JavaScript runs a class's fields after the constructor of the class it extends:

```javascript
class Model {
  constructor(record) {
    Object.assign(this, record); // 1. this.name = "Boat"
  }
}

class Goal extends Model {
  name = new TitleField();       // 2. this.name = a TitleField
}

new Goal({ name: "Boat" }).name; // a TitleField, not "Boat"
```

Step 2 always wins, and `Model` doesn't run again after it. So the name has to be right at step 2, and there are only two places to do that: the right side of `name = …`, or the moment it's stored.

## Functions: change what the right side returns

A function can return anything. While the class is being read, `title()` returns a definition. While a goal is being made, it returns that goal's name.

This is a whole working version, without most of the checks:

```javascript
let values = []; // what the next calls to title() and money() return

export class Model {
  static fields() {
    return Object.fromEntries(Object.entries(new this()));
  }
  
  constructor(record) {
    if (!record) return; // only reading the class
    const fields = new.target.fields();
    check(fields, record);
    values = Object.keys(fields).map((name) => record[name]);
  }
};

function define(options) {
  return values.length > 0 ? values.shift() : new Field(options);
}

export function title() {
  return define({ type: "string", maxLength: 191 });
};

export function money({ min } = {}) {
  return define({ type: "number", min });
};
```

## Field classes: change what gets stored

`new TitleField()` can't return `"Boat"`. In JavaScript, `new` always gives back an object, even if the constructor returns text. So `Model` has to step in as the field is stored, and the only thing in JavaScript that can do that is a Proxy, which stands in front of an object and sees everything done to it:

```javascript
export class Model {
  static fields() {
    return Object.fromEntries(Object.entries(new this()));
  }
  
  constructor(record) {
    if (!record) return; // only reading the class
    check(new.target.fields(), record);
    
    return new Proxy(this, {
      // Runs each time that JavaScript is about to put a field on the goal
      defineProperty(goal, name, property) {
        const isField = property.value instanceof Field;
        const changed = isField ?
          { ...property, value: record[name] } :
          property;
        return Reflect.defineProperty(goal, name, changed);
      },
    });
  }
};
```

A Proxy is only safe if nothing can ever get hold of the object behind it. Here nothing can: that object is only ever seen inside the constructor of `Model`. In `Goal`, `this` is already the Proxy.

## What each one means for a model

| | Functions | Field classes |
|---|---|---|
| `new Goal(record)` | Works | Works |
| Private fields and methods | Work | Work |
| A goal is | An ordinary object | A Proxy, always |
| `structuredClone(goal)` | Works | Error |
| Editor thinks `goal.name` is | Text | A `TitleField` |
| Fields inside an `if` | Error | Allowed |

**The editor is the biggest difference.** With field classes, it marks correct code as an error:

```javascript
goal.name.toUpperCase();
// Property 'toUpperCase' does not exist on type 'TitleField'.
```

A type file can claim that `new TitleField()` gives text, which fixes that line. But then an app can't write `class TitleField extends TextField`, because the editor marks that as an error.

## What each one means for model.js

**The Proxy is easier to follow.** It says what it does in one place: when a field is about to be stored, store the value.

**The functions depend on order.** `title()` has to know which field it's being called for, and it's never told. It works because the fields always run in the same order, so the first call gets the first value. The full version checks that the order never changes.

## Defining a kind of field

```javascript
const money = kind(decimal(), decimalPlaces(2), max(LARGEST_AMOUNT));

const transactionAmount = kind(money(), max(LARGEST_TRANSACTION));
```

```javascript
class MoneyField extends NumberField {
  static checks = [decimalPlaces(2), max(LARGEST_AMOUNT)];
}

class TransactionAmountField extends MoneyField {
  static checks = [max(LARGEST_TRANSACTION)];
}
```

**The class can mislead.** `static checks` in `TransactionAmountField` looks like it replaces the list in `MoneyField`, which is what JavaScript does with statics. It has to add to that list instead, and nothing on the page says so. The function shows `money()` as one of its parts.

**The class has a natural place for behavior.** Turning "$1,000.00" into a number could be a method. With a function, it's one more part in the list. Neither is built yet:

```javascript
class MoneyField extends NumberField {
  parse(text) { … }
}

const money = kind(parsedWith(parseMoney), decimal(), decimalPlaces(2));
```

## Other ways to keep field classes

- **A constructor in every model,** with `super()` and then `this.fill(record)`. It works without a Proxy. Leaving it out isn't an error: `goal.name` is a `TitleField`.
- **`Goal.from(record)` instead of `new`.** It works without a Proxy, and `new Goal(record)` can't be used.
- **Static fields.** They work without a Proxy, but `static name` replaces the name of the class itself.
- **Decorators,** as in `@title() accessor name`. Node.js can't run them without a build step.

These don't work at all: locking the property first is an error when the field runs, and a setter in `Model` is never called.

## Both

A function can make a field class. Then a model reads `name = title()`, and an app can still write a class for a kind of field that needs its own behavior:

```javascript
class MoneyField extends NumberField {
  parse(text) { … }
}

const money = kind(MoneyField);

class Goal extends Model {
  targetAmount = money(min(0));
}
```

It can be added later without changing any model, and it isn't built yet.

## Where this was tried

Both small versions are in [`examples/fields`](../fields), and [the same tests](../fields/fields.test.js) run on each one. The editor's errors came from TypeScript's checker, which is what VS Code uses for JavaScript.
