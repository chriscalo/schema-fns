import test from "node:test";
import assert from "node:assert/strict";
import {
  ValidationError, ValidationAggregateError, ValidationResult, Validator,
  schema, key, items, hasKey, MissingKeyError,
  required, RequiredError, optional,
  minLength, MinLengthError,
  type, WrongTypeValidationError,
  oneOf,
  string, MinimumStringLengthError, MaximumStringLengthError,
  InvalidURLError, InvalidEmailError, InvalidISODateError,
  number, MinimumNumberError, MaximumNumberError,
  FiniteNumberError, NonIntegerError,
  PositiveNumberError, NonNegativeNumberError,
  isEmpty,
} from "./schema.js";


await test("ValidationError", async () => {
  const error = new ValidationError({ message: "Invalid value" });
  assert.equal(error.message, "Invalid value");
  assert.deepEqual(error.path, []);
  
  const stringForm = new ValidationError("Bad input", { code: "x" });
  assert.equal(stringForm.message, "Bad input");
  assert.equal(stringForm.code, "x");
});


await test("ValidationResult", async (context) => {
  await context.test(".ok()", () => {
    const result = ValidationResult.ok("valid data");
    assert.equal(result.valid, true);
    assert.equal(result.value, "valid data");
    assert.equal("errors" in result, false);
  });
  
  await context.test(".error()", () => {
    const errors = [
      new ValidationError({ message: "Error 1" }),
      new ValidationError({ message: "Error 2" }),
    ];
    const result = ValidationResult.error(errors);
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors, errors);
    assert.equal("value" in result, false);
  });
  
  await context.test("constructor asserts boolean valid", () => {
    assert.throws(
      () => new ValidationResult({ valid: "yes", value: 1 }),
      TypeError,
    );
  });
  
  await context.test(".error holds every failure and is ready to throw", () => {
    const errors = [new ValidationError("a"), new ValidationError("b")];
    const { valid, error } = ValidationResult.error(errors);
    assert.equal(valid, false);
    assert.ok(error instanceof ValidationAggregateError);
    assert.deepEqual(error.errors, errors);
  });
  
  await context.test(".error is the same error each time", () => {
    const result = ValidationResult.error([new ValidationError("a")]);
    result.error.expose = true;
    assert.equal(result.error.expose, true);
  });
  
  await context.test(".error is undefined for a valid result", () => {
    assert.equal(ValidationResult.ok(5).error, undefined);
  });
});


