const quiet = process.env.NODE_ENV === 'test' && !process.env.LOG_IN_TESTS;
const debugOn = /^(1|true)$/i.test(process.env.DEBUG ?? '');
const ts = () => new Date().toISOString();

export const log = {
  info: (...a) => { if (!quiet) console.log(ts(), ...a); },
  warn: (...a) => { if (!quiet) console.warn(ts(), 'WARN', ...a); },
  error: (...a) => { if (!quiet) console.error(ts(), 'ERROR', ...a); },
  debug: (...a) => { if (debugOn && !quiet) console.log(ts(), 'debug', ...a); },
};
