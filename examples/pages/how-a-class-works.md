# How a class of plain fields works

```javascript
class Goal extends Model {
  id = identifier(digits());
  name = title();
}

const goal = new Goal({ id: "7", name: "Boat" });
goal.name; // "Boat"
```

JavaScript runs `name = title()` again for every goal, right after the constructor of `Model`. So `title()` can return something different each time.

## The first time: reading the class

The first time that anything needs to know what a goal is, `Model` runs the class once, only to read it. `title()` returns the definition of a title, and `Model` takes note of it:

```
id    text, digits only
name  text, 1 to 191 characters
```

The schemas, the table, and the form all come from this.

## Every time after that: making a goal

`new Goal(record)` does two things, in this order:

1. The constructor of `Model` fills in what wasn't given, with a default or an empty value. The goal can be wrong or unfinished, and `goal.errors` says how.
2. The fields run. `identifier()` returns `"7"`, and `title()` returns `"Boat"`.

The class is never changed.

## What to know when writing a model

A value worked out from other fields has to be a getter:

```javascript
get label() {
  return this.name.toUpperCase();
}
```

It can't be a field or be set in a constructor, because those also run while the class is being read, when `this.name` is a definition and not text:

```javascript
label = this.name.toUpperCase(); // error the first time Goal is used
```

Every goal has to have the same fields, in the same order. A field inside an `if` is an error.