await test("Validator", async (context) => {
  function createValidator() {
    return new Validator((value) => {
      if (value < 0) {
        throw new ValidationError({ message: "Value must be non-negative" });
      }
    });
  }
  
  function createAsyncValidator() {
    return new Validator(async (value) => {
      if (value < 0) {
        throw new ValidationError("Value must be non-negative");
      }
    });
  }
  
  await context.test("constructor throws on non-function", () => {
    assert.throws(() => new Validator("not a function"), TypeError);
    assert.throws(() => new Validator(42), TypeError);
  });
  
  await context.test(
    ".validate() with valid input returns a valid result",
    () => {
      const result = createValidator().validate(5);
      assert.equal(result.valid, true);
      assert.equal(result.value, 5);
    },
  );
  
  await context.test(".validate() invalid input returns invalid result", () => {
    const result = createValidator().validate(-2);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors.at(0).message, "Value must be non-negative");
  });
  
  await context.test(".message(string) overrides the error message", () => {
    const result = createValidator().message("Custom message").validate(-3);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "Custom message");
  });
  
  await context.test(".message(function) overrides the error message", () => {
    const validator = createValidator().message(() => "From function");
    const result = validator.validate(-3);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "From function");
  });
  
  await context.test(".validateAsync() with valid input", async () => {
    const result = await createAsyncValidator().validateAsync(5);
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
  
  await context.test(".validateAsync() with invalid input", async () => {
    const result = await createAsyncValidator().validateAsync(-2);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
  });
  
  await context.test(".test() returns boolean validity", () => {
    const validator = createValidator();
    assert.equal(validator.test(5), true);
    assert.equal(validator.test(-2), false);
  });
  
  await context.test(".testAsync() returns boolean validity", async () => {
    const validator = createAsyncValidator();
    assert.equal(await validator.testAsync(5), true);
    assert.equal(await validator.testAsync(-2), false);
  });
  
  await context.test(".assert() with valid input doesn't throw", () => {
    assert.doesNotThrow(() => createValidator().assert(5));
  });
  
  await context.test(
    ".assert() with invalid input throws ValidationAggregateError",
    () => {
      const validator = createValidator();
      assert.throws(() => validator.assert(-2), ValidationAggregateError);
    },
  );

  await context.test(
    ".assert() thrown error carries individual errors in .errors",
    () => {
      try {
        createValidator().assert(-2);
        assert.fail("expected throw");
      } catch (error) {
        assert.ok(error instanceof AggregateError);
        assert.equal(error.errors.length, 1);
        assert.ok(error.errors[0] instanceof ValidationError);
      }
    },
  );

  await context.test(
    ".assertAsync() with valid input doesn't throw",
    async () => {
      await assert.doesNotReject(() => createAsyncValidator().assertAsync(5));
    },
  );

  await context.test(
    ".assertAsync() with invalid input throws ValidationAggregateError",
    async () => {
      await assert.rejects(
        () => createAsyncValidator().assertAsync(-2),
        ValidationAggregateError,
      );
    },
  );
  
  await context.test("non-ValidationError throws keep original type", () => {
    const validator = new Validator(() => { throw new RangeError("boom"); });
    assert.throws(() => validator.validate(null), (error) => {
      return error instanceof RangeError && error.message === "boom";
    });
  });
  
  await context.test("mixed throw arrays become AggregateError", () => {
    const validator = new Validator(() => {
      throw [new RangeError("a"), new ValidationError("b")];
    });
    assert.throws(() => validator.validate(null), AggregateError);
  });
  
  await context.test(".validate() throws TypeError on Promise return", () => {
    const asyncFunction = async (value) => value;
    const validator = new Validator(asyncFunction);
    assert.throws(() => validator.validate(1), TypeError);
  });
});


await test("schema()", async (context) => {
  await context.test("with valid input", () => {
    const Name = schema(required(), minLength(3));
    const result = Name.validate("Alice");
    assert.equal(result.valid, true);
    assert.equal(result.value, "Alice");
  });
  
  await context.test(
    "accepts both plain functions and Validator instances",
    () => {
      const plainFunction = (value) => {
        if (value !== "ok") throw new ValidationError("not ok");
      };
      const validator = new Validator((value) => {
        if (typeof value !== "string") throw new ValidationError("not string");
      });
      const ExampleSchema = schema(plainFunction, validator);
      assert.equal(ExampleSchema.validate("ok").valid, true);
      assert.equal(ExampleSchema.validate("nope").valid, false);
    },
  );
  
  await context.test("throws TypeError on non-function argument", () => {
    assert.throws(() => schema("not a function"), TypeError);
  });
});


await test("key()", async (context) => {
  const UserSchema = schema(
    key("username", required(), minLength(3)),
    key("age", required()),
  );
  
  await context.test("with valid input", () => {
    const result = UserSchema.validate({ username: "alice", age: 30 });
    assert.equal(result.valid, true);
    assert.deepEqual(result.value, { username: "alice", age: 30 });
  });
  
  await context.test("with missing key surfaces errors with paths", () => {
    const result = UserSchema.validate({ age: 30 });
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof RequiredError, true);
    assert.deepEqual(result.errors.at(0).path, ["username"]);
  });
  
  await context.test("nested key()s with valid input", () => {
    const Nested = schema(key("foo", key("bar", required())));
    const result = Nested.validate({ foo: { bar: 42 } });
    assert.equal(result.valid, true);
  });
  
  await context.test("nested key()s propagate path", () => {
    const Nested = schema(key("foo", key("bar", required())));
    const result = Nested.validate({ foo: {} });
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors.at(0).path, ["foo", "bar"]);
  });
  
  await context.test(
    "null value produces ValidationError, not TypeError",
    () => {
      const ExampleSchema = schema(key("foo", required()));
      const result = ExampleSchema.validate(null);
      assert.equal(result.valid, false);
      assert.ok(result.errors.at(0) instanceof WrongTypeValidationError);
    },
  );
  
  await context.test("primitive value produces ValidationError", () => {
    const ExampleSchema = schema(key("foo", required()));
    const result = ExampleSchema.validate(42);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof WrongTypeValidationError, true);
  });
});


