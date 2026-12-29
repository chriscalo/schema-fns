import { describe, test } from "node:test";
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
import * as schemaModule from "./schema.js";


test("ValidationError", function () {
  const error = new ValidationError({ message: "Invalid value" });
  assert.equal(error.message, "Invalid value");
  assert.deepEqual(error.path, []);
  
  const stringForm = new ValidationError("Bad input", { code: "x" });
  assert.equal(stringForm.message, "Bad input");
  assert.equal(stringForm.code, "x");
});


describe("ValidationResult", function () {
  test(".ok()", function () {
    const result = ValidationResult.ok("valid data");
    assert.equal(result.valid, true);
    assert.equal(result.value, "valid data");
    assert.equal("errors" in result, false);
  });
  
  test(".error()", function () {
    const errors = [
      new ValidationError({ message: "Error 1" }),
      new ValidationError({ message: "Error 2" }),
    ];
    const result = ValidationResult.error(errors);
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors, errors);
    assert.equal("value" in result, false);
  });
  
  test("constructor asserts boolean valid", function () {
    assert.throws(
      () => new ValidationResult({ valid: "yes", value: 1 }),
      TypeError,
    );
  });
  
  test(".error holds every failure and is ready to throw", function () {
    const errors = [new ValidationError("a"), new ValidationError("b")];
    const { error } = ValidationResult.error(errors);
    assert.ok(error instanceof ValidationAggregateError);
    assert.deepEqual(error.errors, errors);
  });
  
  test(".error is the same error each time", function () {
    const result = ValidationResult.error([new ValidationError("a")]);
    const expected = result.error;
    const actual = result.error;
    assert.equal(actual, expected);
  });
  
  test(".error is undefined for a valid result", function () {
    const result = ValidationResult.ok(5);
    assert.equal(result.error, undefined);
  });
});


describe("Validator", function () {
  test("constructor throws on non-function", function () {
    assert.throws(() => new Validator("not a function"), TypeError);
    assert.throws(() => new Validator(42), TypeError);
  });
  
  test(".validate() with valid input returns a valid result", function () {
    const result = createValidator().validate(5);
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
  
  test(".validate() invalid input returns invalid result", function () {
    const result = createValidator().validate(-2);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors.at(0).message, "Value must be non-negative");
  });
  
  test(".message(string) overrides the error message", function () {
    const result = createValidator().message("Custom message").validate(-3);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "Custom message");
  });
  
  test(".message(fn) overrides the error message", function () {
    const result = createValidator().message(() => "From fn").validate(-3);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "From fn");
  });
  
  test(".validateAsync() with valid input", async function () {
    const result = await createAsyncValidator().validateAsync(5);
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
  
  test(".validateAsync() with invalid input", async function () {
    const result = await createAsyncValidator().validateAsync(-2);
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 1);
  });
  
  test(".test() returns boolean validity", function () {
    const validator = createValidator();
    assert.equal(validator.test(5), true);
    assert.equal(validator.test(-2), false);
  });
  
  test(".testAsync() returns boolean validity", async function () {
    const validator = createAsyncValidator();
    assert.equal(await validator.testAsync(5), true);
    assert.equal(await validator.testAsync(-2), false);
  });
  
  test(".assert() with valid input doesn't throw", function () {
    assert.doesNotThrow(() => createValidator().assert(5));
  });
  
  test(".assert() throws ValidationAggregateError when invalid", function () {
    assert.throws(() => createValidator().assert(-2), ValidationAggregateError);
  });
  
  test(".assert() throws every failure in .errors", function () {
    try {
      createValidator().assert(-2);
      assert.fail("expected throw");
    } catch (error) {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors.length, 1);
      assert.ok(error.errors[0] instanceof ValidationError);
    }
  });
  
  test(".assertAsync() with valid input doesn't throw", async function () {
    await assert.doesNotReject(() => createAsyncValidator().assertAsync(5));
  });
  
  test(".assertAsync() throws ValidationAggregateError", async function () {
    await assert.rejects(
      () => createAsyncValidator().assertAsync(-2),
      ValidationAggregateError,
    );
  });
  
  test("non-ValidationError throws keep original type", function () {
    const validator = new Validator(function () {
      throw new RangeError("boom");
    });
    assert.throws(() => validator.validate(null), (error) => {
      return error instanceof RangeError && error.message === "boom";
    });
  });
  
  test("mixed throw arrays become AggregateError", function () {
    const validator = new Validator(function () {
      throw [new RangeError("a"), new ValidationError("b")];
    });
    assert.throws(() => validator.validate(null), AggregateError);
  });
  
  test(".validate() throws TypeError on Promise return", function () {
    const validator = new Validator(async (value) => value);
    assert.throws(() => validator.validate(1), TypeError);
  });
  
  function createValidator() {
    return new Validator(function (value) {
      if (value < 0) {
        throw new ValidationError({ message: "Value must be non-negative" });
      }
    });
  }
  
  function createAsyncValidator() {
    return new Validator(async function (value) {
      if (value < 0) {
        throw new ValidationError("Value must be non-negative");
      }
    });
  }
});


