# Two ways to write a class

Both are classes, and both make the same schemas, forms, and tables. They differ in where the fields go.

## 1. Fields in the class body

```javascript
class Goal extends Model {
  id = identifier(digits());
  name = title();
  startDate = date();
  targetDate = date();
  targetAmount = money(min(0));
  
  endsAfterItStarts = dateOrderRule("startDate", "targetDate");
  
  get label() {
    return this.name.toUpperCase();
  }
}
```

## 2. Fields given to `model()`

```javascript
class Goal extends model({
  fields: {
    id: identifier(digits()),
    name: title(),
    startDate: date(),
    targetDate: date(),
    targetAmount: money(min(0)),
  },
  rules: {
    endsAfterItStarts: dateOrderRule("startDate", "targetDate"),
  },
}) {
  get label() {
    return this.name.toUpperCase();
  }
}
```

`model()` returns an ordinary class, and `Goal` extends it. What a goal is goes at the top, and what a goal does goes in the body.

## Why it matters

In the first way, `name` means two things. In the class body it's a definition, `title()`. On a goal it's a value, `"Boat"`. JavaScript only knows about the first, and every cost below comes from that.

## Making a goal

```javascript
// 1
Goal.from(record);
new Goal(record); // error: Goal records are made with Goal.from(record)

// 2
new Goal(record);
```

## What the editor knows

This was tried with a small type file and TypeScript's checker, which VS Code uses. The repo has no type file yet.

```javascript
// 1: correct code is marked as wrong
this.name.toUpperCase();
// Property 'toUpperCase' does not exist on type 'Kind<string>'

// 2: correct code is fine, and a mistake is caught
this.name.toUpperCase();
goal.nmae;
// Property 'nmae' does not exist on type 'Goal'
```

## Private fields

```javascript
#cache = new Map();

// 1: using it is an error, since a goal is made without running the class
// Cannot read private member #cache

// 2: works
```

## A constructor

```javascript
constructor(record) {
  super({ ...record, name: record.name.trim() });
}

// 1: never runs for a real goal
// 2: works
```

## Reading `model.js`

- **The first way needs a trick.** It constructs the class once to read its fields, blocks every other `new`, and makes each goal without its constructor.
- **The second way needs none.** The fields arrive as an argument.

## What the second way costs

- **Fields are indented one level deeper,** under `fields` and `rules`.
- **A model with no methods ends with an empty body:** `}) {}`.
- **The first line is longer:** `extends model({` instead of `extends Model {`.

[Every Viaticus model](models-as-classes-that-extend.md) is written the second way, to see how those costs feel in real use.
