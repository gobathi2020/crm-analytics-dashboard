// Speed-up for locale formatting across the whole dashboard.
//
// `value.toLocaleString('en-IN', {...})` and `date.toLocaleDateString('en-IN', {...})`
// build a brand-new Intl formatter on every call, which is very slow. The dashboard
// formats hundreds of thousands of numbers/dates (every table cell, every CSV row while
// loading), and profiling showed this alone cost several seconds on the heavy pages.
//
// This reuses one Intl formatter per (locale, options) combination. Output is identical,
// because Number#toLocaleString / Date#toLocaleDateString are defined in terms of these
// same Intl formatters.

const numberFormatters = new Map();
const dateFormatters = new Map();

function keyOf(locales, options) {
  const l = Array.isArray(locales) ? locales.join(',') : String(locales ?? '');
  return options ? `${l}|${JSON.stringify(options)}` : l;
}

const DATE_FIELDS = ['weekday', 'year', 'month', 'day', 'dateStyle'];
const TIME_FIELDS = ['dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits', 'timeStyle'];

if (typeof Intl !== 'undefined' && !Number.prototype.__crmFastLocale) {
  const origNumber = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function toLocaleString(locales, options) {
    const n = Number(this);
    try {
      const k = keyOf(locales, options);
      let f = numberFormatters.get(k);
      if (!f) {
        f = new Intl.NumberFormat(locales, options);
        numberFormatters.set(k, f);
      }
      return f.format(n);
    } catch {
      return origNumber.call(this, locales, options);
    }
  };

  const origDate = Date.prototype.toLocaleDateString;
  Date.prototype.toLocaleDateString = function toLocaleDateString(locales, options) {
    // Only take the fast path when the result is guaranteed identical: a valid date and
    // options that ask for date fields only (or none, which defaults to y/m/d).
    if (isNaN(this.getTime()) || (options && TIME_FIELDS.some((f) => options[f] !== undefined))) {
      return origDate.call(this, locales, options);
    }
    try {
      const opts = options && DATE_FIELDS.some((f) => options[f] !== undefined)
        ? options
        : { ...(options || {}), year: 'numeric', month: 'numeric', day: 'numeric' };
      const k = keyOf(locales, opts);
      let f = dateFormatters.get(k);
      if (!f) {
        f = new Intl.DateTimeFormat(locales, opts);
        dateFormatters.set(k, f);
      }
      return f.format(this);
    } catch {
      return origDate.call(this, locales, options);
    }
  };

  Object.defineProperty(Number.prototype, '__crmFastLocale', { value: true });
}