describe("schema()", function () {
  test("with valid input", function () {
    const Name = schema(required(), minLength(3));
    const result = Name.validate("Alice");
    assert.equal(result.valid, true);
    assert.equal(result.value, "Alice");
  });
  
  test("accepts both plain functions and Validator instances", function () {
    const validator = new Validator(function (value) {
      if (typeof value !== "string") throw new ValidationError("not string");
    });
    const ExampleSchema = schema(requireOk, validator);
    assert.equal(ExampleSchema.validate("ok").valid, true);
    assert.equal(ExampleSchema.validate("nope").valid, false);
    
    function requireOk(value) {
      if (value !== "ok") throw new ValidationError("not ok");
    }
  });
  
  test("throws TypeError on non-function argument", function () {
    assert.throws(() => schema("not a fn"), TypeError);
  });
});


describe("key()", function () {
  const UserSchema = schema(
    key("username", required(), minLength(3)),
    key("age", required()),
  );
  
  test("with valid input", function () {
    const result = UserSchema.validate({ username: "alice", age: 30 });
    assert.equal(result.valid, true);
    assert.deepEqual(result.value, { username: "alice", age: 30 });
  });
  
  test("with missing key surfaces errors with paths", function () {
    const result = UserSchema.validate({ age: 30 });
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof RequiredError, true);
    assert.deepEqual(result.errors.at(0).path, ["username"]);
  });
  
  test("nested key()s with valid input", function () {
    const Nested = schema(key("foo", key("bar", required())));
    const result = Nested.validate({ foo: { bar: 42 } });
    assert.equal(result.valid, true);
  });
  
  test("nested key()s propagate path", function () {
    const Nested = schema(key("foo", key("bar", required())));
    const result = Nested.validate({ foo: {} });
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors.at(0).path, ["foo", "bar"]);
  });
  
  test("null value produces ValidationError, not TypeError", function () {
    const ExampleSchema = schema(key("foo", required()));
    const result = ExampleSchema.validate(null);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof WrongTypeValidationError, true);
  });
  
  test("primitive value produces ValidationError", function () {
    const ExampleSchema = schema(key("foo", required()));
    const result = ExampleSchema.validate(42);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof WrongTypeValidationError, true);
  });
});


describe("items()", function () {
  const ListSchema = schema(items(allCaps()));
  
  test("with valid input", function () {
    const result = ListSchema.validate(["FOO", "BAR", "BAZ"]);
    assert.equal(result.valid, true);
  });
  
  test("with invalid input at index 1", function () {
    const result = ListSchema.validate(["FOO", "Bar", "BAZ"]);
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors.at(0).path, [1]);
  });
  
  test("rejects non-arrays", function () {
    const result = ListSchema.validate("not an array");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof ValidationError, true);
  });
  
  function allCaps() {
    return new Validator(function (value) {
      if (value !== value.toUpperCase()) {
        throw new ValidationError("Value must be all caps");
      }
    });
  }
});