await test("items()", async (context) => {
  function allCaps() {
    return new Validator((value) => {
      if (value !== value.toUpperCase()) {
        throw new ValidationError("Value must be all caps");
      }
    });
  }
  
  const ListSchema = schema(items(allCaps()));
  
  await context.test("with valid input", () => {
    const result = ListSchema.validate(["FOO", "BAR", "BAZ"]);
    assert.equal(result.valid, true);
  });
  
  await context.test("with invalid input at index 1", () => {
    const result = ListSchema.validate(["FOO", "Bar", "BAZ"]);
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors.at(0).path, [1]);
  });
  
  await context.test("rejects non-arrays", () => {
    const result = ListSchema.validate("not an array");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof ValidationError, true);
  });
});


await test("hasKey()", async (context) => {
  const UserSchema = schema(hasKey("username"));
  
  await context.test("with key present", () => {
    const result = UserSchema.validate({ username: "alice" });
    assert.equal(result.valid, true);
  });
  
  await context.test("with key missing", () => {
    const result = UserSchema.validate({ name: "alice" });
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof MissingKeyError, true);
  });
  
  await context.test("with symbol key", () => {
    const symbol = Symbol("k");
    const ExampleSchema = schema(hasKey(symbol));
    assert.equal(ExampleSchema.validate({ [symbol]: 1 }).valid, true);
    assert.equal(ExampleSchema.validate({}).valid, false);
  });
  
  await context.test("throws TypeError if key isn't a string or symbol", () => {
    assert.throws(() => hasKey(123), TypeError);
  });
});


await test("required()", async (context) => {
  await context.test("with valid values", () => {
    const validator = required();
    assert.equal(validator.validate("hello").valid, true);
    assert.equal(validator.validate(0).valid, true);
    assert.equal(validator.validate(false).valid, true);
    assert.equal(validator.validate(true).valid, true);
  });
  
  await context.test("with invalid values", () => {
    const validator = required();
    assert.equal(validator.validate(undefined).valid, false);
    assert.equal(validator.validate(null).valid, false);
    assert.equal(validator.validate("").valid, false);
    assert.equal(validator.validate([]).valid, false);
    assert.equal(validator.validate({}).valid, false);
    assert.equal(validator.validate(NaN).valid, false);
  });
  
  await context.test("with nested validators", async (inner) => {
    const ExampleSchema = schema(
      required(type(Object), key("foo", string.minLength(3))),
    );
    
    await inner.test("valid input passes", () => {
      assert.equal(ExampleSchema.validate({ foo: "bar" }).valid, true);
    });
    
    await inner.test("missing throws RequiredError, inner skipped", () => {
      const result = ExampleSchema.validate(null);
      assert.equal(result.valid, false);
      assert.equal(result.errors.length, 1);
      assert.equal(result.errors.at(0) instanceof RequiredError, true);
    });
    
    await inner.test("present but invalid runs inner validators", () => {
      const result = ExampleSchema.validate({ foo: "hi" });
      const firstError = result.errors.at(0);
      assert.equal(result.valid, false);
      assert.equal(firstError instanceof MinimumStringLengthError, true);
      assert.deepEqual(firstError.path, ["foo"]);
    });
  });
});


