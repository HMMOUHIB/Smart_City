// Structured JSON logs + CloudWatch Embedded Metric Format (EMF).
// On AWS, CloudWatch Logs turns the EMF lines into real metrics with no extra API call.
import { config } from './config.js';

let context = {};
export const setLogContext = (fields) => { context = { ...fields }; };

const write = (level, msg, fields = {}) => {
  console.log(JSON.stringify({ level, msg, service: config.serviceName, ...context, ...fields, ts: new Date().toISOString() }));
};

export const log = {
  info: (msg, fields) => write('INFO', msg, fields),
  warn: (msg, fields) => write('WARN', msg, fields),
  error: (msg, fields) => write('ERROR', msg, fields),
};

const quiet = () => process.env.METRICS === 'off';

export function metric(name, value = 1, unit = 'Count', extra = {}) {
  if (quiet()) return;
  console.log(JSON.stringify({
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [{ Namespace: 'SmartCity', Dimensions: [['Service']], Metrics: [{ Name: name, Unit: unit }] }],
    },
    Service: config.serviceName,
    [name]: value,
    ...extra,
  }));
}