describe("hasKey()", function () {
  const UserSchema = schema(hasKey("username"));
  
  test("with key present", function () {
    const result = UserSchema.validate({ username: "alice" });
    assert.equal(result.valid, true);
  });
  
  test("with key missing", function () {
    const result = UserSchema.validate({ name: "alice" });
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof MissingKeyError, true);
  });
  
  test("with symbol key", function () {
    const symbol = Symbol("k");
    const ExampleSchema = schema(hasKey(symbol));
    assert.equal(ExampleSchema.validate({ [symbol]: 1 }).valid, true);
    assert.equal(ExampleSchema.validate({}).valid, false);
  });
  
  test("throws TypeError if key isn't a string or symbol", function () {
    assert.throws(() => hasKey(123), TypeError);
  });
});


describe("required()", function () {
  test("with valid values", function () {
    const validator = required();
    assert.equal(validator.validate("hello").valid, true);
    assert.equal(validator.validate(0).valid, true);
    assert.equal(validator.validate(false).valid, true);
    assert.equal(validator.validate(true).valid, true);
  });
  
  test("with invalid values", function () {
    const validator = required();
    assert.equal(validator.validate(undefined).valid, false);
    assert.equal(validator.validate(null).valid, false);
    assert.equal(validator.validate("").valid, false);
    assert.equal(validator.validate([]).valid, false);
    assert.equal(validator.validate({}).valid, false);
    assert.equal(validator.validate(NaN).valid, false);
  });
  
  test("JSON values can shadow valueOf without throwing", function () {
    const validator = required();
    for (const valueOf of [null, false, 0, "", [], {}]) {
      const value = JSON.parse(JSON.stringify({ valueOf }));
      const result = validator.validate(value);
      assert.equal(result.valid, true);
      assert.equal(result.value, value);
    }
  });

  test("empty boxed strings remain missing", function () {
    const validator = required();
    assert.equal(validator.validate(new String("")).valid, false);
    assert.equal(validator.validate(new String("hello")).valid, true);
  });

  test("preserves custom valueOf behavior", function () {
    const value = { valueOf: () => "" };
    assert.equal(required().validate(value).valid, false);
  });

  test("validateAsync accepts a shadowed valueOf", async function () {
    const value = JSON.parse('{"valueOf":0}');
    const result = await required().validateAsync(value);
    assert.equal(result.valid, true);
    assert.equal(result.value, value);
  });

  describe("with nested validators", function () {
    const ExampleSchema = schema(
      required(type(Object), key("foo", string.minLength(3))),
    );
    
    test("valid input passes", function () {
      assert.equal(ExampleSchema.validate({ foo: "bar" }).valid, true);
    });
    
    test("missing throws RequiredError, inner skipped", function () {
      const result = ExampleSchema.validate(null);
      assert.equal(result.valid, false);
      assert.equal(result.errors.length, 1);
      assert.equal(result.errors.at(0) instanceof RequiredError, true);
    });
    
    test("present but invalid runs inner validators", function () {
      const result = ExampleSchema.validate({ foo: "hi" });
      const firstError = result.errors.at(0);
      assert.equal(result.valid, false);
      assert.equal(firstError instanceof MinimumStringLengthError, true);
      assert.deepEqual(firstError.path, ["foo"]);
    });
  });
});


describe("optional()", function () {
  const ExampleSchema = schema(optional(string.minLength(5)));
  
  test("empty values pass", function () {
    assert.equal(ExampleSchema.validate(undefined).valid, true);
    assert.equal(ExampleSchema.validate(null).valid, true);
    assert.equal(ExampleSchema.validate("").valid, true);
  });
  
  test("non-empty valid value passes", function () {
    assert.equal(ExampleSchema.validate("hello").valid, true);
  });
  
  test("non-empty invalid value fails", function () {
    assert.equal(ExampleSchema.validate("hi").valid, false);
  });
});