await test("optional()", async (context) => {
  const ExampleSchema = schema(optional(string.minLength(5)));
  
  await context.test("empty values pass", () => {
    assert.equal(ExampleSchema.validate(undefined).valid, true);
    assert.equal(ExampleSchema.validate(null).valid, true);
    assert.equal(ExampleSchema.validate("").valid, true);
  });
  
  await context.test("non-empty valid value passes", () => {
    assert.equal(ExampleSchema.validate("hello").valid, true);
  });
  
  await context.test("non-empty invalid value fails", () => {
    assert.equal(ExampleSchema.validate("hi").valid, false);
  });
});


await test("type()", async (context) => {
  await context.test("with valid input", () => {
    assert.equal(type(Object).validate({}).valid, true);
    assert.equal(type(Number).validate(42).valid, true);
    assert.equal(type(Array).validate([]).valid, true);
    assert.equal(type(String).validate("s").valid, true);
    assert.equal(type("string").validate("s").valid, true);
  });
  
  await context.test("with invalid input", () => {
    assert.equal(type(Object).validate("hi").valid, false);
    assert.equal(type(Number).validate({}).valid, false);
    const result = type(Object).validate("hi");
    assert.equal(
      result.errors.at(0) instanceof WrongTypeValidationError,
      true,
    );
  });
});


await test("type.oneOf()", async (context) => {
  class AKind {}
  class BKind {}
  class CKind {}
  
  const ExampleSchema = schema(type.oneOf(AKind, BKind, CKind));
  
  await context.test("with valid input", () => {
    assert.equal(ExampleSchema.validate(new AKind()).valid, true);
    assert.equal(ExampleSchema.validate(new BKind()).valid, true);
    assert.equal(ExampleSchema.validate(new CKind()).valid, true);
  });
  
  await context.test("with invalid input", () => {
    assert.equal(ExampleSchema.validate("hello").valid, false);
    assert.equal(ExampleSchema.validate(null).valid, false);
    assert.equal(ExampleSchema.validate(undefined).valid, false);
  });
});


await test("type.to()", async (context) => {
  await context.test("to Boolean", () => {
    assert.equal(type.to(Boolean).validate("foo").value, true);
    assert.equal(type.to(Boolean).validate("").value, false);
  });
  
  await context.test("to String", () => {
    assert.equal(type.to(String).validate(42).value, "42");
    assert.equal(type.to(String).validate(0).value, "0");
    assert.equal(type.to(String).validate([1, 2, 3]).value, "1,2,3");
  });
  
  await context.test("numeric string to Number", () => {
    const result = type.to(Number).validate("42");
    assert.equal(result.valid, true);
    assert.equal(result.value, 42);
  });
  
  await context.test(
    "non-numeric string to Number is NaN but still valid",
    () => {
      const result = type.to(Number).validate("not-a-number");
      assert.equal(result.valid, true);
      assert.equal(Number.isNaN(result.value), true);
    },
  );
  
  await context.test("to Object wraps null", () => {
    const result = type.to(Object).validate(null);
    assert.deepEqual(result.value, {});
  });
  
  await context.test("to Array", () => {
    const result = type.to(Array).validate("foo");
    assert.deepEqual(result.value, ["f", "o", "o"]);
  });
  
  await context.test("to Date", () => {
    const result = type.to(Date).validate("2021-01-01");
    assert.equal(result.value instanceof Date, true);
    assert.equal(Number.isNaN(result.value.getTime()), false);
  });
  
  await context.test("to BigInt", () => {
    const result = type.to(BigInt).validate("42");
    assert.equal(result.value, 42n);
  });
  
  await context.test("unsupported type throws TypeError", () => {
    assert.throws(() => type.to("banana"), TypeError);
  });
});


await test("oneOf()", async (context) => {
  const ExampleSchema = schema(oneOf("red", "green", "blue"));
  
  await context.test("with valid input", () => {
    assert.equal(ExampleSchema.validate("red").valid, true);
    assert.equal(ExampleSchema.validate("green").valid, true);
  });
  
  await context.test("with invalid input", () => {
    const result = ExampleSchema.validate("yellow");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof ValidationError, true);
  });
});


