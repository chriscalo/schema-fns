// The smallest version of a codec: the two directions between a record and a
// row, kept together.

const same = (value) => value;

function exactNumber(value) {
  const number = Number(value);
  if (Math.abs(number) > Number.MAX_SAFE_INTEGER) {
    throw new RangeError(`${value} is too big to be exact as a number.`);
  }
  return number;
}

function digits(value) {
  const isRounded = typeof value === "number" && !Number.isSafeInteger(value);
  if (isRounded) throw new RangeError(`${value} may have been rounded.`);
  return String(value);
}

// Each kind of column in one place: encode() makes what's saved, and decode()
// turns what comes back into what was there before.

export const postgresColumns = {
  text: { encode: same, decode: same },
  date: { encode: same, decode: same },
  digits: { encode: same, decode: digits },
  boolean: { encode: same, decode: same },
  wholeNumber: { encode: same, decode: exactNumber },
  number: { encode: same, decode: Number },
};

export const sqliteColumns = {
  ...postgresColumns,
  boolean: { encode: Number, decode: Boolean },
};

/** Combines the codecs of a model's columns into one for the whole row. */
export function rowCodec(Model, columns) {
  const codecs = Object.entries(Model.describe().fields)
    .map(([ name, facts ]) => [name, columns[kindOf(facts)]]);
  
  return {
    encode(record) {
      const { value } = Model.outputSchema.assert(record);
      return convert(value, "encode");
    },
    
    decode(row) {
      const record = convert(row, "decode");
      return new Model(Model.recordSchema.assert(record).value);
    },
  };
  
  function convert(values, direction) {
    return Object.fromEntries(codecs.map(([ name, codec ]) => {
      const value = values[name];
      return [name, value === null ? null : codec[direction](value)];
    }));
  }
};

function kindOf(facts) {
  if (facts.digits) return "digits";
  return facts.decimalPlaces === 0 ? "wholeNumber" : facts.type;
}
