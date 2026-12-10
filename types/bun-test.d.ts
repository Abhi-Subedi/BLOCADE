declare module 'bun:test' {
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export function afterAll(fn: () => void | Promise<void>): void;

  export interface Matchers<T> {
    toBe(expected: T): void;
    toEqual(expected: T): void;
    toContain(item: unknown): void;
    toBeNull(): void;
    toBeDefined(): void;
    toBeUndefined(): void;
    toThrow(expected?: unknown): void;
    toBeGreaterThan(num: number): void;
    toBeGreaterThanOrEqual(num: number): void;
    not: Matchers<T>;
  }

  export function expect<T>(value: T): Matchers<T>;
}