await test("minLength() (generic)", async (context) => {
  await context.test("with valid values", () => {
    const validator = minLength(5);
    assert.equal(validator.validate("hello").valid, true);
    assert.equal(validator.validate(["h", "e", "l", "l", "o"]).valid, true);
  });
  
  await context.test("with invalid values", () => {
    const validator = minLength(5);
    assert.equal(validator.validate("hi").valid, false);
    assert.equal(validator.validate(["h", "i"]).valid, false);
  });
  
  await context.test("with message override reading details", () => {
    const validator = minLength(3).message(
      (error) => `Must be at least ${error.details.minLength} chars`,
    );
    const result = validator.validate("a");
    assert.equal(result.errors.at(0).message, "Must be at least 3 chars");
  });
  
  await context.test("rejects values without numeric length", () => {
    const validator = minLength(3);
    assert.equal(validator.validate(42).valid, false);
  });
});


await test("string.minLength()", async () => {
  const ExampleSchema = schema(string.minLength(3));
  assert.equal(ExampleSchema.validate("hello").valid, true);
  const result = ExampleSchema.validate("hi");
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MinimumStringLengthError, true);
});


await test("string.maxLength()", async () => {
  const ExampleSchema = schema(string.maxLength(5));
  assert.equal(ExampleSchema.validate("hello").valid, true);
  const result = ExampleSchema.validate("hello world");
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MaximumStringLengthError, true);
});


await test("string.url()", async (context) => {
  const ExampleSchema = schema(string.url());
  
  await context.test("bare domain", () => {
    assert.equal(ExampleSchema.validate("example.com").valid, true);
  });
  
  await context.test("full URL", () => {
    const result = ExampleSchema.validate("https://example.com/path");
    assert.equal(result.valid, true);
  });
  
  await context.test("URL with port", () => {
    const result = ExampleSchema.validate("https://example.com:8080");
    assert.equal(result.valid, true);
  });
  
  await context.test("subdomain accepted", () => {
    assert.equal(ExampleSchema.validate("api.example.com").valid, true);
  });
  
  await context.test("IP address rejected", () => {
    assert.equal(ExampleSchema.validate("192.168.1.1").valid, false);
  });
  
  await context.test("localhost rejected (not listed public domain)", () => {
    assert.equal(ExampleSchema.validate("localhost").valid, false);
  });
  
  await context.test("empty string rejected", () => {
    const result = ExampleSchema.validate("");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof InvalidURLError, true);
  });
  
  await context.test("garbage rejected", () => {
    assert.equal(ExampleSchema.validate("not-a-url").valid, false);
  });
});


await test("string.email()", async (context) => {
  const ExampleSchema = schema(string.email());
  
  await context.test("with valid input", () => {
    assert.equal(ExampleSchema.validate("user@example.com").valid, true);
  });
  
  await context.test("with invalid inputs", () => {
    const invalid = [
      "not-an-email",
      "user@example",
      "user@example.",
      "user@.com",
      "@example.com",
      "user@",
      "@",
      "example.com",
      "user@examplecom",
      "@user@example.com",
      "",
      null,
      undefined,
    ];
    for (const email of invalid) {
      const result = ExampleSchema.validate(email);
      assert.equal(result.valid, false, `expected invalid: ${email}`);
    }
    const result = ExampleSchema.validate("bad");
    assert.equal(result.errors.at(0) instanceof InvalidEmailError, true);
  });
});


