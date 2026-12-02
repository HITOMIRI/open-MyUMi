import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import { createLoggerOptions } from '../src/lib/logging.js';

type PrettyTransportOptions = {
  singleLine?: boolean;
  errorLikeObjectKeys?: string[];
  errorProps?: string;
};

function transportOf(env: NodeJS.ProcessEnv) {
  const options = createLoggerOptions(loadConfig(env));
  return options.transport as unknown as
    | { target?: string; options?: PrettyTransportOptions }
    | undefined;
}

describe('createLoggerOptions', () => {
  it('renders pretty logs on a single line while keeping error stacks multi-line', () => {
    const transport = transportOf({ NODE_ENV: 'test', LOG_FORMAT: 'pretty' });

    expect(transport?.target).toBe('pino-pretty');
    expect(transport?.options?.singleLine).toBe(true);
    expect(transport?.options?.errorLikeObjectKeys).toEqual(['err', 'error']);
    expect(transport?.options?.errorProps).toBe('message,stack');
  });

  it('defaults to single-line pretty when LOG_FORMAT is unset', () => {
    const transport = transportOf({ NODE_ENV: 'test' });

    expect(transport?.target).toBe('pino-pretty');
    expect(transport?.options?.singleLine).toBe(true);
  });

  it('omits the transport for json output (NDJSON)', () => {
    const transport = transportOf({ NODE_ENV: 'test', LOG_FORMAT: 'json' });

    expect(transport).toBeUndefined();
  });
});