describe("type()", function () {
  test("with valid input", function () {
    assert.equal(type(Object).validate({}).valid, true);
    assert.equal(type(Number).validate(42).valid, true);
    assert.equal(type(Array).validate([]).valid, true);
    assert.equal(type(String).validate("s").valid, true);
    assert.equal(type("string").validate("s").valid, true);
  });
  
  test("with invalid input", function () {
    assert.equal(type(Object).validate("hi").valid, false);
    assert.equal(type(Number).validate({}).valid, false);
    const result = type(Object).validate("hi");
    assert.equal(
      result.errors.at(0) instanceof WrongTypeValidationError,
      true,
    );
  });
});


describe("type.oneOf()", function () {
  class AKind {}
  class BKind {}
  class CKind {}
  
  const ExampleSchema = schema(type.oneOf(AKind, BKind, CKind));
  
  test("with valid input", function () {
    assert.equal(ExampleSchema.validate(new AKind()).valid, true);
    assert.equal(ExampleSchema.validate(new BKind()).valid, true);
    assert.equal(ExampleSchema.validate(new CKind()).valid, true);
  });
  
  test("with invalid input", function () {
    assert.equal(ExampleSchema.validate("hello").valid, false);
    assert.equal(ExampleSchema.validate(null).valid, false);
    assert.equal(ExampleSchema.validate(undefined).valid, false);
  });
});


describe("type.to()", function () {
  test("to Boolean", function () {
    assert.equal(type.to(Boolean).validate("foo").value, true);
    assert.equal(type.to(Boolean).validate("").value, false);
  });
  
  test("to String", function () {
    assert.equal(type.to(String).validate(42).value, "42");
    assert.equal(type.to(String).validate(0).value, "0");
    assert.equal(type.to(String).validate([1, 2, 3]).value, "1,2,3");
  });
  
  test("numeric string to Number", function () {
    const result = type.to(Number).validate("42");
    assert.equal(result.valid, true);
    assert.equal(result.value, 42);
  });
  
  test("non-numeric string to Number is NaN but still valid", function () {
    const result = type.to(Number).validate("not-a-number");
    assert.equal(result.valid, true);
    assert.equal(Number.isNaN(result.value), true);
  });
  
  test("to Object wraps null", function () {
    const result = type.to(Object).validate(null);
    assert.deepEqual(result.value, {});
  });
  
  test("to Array", function () {
    const result = type.to(Array).validate("foo");
    assert.deepEqual(result.value, ["f", "o", "o"]);
  });
  
  test("to Date", function () {
    const result = type.to(Date).validate("2021-01-01");
    assert.equal(result.value instanceof Date, true);
    assert.equal(Number.isNaN(result.value.getTime()), false);
  });
  
  test("to BigInt", function () {
    const result = type.to(BigInt).validate("42");
    assert.equal(result.value, 42n);
  });
  
  test("unsupported type throws TypeError", function () {
    assert.throws(() => type.to("banana"), TypeError);
  });
});


describe("oneOf()", function () {
  const ExampleSchema = schema(oneOf("red", "green", "blue"));
  
  test("with valid input", function () {
    assert.equal(ExampleSchema.validate("red").valid, true);
    assert.equal(ExampleSchema.validate("green").valid, true);
  });
  
  test("with invalid input", function () {
    const result = ExampleSchema.validate("yellow");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof ValidationError, true);
  });

  test("unprintable JSON values fail normally", function () {
    const object = JSON.parse('{"toString":0,"valueOf":0}');
    for (const value of [object, [object], [[object]]]) {
      const result = ExampleSchema.validate(value);
      assert.equal(result.valid, false);
      const error = result.errors.at(0);
      assert.ok(error instanceof ValidationError);
      assert.equal(error.details.value, value);
      assert.deepEqual(error.details.expectedValues, ["red", "green", "blue"]);
    }
  });

  test("unprintable allowed values do not prevent validation", function () {
    const object = JSON.parse('{"toString":0,"valueOf":0}');
    const validator = oneOf(object, "red");
    assert.equal(validator.validate(object).valid, true);
    assert.equal(validator.validate("yellow").valid, false);
  });

  test("validateAsync returns a normal validation failure", async function () {
    const value = JSON.parse('{"toString":null,"valueOf":false}');
    const result = await ExampleSchema.validateAsync(value);
    assert.equal(result.valid, false);
    assert.ok(result.errors.at(0) instanceof ValidationError);
  });

  test("keeps the existing error message for printable values", function () {
    const result = ExampleSchema.validate("yellow");
    assert.equal(
      result.errors.at(0).message,
      "expected one of [red, green, blue], got yellow",
    );
  });
});