await test("string.isoDate()", async (context) => {
  const ExampleSchema = schema(string.isoDate());
  
  await context.test("valid dates", () => {
    assert.equal(ExampleSchema.validate("2024-01-01").valid, true);
    assert.equal(ExampleSchema.validate("2024-12-31").valid, true);
    assert.equal(ExampleSchema.validate("2024-02-29").valid, true); // leap year
    assert.equal(ExampleSchema.validate("2023-08-22").valid, true);
  });
  
  await context.test("invalid format", () => {
    assert.equal(ExampleSchema.validate("2024-1-1").valid, false);
    assert.equal(ExampleSchema.validate("24-01-01").valid, false);
    assert.equal(ExampleSchema.validate("2024/01/01").valid, false);
    assert.equal(ExampleSchema.validate("").valid, false);
    assert.equal(ExampleSchema.validate("08/22/2023").valid, false);
    assert.equal(ExampleSchema.validate("22-08-2023").valid, false);
    const result = ExampleSchema.validate("");
    assert.equal(result.errors.at(0) instanceof InvalidISODateError, true);
  });
  
  await context.test("invalid rollover dates rejected", () => {
    assert.equal(ExampleSchema.validate("2024-02-30").valid, false);
    assert.equal(ExampleSchema.validate("2024-13-01").valid, false);
    assert.equal(ExampleSchema.validate("2023-02-29").valid, false); // non-leap
    assert.equal(ExampleSchema.validate("2023-12-32").valid, false);
    assert.equal(ExampleSchema.validate("2024-04-31").valid, false);
    assert.equal(ExampleSchema.validate("2023-22-08").valid, false);
  });
  
  await context.test("non-string rejected", () => {
    assert.equal(ExampleSchema.validate(42).valid, false);
    assert.equal(ExampleSchema.validate(null).valid, false);
  });
});


await test("number.min()", async () => {
  const ExampleSchema = schema(number.min(10));
  assert.equal(ExampleSchema.validate(15).valid, true);
  const result = ExampleSchema.validate(5);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MinimumNumberError, true);
});


await test("number.max()", async () => {
  const ExampleSchema = schema(number.max(20));
  assert.equal(ExampleSchema.validate(15).valid, true);
  const result = ExampleSchema.validate(25);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MaximumNumberError, true);
});


await test("number.finite()", async () => {
  const ExampleSchema = schema(number.finite());
  assert.equal(ExampleSchema.validate(42).valid, true);
  const result = ExampleSchema.validate(Infinity);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof FiniteNumberError, true);
});


await test("number.integer()", async () => {
  const ExampleSchema = schema(number.integer());
  assert.equal(ExampleSchema.validate(42).valid, true);
  const result = ExampleSchema.validate(42.5);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof NonIntegerError, true);
});


await test("number.positive()", async () => {
  const ExampleSchema = schema(number.positive());
  assert.equal(ExampleSchema.validate(42).valid, true);
  assert.equal(ExampleSchema.validate(0).valid, false);
  assert.equal(ExampleSchema.validate(-5).valid, false);
  const result = ExampleSchema.validate(0);
  assert.equal(result.errors.at(0) instanceof PositiveNumberError, true);
});


await test("number.nonNegative()", async () => {
  const ExampleSchema = schema(number.nonNegative());
  assert.equal(ExampleSchema.validate(42).valid, true);
  assert.equal(ExampleSchema.validate(0).valid, true);
  assert.equal(ExampleSchema.validate(-5).valid, false);
  const result = ExampleSchema.validate(-1);
  assert.equal(result.errors.at(0) instanceof NonNegativeNumberError, true);
});


await test("isEmpty()", async (context) => {
  await context.test("primitives are never empty", () => {
    assert.equal(isEmpty(0), false);
    assert.equal(isEmpty(false), false);
    assert.equal(isEmpty("x"), false);
    assert.equal(isEmpty(42), false);
  });
  
  await context.test("strings/arrays use .length", () => {
    assert.equal(isEmpty(""), false); // string is primitive
    assert.equal(isEmpty([]), true);
    assert.equal(isEmpty([1]), false);
  });
  
  await context.test("Maps/Sets use .size", () => {
    assert.equal(isEmpty(new Map()), true);
    assert.equal(isEmpty(new Map([["a", 1]])), false);
    assert.equal(isEmpty(new Set()), true);
    assert.equal(isEmpty(new Set([1])), false);
  });
  
  await context.test("plain objects check enumerable properties", () => {
    assert.equal(isEmpty({}), true);
    assert.equal(isEmpty({ a: 1 }), false);
  });
});