describe("minLength() (generic)", function () {
  test("with valid values", function () {
    const validator = minLength(5);
    assert.equal(validator.validate("hello").valid, true);
    assert.equal(validator.validate(["h", "e", "l", "l", "o"]).valid, true);
  });
  
  test("with invalid values", function () {
    const validator = minLength(5);
    assert.equal(validator.validate("hi").valid, false);
    assert.equal(validator.validate(["h", "i"]).valid, false);
  });
  
  test("with message override reading details", function () {
    const validator = minLength(3).message(
      (error) => `Must be at least ${error.details.minLength} chars`,
    );
    const result = validator.validate("a");
    assert.equal(result.errors.at(0).message, "Must be at least 3 chars");
  });
  
  test("rejects values without numeric length", function () {
    const validator = minLength(3);
    assert.equal(validator.validate(42).valid, false);
  });
});


test("string.minLength()", function () {
  const ExampleSchema = schema(string.minLength(3));
  assert.equal(ExampleSchema.validate("hello").valid, true);
  const result = ExampleSchema.validate("hi");
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MinimumStringLengthError, true);
});


test("string.maxLength()", function () {
  const ExampleSchema = schema(string.maxLength(5));
  assert.equal(ExampleSchema.validate("hello").valid, true);
  const result = ExampleSchema.validate("hello world");
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MaximumStringLengthError, true);
});


describe("string.url()", function () {
  const ExampleSchema = schema(string.url());
  
  test("bare domain", function () {
    assert.equal(ExampleSchema.validate("example.com").valid, true);
  });
  
  test("full URL", function () {
    const result = ExampleSchema.validate("https://example.com/path");
    assert.equal(result.valid, true);
  });
  
  test("URL with port", function () {
    const result = ExampleSchema.validate("https://example.com:8080");
    assert.equal(result.valid, true);
  });
  
  test("subdomain accepted", function () {
    assert.equal(ExampleSchema.validate("api.example.com").valid, true);
  });
  
  test("IP address rejected", function () {
    assert.equal(ExampleSchema.validate("192.168.1.1").valid, false);
  });
  
  test("localhost rejected (not listed public domain)", function () {
    assert.equal(ExampleSchema.validate("localhost").valid, false);
  });
  
  test("empty string rejected", function () {
    const result = ExampleSchema.validate("");
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0) instanceof InvalidURLError, true);
  });
  
  test("garbage rejected", function () {
    assert.equal(ExampleSchema.validate("not-a-url").valid, false);
  });
});