await test("async composition", async (context) => {
  function asyncNotZero() {
    return new Validator(async (value) => {
      await Promise.resolve();
      if (value === 0) throw new ValidationError("Must not be zero");
    });
  }
  
  await context.test("schema() awaits async child validators", async () => {
    const ExampleSchema = schema(asyncNotZero());
    const result = await ExampleSchema.validateAsync(0);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "Must not be zero");
  });
  
  await context.test("schema() sync validate throws on async child", () => {
    const ExampleSchema = schema(asyncNotZero());
    assert.throws(() => ExampleSchema.validate(0), TypeError);
  });
  
  await context.test("key() awaits async validators", async () => {
    const ExampleSchema = schema(key("n", asyncNotZero()));
    const ok = await ExampleSchema.validateAsync({ n: 1 });
    assert.equal(ok.valid, true);
    const bad = await ExampleSchema.validateAsync({ n: 0 });
    assert.equal(bad.valid, false);
    assert.deepEqual(bad.errors.at(0).path, ["n"]);
  });
  
  await context.test("items() awaits async validators", async () => {
    const ExampleSchema = schema(items(asyncNotZero()));
    const bad = await ExampleSchema.validateAsync([1, 0, 2]);
    assert.equal(bad.valid, false);
    assert.deepEqual(bad.errors.at(0).path, [1]);
  });
  
  await context.test("required() awaits async inner validators", async () => {
    const ExampleSchema = schema(required(asyncNotZero()));
    const bad = await ExampleSchema.validateAsync(0);
    assert.equal(bad.valid, false);
  });
  
  await context.test("optional() awaits async inner validators", async () => {
    const ExampleSchema = schema(optional(asyncNotZero()));
    const missing = await ExampleSchema.validateAsync(undefined);
    assert.equal(missing.valid, true);
    const bad = await ExampleSchema.validateAsync(0);
    assert.equal(bad.valid, false);
  });
});


await test("string.* type guards", async (context) => {
  await context.test("string.minLength rejects non-strings", () => {
    assert.equal(string.minLength(3).validate(42).valid, false);
    assert.equal(string.minLength(3).validate(null).valid, false);
    assert.equal(string.minLength(3).validate(undefined).valid, false);
  });
  
  await context.test("string.maxLength rejects non-strings", () => {
    assert.equal(string.maxLength(3).validate(42).valid, false);
    assert.equal(string.maxLength(3).validate(null).valid, false);
  });
});


await test("number.* type strictness", async (context) => {
  await context.test("rejects strings; use type.to(Number) to coerce", () => {
    assert.equal(number.min(1).validate("5").valid, false);
    assert.equal(number.max(10).validate("5").valid, false);
    assert.equal(number.positive().validate("5").valid, false);
    assert.equal(number.integer().validate("5").valid, false);
    
    const Coerced = schema(type.to(Number), number.min(1));
    const result = Coerced.validate("5");
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
  
  await context.test("rejects NaN across every bound check", () => {
    assert.equal(number.min(1).validate(NaN).valid, false);
    assert.equal(number.max(1).validate(NaN).valid, false);
    assert.equal(number.positive().validate(NaN).valid, false);
    assert.equal(number.nonNegative().validate(NaN).valid, false);
  });
  
  await context.test("rejects null, undefined, booleans, objects", () => {
    const bad = [null, undefined, true, false, [], {}];
    for (const input of bad) {
      assert.equal(number.min(1).validate(input).valid, false);
    }
  });
});


await test("Validator as transform", async (context) => {
  await context.test(
    "transforms value when function returns non-undefined",
    () => {
      const validator = new Validator((number) => number * 2);
      const result = validator.validate(5);
      assert.equal(result.valid, true);
      assert.equal(result.value, 10);
    },
  );
  
  await context.test(
    "passes value through when function returns undefined",
    () => {
      const validator = new Validator(() => undefined);
      const result = validator.validate(5);
      assert.equal(result.valid, true);
      assert.equal(result.value, 5);
    },
  );
});