describe("string.email()", function () {
  const ExampleSchema = schema(string.email());
  
  test("with valid input", function () {
    assert.equal(ExampleSchema.validate("user@example.com").valid, true);
  });
  
  test("with invalid inputs", function () {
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


describe("string.isoDate()", function () {
  const ExampleSchema = schema(string.isoDate());
  
  test("valid dates", function () {
    assert.equal(ExampleSchema.validate("2024-01-01").valid, true);
    assert.equal(ExampleSchema.validate("2024-12-31").valid, true);
    assert.equal(ExampleSchema.validate("2024-02-29").valid, true); // leap year
    assert.equal(ExampleSchema.validate("2023-08-22").valid, true);
  });
  
  test("invalid format", function () {
    assert.equal(ExampleSchema.validate("2024-1-1").valid, false);
    assert.equal(ExampleSchema.validate("24-01-01").valid, false);
    assert.equal(ExampleSchema.validate("2024/01/01").valid, false);
    assert.equal(ExampleSchema.validate("").valid, false);
    assert.equal(ExampleSchema.validate("08/22/2023").valid, false);
    assert.equal(ExampleSchema.validate("22-08-2023").valid, false);
    const result = ExampleSchema.validate("");
    assert.equal(result.errors.at(0) instanceof InvalidISODateError, true);
  });
  
  test("invalid rollover dates rejected", function () {
    assert.equal(ExampleSchema.validate("2024-02-30").valid, false);
    assert.equal(ExampleSchema.validate("2024-13-01").valid, false);
    assert.equal(ExampleSchema.validate("2023-02-29").valid, false); // non-leap
    assert.equal(ExampleSchema.validate("2023-12-32").valid, false);
    assert.equal(ExampleSchema.validate("2024-04-31").valid, false);
    assert.equal(ExampleSchema.validate("2023-22-08").valid, false);
  });
  
  test("non-string rejected", function () {
    assert.equal(ExampleSchema.validate(42).valid, false);
    assert.equal(ExampleSchema.validate(null).valid, false);
  });
});


test("number.min()", function () {
  const ExampleSchema = schema(number.min(10));
  assert.equal(ExampleSchema.validate(15).valid, true);
  const result = ExampleSchema.validate(5);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MinimumNumberError, true);
});


test("number.max()", function () {
  const ExampleSchema = schema(number.max(20));
  assert.equal(ExampleSchema.validate(15).valid, true);
  const result = ExampleSchema.validate(25);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof MaximumNumberError, true);
});


test("number.finite()", function () {
  const ExampleSchema = schema(number.finite());
  assert.equal(ExampleSchema.validate(42).valid, true);
  const result = ExampleSchema.validate(Infinity);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof FiniteNumberError, true);
});


test("number.integer()", function () {
  const ExampleSchema = schema(number.integer());
  assert.equal(ExampleSchema.validate(42).valid, true);
  const result = ExampleSchema.validate(42.5);
  assert.equal(result.valid, false);
  assert.equal(result.errors.at(0) instanceof NonIntegerError, true);
});


test("number.positive()", function () {
  const ExampleSchema = schema(number.positive());
  assert.equal(ExampleSchema.validate(42).valid, true);
  assert.equal(ExampleSchema.validate(0).valid, false);
  assert.equal(ExampleSchema.validate(-5).valid, false);
  const result = ExampleSchema.validate(0);
  assert.equal(result.errors.at(0) instanceof PositiveNumberError, true);
});


test("number.nonNegative()", function () {
  const ExampleSchema = schema(number.nonNegative());
  assert.equal(ExampleSchema.validate(42).valid, true);
  assert.equal(ExampleSchema.validate(0).valid, true);
  assert.equal(ExampleSchema.validate(-5).valid, false);
  const result = ExampleSchema.validate(-1);
  assert.equal(result.errors.at(0) instanceof NonNegativeNumberError, true);
});


describe("isEmpty()", function () {
  test("primitives are never empty", function () {
    assert.equal(isEmpty(0), false);
    assert.equal(isEmpty(false), false);
    assert.equal(isEmpty("x"), false);
    assert.equal(isEmpty(42), false);
  });
  
  test("strings/arrays use .length", function () {
    assert.equal(isEmpty(""), false); // string is primitive
    assert.equal(isEmpty([]), true);
    assert.equal(isEmpty([1]), false);
  });
  
  test("Maps/Sets use .size", function () {
    assert.equal(isEmpty(new Map()), true);
    assert.equal(isEmpty(new Map([["a", 1]])), false);
    assert.equal(isEmpty(new Set()), true);
    assert.equal(isEmpty(new Set([1])), false);
  });
  
  test("plain objects check enumerable properties", function () {
    assert.equal(isEmpty({}), true);
    assert.equal(isEmpty({ a: 1 }), false);
  });
});


describe("async composition", function () {
  test("schema() awaits async child validators", async function () {
    const ExampleSchema = schema(asyncNotZero());
    const result = await ExampleSchema.validateAsync(0);
    assert.equal(result.valid, false);
    assert.equal(result.errors.at(0).message, "Must not be zero");
  });
  
  test("schema() sync validate throws on async child", function () {
    const ExampleSchema = schema(asyncNotZero());
    assert.throws(() => ExampleSchema.validate(0), TypeError);
  });
  
  test("key() awaits async validators", async function () {
    const ExampleSchema = schema(key("n", asyncNotZero()));
    const ok = await ExampleSchema.validateAsync({ n: 1 });
    assert.equal(ok.valid, true);
    const bad = await ExampleSchema.validateAsync({ n: 0 });
    assert.equal(bad.valid, false);
    assert.deepEqual(bad.errors.at(0).path, ["n"]);
  });
  
  test("items() awaits async validators", async function () {
    const ExampleSchema = schema(items(asyncNotZero()));
    const bad = await ExampleSchema.validateAsync([1, 0, 2]);
    assert.equal(bad.valid, false);
    assert.deepEqual(bad.errors.at(0).path, [1]);
  });
  
  test("required() awaits async inner validators", async function () {
    const ExampleSchema = schema(required(asyncNotZero()));
    const bad = await ExampleSchema.validateAsync(0);
    assert.equal(bad.valid, false);
  });
  
  test("optional() awaits async inner validators", async function () {
    const ExampleSchema = schema(optional(asyncNotZero()));
    const missing = await ExampleSchema.validateAsync(undefined);
    assert.equal(missing.valid, true);
    const bad = await ExampleSchema.validateAsync(0);
    assert.equal(bad.valid, false);
  });
  
  function asyncNotZero() {
    return new Validator(async function (value) {
      await Promise.resolve();
      if (value === 0) throw new ValidationError("Must not be zero");
    });
  }
});


describe("string.* type guards", function () {
  test("string.minLength rejects non-strings", function () {
    assert.equal(string.minLength(3).validate(42).valid, false);
    assert.equal(string.minLength(3).validate(null).valid, false);
    assert.equal(string.minLength(3).validate(undefined).valid, false);
  });
  
  test("string.maxLength rejects non-strings", function () {
    assert.equal(string.maxLength(3).validate(42).valid, false);
    assert.equal(string.maxLength(3).validate(null).valid, false);
  });
});


describe("number.* type strictness", function () {
  test("rejects strings; use type.to(Number) to coerce", function () {
    assert.equal(number.min(1).validate("5").valid, false);
    assert.equal(number.max(10).validate("5").valid, false);
    assert.equal(number.positive().validate("5").valid, false);
    assert.equal(number.integer().validate("5").valid, false);
    
    const Coerced = schema(type.to(Number), number.min(1));
    const result = Coerced.validate("5");
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
  
  test("rejects NaN across every bound check", function () {
    assert.equal(number.min(1).validate(NaN).valid, false);
    assert.equal(number.max(1).validate(NaN).valid, false);
    assert.equal(number.positive().validate(NaN).valid, false);
    assert.equal(number.nonNegative().validate(NaN).valid, false);
  });
  
  test("rejects null, undefined, booleans, objects", function () {
    const bad = [null, undefined, true, false, [], {}];
    for (const input of bad) {
      assert.equal(number.min(1).validate(input).valid, false);
    }
  });
});


describe("Validator as transform", function () {
  test("transforms value when fn returns non-undefined", function () {
    const validator = new Validator((number) => number * 2);
    const result = validator.validate(5);
    assert.equal(result.valid, true);
    assert.equal(result.value, 10);
  });
  
  test("passes value through when fn returns undefined", function () {
    const validator = new Validator(() => undefined);
    const result = validator.validate(5);
    assert.equal(result.valid, true);
    assert.equal(result.value, 5);
  });
});

test("every error class says its own name", function () {
  const errorClasses = Object.entries(schemaModule).filter(isErrorClass);
  assert.ok(errorClasses.length > 0);
  
  for (const [exportName, ErrorClass] of errorClasses) {
    const isAggregate = ErrorClass.prototype instanceof AggregateError;
    const error = isAggregate ? new ErrorClass([]) : new ErrorClass({});
    assert.equal(error.name, exportName);
  }
  
  function isErrorClass([, value]) {
    return value?.prototype instanceof Error;
  }
});
